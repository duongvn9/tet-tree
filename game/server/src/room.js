// One room = up to 4 seats. This class holds no sockets: the server calls it and forwards what it reports.
import crypto from 'node:crypto';
import {
  addStroke, applyAction, botAction, chooseAutoDiscard, createFaceSession, createGame, endFace, FACE_MS, FaceError, faceOver,
  discardBlockReason, GameError, mustShow, SEATS, TURN_MS, viewFor,
} from '../../shared/src/index.js';
import { getEmote } from '../../shared/src/emotes.js';

export class RoomError extends Error {}
const fail = (message) => { throw new RoomError(message); };

const ACTIONS = new Set(['draw', 'eat', 'discard', 'declareWin', 'show', 'send']);
const LOBBY_RECONNECT_MS = 60_000;
const cleanName = (name) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 20) || 'Người chơi';
const decisionStep = (game) => {
  if (game.turnStage === 'start') return 'take';
  return mustShow(game, game.turn) ? 'show' : 'discard';
};

export class Room {
  constructor(id, { botDelayMs = 900, faceMs = FACE_MS, onChange = () => {}, onEmote = () => {}, seed, isPublic = false } = {}) {
    this.id = id;
    this.isPublic = isPublic; // công khai: hiện trong danh sách phòng ở trang chủ
    this.members = []; // { seat, name, token, connected, isBot }
    this.lobbyTimers = new Map();
    this.phase = 'lobby'; // lobby | playing | draw-face | finished
    this.game = null;
    this.face = null; // phiên vẽ mặt người bét, xem shared/src/face.js
    this.faceTimer = null;
    this.botDelayMs = botDelayMs;
    this.faceMs = faceMs;
    this.onChange = onChange;
    this.onEmote = onEmote;
    this.emoteTimes = new Map();
    this.seed = seed;
    this.timer = null;
    this.decision = null;
    this.decisionId = 0;
    this.disposed = false;
    this.touched = Date.now();
  }

  get host() {
    return this.members.find((m) => !m.isBot && !m.left && (this.phase !== 'lobby' || m.connected))?.seat ?? null;
  }
  bySeat(seat) { return this.members.find((m) => m.seat === seat); }
  byToken(token) { return token ? this.members.find((m) => !m.isBot && m.token === token) : undefined; }

  // New players get the lowest free seat. A known token takes its old seat back (reconnect).
  join({ name, token }) {
    this.touched = Date.now();
    const existing = this.byToken(token);
    if (existing) {
      this.clearLobbyTimer(existing.seat);
      existing.connected = true;
      if (name) existing.name = cleanName(name);
      if (this.decision?.stalled && this.decision.seat === existing.seat) this.decision = null;
      this.pump();
      return existing;
    }
    if (this.phase !== 'lobby') fail('the game has already started');
    if (this.members.length >= SEATS) fail('the room is full');
    const taken = new Set(this.members.map((m) => m.seat));
    const seat = [0, 1, 2, 3].find((s) => !taken.has(s));
    const member = { seat, name: cleanName(name), token: crypto.randomBytes(24).toString('hex'), connected: true, isBot: false };
    this.members.push(member);
    return member;
  }

  clearLobbyTimer(seat) {
    clearTimeout(this.lobbyTimers.get(seat));
    this.lobbyTimers.delete(seat);
  }

  clearLobbyTimers() {
    for (const seat of this.lobbyTimers.keys()) this.clearLobbyTimer(seat);
  }

  // A lost connection holds the seat for one minute in the lobby and through the hand in play.
  disconnect(seat) {
    const m = this.bySeat(seat);
    if (this.disposed || !m || m.isBot) return;
    this.touched = Date.now();
    m.connected = false;
    if (this.phase === 'lobby' && !this.lobbyTimers.has(seat)) {
      const timer = setTimeout(() => {
        if (this.lobbyTimers.get(seat) !== timer) return;
        this.lobbyTimers.delete(seat);
        if (this.phase !== 'lobby' || m.connected || this.bySeat(seat) !== m) return;
        this.members = this.members.filter((member) => member !== m);
        this.touched = Date.now();
        this.onChange(this);
      }, LOBBY_RECONNECT_MS);
      this.lobbyTimers.set(seat, timer);
      timer.unref?.();
    }
    this.stopFaceIfNobodyDraws();
    this.pump();
  }

