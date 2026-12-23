import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../src/room.js';
import { eatOptions, GameError, makeCard } from '../../shared/src/index.js';

const STEP_MS = 30_000;
const cards = (...ids) => ids.map((id) => makeCard(Number(id.slice(0, -1)), id.at(-1)));
const clock = (room) => room.view(0).game.decision;
const ids = (hand) => hand.map((card) => card.id);

function setup(t, options) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const changes = [];
  const room = new Room('phom-clock', { seed: 1, onChange: () => changes.push(clock(room)), ...options });
  for (let seat = 0; seat < 4; seat += 1) room.join({ name: `P${seat}` });
  room.start(0);
  t.after(() => room.dispose());
  return { room, changes };
}

test('timeout discards by the shared policy and draws from the deck even with an eat available', (t) => {
  const { room, changes } = setup(t);
  room.game.players[0].hand = cards('11H', '12H', '13H', '12C');
  room.game.players[1].hand = cards('12D', '12S', '2D', '5S');
  assert.deepEqual(clock(room), { id: 1, seat: 0, step: 'discard', remainingMs: STEP_MS });
  t.mock.timers.tick(STEP_MS);
  assert.equal(room.game.lastDiscard.cardId, '12C');
  assert.ok(eatOptions(room.game, 1).length);
  assert.deepEqual(clock(room), { id: 2, seat: 1, step: 'take', remainingMs: STEP_MS });

  const top = room.game.deck[0].id;
  t.mock.timers.tick(STEP_MS);
  assert.equal(room.game.players[1].hand.at(-1).id, top);
  assert.deepEqual(room.game.players[1].eaten, []);
  assert.deepEqual(clock(room), { id: 3, seat: 1, step: 'discard', remainingMs: STEP_MS });
  assert.deepEqual(changes.map(({ step }) => step), ['take', 'discard']);
});

test('a discard rejected at the deadline is logged and the bot advances the turn', (t) => {
  const { room, changes } = setup(t);
  room.game.players[0].hand = cards('2C', '13C');
  const log = t.mock.method(console, 'error', () => {});
  const playAction = room.playAction;
  const play = t.mock.method(room, 'playAction');
  play.mock.mockImplementationOnce(function (action) {
    return playAction.call(this, { ...action, cardId: '1S' });
  });
  const schedule = t.mock.method(globalThis, 'setTimeout');

  assert.doesNotThrow(() => t.mock.timers.tick(STEP_MS));
  assert.equal(play.mock.callCount(), 2);
  assert.equal(log.mock.callCount(), 1);
  assert.deepEqual(log.mock.calls[0].arguments[1], {
    roomId: 'phom-clock', seat: 0, step: 'discard', action: { type: 'discard', seat: 0, cardId: '13C' },
  });
  assert.ok(log.mock.calls[0].arguments[2] instanceof GameError);
  assert.equal(room.game.lastDiscard.cardId, '13C');
  assert.deepEqual(clock(room), { id: 2, seat: 1, step: 'take', remainingMs: STEP_MS });
  assert.equal(changes.length, 1);
  assert.equal(schedule.mock.callCount(), 1, 'only the next decision gets a timer');
});

test('if both automatic moves fail, discard the first legal card in hand order', (t) => {
  const { room } = setup(t);
  Object.assign(room.game.players[0], {
    hand: cards('8H', '9H', '10H', '2C', '13C'), eaten: cards('8H'), eatMelds: [['8H', '9H', '10H']],
  });
  const log = t.mock.method(console, 'error', () => {});
  const play = t.mock.method(room, 'playAction');
  const reject = () => { throw new Error('move failed'); };
  play.mock.mockImplementationOnce(reject, 0);
  play.mock.mockImplementationOnce(reject, 1);

  assert.doesNotThrow(() => t.mock.timers.tick(STEP_MS));
  assert.equal(play.mock.callCount(), 3);
  assert.equal(log.mock.callCount(), 2);
  assert.equal(room.game.lastDiscard.cardId, '2C');
  assert.equal(clock(room).step, 'take');
});

test('if both automatic take moves fail, fall back to drawing', (t) => {
  const { room } = setup(t);
  room.game.players[0].hand = cards('12C', '13C');
  room.game.players[1].hand = cards('12D', '12S', '2D');
  room.act(0, { type: 'discard', cardId: '12C' });
  const top = room.game.deck[0].id;
  const playAction = room.playAction;
  const play = t.mock.method(room, 'playAction');
  const reject = function (action) {
    return playAction.call(this, { ...action, seat: 0 });
  };
  play.mock.mockImplementationOnce(reject, 0);
  play.mock.mockImplementationOnce(reject, 1);
  t.mock.method(console, 'error', () => {});

  assert.doesNotThrow(() => t.mock.timers.tick(STEP_MS));
  assert.deepEqual(play.mock.calls.map(({ arguments: [action] }) => action.type), ['draw', 'eat', 'draw']);
  assert.equal(room.game.players[1].hand.at(-1).id, top);
  assert.equal(clock(room).step, 'discard');
});

