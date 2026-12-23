import test from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { botAction, FACE_COLORS, FACE_LIMITS, FACE_WIDTHS } from '../../shared/src/index.js';
import { Room } from '../src/room.js';
import { createServer } from '../src/server.js';

const stroke = { color: FACE_COLORS[0], width: FACE_WIDTHS[1], points: [500, 400, 520, 430] };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Bốn người thật, chơi nhanh tới hết ván bằng nước đi của bot (gọi qua room.act như người thật).
function finishedRoom(faceMs = 60_000) {
  const room = new Room('t', { botDelayMs: 60_000, faceMs, seed: 7 });
  for (let i = 0; i < 4; i += 1) room.join({ name: `P${i}` });
  room.start(room.host);
  for (let guard = 0; room.phase === 'playing' && guard < 500; guard += 1) {
    const seat = [0, 1, 2, 3].find((s) => botAction(room.game, s));
    room.act(seat, botAction(room.game, seat));
  }
  return room;
}

test('faceMs = 0: hết ván ra thẳng bảng điểm, không có phần vẽ mặt', () => {
  const room = finishedRoom(0);
  try {
    assert.equal(room.phase, 'finished');
    assert.equal(room.view(0).face, null);
    assert.throws(() => room.draw(0, stroke), /nobody is drawing/);
  } finally { room.dispose(); }
});

test('hết ván thì sang pha draw-face, chỉ ba người không bét được vẽ', () => {
  const room = finishedRoom();
  try {
    assert.equal(room.phase, 'draw-face');
    const { loser } = room.game.result;
    const artist = [0, 1, 2, 3].find((s) => s !== loser);
    assert.throws(() => room.draw(loser, stroke), /loser cannot draw/);
    assert.equal(room.draw(artist, stroke).seat, artist);
    const v = room.view(loser);
    assert.equal(v.face.loser, loser);
    assert.equal(v.face.strokes.length, 1);
    assert.ok(v.face.remainingMs > 0 && v.face.over === false);
    assert.throws(() => room.rematch(room.host), /not finished/, 'chưa vẽ xong thì chưa chơi lại');
  } finally { room.dispose(); }
});

test('mỗi người bị giới hạn số nét, nét sai dạng bị từ chối', () => {
  const room = finishedRoom();
  try {
    const artist = room.face.artists[0];
    assert.throws(() => room.draw(artist, { ...stroke, color: 'url(evil)' }), /bad color/);
    for (let i = 0; i < FACE_LIMITS.strokesPerArtist; i += 1) room.draw(artist, stroke);
    assert.throws(() => room.draw(artist, stroke), /too many strokes/);
  } finally { room.dispose(); }
});

test('hết giờ thì dừng vẽ và được chơi lại', async () => {
  const room = finishedRoom(80);
  try {
    const artist = room.face.artists[0];
    room.draw(artist, stroke);
    await wait(150);
    assert.equal(room.phase, 'finished');
    assert.throws(() => room.draw(artist, stroke), /nobody is drawing/);
    assert.equal(room.view(artist).face.over, true);
    assert.equal(room.view(artist).face.strokes.length, 1, 'nét đã vẽ vẫn giữ để xem và xuất PNG');
    room.rematch(room.host);
    assert.equal(room.phase, 'playing');
    assert.equal(room.view(0).face, null);
  } finally { room.dispose(); }
});

test('không còn người thật nào được vẽ thì kết thúc ngay', () => {
  const room = finishedRoom();
  try {
    room.face.artists.forEach((seat) => room.disconnect(seat));
    assert.equal(room.phase, 'finished');
  } finally { room.dispose(); }
});

test('nét vẽ đi qua server và được phát cho cả phòng, kể cả người bét', async () => {
  const server = await createServer({ port: 0, botDelayMs: 60_000, faceMs: 60_000 });
  const base = `http://localhost:${server.port}`;
  const sockets = [];
  try {
    const { id } = await (await fetch(`${base}/api/rooms`, { method: 'POST' })).json();
    const got = [[], [], [], []];
    for (let i = 0; i < 4; i += 1) {
      const s = connect(base, { transports: ['websocket'], forceNew: true });
      await new Promise((r) => s.on('connect', r));
      s.on('face-stroke', (st) => got[i].push(st));
      await new Promise((r) => s.emit('join', { roomId: id, name: `P${i}` }, r));
      sockets.push(s);
    }
    // Đưa phòng tới cuối ván ngay trên server (nước đi bot), rồi vẽ qua socket.
    const room = server.rooms.get(id);
    room.start(0);
    while (room.phase === 'playing') { const seat = [0, 1, 2, 3].find((x) => botAction(room.game, x)); room.act(seat, botAction(room.game, seat)); }
    const { loser } = room.game.result;
    const artist = room.face.artists[0];
    const emit = (seat, msg) => new Promise((r) => sockets[seat].emit('stroke', msg, r));
    assert.match((await emit(loser, stroke)).error, /loser cannot draw/);
    assert.equal((await emit(artist, { ...stroke, seat: loser })).ok, true, 'ghế lấy từ kết nối, không từ tin nhắn');
    await wait(100);
    got.forEach((list) => assert.deepEqual(list.map((x) => x.seat), [artist]));
  } finally { sockets.forEach((s) => s.close()); await server.close(); }
});