  leave(seat) {
    if (this.phase === 'playing') fail('cannot leave while playing');
    const member = this.bySeat(seat);
    if (!member || member.isBot) return;
    if (this.phase === 'lobby') {
      this.clearLobbyTimer(seat);
      this.members = this.members.filter((m) => m !== member);
      this.touched = Date.now();
      return;
    }
    // Keep the seat in the result while revoking its token and room membership.
    member.left = true;
    member.token = null;
    this.disconnect(seat);
  }

  // The host removes someone from the lobby, connected or not. Returns the removed member.
  kick(by, seat) {
    if (by !== this.host) fail('only the host can remove players');
    if (this.phase !== 'lobby') fail('cannot remove players now');
    const member = this.bySeat(seat);
    if (!member || seat === by) fail('no such player');
    this.leave(seat);
    return member;
  }

  start(seat, { fillBots = false } = {}) {
    if (seat !== this.host) fail('only the host can start');
    if (this.phase === 'playing') fail('the game is already running');
    if (this.members.length < SEATS && !fillBots) fail('waiting for 4 players');
    this.fillWithBots();
    this.newGame(this.seed, 0);
  }

  fillWithBots() {
    for (let seat = 0; seat < SEATS; seat += 1) {
      if (!this.bySeat(seat)) this.members.push({ seat, name: `Bot ${seat + 1}`, token: null, connected: false, isBot: true });
    }
  }

  // After a game the winner (nhất) goes first in the next one.
  rematch(seat) {
    if (seat !== this.host) fail('only the host can start a new game');
    if (this.phase !== 'finished') fail('the game is not finished');
    this.newGame(undefined, this.game.result.winner);
  }

  newGame(seed, first) {
    this.decision = null;
    this.game = createGame({ seed: seed ?? crypto.randomInt(1, 2 ** 31), first });
    this.clearLobbyTimers();
    clearTimeout(this.faceTimer); this.faceTimer = null; this.face = null;
    this.phase = 'playing';
    this.touched = Date.now();
    this.pump();
  }

  emote(seat, message, now = Date.now()) {
    const member = this.bySeat(seat);
    if (!member?.connected || member.isBot) fail('join a room first');
    const { kind, id } = message ?? {};
    if (!getEmote(kind, id)) fail('invalid emote');
    if (!this.takeEmoteSlot(seat, now)) fail('slow down');
    this.touched = now;
    this.onEmote(this, { seat, kind, id });
  }

  // Giữ theo ghế trong phòng để rời rồi vào lại sảnh không xóa được giới hạn.
  takeEmoteSlot(seat, now) {
    const times = (this.emoteTimes.get(seat) ?? []).filter((time) => now - time < 10_000);
    if (times.length >= 5 || now - (times.at(-1) ?? -Infinity) < 1500) return false;
    this.emoteTimes.set(seat, [...times, now]);
    return true;
  }

  reactToAction(previous, action) {
    let seat;
    let kind;
    let id;
    if (action.type === 'declareWin' && this.bySeat(action.seat)?.isBot) {
      [seat, kind, id] = [action.seat, 'emoji', 'cool'];
    } else if (action.type === 'eat' && this.bySeat(previous.lastDiscard?.seat)?.isBot) {
      seat = previous.lastDiscard.seat;
      [kind, id] = Math.random() < 0.5 ? ['emoji', 'cry'] : ['phrase', 'oh-no'];
    } else if (this.game.phase === 'finished') {
      const bots = this.members.filter((member) => member.isBot);
      seat = bots[Math.floor(Math.random() * bots.length)]?.seat;
      [kind, id] = ['phrase', 'new-year'];
    }
    if (seat !== undefined && Math.random() < 0.2 && this.takeEmoteSlot(seat, Date.now())) {
      this.onEmote(this, { seat, kind, id });
    }
  }

