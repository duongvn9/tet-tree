// Chuyển `state` server gửi xuống thành trạng thái giao diện. Toàn hàm thuần, không đụng tới DOM hay PixiJS,
// để test được bằng `node --test`. Luật lấy từ game/shared, không viết lại ở đây.
import {
  canWin, discardBlockReason, eatableCard, eatOptions, findBestMelds, handPoints, isMeld, keepsEatMelds, SEATS,
  sendTargets as sharedSendTargets,
} from '@tet/phom-shared';

export const SUIT_SYMBOL = { S: '♠', C: '♣', D: '♦', H: '♥' };
const SUIT_ORDER = { S: 0, C: 1, D: 2, H: 3 };
export const rankLabel = (rank) => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' })[rank] ?? String(rank);
export const cardLabel = (card) => `${rankLabel(card.rank)}${SUIT_SYMBOL[card.suit]}`;
export const isRedCard = (card) => card.suit === 'D' || card.suit === 'H';

const byRank = (a, b) => a.rank - b.rank || SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit];
const bySuit = (a, b) => SUIT_ORDER[a.suit] - SUIT_ORDER[b.suit] || a.rank - b.rank;

export function sortHand(hand, mode = 'rank', eatenIds = [], eatMelds = []) {
  const sorted = [...hand].sort(mode === 'suit' ? bySuit : byRank);
  if (mode !== 'meld') return sorted;
  const best = findBestMelds(sorted, eatenIds, eatMelds);
  if (!best) return sorted;
  const melds = best.melds.map((meld) => meld.sort(byRank)).sort((a, b) => byRank(a[0], b[0]));
  return [...melds.flat(), ...best.leftover];
}

// Vị trí trên bàn so với mình: 0 dưới (mình), 1 phải, 2 trên, 3 trái. Lượt đi theo ghế tăng dần,
// nên người đi sau mình ngồi bên phải (ngược chiều kim đồng hồ).
export const POSITIONS = ['bottom', 'right', 'top', 'left'];
export const relativePosition = (seat, you) => (seat - (you >= 0 ? you : 0) + SEATS) % SEATS;

const nameOf = (room, seat) => room?.members.find((m) => m.seat === seat)?.name ?? `Ghế ${seat + 1}`;

export const LEAVE_HINT = 'Bạn có thể rời phòng sau khi ván kết thúc';
export const canLeaveRoom = (room) => ['lobby', 'draw-face', 'finished'].includes(room?.phase);

