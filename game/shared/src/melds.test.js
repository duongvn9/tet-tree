import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCard, createDeck, handPoints } from './cards.js';
import { canExtend, canWin, findBestMelds, findEatMelds, findWinMelds, isMeld, isRun, isSet } from './melds.js';

const c = (rank, suit) => makeCard(rank, suit);

test('the deck has 52 unique cards', () => {
  const deck = createDeck();
  assert.equal(deck.length, 52);
  assert.equal(new Set(deck.map((x) => x.id)).size, 52);
});

test('sets: 3 or 4 of one rank with different suits', () => {
  assert.ok(isSet([c(7, 'S'), c(7, 'H'), c(7, 'D')]));
  assert.ok(isSet([c(7, 'S'), c(7, 'H'), c(7, 'D'), c(7, 'C')]));
  assert.ok(!isSet([c(7, 'S'), c(7, 'H')]));
  assert.ok(!isSet([c(7, 'S'), c(7, 'H'), c(8, 'D')]));
});

test('runs: 3+ consecutive cards of one suit, ace is low only', () => {
  assert.ok(isRun([c(3, 'H'), c(4, 'H'), c(5, 'H')]));
  assert.ok(isRun([c(5, 'H'), c(3, 'H'), c(4, 'H'), c(6, 'H')]));
  assert.ok(isRun([c(1, 'S'), c(2, 'S'), c(3, 'S')]));
  assert.ok(!isRun([c(12, 'S'), c(13, 'S'), c(1, 'S')]));
  assert.ok(!isRun([c(3, 'H'), c(4, 'S'), c(5, 'H')]));
  assert.ok(!isRun([c(3, 'H'), c(5, 'H'), c(6, 'H')]));
});

test('canExtend adds to either end of a run and up to 4 of a set', () => {
  const run = [c(4, 'D'), c(5, 'D'), c(6, 'D')];
  assert.ok(canExtend(run, c(3, 'D')));
  assert.ok(canExtend(run, c(7, 'D')));
  assert.ok(!canExtend(run, c(8, 'D')));
  assert.ok(!canExtend(run, c(7, 'H')));
  const set = [c(9, 'S'), c(9, 'H'), c(9, 'D')];
  assert.ok(canExtend(set, c(9, 'C')));
  assert.ok(!canExtend([...set, c(9, 'C')], c(9, 'C')));
});

test('best melds minimise leftover points', () => {
  // 4S 4H 4D is a set (27 points left) and beats the run 2S 3S 4S (30 points left)
  const hand = [c(2, 'S'), c(3, 'S'), c(4, 'S'), c(4, 'H'), c(4, 'D'), c(13, 'C'), c(9, 'C')];
  const { melds, leftover } = findBestMelds(hand);
  assert.equal(melds.length, 1);
  assert.equal(handPoints(leftover), 27);
  assert.deepEqual(leftover.map((x) => x.id).sort(), ['13C', '2S', '3S', '9C'].sort());
});

test('best melds can use two melds at once', () => {
  const hand = [c(5, 'S'), c(5, 'H'), c(5, 'D'), c(8, 'C'), c(9, 'C'), c(10, 'C'), c(1, 'D')];
  const { melds, leftover } = findBestMelds(hand);
  assert.equal(melds.length, 2);
  assert.deepEqual(leftover.map((x) => x.id), ['1D']);
});

test('ù: no leftover at all (0 điểm), or 3 melds with one card left to throw', () => {
  assert.ok(canWin([c(5, 'S'), c(5, 'H'), c(5, 'D'), c(8, 'C'), c(9, 'C'), c(10, 'C')]), 'all cards in melds');
  assert.ok(!canWin([c(5, 'S'), c(5, 'H'), c(5, 'D'), c(8, 'C'), c(9, 'C'), c(11, 'C')]), 'one meld and leftovers');
  assert.ok(!canWin([]));
  const three = [c(5, 'S'), c(5, 'H'), c(5, 'D'), c(8, 'C'), c(9, 'C'), c(10, 'C'), c(1, 'H'), c(2, 'H'), c(3, 'H'), c(13, 'S')];
  const win = findWinMelds(three);
  assert.equal(win.melds.length, 3);
  assert.deepEqual(win.leftover.map((x) => x.id), ['13S']);
  const two = [...three.slice(0, 6), c(1, 'H'), c(2, 'H'), c(7, 'D'), c(13, 'S')];
  assert.equal(findWinMelds(two), null, 'two melds are not enough');
  // 4 + 3 + 3: no leftover, also ù.
  assert.ok(canWin([c(4, 'S'), c(4, 'H'), c(4, 'D'), c(4, 'C'), ...three.slice(3, 9)]));
  // An eaten card must sit in one of the melds.
  assert.equal(findWinMelds(three, ['13S']), null);
  assert.ok(findWinMelds(three, ['9C']));
});

test('findEatMelds lists hand cards that complete a meld with the discard', () => {
  const hand = [c(6, 'H'), c(7, 'H'), c(6, 'S'), c(6, 'D'), c(2, 'C')];
  const options = findEatMelds(hand, c(8, 'H'));
  assert.deepEqual(options, [['6H', '7H']]);
  assert.ok(findEatMelds(hand, c(6, 'C')).some((o) => o.includes('6H') && o.includes('6S')));
  assert.equal(findEatMelds(hand, c(13, 'D')).length, 0);
  assert.ok(isMeld([c(8, 'H'), c(6, 'H'), c(7, 'H')]));
});

test('locked (eaten) cards: each must sit in its own meld, or there is no arrangement', () => {
  const hand = ['6H', '7H', '8H', '9H', '10H', '2C'].map((id) => createDeck().find((c) => c.id === id));
  assert.equal(findBestMelds(hand, ['8H', '9H']), null, '8H and 9H cannot be split into two runs from 6..10');
  const best = findBestMelds(hand, ['6H']);
  assert.ok(best.melds.some((m) => m.some((c) => c.id === '6H')));
  assert.equal(canWin(hand.slice(0, 3), ['6H']), true);
  assert.equal(findBestMelds(hand, []).leftover.map((c) => c.id).join(), '2C');
});
