import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, botAction } from '../../shared/src/index.js';
import { Room } from '../src/room.js';

const botDelayMs = 100;

function startRoom(t) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  const room = new Room('phom', { seed: 21, botDelayMs });
  t.after(() => room.dispose());
  for (let seat = 0; seat < 4; seat += 1) room.join({ name: `P${seat}` });
  room.start(0);
  return room;
}

for (const type of ['draw', 'eat', 'show', 'send', 'discard']) {
  test(`a disconnected Phỏm player can finish their turn starting with ${type}`, (t) => {
    const room = startRoom(t);
    while (room.phase === 'playing') {
      const action = botAction(room.game, room.game.turn);
      if (action.type === type) break;
      room.act(action.seat, action);
    }
    assert.equal(room.phase, 'playing', `seed must reach a ${type} action`);
    const seat = room.game.turn;
    const { token } = room.bySeat(seat);
    const before = room.game;
    room.disconnect(seat);
    assert.equal(room.byToken(token)?.connected, false);
    assert.equal(room.game, before);

    while (room.phase === 'playing' && room.game.turn === seat) {
      const expected = applyAction(room.game, botAction(room.game, seat));
      t.mock.timers.tick(botDelayMs);
      assert.deepEqual(room.game, expected);
    }

    assert.equal(room.join({ token }).seat, seat);
    const view = room.view(seat);
    assert.deepEqual(view.game.players[seat].hand, room.game.players[seat].hand);
    assert.equal(view.room.members.find((member) => member.seat === seat).connected, true);
  });
}

test('rejoining one millisecond before a bot discard lets only the returned player act', (t) => {
  const room = startRoom(t);
  const seat = room.game.turn;
  const { token } = room.bySeat(seat);
  const before = room.game;
  const bot = botAction(before, seat);
  assert.equal(bot.type, 'discard');
  const card = before.players[seat].hand.find((card) => card.id !== bot.cardId);

  room.disconnect(seat);
  t.mock.timers.tick(botDelayMs - 1);
  assert.equal(room.join({ token }).seat, seat);
  t.mock.timers.tick(1);
  assert.equal(room.game, before);

  room.act(seat, { type: 'discard', cardId: card.id });
  t.mock.timers.tick(botDelayMs);
  assert.equal(room.game.turn, 1);
  assert.equal(room.game.players[seat].discardCount, 1);
  assert.deepEqual(room.game.lastDiscard, { seat, cardId: card.id });
});