// Thông báo lỗi server (tiếng Anh, ổn định) -> tiếng Việt cho người chơi.
const ERRORS = [
  [/cannot leave while playing/, LEAVE_HINT],
  [/seat replaced/, 'Ghế của bạn đang mở ở tab khác. Bấm Vào phòng để chuyển ghế về tab này.'],
  [/^kicked$/, 'Chủ phòng đã mời bạn ra khỏi phòng.'],
  [/cannot remove players/, 'Chỉ kick được khi đang ở phòng chờ.'],
  [/no such player/, 'Người này đã rời phòng.'],
  [/room not found/, 'Không tìm thấy phòng. Có thể phòng đã hết hạn.'],
  [/already started/, 'Ván đã bắt đầu, không vào thêm được.'],
  [/room is full/, 'Phòng đã đủ 4 người.'],
  [/only the host/, 'Chỉ chủ phòng làm được việc này.'],
  [/waiting for 4 players/, 'Cần đủ 4 người, hoặc bấm "Chơi thử với bot".'],
  [/not your turn/, 'Chưa tới lượt bạn.'],
  [/the turn has changed/, 'Bàn đã chuyển sang bước tiếp theo.'],
  [/the decision time is up/, 'Đã hết thời gian cho bước này.'],
  [/already took a card/, 'Bạn đã bốc hoặc ăn ở lượt này rồi.'],
  [/deck is empty/, 'Hết bài để bốc.'],
  [/nothing to eat/, 'Không có lá nào để ăn.'],
  [/do not make a meld/, 'Các lá này không tạo được phỏm với lá vừa đánh.'],
  [/draw or eat before/, 'Phải bốc hoặc ăn trước khi đánh.'],
  [/cannot win now/, 'Chưa ù được lúc này.'],
  [/not all melds/, 'Bài chưa thành phỏm hết, chưa ù được.'],
  [/not time to lay down/, 'Chưa tới lượt cuối, chưa hạ phỏm được.'],
  [/lay down your melds before your last discard/, 'Lượt cuối: phải hạ phỏm trước khi đánh.'],
  [/lay down your melds before sending/, 'Phải hạ phỏm trước rồi mới gửi bài.'],
  [/eaten card must be laid/, 'Lá đã ăn phải nằm trong phỏm khi hạ.'],
  [/eaten card cannot share/, 'Một phỏm không được có hai lá ăn.'],
  [/eat meld cannot reuse/, 'Các lá đã dùng để ăn phải giữ trong phỏm cũ.'],
  [/cards used to eat must be laid down together/, 'Khi hạ phỏm, phải ghép các lá đã dùng để ăn cùng nhau.'],
  [/eaten card cannot be discarded/, 'Không được đánh lá đã ăn.'],
  [/needed for a meld with an eaten card/, 'Lá này đang giữ phỏm cho lá đã ăn, không đánh được.'],
  [/declare ù instead/, 'Bài đã thành phỏm hết: bấm Ù!'],
  [/keep one card/, 'Phải giữ lại một lá để đánh.'],
  [/no such meld/, 'Không gửi vào phỏm đó được.'],
  [/already laid down/, 'Bạn đã hạ phỏm rồi.'],
  [/not a valid meld/, 'Có nhóm không phải phỏm hợp lệ.'],
  [/used twice/, 'Một lá bị dùng hai lần.'],
  [/need a meld of your own/, 'Phải có phỏm đã hạ mới được gửi bài.'],
  [/does not fit/, 'Lá này không gửi vào phỏm đó được.'],
  [/not in your hand/, 'Lá này không có trên tay bạn.'],
  [/^(offline|timeout)$/, 'Chưa nối được máy chủ. Bạn thử lại nhé.'],
  [/slow down/, 'Thao tác nhanh quá, chờ một chút.'],
  [/time is up/, 'Hết giờ vẽ rồi.'],
  [/too many strokes/, 'Bạn đã vẽ hết số nét cho phép.'],
  [/loser cannot draw/, 'Người bét không được vẽ.'],
  [/nobody is drawing|not drawing/, 'Lúc này không vẽ được.'],
  [/bad (color|width|points|stroke)|stroke too long/, 'Nét vẽ không hợp lệ.'],
];
export const translateError = (message) => ERRORS.find(([re]) => re.test(String(message)))?.[1]
  ?? `Lỗi: ${message ?? 'không rõ'}`;

// Trạng thái nhân vật đứng yên của từng ghế (sprite ở assets/processed/<nhan-vat>/<trang-thai>.json).
// `draw` và `discard` là hoạt ảnh ngắn, lấy từ detectEvents chứ không phải trạng thái đứng yên.
export function characterState(game, seat) {
  if (!game) return 'idle';
  if (game.phase === 'finished' && game.result) {
    const losers = game.result.viaU ? game.result.losers ?? [game.result.loser] : [game.result.loser];
    return losers.includes(seat) ? 'kneel' : 'laugh';
  }
  if (game.phase === 'play' && game.turn === seat) return 'hold';
  return 'idle';
}

// So hai view liên tiếp để biết ai vừa bốc, ăn hay đánh (dùng cho hoạt ảnh).
export function detectEvents(prev, next) {
  if (!prev || !next || prev.phase !== 'play') return [];
  const events = [];
  next.players.forEach((p, seat) => {
    const before = prev.players[seat];
    if (p.discardCount > before.discardCount) events.push({ seat, kind: 'discard', card: p.discards.at(-1) });
    if ((p.eaten?.length ?? 0) > (before.eaten?.length ?? 0)) events.push({ seat, kind: 'eat' });
    else if (prev.deckCount === next.deckCount + 1 && prev.turn === seat && prev.turnStage === 'start'
      && next.phase === 'play' && next.turn === seat && next.turnStage === 'drawn') {
      const card = seat === next.you && p.hand?.find((c) => before.hand && !before.hand.some((old) => old.id === c.id));
      events.push(card ? { seat, kind: 'draw', card } : { seat, kind: 'draw' });
    }
  });
  return events;
}