test('an expired decision with no move stops scheduling until the turn player reconnects', (t) => {
  const { room, changes } = setup(t);
  room.game.players[0].hand = [];
  const { token } = room.bySeat(0);
  const log = t.mock.method(console, 'error', () => {});
  const setTimer = globalThis.setTimeout;
  const schedule = t.mock.method(globalThis, 'setTimeout', (callback, delay) => {
    assert.ok(delay > 0, 'the expired decision must not schedule another immediate timer');
    return setTimer(callback, delay);
  });

  assert.doesNotThrow(() => t.mock.timers.tick(STEP_MS));
  assert.equal(room.decision.stalled, true);
  assert.equal(room.timer, null);
  room.pump();
  room.disconnect(0);
  t.mock.timers.tick(STEP_MS * 2);
  assert.equal(schedule.mock.callCount(), 0);
  assert.equal(log.mock.callCount(), 1);
  assert.equal(changes.length, 0);

  room.game.players[0].hand = cards('2C', '13C');
  room.join({ token });
  assert.deepEqual(clock(room), { id: 2, seat: 0, step: 'discard', remainingMs: STEP_MS });
  t.mock.timers.tick(STEP_MS);
  assert.equal(room.game.lastDiscard.cardId, '13C');
});

for (const [name, hand, eaten, draw, laid] of [
  ['keeps the eaten card with its meld', ['8H', '9H', '10H', '1D', '5C'], ['8H'], '13D', ['8H', '9H', '10H']],
  ['lays down a móm hand', ['1H', '4H', '7D', '11C', '13D'], [], '2S', []],
]) {
  test(`show timeout ${name} and opens the discard step`, (t) => {
    const { room } = setup(t);
    room.game.players[0].hand = cards('1S');
    Object.assign(room.game.players[1], {
      hand: cards(...hand),
      eaten: cards(...eaten),
      eatMelds: eaten.length ? [laid] : [],
      discards: cards('2C', '3C', '4C'),
    });
    room.game.deck[0] = cards(draw)[0];
    room.act(0, { type: 'discard', cardId: '1S', decisionId: clock(room).id });

    t.mock.timers.tick(STEP_MS);
    assert.deepEqual(clock(room), { id: 3, seat: 1, step: 'show', remainingMs: STEP_MS });
    t.mock.timers.tick(STEP_MS - 1);
    assert.equal(room.game.players[1].shown, false);
    t.mock.timers.tick(1);
    assert.equal(room.game.players[1].shown, true);
    assert.deepEqual(ids(room.game.players[1].exposed.flat()).sort(), [...laid].sort());
    assert.deepEqual(clock(room), { id: 4, seat: 1, step: 'discard', remainingMs: STEP_MS });
  });
}

test('show timeout applies the current ù rules and clears the clock when the hand ends', (t) => {
  const { room } = setup(t);
  room.game.players[0].hand = cards('13S');
  room.game.players[1].hand = cards('1H', '2H', '3H', '4S', '5S', '6S', '7D', '7C', '12C');
  room.game.players[1].discards = cards('2C', '3C', '4C');
  room.game.deck[0] = cards('7S')[0];
  room.act(0, { type: 'discard', cardId: '13S', decisionId: clock(room).id });
  room.act(1, { type: 'draw', decisionId: clock(room).id });
  assert.equal(clock(room).step, 'show');
  t.mock.timers.tick(STEP_MS);
  assert.equal(room.game.result.viaU, true);
  assert.equal(room.game.result.winner, 1);
  assert.equal(clock(room), null);
});

test('a successful eat on the last turn opens a fresh show clock', (t) => {
  const { room } = setup(t);
  Object.assign(room.game.players[0], { hand: cards('8H'), shown: true, discards: cards('2C', '3C', '4C') });
  Object.assign(room.game.players[1], { hand: cards('9H', '10H', '13S'), discards: cards('2D', '3D', '4D') });
  room.act(0, { type: 'discard', cardId: '8H', decisionId: clock(room).id });
  const takeId = clock(room).id;
  t.mock.timers.tick(10_000);
  room.act(1, { type: 'eat', cardIds: ['9H', '10H'], decisionId: takeId });
  assert.deepEqual(clock(room), { id: takeId + 1, seat: 1, step: 'show', remainingMs: STEP_MS });
  t.mock.timers.tick(STEP_MS);
  assert.deepEqual(ids(room.game.players[1].exposed[0]).sort(), ['10H', '8H', '9H']);
  assert.deepEqual(clock(room), { id: takeId + 2, seat: 1, step: 'discard', remainingMs: STEP_MS });
});

