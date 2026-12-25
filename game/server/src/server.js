import crypto from 'node:crypto';
import http from 'node:http';
import { Server } from 'socket.io';
import { PokerRoom } from './poker-room.js';
import { Room, RoomError } from './room.js';

const MAX_ROOMS = 500;
const IDLE_MS = 30 * 60 * 1000;

// Six digits, never starting with 0, so a code is easy to read out loud.
// shortcut: only 900,000 codes, so a stranger could guess one; limit lookups per visitor if that ever happens.
const newId = (rooms) => {
  for (;;) {
    const id = String(crypto.randomInt(100_000, 1_000_000));
    if (!rooms.has(id)) return id;
  }
};

export function createServer({ port = 0, botDelayMs = 900, faceMs, pokerTurnMs, clientOrigin = process.env.CLIENT_ORIGIN ?? true } = {}) {
  const rooms = new Map();
  const owner = new WeakMap();
  const json = (res, status, body) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': clientOrigin === true ? '*' : clientOrigin });
    res.end(JSON.stringify(body));
  };

  const httpServer = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Origin': clientOrigin === true ? '*' : clientOrigin, 'Access-Control-Allow-Methods': 'GET,POST' }); res.end(); return; }
    if (req.method === 'GET' && url.pathname === '/healthz') return json(res, 200, { ok: true, rooms: rooms.size });
    if (req.method === 'GET' && url.pathname === '/api/health') return json(res, 200, { ok: true }); // health check của Render
    if (req.method === 'GET' && url.pathname === '/api/rooms') {
      const listed = [...rooms.values()].filter((room) => room.listed).map((room) => ({
        id: room.id, gameType: room.gameType ?? 'phom', host: room.bySeat(room.host).name, players: room.members.length,
      }));
      return json(res, 200, { rooms: listed });
    }
    if (req.method === 'POST' && url.pathname === '/api/rooms') {
      const gameType = url.searchParams.get('gameType') ?? 'phom';
      if (gameType !== 'phom' && gameType !== 'poker') return json(res, 400, { error: 'unknown game type' });
      if (rooms.size >= MAX_ROOMS) return json(res, 503, { error: 'Too many rooms right now' });
      const id = newId(rooms);
      rooms.set(id, makeRoom(id, gameType, url.searchParams.get('public') === '1'));
      return json(res, 201, { id, link: `/room/${id}`, ...(gameType === 'poker' && { gameType }) });
    }
    const m = /^\/api\/rooms\/([a-z0-9]+)$/.exec(url.pathname);
    if (req.method === 'GET' && m) {
      const room = rooms.get(m[1]);
      return room
        ? json(res, 200, { exists: true, phase: room.phase, players: room.members.filter((x) => !x.isBot && !x.left).length,
          ...(room.gameType && { gameType: room.gameType }) })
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
  function makeRoom(id, gameType, isPublic) {
    const RoomClass = gameType === 'poker' ? PokerRoom : Room;
    return new RoomClass(id, { isPublic, botDelayMs, faceMs, pokerTurnMs, onChange: broadcast,
      onEmote: (room, event) => io.to(room.id).emit('emote', event) });
  }

  io.on('connection', (socket) => {
    let room = null;
    let member = null;
    const ownsSeat = () => member && owner.get(member) === socket;
    const requireRoom = () => {
      if (!ownsSeat()) throw new RoomError('join a room first');
      return room;
    };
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
      const joined = target.join({ name: msg?.name, token: room === target && ownsSeat() ? member.token : msg?.token });
      if (room && room !== target) {
        if (ownsSeat()) { owner.delete(member); room.disconnect(member.seat); }
        socket.leave(room.id);
        broadcast(room);
      }
      const previous = owner.get(joined);
      if (previous && previous !== socket) {
        previous.leave(target.id);
        previous.emit('seat-replaced');
      }
      member = joined;
      owner.set(member, socket);
      room = target; socket.data.seat = member.seat; socket.join(target.id);
      return { seat: member.seat, token: member.token };
    })());
    socket.on('start', (msg, ack) => guard(ack, () => { requireRoom().start(member.seat, { fillBots: Boolean(msg?.fillBots) }); })());
    socket.on('action', (msg, ack) => guard(ack, () => { requireRoom().act(member.seat, msg); })());
    socket.on('stroke', (msg, ack) => guard(ack, () => {
      const stroke = requireRoom().draw(member.seat, msg);
      io.to(room.id).emit('face-stroke', stroke); // phát lại cho mọi người, cả người vừa vẽ
    }, { quiet: true })());
    socket.on('emote', (msg, ack) => guard(ack, () => {
      requireRoom().emote(member.seat, msg);
    }, { quiet: true })());
    socket.on('rematch', (msg, ack) => guard(ack, () => { requireRoom().rematch(member.seat, msg); })());
    socket.on('leave', (_msg, ack) => guard(ack, () => {
      const previous = requireRoom();
      previous.leave(member.seat);
      owner.delete(member);
      socket.leave(previous.id);
      room = null; member = null; socket.data.seat = undefined;
      broadcast(previous);
    })());
    socket.on('kick', (msg, ack) => guard(ack, () => {
      const kicked = requireRoom().kick(member.seat, msg?.seat);
      const target = owner.get(kicked);
      if (!target) return;
      owner.delete(kicked);
      target.leave(room.id);
      target.emit('kicked');
    })());
    socket.on('disconnect', () => {
      clearInterval(meter);
      if (!ownsSeat()) return;
      owner.delete(member);
      room.disconnect(member.seat);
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
