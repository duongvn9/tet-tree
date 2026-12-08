// Phỏm (tá lả) 4-player rules as pure functions. The server owns the state and calls applyAction();
// clients only ever receive viewFor(state, seat), which hides other hands and the deck.
import { createDeck, handPoints, mulberry32, shuffle } from './cards.js';
import { canExtend, canWin, findBestMelds, findEatMelds, isMeld } from './melds.js';

export const SEATS = 4;
export const HAND_SIZE = 9;
export const DISCARDS_PER_PLAYER = 4;

export class GameError extends Error {}
const fail = (message) => { throw new GameError(message); };

export function createGame({ seed = Date.now(), first = 0 } = {}) {
  const deck = shuffle(createDeck(), mulberry32(seed));
  const players = Array.from({ length: SEATS }, (_, seat) => ({
    seat, hand: deck.splice(0, seat === first ? HAND_SIZE + 1 : HAND_SIZE),
    exposed: [], discards: [], discardCount: 0, shown: false, sendDone: false,
  }));
  return {
    phase: 'play', first, turn: first, turnStage: 'drawn', // the first player already holds 10 cards and must discard
    deck, players, result: null,
  };
}

const clone = (state) => structuredClone(state);
const take = (hand, ids) => {
  const cards = ids.map((id) => hand.find((c) => c.id === id) ?? fail(`card ${id} is not in your hand`));
  if (new Set(ids).size !== ids.length) fail('duplicate card');
  return cards;
};
const remove = (hand, ids) => hand.filter((c) => !ids.includes(c.id));
const eatableCard = (state) => {
  const prev = state.players[(state.turn + SEATS - 1) % SEATS];
  return prev.discards.at(-1) ?? null;
};

function finish(state, winnerBySeat = null) {
  const viaU = winnerBySeat !== null;
  // After an ù the others are scored as if they had laid down their best melds.
  const totals = state.players.map((p) => handPoints(viaU ? findBestMelds(p.hand).leftover : p.hand));
  const distance = (seat) => (seat - state.first + SEATS) % SEATS;
  const order = state.players.map((p) => p.seat).sort((a, b) =>
    (winnerBySeat === a ? -1 : winnerBySeat === b ? 1 : 0)
    || totals[a] - totals[b]
    || state.players[a].hand.length - state.players[b].hand.length
    || distance(a) - distance(b));
  state.result = { totals, ranking: order, winner: order[0], loser: order[SEATS - 1], viaU };
  state.phase = 'finished';
}

const handlers = {
  draw(state, { seat }) {
    if (state.phase !== 'play' || seat !== state.turn) fail('not your turn');
    if (state.turnStage !== 'start') fail('you already took a card this turn');
    if (!state.deck.length) fail('the deck is empty');
    state.players[seat].hand.push(state.deck.shift());
    state.turnStage = 'drawn';
  },

  // "Ăn": take the previous player's last discard, but only together with hand cards that make a meld.
  // The meld is laid face-up at once and its cards are locked. Afterwards you must discard.
  eat(state, { seat, cardIds }) {
    if (state.phase !== 'play' || seat !== state.turn) fail('not your turn');
    if (state.turnStage !== 'start') fail('you already took a card this turn');
    const prev = state.players[(seat + SEATS - 1) % SEATS];
    const card = prev.discards.at(-1) ?? fail('there is nothing to eat');
    const player = state.players[seat];
    const fromHand = take(player.hand, cardIds);
    const meld = [card, ...fromHand];
    if (!isMeld(meld)) fail('those cards do not make a meld with the discarded card');
    prev.discards.pop();
    player.hand = remove(player.hand, cardIds);
    player.exposed.push(meld);
    state.turnStage = 'drawn';
  },

  discard(state, { seat, cardId }) {
    if (state.phase !== 'play' || seat !== state.turn) fail('not your turn');
    if (state.turnStage !== 'drawn') fail('draw or eat before discarding');
    const player = state.players[seat];
    const [card] = take(player.hand, [cardId]);
    player.hand = remove(player.hand, [cardId]);
    player.discards.push(card);
    player.discardCount += 1;
    if (state.players.every((p) => p.discardCount >= DISCARDS_PER_PLAYER)) { state.phase = 'show'; return; }
    state.turn = (seat + 1) % SEATS;
    state.turnStage = 'start';
  },

  // "Ù": the whole hand fits into melds right after drawing or eating. The game ends at once.
  declareWin(state, { seat }) {
    if (state.phase !== 'play' || seat !== state.turn || state.turnStage !== 'drawn') fail('you cannot win now');
    const player = state.players[seat];
    if (!canWin(player.hand)) fail('your hand is not all melds');
    player.exposed.push(...findBestMelds(player.hand).melds);
    player.hand = [];
    player.shown = true;
    finish(state, seat);
  },

  // After the last discard everyone lays down melds from the hand (possibly none).
  show(state, { seat, melds }) {
    if (state.phase !== 'show') fail('it is not time to lay down melds');
    const player = state.players[seat];
    if (player.shown) fail('you already laid down your melds');
    const used = new Set();
    const laid = (melds ?? []).map((ids) => {
      const cards = take(player.hand, ids);
      if (!isMeld(cards)) fail('that is not a valid meld');
      ids.forEach((id) => { if (used.has(id)) fail('a card is used twice'); used.add(id); });
      return cards;
    });
    player.exposed.push(...laid);
    player.hand = remove(player.hand, [...used]);
    player.shown = true;
    if (state.players.every((p) => p.shown)) state.phase = 'send';
  },

  // "Gửi": add a leftover card to a laid-down meld (own or someone else's) if it still forms a valid meld.
  send(state, { seat, cardId, targetSeat, meldIndex }) {
    if (state.phase !== 'send') fail('it is not time to send cards');
    const player = state.players[seat];
    if (player.sendDone) fail('you are done sending');
    if (!player.exposed.length) fail('you need a meld of your own to send cards');
    const [card] = take(player.hand, [cardId]);
    const meld = state.players[targetSeat]?.exposed[meldIndex] ?? fail('no such meld');
    if (!canExtend(meld, card)) fail('that card does not fit the meld');
    meld.push(card);
    player.hand = remove(player.hand, [cardId]);
  },

  endSend(state, { seat }) {
    if (state.phase !== 'send') fail('it is not time to send cards');
    state.players[seat].sendDone = true;
    if (state.players.every((p) => p.sendDone)) finish(state);
  },
};

export function applyAction(state, action) {
  const handler = handlers[action.type] ?? fail(`unknown action ${action.type}`);
  if (!Number.isInteger(action.seat) || action.seat < 0 || action.seat >= SEATS) fail('bad seat');
  const next = clone(state);
  handler(next, action);
  return next;
}

// What one player may see: own hand, everyone's face-up melds and discards, only counts for the rest.
export function viewFor(state, seat) {
  return {
    phase: state.phase, turn: state.turn, turnStage: state.turnStage, first: state.first,
    deckCount: state.deck.length, result: state.result, you: seat,
    players: state.players.map((p) => ({
      seat: p.seat, exposed: p.exposed, discards: p.discards, discardCount: p.discardCount,
      shown: p.shown, sendDone: p.sendDone, handCount: p.hand.length,
      hand: p.seat === seat || state.phase === 'finished' ? p.hand : undefined,
    })),
  };
}

export const eatOptions = (state, seat) => {
  if (state.phase !== 'play' || seat !== state.turn || state.turnStage !== 'start') return [];
  const card = eatableCard(state);
  return card ? findEatMelds(state.players[seat].hand, card) : [];
};
