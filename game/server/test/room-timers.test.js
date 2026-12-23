import test from 'node:test';
import assert from 'node:assert/strict';
import { Room } from '../src/room.js';
import { PokerRoom } from '../src/poker-room.js';
import { PokerError } from '../../shared/src/poker/game.js';

const HOLD_MS = 60_000;

function setup(t, RoomType, options) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 1000 });
  const room = new RoomType('room-timers', { seed: 1, ...options });
  t.after(() => room.dispose());
  return room;
}

for (const [label, RoomType] of [['Phỏm', Room], ['Poker', PokerRoom]]) {
  test(`${label} holds a disconnected lobby seat for 60 seconds and broadcasts when it expires`, (t) => {
    const updates = [];
    const room = setup(t, RoomType, { onChange: (changed) => updates.push(changed.publicRoom()) });
    for (let seat = 0; seat < 4; seat += 1) room.join({ name: `P${seat}` });
    const member = room.bySeat(1);

    room.disconnect(1);
    t.mock.timers.tick(HOLD_MS - 1);
    assert.throws(() => room.join({ name: 'New' }), /the room is full/);
    assert.equal(room.join({ token: member.token }), member);
    t.mock.timers.tick(1);
    assert.equal(room.bySeat(1), member);
    assert.deepEqual(updates, []);

    room.disconnect(1);
    t.mock.timers.tick(HOLD_MS - 1);
    room.disconnect(1); // A second disconnect does not extend the original grace period.
    assert.equal(room.bySeat(1), member);
    t.mock.timers.tick(1);
    assert.equal(room.byToken(member.token), undefined);
    assert.deepEqual(updates.map(({ members }) => members.map(({ seat }) => seat)), [[0, 2, 3]]);
    assert.equal(room.join({ name: 'New' }).seat, 1);
  });

  test(`${label} clears lobby timers on start and dispose`, (t) => {
    const room = setup(t, RoomType);
    const host = room.join({ name: 'Host' });
    const guest = room.join({ name: 'Guest' });
    room.disconnect(guest.seat);
    room.start(host.seat, { fillBots: true });
    assert.equal(room.lobbyTimers.size, 0);
    assert.equal(room.bySeat(guest.seat), guest);
    assert.equal(guest.connected, false);
    assert.equal(room.members.length, 4);

    const lobby = new RoomType('disposed-lobby');
    const member = lobby.join({ name: 'Guest' });
    lobby.disconnect(member.seat);
    lobby.dispose();
    assert.equal(lobby.lobbyTimers.size, 0);
    t.mock.timers.tick(HOLD_MS);
    assert.equal(lobby.bySeat(member.seat), member);
    assert.equal(room.bySeat(guest.seat), guest);
  });
}

test('Poker recovers from a rejected timeout move and schedules at most one new turn', (t) => {
  const turnMs = 1000;
  const room = setup(t, PokerRoom, { pokerTurnMs: turnMs });
  room.join({ name: 'Host' });
  room.join({ name: 'Guest' });
  room.start(room.host);
  const { turn, street, revision } = room.game;
  const playPoker = room.playPoker;
  const play = t.mock.method(room, 'playPoker');
  play.mock.mockImplementationOnce(function (action) {
    return playPoker.call(this, { ...action, type: 'raise', amount: -1 });
  });
  const log = t.mock.method(console, 'error', () => {});
  const schedule = t.mock.method(globalThis, 'setTimeout');

  assert.doesNotThrow(() => t.mock.timers.tick(turnMs));
  assert.equal(play.mock.callCount(), 2);
  assert.equal(room.game.revision, revision + 1);
  assert.equal(log.mock.callCount(), 1);
  assert.deepEqual(log.mock.calls[0].arguments[1], {
    roomId: room.id, seat: turn, step: street, action: { seat: turn, type: 'fold' },
  });
  assert.ok(log.mock.calls[0].arguments[2] instanceof PokerError);
  assert.ok(schedule.mock.callCount() <= 1);
});
