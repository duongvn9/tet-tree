// Phỏm (tá lả) 4-player rules as pure functions. The server owns the state and calls applyAction();
// clients only ever receive viewFor(state, seat), which hides other hands and the deck.
//
// One turn: take a card (draw from the deck, or "ăn" the card just discarded), then discard one.
// Everyone ends with ROW_SIZE discards in front of them. The turn that will put your 4th card in that row is your last:
// before discarding you "hạ" (lay down your melds from the hand) and may "gửi" (add leftovers to melds of players who laid
// down before you). Eaten cards stay face-up in front of you, are locked in the hand and must each end up in a meld of
// their own. When a card is eaten, the discards shift one place ("chuyển bài") so the eater, not the victim, is a card
// short in the row and plays one turn more; the deck of 15 is then always exactly enough.
import { createDeck, handPoints, mulberry32, shuffle } from './cards.js';
import { canExtend, canWin, findBestMelds, findEatMelds, isMeld } from './melds.js';

export const SEATS = 4;
export const HAND_SIZE = 9;
export const ROW_SIZE = 4;
export const DISCARDS_PER_PLAYER = ROW_SIZE;

export class GameError extends Error {}
const fail = (message) => { throw new GameError(message); };

export function createGame({ seed = Date.now(), first = 0 } = {}) {
  const deck = shuffle(createDeck(), mulberry32(seed));
  const players = Array.from({ length: SEATS }, (_, seat) => ({
    seat, hand: deck.splice(0, seat === first ? HAND_SIZE + 1 : HAND_SIZE),
    eaten: [], exposed: [], discards: [], discardCount: 0, shown: false,
  }));
  return {
    phase: 'play', first, turn: first, turnStage: 'drawn', // the first player already holds 10 cards and must discard
    lastDiscard: null, // { seat, cardId } of the card that may be eaten right now
    deck, players, result: null,
  };
}

const clone = (state) => structuredClone(state);
const next = (seat) => (seat + 1) % SEATS;
const prev = (seat) => (seat + SEATS - 1) % SEATS;
const take = (hand, ids) => {
  if (new Set(ids).size !== ids.length) fail('duplicate card');
  return ids.map((id) => hand.find((c) => c.id === id) ?? fail(`card ${id} is not in your hand`));
};
const remove = (hand, ids) => hand.filter((c) => !ids.includes(c.id));
const lockedIds = (player) => player.eaten.map((c) => c.id);

// Is this the player's last turn, the one where they lay down before discarding?
export const mustShow = (state, seat) => {
  const p = state.players[seat];
  return state.phase === 'play' && !p.shown && p.discards.length >= ROW_SIZE - 1;
};

// The card that may be eaten now, if any.
export const eatableCard = (state) => {
  const last = state.lastDiscard;
  if (!last) return null;
  const card = state.players[last.seat].discards.at(-1);
  return card?.id === last.cardId ? card : null;
};

// "Chuyển bài": the eaten card left the victim's row. Walking back from the victim, each player hands their latest
// discard to the one after them, until the eater has given one (or a row is still empty early in the game).
function shiftRows(state, victim, eater) {
  let receiver = victim;
  for (let i = 0; i < SEATS; i += 1) {
    const giver = prev(receiver);
    const card = state.players[giver].discards.pop();
    if (!card) return;
    state.players[receiver].discards.push(card);
    if (giver === eater) return;
    receiver = giver;
  }
}

// Every player still to play has fewer than ROW_SIZE cards in the row. Their order is fixed by seat.
const nextToPlay = (state, seat) => {
  for (let s = next(seat), i = 0; i < SEATS; s = next(s), i += 1) {
    if (state.players[s].discards.length < ROW_SIZE) return s;
  }
  return null;
};

// Melds a player ends the game with: those laid down, or for an unfinished hand (after someone's ù) the best arrangement.
const finalMelds = (p) => {
  if (p.shown) return { melds: p.exposed, leftover: p.hand };
  return findBestMelds(p.hand, lockedIds(p)) ?? { melds: [], leftover: p.hand };
};

