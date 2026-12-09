import assert from 'node:assert/strict';
import test from 'node:test';
import { io as connect } from 'socket.io-client';
import { botAction } from '../../shared/src/index.js';
import { Room } from '../src/room.js';
import { createServer } from '../src/server.js';

const laugh = { kind: 'emoji', id: 'laugh' };
const hello = { kind: 'phrase', id: 'new-year' };

test('emote theo ghế từ socket, phát lại cho cả 4 người trong sảnh, lúc chơi và khi xem kết quả', async () => {
  const server = await createServer({ faceMs: 60_000 });
  const base = `http://localhost:${server.port}`;
  const sockets = [];
  const emit = (socket, event, body) => socket.timeout(2000).emitWithAck(event, body);
  try {
    const { id } = await (await fetch(`${base}/api/rooms`, { method: 'POST' })).json();
    const got = [[], [], [], []];
    for (let i = 0; i < 4; i += 1) {
      const socket = connect(base, { transports: ['websocket'], forceNew: true });
      sockets.push(socket);
      socket.on('emote', (event) => got[i].push(event));
      assert.deepEqual(await emit(socket, 'emote', laugh), { ok: false, error: 'join a room first' });
      assert.equal((await emit(socket, 'join', { roomId: id, name: `P${i}` })).seat, i);
    }
    async function broadcast(seat, message) {
      const deliveries = sockets.map((socket) => new Promise((resolve, reject) => {
        function receive(event) { clearTimeout(timeout); resolve(event); }
        const timeout = setTimeout(() => {
          socket.off('emote', receive);
          reject(new Error('Không nhận được emote'));
        }, 2000);
        socket.once('emote', receive);
      }));
      const [ack, ...events] = await Promise.all([emit(sockets[seat], 'emote', { ...message, seat: (seat + 1) % 4 }), ...deliveries]);
      assert.equal(ack.ok, true);
      assert.deepEqual(events, sockets.map(() => ({ ...message, seat })));
    }
    const room = server.rooms.get(id);
    assert.equal((await emit(sockets[1], 'emote', { kind: 'emoji', id: 'unknown' })).error, 'invalid emote');
    assert.equal((await emit(sockets[1], 'emote', hello)).ok, true);
    assert.equal((await emit(sockets[1], 'emote', laugh)).error, 'slow down');
    await broadcast(2, laugh);
    await emit(sockets[0], 'start', {});
    await broadcast(0, hello);
    while (room.phase === 'playing') room.act(room.game.turn, botAction(room.game, room.game.turn));
    room.finishFace();
    await broadcast(3, laugh);
    got.forEach((events) => assert.deepEqual(events.map((e) => e.seat), [1, 2, 0, 3]));
  } finally {
    sockets.forEach((socket) => socket.close());
    await server.close();
  }
});

test('giới hạn 1,5 giây và cửa sổ trượt 10 giây giữ nguyên sau khi kết nối lại', () => {
  const room = new Room('limit');
  const member = room.join({ name: 'P0' });
  room.emote(member.seat, laugh, 100);
  assert.throws(() => room.emote(member.seat, laugh, 1599), /slow down/);
  for (const time of [1600, 3100, 4600, 6100]) room.emote(member.seat, laugh, time);
  room.disconnect(member.seat);
  assert.equal(room.join({ token: member.token }).seat, member.seat);
  assert.throws(() => room.emote(member.seat, laugh, 10_099), /slow down/);
  assert.doesNotThrow(() => room.emote(member.seat, laugh, 10_100));
  room.dispose();
});

test('bot phản ứng với nước đi thật của ván và dùng chung giới hạn', (t) => {
  const events = [];
  const room = new Room('bots', { seed: 1, botDelayMs: 60_000, onEmote: (_room, event) => events.push(event) });
  room.join({ name: 'P0' });
  room.start(0, { fillBots: true });
  t.mock.method(Math, 'random', () => 0);
  const start = Date.now();
  let now = start;
  t.mock.method(Date, 'now', () => now);
  try {
    while (room.phase === 'playing') {
      room.playAction(botAction(room.game, room.game.turn));
      now += 1600;
    }
    assert.ok(events.some(({ id }) => id === 'cry'));
    assert.ok(events.some(({ id }) => id === 'new-year' || id === 'cool'));
    assert.ok(events.every(({ seat }) => room.bySeat(seat).isBot));
    room.reactToAction(room.game, { type: 'discard', seat: 0 });
    const count = events.length;
    room.reactToAction(room.game, { type: 'discard', seat: 0 });
    assert.equal(events.length, count);
  } finally { room.dispose(); }
});