  playAction(action) {
    const previous = this.game;
    this.game = applyAction(previous, action);
    if (this.game.phase === 'finished') this.startFace();
    this.reactToAction(previous, action);
  }

  // The seat always comes from the connection, never from the client's message.
  act(seat, action) {
    this.touched = Date.now();
    if (this.phase !== 'playing') fail('there is no game running');
    if (!action || !ACTIONS.has(action.type)) fail('unknown action');
    if (action.decisionId !== undefined && action.decisionId !== this.decision.id) fail('the turn has changed');
    if (!this.decision.stalled && this.touched >= this.decision.endsAt) fail('the decision time is up');
    const clean = { type: action.type, seat };
    for (const key of ['cardId', 'cardIds', 'melds', 'targetSeat', 'meldIndex']) if (key in action) clean[key] = action[key];
    try { this.playAction(clean); } catch (e) { if (e instanceof GameError) fail(e.message); throw e; }
    if (this.decision.stalled) this.decision = null;
    this.pump();
  }

  tryAutomaticAction({ seat, step }, chooseAction, play = (action) => this.playAction(action)) {
    const previous = this.game;
    let action = null;
    try {
      action = chooseAction();
      if (action) play(action);
    } catch (error) {
      console.error('Automatic action failed', { roomId: this.id, seat, step, action }, error);
    }
    return this.game !== previous;
  }

  fallbackAction(seat, step) {
    if (step === 'take') return { type: 'draw', seat };
    if (step !== 'discard') return null;
    const player = this.game.players[seat];
    const card = player.hand.find(({ id }) => discardBlockReason(player, id) === null);
    return card ? { type: 'discard', seat, cardId: card.id } : null;
  }

  // A single timer arbitrates the decision deadline and the earlier bot takeover.
  pump() {
    clearTimeout(this.timer); this.timer = null;
    if (this.disposed || this.phase !== 'playing') { this.decision = null; return; }
    const seat = this.game.turn;
    const step = decisionStep(this.game);
    const now = Date.now();
    if (this.decision?.seat !== seat || this.decision.step !== step) {
      this.decision = { id: ++this.decisionId, seat, step, endsAt: now + TURN_MS, botAt: null };
    }
    const decision = this.decision;
    if (decision.stalled) return;
    const member = this.bySeat(seat);
    const bot = member.isBot || !member.connected;
    decision.botAt = bot ? decision.botAt ?? now + this.botDelayMs : null;
    const wakeAt = Math.min(decision.endsAt, decision.botAt ?? Infinity);
    const timer = setTimeout(() => {
      if (this.timer !== timer || this.decision !== decision || this.phase !== 'playing'
        || this.game.turn !== seat || this.bySeat(seat) !== member || decisionStep(this.game) !== step) return;
      this.timer = null;
      const currentTime = Date.now();
      if (currentTime < wakeAt) {
        this.pump();
        return;
      }
      const previous = this.game;
      const expired = currentTime >= decision.endsAt;
      const sameStep = () => this.phase === 'playing' && this.game.turn === seat && decisionStep(this.game) === step;
      decision.botAt = null;
      const played = this.tryAutomaticAction(decision, () => expired ? this.timeoutAction(seat, step) : botAction(this.game, seat));
      if (!played) this.tryAutomaticAction(decision, () => botAction(this.game, seat));
      if ((!played || expired) && sameStep()) {
        // A bot may have sent a card without finishing the discard step.
        this.tryAutomaticAction(decision, () => this.fallbackAction(seat, step));
        if (sameStep()) {
          decision.stalled = true;
          console.error('Automatic decision stalled', { roomId: this.id, seat, step });
        }
      }
      if (this.game !== previous) this.touched = currentTime;
      this.pump();
      if (this.game !== previous) this.onChange(this);
    }, Math.max(0, wakeAt - now));
    this.timer = timer;
    timer.unref?.();
  }