function finish(state, winnerBySeat = null) {
  const viaU = winnerBySeat !== null;
  const ends = state.players.map(finalMelds);
  const totals = ends.map((e) => handPoints(e.leftover));
  // "Móm": no meld at all. A móm hand is always below any hand with a meld.
  const mom = state.players.map((p) => p.seat).filter((seat) => seat !== winnerBySeat && !ends[seat].melds.length);
  const distance = (seat) => (seat - state.first + SEATS) % SEATS;
  const order = state.players.map((p) => p.seat).sort((a, b) =>
    (winnerBySeat === a ? -1 : winnerBySeat === b ? 1 : 0)
    || Number(mom.includes(a)) - Number(mom.includes(b))
    || totals[a] - totals[b]
    || ends[a].leftover.length - ends[b].leftover.length
    || distance(a) - distance(b));
  state.result = { totals, ranking: order, winner: order[0], loser: order[SEATS - 1], viaU, mom };
  state.phase = 'finished';
  state.lastDiscard = null;
}

const myTurn = (state, seat, stage) => {
  if (state.phase !== 'play' || seat !== state.turn) fail('not your turn');
  if (stage === 'start' && state.turnStage !== 'start') fail('you already took a card this turn');
  if (stage === 'drawn' && state.turnStage !== 'drawn') fail('draw or eat before discarding');
};

const handlers = {
  draw(state, { seat }) {
    myTurn(state, seat, 'start');
    if (!state.deck.length) fail('the deck is empty');
    state.players[seat].hand.push(state.deck.shift());
    state.turnStage = 'drawn';
    state.lastDiscard = null;
  },

  // "Ăn": take the card just discarded, when it makes a meld with 2 or more hand cards. It stays face-up in front of
  // you and locked in your hand; no meld may hold two eaten cards. Afterwards you must discard.
  eat(state, { seat, cardIds }) {
    myTurn(state, seat, 'start');
    const player = state.players[seat];
    if (player.shown) fail('you already laid down your melds');
    const card = eatableCard(state) ?? fail('there is nothing to eat');
    const fromHand = take(player.hand, cardIds ?? []);
    if (fromHand.length < 2 || !isMeld([card, ...fromHand])) fail('those cards do not make a meld with the discarded card');
    if (!findBestMelds([...player.hand, card], [...lockedIds(player), card.id])) fail('an eaten card cannot share a meld with another eaten card');
    const victim = state.lastDiscard.seat;
    state.players[victim].discards.pop();
    shiftRows(state, victim, seat);
    player.hand.push(card);
    player.eaten.push(card);
    state.turnStage = 'drawn';
    state.lastDiscard = null;
  },

  // "Hạ": on your last turn, after taking a card, lay down the melds from your hand (none at all is "móm").
  show(state, { seat, melds }) {
    myTurn(state, seat, 'drawn');
    const player = state.players[seat];
    if (player.shown) fail('you already laid down your melds');
    if (!mustShow(state, seat)) fail('it is not time to lay down melds');
    const used = new Set();
    const laid = (melds ?? []).map((ids) => {
      const cards = take(player.hand, ids);
      if (!isMeld(cards)) fail('that is not a valid meld');
      ids.forEach((id) => { if (used.has(id)) fail('a card is used twice'); used.add(id); });
      if (cards.filter((c) => player.eaten.some((e) => e.id === c.id)).length > 1) fail('an eaten card cannot share a meld with another eaten card');
      return cards;
    });
    if (player.eaten.some((c) => !used.has(c.id))) fail('every eaten card must be laid down in a meld');
    if (used.size === player.hand.length) fail('all your cards are melds: declare ù instead');
    player.exposed.push(...laid);
    player.hand = remove(player.hand, [...used]);
    player.shown = true;
  },

  // "Gửi": after laying down (and not móm), add a leftover card to a meld of a player who laid down before you.
  send(state, { seat, cardId, targetSeat, meldIndex }) {
    myTurn(state, seat, 'drawn');
    const player = state.players[seat];
    if (!player.shown) fail('lay down your melds before sending');
    if (!player.exposed.length) fail('you need a meld of your own to send cards');
    if (player.hand.length < 2) fail('keep one card to discard');
    const target = state.players[targetSeat];
    if (!target || targetSeat === seat || !target.shown) fail('no such meld');
    const meld = target.exposed[meldIndex] ?? fail('no such meld');
    const [card] = take(player.hand, [cardId]);
    if (!canExtend(meld, card)) fail('that card does not fit the meld');
    meld.push(card);
    player.hand = remove(player.hand, [cardId]);
  },

  discard(state, { seat, cardId }) {
    myTurn(state, seat, 'drawn');
    const player = state.players[seat];
    if (mustShow(state, seat)) fail('lay down your melds before your last discard');
    const [card] = take(player.hand, [cardId]);
    if (player.eaten.some((c) => c.id === cardId) && !player.shown) fail('an eaten card cannot be discarded');
    const rest = remove(player.hand, [cardId]);
    if (!player.shown && !findBestMelds(rest, lockedIds(player))) fail('that card is needed for a meld with an eaten card');
    player.hand = rest;
    player.discards.push(card);
    player.discardCount += 1;
    state.lastDiscard = { seat, cardId };
    const following = nextToPlay(state, seat);
    if (following === null) { finish(state); return; }
    state.turn = following;
    state.turnStage = 'start';
  },

  // "Ù": the whole hand fits into melds right after drawing or eating. The game ends at once.
  declareWin(state, { seat }) {
    myTurn(state, seat, 'drawn');
    const player = state.players[seat];
    if (player.shown) fail('you cannot win now');
    if (!canWin(player.hand, lockedIds(player))) fail('your hand is not all melds');
    player.exposed.push(...findBestMelds(player.hand, lockedIds(player)).melds);
    player.hand = [];
    player.shown = true;
    finish(state, seat);
  },
};

