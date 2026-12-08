import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, createGame, eatOptions, GameError, mustShow, viewFor, ROW_SIZE, SEATS } from './game.js';
import { botAction } from './bot.js';
import { createDeck } from './cards.js';

const byId = new Map(createDeck().map((c) => [c.id, c]));
const cards = (ids) => ids.map((id) => ({ ...byId.get(id) }));
const ids = (list) => list.map((c) => c.id);
const allCards = (state) => [
  ...state.deck,
  ...state.players.flatMap((p) => [...p.hand, ...p.exposed.flat(), ...p.discards]),
];

// A game where chosen seats hold exactly the wanted cards (ids like '8H'); the rest is dealt from what is left.
const rigged = (wanted, { first = 0 } = {}) => {
  const g = createGame({ seed: 1, first });
  const taken = new Set(Object.values(wanted).flat());
  const rest = createDeck().filter((c) => !taken.has(c.id));
  g.players.forEach((p, seat) => {
    const want = cards(wanted[seat] ?? []);
    const size = seat === first ? 10 : 9;
    p.hand = [...want, ...rest.splice(0, size - want.length)];
  });
  g.deck = rest;
  return g;
};

// Give every seat `counts[seat]` discards taken from the deck (only the row length matters for these tests).
const withRows = (g, counts) => {
  g.players.forEach((p, seat) => { p.discards = g.deck.splice(0, counts[seat]); p.discardCount = counts[seat]; });
  return g;
};

test('deal: 9 cards each, 10 for the first player, 52 cards in total', () => {
  const g = createGame({ seed: 1, first: 2 });
  assert.deepEqual(g.players.map((p) => p.hand.length), [9, 9, 10, 9]);
  assert.equal(g.deck.length, 52 - 37);
  assert.equal(g.turn, 2);
  assert.equal(g.turnStage, 'drawn');
});

test('same seed deals the same game', () => {
  assert.deepEqual(createGame({ seed: 7 }), createGame({ seed: 7 }));
});

test('turn order is enforced and input state is never mutated', () => {
  const g = createGame({ seed: 3 });
  assert.throws(() => applyAction(g, { type: 'draw', seat: 1 }), GameError);
  assert.throws(() => applyAction(g, { type: 'draw', seat: 0 }), /already took/);
  const next = applyAction(g, { type: 'discard', seat: 0, cardId: g.players[0].hand[0].id });
  assert.equal(next.turn, 1);
  assert.equal(next.turnStage, 'start');
  assert.equal(g.players[0].hand.length, 10);
  assert.throws(() => applyAction(next, { type: 'discard', seat: 1, cardId: next.players[1].hand[0].id }), /draw or eat/);
});

test('you cannot discard a card you do not hold', () => {
  const g = createGame({ seed: 3 });
  assert.throws(() => applyAction(g, { type: 'discard', seat: 0, cardId: g.players[1].hand[0].id }), /not in your hand/);
});

test('eating: needs a real meld, the card stays face-up and locked in the hand, the meld stays hidden', () => {
  let g = rigged({ 0: ['8H'], 1: ['6H', '7H', '2C'] });
  g = applyAction(g, { type: 'discard', seat: 0, cardId: '8H' });
  assert.deepEqual(eatOptions(g, 1).find((o) => o.includes('6H')), ['6H', '7H']);
  assert.throws(() => applyAction(g, { type: 'eat', seat: 1, cardIds: ['2C', '6H'] }), /meld/);
  assert.throws(() => applyAction(g, { type: 'eat', seat: 1, cardIds: ['6H'] }), /meld/);
  g = applyAction(g, { type: 'eat', seat: 1, cardIds: ['6H', '7H'] });
  assert.equal(g.players[0].discards.length, 0, 'the eaten card leaves the row');
  assert.deepEqual(ids(g.players[1].eaten), ['8H']);
  assert.equal(g.players[1].exposed.length, 0, 'nothing is laid down yet');
  assert.equal(g.players[1].hand.length, 10);
  assert.equal(g.turnStage, 'drawn');
  assert.throws(() => applyAction(g, { type: 'draw', seat: 1 }), /already took/);
  assert.throws(() => applyAction(g, { type: 'discard', seat: 1, cardId: '8H' }), /eaten card cannot be discarded/);
  assert.throws(() => applyAction(g, { type: 'discard', seat: 1, cardId: '7H' }), /needed for a meld/);
  g = applyAction(g, { type: 'discard', seat: 1, cardId: '2C' });
  const seen = viewFor(g, 3).players[1];
  assert.deepEqual(ids(seen.eaten), ['8H'], 'everyone sees the eaten card');
  assert.equal(seen.hand, undefined);
});