test('auto-show submission uses its step once; gửi, emo and reconnect keep the discard deadline', (t) => {
  const { room, changes } = setup(t, { botDelayMs: 2000 });
  Object.assign(room.game.players[0], {
    hand: cards('9S', '9C', '9D', '4H', '8H', '13S'),
    discards: cards('2C', '3C', '4C'),
  });
  Object.assign(room.game.players[1], { shown: true, exposed: [cards('1H', '2H', '3H'), cards('5H', '6H', '7H')] });
  room.pump();
  const show = { type: 'show', melds: [['9S', '9C', '9D']], decisionId: clock(room).id };
  assert.equal(clock(room).step, 'show');
  t.mock.timers.tick(2000);
  room.act(0, show);
  const discardId = clock(room).id;
  assert.deepEqual(clock(room), { id: discardId, seat: 0, step: 'discard', remainingMs: STEP_MS });
  assert.throws(() => room.act(0, show), /turn has changed/);
  assert.equal(room.game.players[0].exposed.length, 1);

  t.mock.timers.tick(5000);
  room.emote(0, { kind: 'emoji', id: 'cool' });
  room.act(0, { type: 'send', cardId: '4H', targetSeat: 1, meldIndex: 0, decisionId: discardId });
  const { token } = room.bySeat(0);
  room.disconnect(0);
  t.mock.timers.tick(1000);
  assert.equal(room.join({ token }).seat, 0);
  assert.deepEqual(clock(room), { id: discardId, seat: 0, step: 'discard', remainingMs: 24_000 });

  t.mock.timers.tick(24_000);
  assert.equal(room.game.players[0].discardCount, 1);
  assert.equal(room.game.lastDiscard.cardId, '13S');
  assert.deepEqual(ids(room.game.players[0].hand), ['8H'], 'the timeout does not send another card');
  assert.deepEqual(changes.map(({ step }) => step), ['take']);
});

test('a move just before the deadline wins; a disconnect at the deadline runs one timeout move', (t) => {
  const { room, changes } = setup(t, { botDelayMs: 900 });
  room.game.players[0].hand = cards('12C', '13C');
  room.game.players[1].hand = cards('12D', '12S', '2D');
  const discard = { type: 'discard', cardId: '12C', decisionId: clock(room).id };
  t.mock.timers.tick(STEP_MS - 1);
  room.act(0, discard);
  t.mock.timers.tick(1);
  assert.equal(changes.length, 0);
  assert.equal(room.game.players[0].discardCount, 1);
  assert.equal(room.game.lastDiscard.cardId, '12C');
  assert.throws(() => room.act(0, discard), /turn has changed/);

  const takeId = clock(room).id;
  const deckCount = room.game.deck.length;
  const { token } = room.bySeat(1);
  t.mock.timers.setTime(Date.now() + clock(room).remainingMs);
  assert.throws(() => room.act(1, { type: 'eat', cardIds: ['12D', '12S'], decisionId: takeId }), /decision time is up/);
  room.disconnect(1);
  t.mock.timers.tick(0);
  room.join({ token });
  assert.equal(room.game.deck.length, deckCount - 1);
  assert.deepEqual(room.game.players[1].eaten, []);
  assert.deepEqual(changes.map(({ step }) => step), ['discard']);
  assert.deepEqual(clock(room), { id: takeId + 1, seat: 1, step: 'discard', remainingMs: STEP_MS });
});

test('the old timer cannot act in a new hand with the same seat and step', (t) => {
  const { room, changes } = setup(t);
  const oldId = clock(room).id;
  t.mock.timers.tick(STEP_MS - 1);
  room.newGame(2, 0);
  assert.deepEqual(clock(room), { id: oldId + 1, seat: 0, step: 'discard', remainingMs: STEP_MS });
  const cardId = room.game.players[0].hand[0].id;
  assert.throws(() => room.act(0, { type: 'discard', cardId, decisionId: oldId }), /turn has changed/);
  t.mock.timers.tick(1);
  assert.equal(room.game.players[0].discardCount, 0);
  assert.equal(changes.length, 0);
});
