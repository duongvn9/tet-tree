// One room = up to 4 seats. This class holds no sockets: the server calls it and forwards what it reports.
import crypto from 'node:crypto';
import {
  addStroke, applyAction, botAction, createFaceSession, createGame, endFace, FACE_MS, FaceError, faceOver, GameError, SEATS, viewFor,
} from '../../shared/src/index.js';
import { getEmote } from '../../shared/src/emotes.js';

export class RoomError extends Error {}
const fail = (message) => { throw new RoomError(message); };

const ACTIONS = new Set(['draw', 'eat', 'discard', 'declareWin', 'show', 'send']);
const cleanName = (name) => String(name ?? '').replace(/\s+/g, ' ').trim().slice(0, 20) || 'Người chơi';

export class Room {
  constructor(id, { botDelayMs = 900, faceMs = FACE_MS, onChange = () => {}, onEmote = () => {}, seed } = {}) {
    this.id = id;
    this.members = []; // { seat, name, token, connected, isBot }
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
    this.touched = Date.now();
  }

  get host() { return this.members.find((m) => !m.isBot)?.seat ?? null; }
  bySeat(seat) { return this.members.find((m) => m.seat === seat); }
  byToken(token) { return token ? this.members.find((m) => !m.isBot && m.token === token) : undefined; }

  // New players get the lowest free seat. A known token takes its old seat back (reconnect).
  join({ name, token }) {
    this.touched = Date.now();
    const existing = this.byToken(token);
    if (existing) { existing.connected = true; if (name) existing.name = cleanName(name); this.pump(); return existing; }
    if (this.phase !== 'lobby') fail('the game has already started');
    if (this.members.length >= SEATS) fail('the room is full');
    const taken = new Set(this.members.map((m) => m.seat));
    const seat = [0, 1, 2, 3].find((s) => !taken.has(s));
    const member = { seat, name: cleanName(name), token: crypto.randomBytes(24).toString('hex'), connected: true, isBot: false };
    this.members.push(member);
    return member;
  }

  // Closing the page keeps the seat so the player can come back; in the lobby the seat is freed.
  disconnect(seat) {
    const m = this.bySeat(seat);
    if (!m || m.isBot) return;
    this.touched = Date.now();
    if (this.phase === 'lobby') this.members = this.members.filter((x) => x.seat !== seat);
    else m.connected = false;
    this.stopFaceIfNobodyDraws();
    this.pump();
  }

  leave(seat) { this.disconnect(seat); const m = this.bySeat(seat); if (m) m.token = crypto.randomBytes(24).toString('hex'); }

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
    this.game = createGame({ seed: seed ?? crypto.randomInt(1, 2 ** 31), first });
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
    const clean = { type: action.type, seat };
    for (const key of ['cardId', 'cardIds', 'melds', 'targetSeat', 'meldIndex']) if (key in action) clean[key] = action[key];
    try { this.playAction(clean); } catch (e) { if (e instanceof GameError) fail(e.message); throw e; }
    this.pump();
  }

  // Seats nobody is sitting at (bots, or players who left) are played by the bot after a short pause.
  pump() {
    clearTimeout(this.timer); this.timer = null;
    if (this.phase !== 'playing') return;
    const bots = this.members.filter((m) => m.isBot || !m.connected);
    const ready = bots.find((m) => botAction(this.game, m.seat));
    if (!ready) return;
    this.timer = setTimeout(() => {
      const stillBot = ready.isBot || !ready.connected; // the player may have come back meanwhile
      const action = stillBot ? botAction(this.game, ready.seat) : null;
      if (action) {
        try { this.playAction(action); } catch { /* the state changed under us: pump again */ }
      }
      this.onChange(this);
      this.pump();
    }, this.botDelayMs);
    this.timer.unref?.();
  }

  // Hết ván: ba người không bét vẽ lên mặt người bét trong faceMs, rồi mới sang 'finished' (được chơi lại).
  startFace() {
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

  dispose() { clearTimeout(this.timer); this.timer = null; clearTimeout(this.faceTimer); this.faceTimer = null; }

  publicRoom() {
    return {
      id: this.id, phase: this.phase, host: this.host,
      members: this.members.map((m) => ({ seat: m.seat, name: m.name, connected: m.connected || m.isBot, isBot: m.isBot })),
    };
  }

  view(seat) {
    return {
      room: this.publicRoom(),
      you: seat,
      game: this.game ? viewFor(this.game, seat) : null,
      face: this.face && {
        loser: this.face.loser, artists: this.face.artists, over: this.phase !== 'draw-face',
        remainingMs: this.phase === 'draw-face' ? Math.max(0, this.face.endsAt - Date.now()) : 0,
        strokes: this.face.strokes,
      },
    };
  }
}