test('only the player whose turn it is can eat, and only the card just discarded', () => {
  let g = rigged({ 0: ['8H', '2S'], 1: ['3S'], 2: ['6H', '7H'] });
  g = applyAction(g, { type: 'discard', seat: 0, cardId: '8H' });
  assert.deepEqual(eatOptions(g, 2), []);
  assert.throws(() => applyAction(g, { type: 'eat', seat: 2, cardIds: ['6H', '7H'] }), /not your turn/);
  g = applyAction(g, { type: 'draw', seat: 1 });
  g = applyAction(g, { type: 'discard', seat: 1, cardId: '3S' });
  assert.equal(eatOptions(g, 2).length, 0, '8H is no longer the last discard');
});

test('no meld may hold two eaten cards', () => {
  let g = rigged({ 0: ['9H'], 1: ['6H', '7H', '10H', '2C'] });
  g.players[1].hand.push(...cards(['8H']));
  g.players[1].eaten = cards(['8H']);
  g = applyAction(g, { type: 'discard', seat: 0, cardId: '9H' });
  // 8H(eaten) 9H 10H would put both eaten cards together, and 6H 7H 8H leaves 9H with only 10H.
  assert.deepEqual(eatOptions(g, 1), []);
  assert.throws(() => applyAction(g, { type: 'eat', seat: 1, cardIds: ['8H', '10H'] }), /eaten card/);
});

test('chuyển bài: after an eat the rows shift so the eater is the one a card short', () => {
  let g = createGame({ seed: 11 });
  const top = (seat) => g.players[seat].hand.at(-1).id;
  g = applyAction(g, { type: 'discard', seat: 0, cardId: top(0) });
  for (const seat of [1, 2, 3]) {
    g = applyAction(g, { type: 'draw', seat });
    g = applyAction(g, { type: 'discard', seat, cardId: top(seat) });
  }
  g = applyAction(g, { type: 'draw', seat: 0 });
  // Make seat 1 able to eat whatever seat 0 throws next: give it two cards of the same rank.
  const thrown = g.players[0].hand[0];
  const same = createDeck().filter((c) => c.rank === thrown.rank && c.id !== thrown.id).slice(0, 2);
  for (const c of same) for (const p of [...g.players, { hand: g.deck }]) {
    const i = p.hand.findIndex((x) => x.id === c.id); if (i >= 0) p.hand.splice(i, 1);
  }
  g.players[1].hand.push(...same.slice(0, 1)); g.deck.push(g.players[1].hand.shift()); g.players[1].hand.push(same[1]);
  g.deck.push(g.players[1].hand.shift());
  const before = g.players.map((p) => ids(p.discards));
  g = applyAction(g, { type: 'discard', seat: 0, cardId: thrown.id });
  g = applyAction(g, { type: 'eat', seat: 1, cardIds: ids(same) });
  const rows = g.players.map((p) => ids(p.discards));
  assert.deepEqual(rows[0], [before[0][0], before[3][0]]);
  assert.deepEqual(rows[3], before[2]);
  assert.deepEqual(rows[2], before[1]);
  assert.deepEqual(rows[1], [], 'the eater gave up a card');
  assert.equal(rows.flat().length, 4);
});