// Các nút và dòng trạng thái cho người chơi hiện tại.
// `local` = { selected: [cardId], pending: [[cardId]] } là lựa chọn tạm trên máy, chưa gửi server.
export function deriveUi(state, local = { selected: [], pending: [] }) {
  const { room, game, you } = state ?? {};
  const selected = local.selected ?? [];
  const pending = local.pending ?? [];
  const out = {
    screen: !room ? 'join' : !game || room.phase === 'lobby' ? 'lobby' : 'table',
    isHost: room ? room.host === you : false,
    status: '', hint: '', mode: 'idle', multiSelect: false,
    can: { draw: false, discard: false, win: false, group: false, ungroup: false, show: false, suggest: false },
    eatChoices: [], sendTargets: [], lockedIds: [], eatenIds: [], eatMelds: [], discardLockedIds: [],
  };
  if (out.screen === 'lobby') {
    const humans = room.members.filter((m) => !m.isBot).length;
    out.status = humans < SEATS ? `Đang chờ người chơi (${humans}/4)` : 'Đủ 4 người, chủ phòng bấm Bắt đầu';
    out.canStart = out.isHost && humans === SEATS;
    out.canStartWithBots = out.isHost;
    return out;
  }
  if (out.screen !== 'table') return out;

  const me = game.players[you];
  const hand = me?.hand ?? [];
  const eatenIds = me && !me.shown ? (me.eaten ?? []).map((c) => c.id) : [];
  const eatMelds = me && !me.shown ? (me.eatMelds ?? []) : [];
  const myTurn = game.phase === 'play' && game.turn === you;
  const pendingIds = new Set(pending.flat());
  const selectedCards = selected.map((id) => hand.find((c) => c.id === id)).filter(Boolean);
  out.lockedIds = [...pendingIds];
  out.eatenIds = eatenIds;
  out.eatMelds = eatMelds;

  if (game.phase === 'finished') {
    out.status = game.result.viaU ? `${nameOf(room, game.result.winner)} Ù! Cả bàn thua` : 'Hết ván';
    return out;
  }
  if (!myTurn) {
    out.status = `Lượt của ${nameOf(room, game.turn)}${game.mustShow ? ' (lượt cuối, đang hạ phỏm)' : ''}`;
    return out;
  }

  if (game.turnStage === 'start') {
    out.mode = 'take';
    out.can.draw = game.deckCount > 0;
    const card = eatableCard(game);
    out.eatChoices = eatOptions(game, you).map((cardIds) => ({
      cardIds,
      label: `Ăn ${cardLabel(card)} với ${cardIds.map((id) => cardLabel(hand.find((c) => c.id === id))).join(' ')}`,
    }));
    out.status = out.eatChoices.length ? `Lượt bạn: bốc bài hoặc ăn ${cardLabel(card)}` : 'Lượt bạn: bốc bài';
    return out;
  }

  out.can.win = !me.shown && canWin(hand, eatenIds, eatMelds);
  if (game.mustShow) {
    // Lượt cuối: ghép phỏm (lá ăn phải nằm trong phỏm, mỗi phỏm tối đa một lá ăn) rồi Hạ, sau đó mới gửi và đánh.
    out.mode = 'show';
    out.multiSelect = true;
    out.can.group = selectedCards.length >= 3 && !selectedCards.some((c) => pendingIds.has(c.id)) && isMeld(selectedCards)
      && selectedCards.filter((c) => eatenIds.includes(c.id)).length <= 1 && keepsEatMelds(selected, eatMelds);
    out.can.ungroup = pending.length > 0;
    out.can.suggest = Boolean(findBestMelds(hand, eatenIds, eatMelds)?.melds.length);
    const loose = eatenIds.filter((id) => !pendingIds.has(id));
    out.can.show = !loose.length && pendingIds.size < hand.length;
    const left = hand.filter((c) => !pendingIds.has(c.id));
    out.status = out.can.win ? 'Bài bạn đã thành phỏm hết, có thể Ù!' : 'Lượt cuối: ghép phỏm rồi bấm Hạ (không có phỏm là móm)';
    out.hint = loose.length ? `Còn ${loose.length} lá đã ăn chưa ghép vào phỏm`
      : pending.length ? `Còn lại ${handPoints(left)} điểm lẻ` : `Chưa ghép phỏm nào: ${handPoints(hand)} điểm lẻ`;
    return out;
  }

  out.mode = me.shown ? 'send' : 'discard';
  out.discardLockedIds = hand.filter((c) => discardBlockReason(me, c.id)).map((c) => c.id);
  const one = selectedCards.length === 1 ? selectedCards[0] : null;
  out.can.discard = Boolean(one) && !out.discardLockedIds.includes(one.id);
  if (me.shown && me.exposed.length && hand.length > 1 && one) out.sendTargets = sendTargets(game, you, one);
  if (out.can.win) out.status = 'Bài bạn đã thành phỏm hết, có thể Ù!';
  else if (me.shown) out.status = me.exposed.length ? 'Gửi bài vào phỏm sáng lên (nếu có), rồi đánh lá cuối' : 'Móm: không gửi được, đánh lá cuối';
  else out.status = 'Chọn một lá rồi bấm Đánh';
  if (one && !out.can.discard) out.hint = translateError(discardBlockReason(me, one.id));
  else if (me.shown && one && me.exposed.length && !out.sendTargets.length) out.hint = 'Lá này không gửi được vào phỏm nào';
  return out;
}

