import test from 'node:test';
import assert from 'node:assert/strict';
import { createDeck } from '../cards.js';
import { applyPokerAction, createPokerHand, legalPokerActions, pokerViewFor } from './game.js';
import { bestHand, compareHands } from './rank.js';

const fullDeck = createDeck();
const card = (id) => fullDeck.find((entry) => entry.id === id);
const cards = (ids) => ids.split(' ').map(card);
const deckWithDraws = (ids) => {
  const draws = cards(ids);
  return [...fullDeck.filter((entry) => !draws.includes(entry)), ...draws.reverse()];
};
const hand = (stacks, deck) => createPokerHand({ seats: stacks.map((stack, seat) => ({ seat, stack })), deck });
const act = (game, type, amount) => applyPokerAction(game, { seat: game.turn, type, amount });

test('Poker chooses the best five cards, handles both ends of the ace, and compares kickers', () => {
  const royal = bestHand(cards('1S 13S 12S 11S 10S 9S 8S'));
  const wheel = bestHand(cards('1S 2D 3S 4H 5D 13H 11D'));
  const fullHouse = bestHand(cards('1S 1D 1H 7S 7D 7C 2C'));
  const kings = bestHand(cards('13S 13D 12H 11S 9D 7C 2C'));
  const worseKicker = bestHand(cards('13H 13C 12S 11D 8D 7H 2S'));
  assert.deepEqual(royal.score, [8, 14]);
  assert.deepEqual(wheel.score, [4, 5]);
  assert.deepEqual(fullHouse.score, [6, 14, 7]);
  assert.ok(compareHands(kings.score, worseKicker.score) > 0);
});

test('heads-up blinds, big blind option, post-flop order and turn validation', () => {
  const first = hand([1000, 1000]);
  assert.deepEqual([first.button, first.smallBlind, first.bigBlind, first.turn], [0, 0, 1, 0]);
  assert.throws(() => applyPokerAction(first, { seat: 1, type: 'fold' }), /not your turn/);
  assert.throws(() => act(first, 'raise', 19), /invalid bet/);
  const matched = act(first, 'call');
  assert.equal(matched.turn, 1);
  assert.equal(legalPokerActions(matched, 1).check, true);
  const flop = act(matched, 'check');
  assert.equal(flop.street, 'flop');
  assert.equal(flop.board.length, 3);
  assert.equal(flop.turn, 1);
  assert.equal(first.players[0].stack, 995);
  assert.equal(first.board.length, 0);
});

test('only a full raise or multiple short all-ins reopen betting for a player who already acted', () => {
  let game = hand([100, 15, 20, 100]);
  game = act(act(game, 'call'), 'call');
  game = act(game, 'allIn');
  assert.equal(game.turn, 2);
  const oneShortRaise = act(game, 'fold');
  assert.equal(oneShortRaise.turn, 3);
  assert.equal(legalPokerActions(oneShortRaise, 3).wager, null);
  assert.throws(() => act(oneShortRaise, 'allIn'), /cannot raise/);

  const twoShortRaises = act(game, 'allIn');
  assert.equal(twoShortRaises.turn, 3);
  assert.deepEqual(legalPokerActions(twoShortRaises, 3).wager, { type: 'raise', min: 30, max: 100 });
});

test('unequal all-ins award the main and side pots and return unmatched chips', () => {
  const deck = deckWithDraws('13S 1S 12S 13H 1H 12H 2S 2D 5C 8H 3S 9D 4S 11C');
  const game = act(act(act(hand([400, 250, 100], deck), 'allIn'), 'allIn'), 'allIn');
  assert.equal(game.phase, 'finished');
  assert.equal(game.board.length, 5);
  assert.deepEqual(game.result.pots, [{ amount: 300, winners: [2] }, { amount: 300, winners: [1] }]);
  assert.deepEqual(game.result.returned, [{ seat: 0, amount: 150 }]);
  assert.deepEqual(game.players.map(({ stack }) => stack), [150, 300, 300]);
});

test('a tied board splits the pot and gives the odd chip clockwise from the button', () => {
  const deck = deckWithDraws('2S 3S 4S 5S 6S 7S 2D 1H 13H 12H 3D 11H 4D 10H');
  let game = hand([100, 100, 100], deck);
  game = act(act(act(game, 'raise', 21), 'call'), 'call');
  game = act(act(act(game, 'check'), 'bet', 10), 'call');
  game = act(game, 'fold');
  while (game.phase === 'play') game = act(game, 'check');
  assert.deepEqual(game.result.pots, [{ amount: 63, winners: [2, 0] }, { amount: 20, winners: [2, 0] }]);
  assert.deepEqual(game.result.payouts, [{ seat: 2, amount: 42 }, { seat: 0, amount: 41 }]);
  const view = pokerViewFor(game, 0);
  assert.equal(view.players[1].hand, undefined);
  assert.equal(view.players[2].hand.length, 2);
});

test('a fold ends an uncontested hand without revealing the winner or the deck', () => {
  const before = hand([100, 100]);
  assert.equal(pokerViewFor(before, 0).deck, undefined);
  assert.equal(pokerViewFor(before, 0).players[1].hand, undefined);
  const view = pokerViewFor(act(before, 'fold'), 0);
  assert.equal(view.phase, 'finished');
  assert.equal(view.result.showdown, false);
  assert.equal(view.players[1].hand, undefined);
  assert.deepEqual(view.result.payouts, [{ seat: 1, amount: 10 }]);
  assert.deepEqual(view.result.returned, [{ seat: 1, amount: 5 }]);
});