  timeoutAction(seat, step) {
    if (step === 'take') return { type: 'draw', seat };
    if (step === 'show') return botAction(this.game, seat);
    // Gửi bài shares the discard deadline. Expiring it must finish the turn.
    const card = chooseAutoDiscard(this.game.players[seat]);
    return card ? { type: 'discard', seat, cardId: card.id } : botAction(this.game, seat);
  }

  // Hết ván: ba người không bét vẽ lên mặt người bét trong faceMs, rồi mới sang 'finished' (được chơi lại).
  // faceMs = 0: tắt phần vẽ mặt, sang thẳng bảng điểm.
  startFace() {
    if (!this.faceMs) { this.phase = 'finished'; return; }
    this.phase = 'draw-face';
    this.face = createFaceSession({ loser: this.game.result.loser, now: Date.now(), durationMs: this.faceMs });
    clearTimeout(this.faceTimer);
    this.faceTimer = setTimeout(() => { this.finishFace(); this.onChange(this); }, this.faceMs);
    this.faceTimer.unref?.();
    this.stopFaceIfNobodyDraws();
  }

  finishFace() {
    clearTimeout(this.faceTimer); this.faceTimer = null;
    if (this.phase !== 'draw-face') return;
    this.face = endFace(this.face);
    this.phase = 'finished';
  }

  // Bot không vẽ. Không còn người thật nào được vẽ thì kết thúc ngay, khỏi bắt cả bàn chờ.
  stopFaceIfNobodyDraws() {
    if (this.phase !== 'draw-face') return;
    const drawers = this.face.artists.filter((seat) => { const m = this.bySeat(seat); return m && !m.isBot && m.connected; });
    if (!drawers.length) this.finishFace();
  }

  // Một nét vẽ của ghế `seat` (ghế lấy từ kết nối). Trả về nét đã kiểm tra để server phát cho cả phòng.
  draw(seat, stroke) {
    this.touched = Date.now();
    if (this.phase !== 'draw-face') fail('nobody is drawing now');
    if (faceOver(this.face, Date.now())) { this.finishFace(); fail('time is up'); }
    try {
      const out = addStroke(this.face, seat, stroke, Date.now());
      this.face = out.session;
      return out.stroke;
    } catch (e) { if (e instanceof FaceError) fail(e.message); throw e; }
  }

  dispose() {
    this.disposed = true;
    this.clearLobbyTimers();
    clearTimeout(this.timer); this.timer = null;
    clearTimeout(this.faceTimer); this.faceTimer = null;
  }

  // Phòng công khai chỉ hiện khi vào được ngay: đang ở sảnh, có người thật đang chờ và còn ghế.
  get listed() {
    return this.isPublic && this.phase === 'lobby' && this.host !== null && this.members.length < SEATS;
  }

  publicRoom() {
    return {
      id: this.id, isPublic: this.isPublic, phase: this.phase, host: this.host,
      members: this.members.map((m) => ({ seat: m.seat, name: m.name, connected: m.connected || m.isBot, isBot: m.isBot })),
    };
  }

  view(seat) {
    return {
      room: this.publicRoom(),
      you: seat,
      game: this.game ? {
        ...viewFor(this.game, seat),
        decision: this.decision && {
          id: this.decision.id, step: this.decision.step, seat: this.decision.seat,
          remainingMs: Math.max(0, this.decision.endsAt - Date.now()),
        },
      } : null,
      face: this.face && {
        loser: this.face.loser, artists: this.face.artists, over: this.phase !== 'draw-face',
        remainingMs: this.phase === 'draw-face' ? Math.max(0, this.face.endsAt - Date.now()) : 0,
        strokes: this.face.strokes,
      },
    };
  }
}