// Phỏm của người đã hạ trước mà `you` gửi được lá `card` vào.
export const sendTargets = (game, you, card) => sharedSendTargets(game, you, card);

// Hạ tự động: tới lượt cuối, đã bốc/ăn, không ù được (ù thì để người chơi bấm Ù) -> các phỏm tốt nhất để hạ ngay.
// Trả về null khi không phải lúc hạ.
export function autoShowMelds(ui, hand) {
  if (ui.mode !== 'show' || ui.can.win) return null;
  return suggestMelds(hand, ui.eatenIds, ui.eatMelds);
}

// Gợi ý hạ phỏm: các phỏm tốt nhất từ bài trên tay, lá đã ăn mỗi lá một phỏm (danh sách id).
export const suggestMelds = (hand, eatenIds = [], eatMelds = []) =>
  (findBestMelds(hand, eatenIds, eatMelds)?.melds ?? []).map((m) => m.map((c) => c.id));

// Bảng điểm cuối ván theo thứ hạng.
export function scoreboard(state) {
  const { room, game } = state;
  if (!game?.result) return [];
  const { ranking, totals, winner, loser, viaU } = game.result;
  return ranking.map((seat, i) => {
    const player = game.players[seat];
    const hand = player.hand ?? [];
    // Khi ván dừng vì ù, server cũng tách phỏm từ tay bài của người chưa hạ.
    const unlaid = player.shown ? null : findBestMelds(hand, player.eaten?.map((card) => card.id), player.eatMelds);
    const wonByU = viaU && seat === winner;
    return {
      seat, place: i + 1, name: nameOf(room, seat), points: totals[seat],
      title: seat === winner ? (viaU ? 'Ù' : 'Nhất') : seat === loser ? 'Bét' : viaU ? 'Thua' : '',
      mom: (game.result.mom ?? []).includes(seat),
      leftover: wonByU ? [] : unlaid?.leftover ?? hand,
      exposed: unlaid?.melds ?? player.exposed,
      unscored: wonByU ? hand : [],
    };
  });
}