export function applyAction(state, action) {
  const handler = handlers[action.type] ?? fail(`unknown action ${action.type}`);
  if (!Number.isInteger(action.seat) || action.seat < 0 || action.seat >= SEATS) fail('bad seat');
  const out = clone(state);
  handler(out, action);
  return out;
}

// What one player may see: own hand, everyone's eaten cards, melds laid down and discards, only counts for the rest.
export function viewFor(state, seat) {
  const eatable = eatableCard(state);
  return {
    phase: state.phase, turn: state.turn, turnStage: state.turnStage, first: state.first,
    deckCount: state.deck.length, result: state.result, you: seat,
    lastDiscard: eatable ? { ...state.lastDiscard } : null,
    mustShow: mustShow(state, state.turn) && state.turnStage === 'drawn',
    players: state.players.map((p) => ({
      seat: p.seat, eaten: p.eaten, exposed: p.exposed, discards: p.discards, discardCount: p.discardCount,
      shown: p.shown, handCount: p.hand.length,
      hand: p.seat === seat || state.phase === 'finished' ? p.hand : undefined,
    })),
  };
}

// Ways the player whose turn it is can eat the card just discarded (lists of hand card ids).
export const eatOptions = (state, seat) => {
  if (state.phase !== 'play' || seat !== state.turn || state.turnStage !== 'start') return [];
  const player = state.players[seat];
  const card = eatableCard(state);
  if (!card || player.shown || !player.hand) return [];
  const locked = [...lockedIds(player), card.id];
  if (!findBestMelds([...player.hand, card], locked)) return [];
  return findEatMelds(player.hand, card);
};

// Melds of players who already laid down that `card` could be sent to by `seat` (for gửi).
export const sendTargets = (state, seat, card) => {
  const out = [];
  state.players.forEach((p) => {
    if (p.seat === seat || !p.shown) return;
    p.exposed.forEach((meld, meldIndex) => { if (canExtend(meld, card)) out.push({ targetSeat: p.seat, meldIndex }); });
  });
  return out;
};
