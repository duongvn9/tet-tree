import crypto from 'node:crypto';
import http from 'node:http';
import { Server } from 'socket.io';
import { Room, RoomError } from './room.js';

const MAX_ROOMS = 500;
const IDLE_MS = 30 * 60 * 1000;
const ID_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789'; // no look-alike characters

const newId = (rooms) => {
  for (;;) {
    const id = Array.from({ length: 6 }, () => ID_CHARS[crypto.randomInt(ID_CHARS.length)]).join('');
    if (!rooms.has(id)) return id;
  }
};

export function createServer({ port = 0, botDelayMs = 900, faceMs, clientOrigin = process.env.CLIENT_ORIGIN ?? true } = {}) {
  const rooms = new Map();
  const json = (res, status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': clientOrigin === true ? '*' : clientOrigin });
    res.end(JSON.stringify(body));
  };

  const httpServer = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': clientOrigin === true ? '*' : clientOrigin, 'Access-Control-Allow-Methods': 'GET,POST' }); res.end(); return; }
    if (req.method === 'GET' && url.pathname === '/healthz') return json(res, 200, { ok: true, rooms: rooms.size });
    if (req.method === 'POST' && url.pathname === '/api/rooms') {
      if (rooms.size >= MAX_ROOMS) return json(res, 503, { error: 'Too many rooms right now' });
      const id = newId(rooms);
      rooms.set(id, makeRoom(id));
      return json(res, 201, { id, link: `/room/${id}` });
    }
    const m = /^\/api\/rooms\/([a-z0-9]+)$/.exec(url.pathname);
    if (req.method === 'GET' && m) {
      const room = rooms.get(m[1]);
      return room
        ? json(res, 200, { exists: true, phase: room.phase, players: room.members.filter((x) => !x.isBot).length })
        : json(res, 404, { exists: false });
    }
    return json(res, 404, { error: 'Not found' });
  });

  const io = new Server(httpServer, { cors: { origin: clientOrigin }, maxHttpBufferSize: 20_000 });

  function broadcast(room) {
    for (const socket of io.sockets.adapter.rooms.get(room.id) ?? []) {
      const seat = io.sockets.sockets.get(socket)?.data.seat;
      io.to(socket).emit('state', room.view(seat ?? -1));
    }
  }
  function makeRoom(id) {
    return new Room(id, { botDelayMs, faceMs, onChange: broadcast });
  }

  io.on('connection', (socket) => {
    let room = null;
    let hits = 0;
    const meter = setInterval(() => { hits = 0; }, 1000);
    meter.unref?.();
    // Every handler replies through `ack`, so a bad message never crashes the server.
    // quiet: không gửi lại cả trạng thái phòng (dùng cho nét vẽ, gửi riêng bằng sự kiện 'face-stroke').
    const guard = (ack, fn, { quiet = false } = {}) => (...args) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      if ((hits += 1) > 30) return reply({ ok: false, error: 'slow down' });
      try { const out = fn(...args) ?? {}; if (room && !quiet) broadcast(room); reply({ ok: true, ...out }); } catch (e) {
        if (e instanceof RoomError) return reply({ ok: false, error: e.message });
        console.error(e); reply({ ok: false, error: 'something went wrong' });
      }
    };

    socket.on('join', (msg, ack) => guard(ack, () => {
      const target = rooms.get(String(msg?.roomId ?? ''));
      if (!target) throw new RoomError('room not found');
      const member = target.join({ name: msg?.name, token: msg?.token });
      room = target; socket.data.seat = member.seat; socket.join(target.id);
      return { seat: member.seat, token: member.token };
    })());
    socket.on('start', (msg, ack) => guard(ack, () => { room.start(socket.data.seat, { fillBots: Boolean(msg?.fillBots) }); })());
    socket.on('action', (msg, ack) => guard(ack, () => { room.act(socket.data.seat, msg); })());
    socket.on('stroke', (msg, ack) => guard(ack, () => {
      if (!room) throw new RoomError('join a room first');
      const stroke = room.draw(socket.data.seat, msg);
      io.to(room.id).emit('face-stroke', stroke); // phát lại cho mọi người, cả người vừa vẽ
    }, { quiet: true })());
    socket.on('rematch', (_msg, ack) => guard(ack, () => { room.rematch(socket.data.seat); })());
    socket.on('leave', (_msg, ack) => guard(ack, () => { room.leave(socket.data.seat); socket.leave(room.id); const r = room; room = null; socket.data.seat = undefined; broadcast(r); })());
    socket.on('disconnect', () => {
      clearInterval(meter);
      if (!room || socket.data.seat === undefined) return;
      room.disconnect(socket.data.seat);
      broadcast(room);
    });
  });

  const sweep = setInterval(() => {
    for (const [id, room] of rooms) if (Date.now() - room.touched > IDLE_MS && !io.sockets.adapter.rooms.get(id)?.size) { room.dispose(); rooms.delete(id); }
  }, 60_000);
  sweep.unref?.();

  return new Promise((resolve) => {
    httpServer.listen(port, () => resolve({
      port: httpServer.address().port, rooms, io,
      close: () => new Promise((done) => { clearInterval(sweep); rooms.forEach((r) => r.dispose()); io.close(() => done()); }),
    }));
  });
}