// Seat 0 has laid down 9H 9C 9D and played out its row; seats 2 and 3 still have to play. Seat 1 is on its last turn.
const lastTurn = () => {
  const g = rigged({ 0: ['9H', '9C', '9D', '13S'], 1: ['4D', '5D', '6D', '9S', '13C', '12C'] });
  withRows(g, [ROW_SIZE, ROW_SIZE - 1, ROW_SIZE - 1, ROW_SIZE - 1]);
  g.players[0].exposed = [cards(['9H', '9C', '9D'])];
  g.players[0].hand = cards(['13S']);
  g.players[0].shown = true;
  g.turn = 1; g.turnStage = 'start';
  return g;
};

test('hạ on the last turn: lay down before discarding, eaten cards must be laid, not all cards', () => {
  let g = lastTurn();
  assert.equal(mustShow(g, 1), true);
  g = applyAction(g, { type: 'draw', seat: 1 });
  assert.throws(() => applyAction(g, { type: 'discard', seat: 1, cardId: '13C' }), /lay down/);
  assert.throws(() => applyAction(g, { type: 'show', seat: 1, melds: [['4D', '5D', '9S']] }), /valid meld/);
  assert.throws(() => applyAction(g, { type: 'show', seat: 1, melds: [['4D', '5D', '6D'], ['4D', '9S', '13C']] }), GameError);
  assert.throws(() => applyAction(g, { type: 'show', seat: 2, melds: [] }), /not your turn/);
  const eatenCase = structuredClone(g);
  eatenCase.players[1].eaten = cards(['6D']);
  assert.throws(() => applyAction(eatenCase, { type: 'show', seat: 1, melds: [] }), /eaten card must be laid/);
  g = applyAction(g, { type: 'show', seat: 1, melds: [['4D', '5D', '6D']] });
  assert.equal(g.players[1].shown, true);
  assert.equal(g.players[1].exposed.length, 1);
  assert.throws(() => applyAction(g, { type: 'show', seat: 1, melds: [] }), /already laid down/);
});

test('gửi: only after laying down, only onto melds of players who laid down earlier, and keep a card to discard', () => {
  let g = lastTurn();
  g.players[2].exposed = [cards(['2S', '3S', '4S'])]; // laid out on the table but seat 2 has not "shown": not allowed
  g = applyAction(g, { type: 'draw', seat: 1 });
  assert.throws(() => applyAction(g, { type: 'send', seat: 1, cardId: '9S', targetSeat: 0, meldIndex: 0 }), /lay down your melds before sending/);
  g = applyAction(g, { type: 'show', seat: 1, melds: [['4D', '5D', '6D']] });
  assert.throws(() => applyAction(g, { type: 'send', seat: 1, cardId: '13C', targetSeat: 0, meldIndex: 0 }), /fit/);
  assert.throws(() => applyAction(g, { type: 'send', seat: 1, cardId: '9S', targetSeat: 2, meldIndex: 0 }), /no such meld/);
  assert.throws(() => applyAction(g, { type: 'send', seat: 1, cardId: '9S', targetSeat: 1, meldIndex: 0 }), /no such meld/);
  g = applyAction(g, { type: 'send', seat: 1, cardId: '9S', targetSeat: 0, meldIndex: 0 });
  assert.equal(g.players[0].exposed[0].length, 4);
  const keep = structuredClone(g);
  keep.players[1].hand = keep.players[1].hand.slice(0, 1);
  assert.throws(() => applyAction(keep, { type: 'send', seat: 1, cardId: keep.players[1].hand[0].id, targetSeat: 0, meldIndex: 0 }), /keep one card/);
  g = applyAction(g, { type: 'discard', seat: 1, cardId: '13C' });
  assert.equal(g.turn, 2);
});

