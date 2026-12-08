import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, createGame, eatOptions, GameError, viewFor, SEATS } from './game.js';
import { botAction } from './bot.js';
import { createDeck } from './cards.js';

const allCards = (state) => [
  ...state.deck,
  ...state.players.flatMap((p) => [...p.hand, ...p.exposed.flat(), ...p.discards]),
];

// A game where chosen seats hold exactly the wanted cards (ids like '8H'); the rest is dealt from what is left.
const rigged = (wanted, { first = 0 } = {}) => {
  const g = createGame({ seed: 1, first });
  const byId = new Map(createDeck().map((c) => [c.id, c]));
  const taken = new Set(Object.values(wanted).flat());
  const rest = createDeck().filter((c) => !taken.has(c.id));
  g.players.forEach((p, seat) => {
    const want = (wanted[seat] ?? []).map((id) => byId.get(id));
    const size = seat === first ? 10 : 9;
    p.hand = [...want, ...rest.splice(0, size - want.length)];
  });
  g.deck = rest;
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

test('eating needs a real meld, lays it face-up and forces a discard', () => {
  let g = rigged({ 0: ['8H'], 1: ['6H', '7H', '2C'] });
  g = applyAction(g, { type: 'discard', seat: 0, cardId: '8H' });
  assert.deepEqual(eatOptions(g, 1).find((o) => o.includes('6H')), ['6H', '7H']);
  assert.throws(() => applyAction(g, { type: 'eat', seat: 1, cardIds: ['2C', '6H'] }), /meld/);
  g = applyAction(g, { type: 'eat', seat: 1, cardIds: ['6H', '7H'] });
  assert.equal(g.players[0].discards.length, 0, 'the eaten card leaves the discard pile');
  assert.deepEqual(g.players[1].exposed[0].map((c) => c.id).sort(), ['6H', '7H', '8H']);
  assert.equal(g.players[1].hand.length, 7);
  assert.equal(g.turnStage, 'drawn');
  assert.throws(() => applyAction(g, { type: 'draw', seat: 1 }), /already took/);
});

test('only the next player can eat, and only the last discard', () => {
  let g = rigged({ 0: ['8H'], 2: ['6H', '7H'] });
  g = applyAction(g, { type: 'discard', seat: 0, cardId: '8H' });
  assert.deepEqual(eatOptions(g, 2), []);
  assert.throws(() => applyAction(g, { type: 'eat', seat: 2, cardIds: ['6H', '7H'] }), /not your turn/);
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

test('show lays down valid melds only, then send opens once everyone has shown', () => {
  let g = rigged({ 1: ['4D', '5D', '6D', '9S', '9H', '9D'] });
  g.phase = 'show';
  assert.throws(() => applyAction(g, { type: 'show', seat: 1, melds: [['4D', '5D', '9S']] }), /valid meld/);
  assert.throws(() => applyAction(g, { type: 'show', seat: 1, melds: [['4D', '5D', '6D'], ['4D', '9S', '9H']] }), GameError);
  for (let seat = 0; seat < SEATS; seat += 1) {
    g = applyAction(g, { type: 'show', seat, melds: seat === 1 ? [['4D', '5D', '6D']] : [] });
  }
  assert.equal(g.phase, 'send');
  assert.equal(g.players[1].exposed.length, 1);
  assert.equal(g.players[1].hand.length, 6);
});

test('sending is only allowed onto valid melds and only by players with a meld', () => {
  let g = rigged({ 1: ['7D', '2S'] });
  g.phase = 'send';
  g.players.forEach((p) => { p.shown = true; });
  const byId = new Map(createDeck().map((c) => [c.id, c]));
  g.players[0].exposed = [['4D', '5D', '6D'].map((id) => byId.get(id))];
  assert.throws(() => applyAction(g, { type: 'send', seat: 1, cardId: '7D', targetSeat: 0, meldIndex: 0 }), /own/);
  g.players[1].exposed = [['9S', '9H', '9C'].map((id) => byId.get(id))];
  assert.throws(() => applyAction(g, { type: 'send', seat: 1, cardId: '2S', targetSeat: 0, meldIndex: 0 }), /fit/);
  g = applyAction(g, { type: 'send', seat: 1, cardId: '7D', targetSeat: 0, meldIndex: 0 });
  assert.equal(g.players[0].exposed[0].length, 4);
  assert.equal(g.players[1].hand.length, 8);
});

test('scoring: lowest total is first, highest is last (bét)', () => {
  let g = rigged({ 0: ['1S', '1H'], 1: ['13S', '13H'], 2: ['2S', '2H'], 3: ['12S', '12H'] });
  g.phase = 'send';
  g.players.forEach((p) => { p.shown = true; p.sendDone = true; p.hand = p.hand.slice(0, 2); });
  g.players[3].sendDone = false;
  g = applyAction(g, { type: 'endSend', seat: 3 });
  assert.equal(g.phase, 'finished');
  assert.deepEqual(g.result.totals, [2, 26, 4, 24]);
  assert.deepEqual(g.result.ranking, [0, 2, 3, 1]);
  assert.equal(g.result.loser, 1);
});

test('bots can play whole games and every rule invariant holds', () => {
  for (let seed = 1; seed <= 60; seed += 1) {
    let g = createGame({ seed, first: seed % SEATS });
    for (let step = 0; step < 400 && g.phase !== 'finished'; step += 1) {
      let acted = false;
      for (let seat = 0; seat < SEATS && !acted; seat += 1) {
        const action = botAction(g, seat);
        if (!action) continue;
        g = applyAction(g, action); acted = true;
        const cards = allCards(g);
        assert.equal(cards.length, 52, `seed ${seed}: card count`);
        assert.equal(new Set(cards.map((c) => c.id)).size, 52, `seed ${seed}: duplicates`);
      }
      assert.ok(acted, `seed ${seed}: nobody could act in phase ${g.phase}`);
    }
    assert.equal(g.phase, 'finished', `seed ${seed} did not finish`);
    const { totals, ranking, winner, loser } = g.result;
    assert.equal(ranking.length, SEATS);
    assert.equal(winner, ranking[0]);
    assert.equal(loser, ranking[SEATS - 1]);
    if (!g.result.viaU) {
      for (let i = 1; i < SEATS; i += 1) assert.ok(totals[ranking[i - 1]] <= totals[ranking[i]], `seed ${seed}: ranking order`);
    }
  }
});