test('a móm player (no meld) is always last, even with the fewest points', () => {
  let g = rigged({ 0: ['13S'], 1: ['12H'], 2: ['11C'], 3: ['1S', '2D'] });
  withRows(g, [ROW_SIZE, ROW_SIZE, ROW_SIZE, ROW_SIZE - 1]);
  [['13S', ['5H', '5C', '5D']], ['12H', ['6H', '6C', '6D']], ['11C', ['7H', '7C', '7D']]].forEach(([left, meld], seat) => {
    const p = g.players[seat]; p.hand = cards([left]); p.exposed = [cards(meld)]; p.shown = true;
  });
  g.players[3].hand = cards(['1S', '2D']);
  g.turn = 3; g.turnStage = 'drawn';
  g = applyAction(g, { type: 'show', seat: 3, melds: [] });
  g = applyAction(g, { type: 'discard', seat: 3, cardId: '2D' });
  assert.equal(g.phase, 'finished');
  assert.deepEqual(g.result.totals, [13, 12, 11, 1]);
  assert.deepEqual(g.result.mom, [3]);
  assert.deepEqual(g.result.ranking, [2, 1, 0, 3]);
  assert.equal(g.result.loser, 3);
});

test('ù: a hand that is all melds ends the game with that player first', () => {
  const win = ['5S', '5C', '5D', '2H', '3H', '4H', '5H', '8C', '9C', '10C'];
  assert.throws(() => applyAction(rigged({ 0: [...win.slice(0, 9), '13H'] }), { type: 'declareWin', seat: 0 }), /not all melds/);
  const g = applyAction(rigged({ 0: win }), { type: 'declareWin', seat: 0 });
  assert.equal(g.phase, 'finished');
  assert.equal(g.result.winner, 0);
  assert.equal(g.result.viaU, true);
  assert.equal(g.result.totals[0], 0);
  assert.equal(g.players[0].hand.length, 0);
  assert.equal(g.players[0].exposed.flat().length, 10);
});

test('viewFor never leaks other hands or the deck', () => {
  const g = createGame({ seed: 9 });
  const v = viewFor(g, 1);
  assert.equal(v.players[1].hand.length, 9);
  for (const p of v.players.filter((x) => x.seat !== 1)) assert.equal(p.hand, undefined);
  assert.equal(v.deck, undefined);
  assert.equal(v.deckCount, g.deck.length);
  const text = JSON.stringify(v);
  for (const card of [...g.deck, ...g.players[0].hand]) assert.ok(!text.includes(`"${card.id}"`), `${card.id} leaked`);
});

test('bots play whole games: cards are conserved, the deck is always enough, every row ends at 4', () => {
  let eats = 0;
  for (let seed = 1; seed <= 80; seed += 1) {
    let g = createGame({ seed, first: seed % SEATS });
    for (let step = 0; step < 400 && g.phase !== 'finished'; step += 1) {
      const action = botAction(g, g.turn);
      assert.ok(action, `seed ${seed}: the player to move has no action`);
      if (action.type === 'eat') eats += 1;
      g = applyAction(g, action);
      const all = allCards(g);
      assert.equal(all.length, 52, `seed ${seed}: card count`);
      assert.equal(new Set(ids(all)).size, 52, `seed ${seed}: duplicates`);
      g.players.forEach((p) => p.eaten.forEach((c) => assert.ok(
        [...p.hand, ...p.exposed.flat()].some((x) => x.id === c.id), `seed ${seed}: eaten card left its owner`)));
    }
    assert.equal(g.phase, 'finished', `seed ${seed} did not finish`);
    const { totals, ranking, winner, loser, mom } = g.result;
    assert.deepEqual([...ranking].sort(), [0, 1, 2, 3]);
    assert.equal(winner, ranking[0]);
    assert.equal(loser, ranking[SEATS - 1]);
    if (!g.result.viaU) {
      g.players.forEach((p) => { assert.equal(p.discards.length, ROW_SIZE, `seed ${seed}: row`); assert.ok(p.shown); });
      for (let i = 1; i < SEATS; i += 1) {
        const [a, b] = [ranking[i - 1], ranking[i]];
        if (mom.includes(a) === mom.includes(b)) assert.ok(totals[a] <= totals[b], `seed ${seed}: ranking order`);
        else assert.ok(!mom.includes(a), `seed ${seed}: móm ranked above a meld`);
      }
    }
  }
  assert.ok(eats > 0, 'the bots ate at least once, so the row shifting was exercised');
});
