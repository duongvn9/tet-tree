import test from 'node:test';
import assert from 'node:assert/strict';
import { io as connect } from 'socket.io-client';
import { createServer } from '../src/server.js';
import { botAction } from '../../shared/src/index.js';

const startServer = async (botDelayMs = 0, faceMs = 200) => {
  const server = await createServer({ port: 0, botDelayMs, faceMs });
  const base = `http://localhost:${server.port}`;
  const post = async (path) => (await fetch(base + path, { method: 'POST' })).json();
  return { server, base, post };
};

const emit = (socket, event, payload) => new Promise((resolve) => socket.emit(event, payload, resolve));

// A test player: remembers the latest view and can wait for a condition on it.
const player = async (base, roomId, name, token) => {
  const socket = connect(base, { transports: ['websocket'], forceNew: true });
  const p = { socket, view: null, waiters: [] };
  socket.on('state', (v) => { p.view = v; p.waiters = p.waiters.filter((w) => !w(v)); });
  await new Promise((resolve) => socket.on('connect', resolve));
  const ack = await emit(socket, 'join', { roomId, name, token });
  Object.assign(p, ack);
  p.waitFor = (pred, ms = 8000) => new Promise((resolve, reject) => {
    if (p.view && pred(p.view)) return resolve(p.view);
    const t = setTimeout(() => reject(new Error('timeout waiting for state')), ms);
    p.waiters.push((v) => { if (!pred(v)) return false; clearTimeout(t); resolve(v); return true; });
    return undefined;
  });
  return p;
};

test('health check answers 200 for the host', async () => {
  const { server, base } = await startServer();
  try {
    const res = await fetch(`${base}/api/health`);
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { ok: true });
  } finally { await server.close(); }
});

test('public rooms are listed only while someone waits in them and a seat is free; private rooms never are', async () => {
  const { server, base, post } = await startServer();
  try {
    const list = async () => (await (await fetch(`${base}/api/rooms`)).json()).rooms;
    const hidden = await post('/api/rooms');
    const open = await post('/api/rooms?public=1');
    const poker = await post('/api/rooms?gameType=poker&public=1');
    assert.deepEqual(await list(), []); // chưa ai vào

    const owner = await player(base, hidden.id, 'Private');
    const host = await player(base, open.id, 'Host');
    const dealer = await player(base, poker.id, 'Dealer');
    assert.equal(owner.view.room.isPublic, false);
    assert.equal(host.view.room.isPublic, true);
    assert.deepEqual(await list(), [
      { id: open.id, gameType: 'phom', host: 'Host', players: 1 },
      { id: poker.id, gameType: 'poker', host: 'Dealer', players: 1 },
    ]);

    assert.equal((await emit(dealer.socket, 'leave', {})).ok, true);
    const guests = [];
    for (let i = 0; i < 3; i += 1) guests.push(await player(base, open.id, `G${i}`));
    assert.deepEqual(await list(), []); // một phòng trống, một phòng đủ người

    assert.equal((await emit(guests[0].socket, 'leave', {})).ok, true);
    assert.deepEqual((await list()).map((r) => [r.id, r.players]), [[open.id, 3]]);
    assert.equal((await emit(host.socket, 'start', { fillBots: true })).ok, true);
    assert.deepEqual(await list(), []); // đang chơi
    [owner, host, dealer, ...guests].forEach((p) => p.socket.close());
  } finally { await server.close(); }
});

test('rooms: create, inspect, join, reject a fifth player', async () => {
  const { server, base, post } = await startServer();
  try {
    const { id, link } = await post('/api/rooms');
    assert.match(id, /^[1-9]\d{5}$/);
    assert.equal(link, `/room/${id}`);
    assert.deepEqual(await (await fetch(`${base}/api/rooms/${id}`)).json(), { exists: true, phase: 'lobby', players: 0 });
    assert.equal((await fetch(`${base}/api/rooms/zzzzzz`)).status, 404);
    const ps = [];
    for (let i = 0; i < 4; i += 1) ps.push(await player(base, id, `P${i}`));
    assert.deepEqual(ps.map((p) => p.seat), [0, 1, 2, 3]);
    const extra = await player(base, id, 'late');
    assert.equal(extra.ok, false);
    assert.match(extra.error, /full/);
    ps.concat(extra).forEach((p) => p.socket.close());
  } finally { await server.close(); }
});

for (const gameType of ['phom', 'poker']) {
  test(`${gameType}: disconnect keeps the lobby seat, while leave frees it and revokes the token`, async () => {
    const { server, base, post } = await startServer();
    try {
      const { id } = await post(`/api/rooms?gameType=${gameType}`);
      const host = await player(base, id, 'Host');
      const guest = await player(base, id, 'Guest');
      host.socket.close();
      await guest.waitFor((v) => v.room.members.some((m) => m.seat === host.seat && !m.connected));
      const back = await player(base, id, 'Host', host.token);
      assert.equal(back.seat, host.seat);
      assert.equal(back.token, host.token);

      assert.equal((await emit(back.socket, 'leave', {})).ok, true);
      await guest.waitFor((v) => v.room.host === guest.seat && v.room.members.length === 1);
      const newcomer = await player(base, id, 'Newcomer', host.token);
      assert.equal(newcomer.seat, host.seat);
      assert.notEqual(newcomer.token, host.token);
      [guest, back, newcomer].forEach((p) => p.socket.close());
    } finally { await server.close(); }
  });
}

for (const gameType of ['phom', 'poker']) {
  test(`${gameType}: the host can kick a player from the lobby, connected or not; nobody else can`, async () => {
    const { server, base, post } = await startServer();
    try {
      const { id } = await post(`/api/rooms?gameType=${gameType}`);
      const [host, gone, guest] = [await player(base, id, 'Host'), await player(base, id, 'Gone'), await player(base, id, 'Guest')];
      assert.match((await emit(guest.socket, 'kick', { seat: gone.seat })).error, /only the host/);
      assert.match((await emit(host.socket, 'kick', { seat: host.seat })).error, /no such player/);
      assert.match((await emit(host.socket, 'kick', { seat: 3 })).error, /no such player/);

      gone.socket.close();
      await host.waitFor((v) => v.room.members.some((m) => m.seat === gone.seat && !m.connected));
      assert.equal((await emit(host.socket, 'kick', { seat: gone.seat })).ok, true);
      await host.waitFor((v) => v.room.members.length === 2);

      const kicked = new Promise((resolve) => guest.socket.on('kicked', resolve));
      assert.equal((await emit(host.socket, 'kick', { seat: guest.seat })).ok, true);
      await kicked;
      await host.waitFor((v) => v.room.members.length === 1);
      assert.match((await emit(guest.socket, 'start', { fillBots: true })).error, /join a room first/);
      const back = await emit(guest.socket, 'join', { roomId: id, name: 'Guest', token: guest.token });
      assert.equal(back.ok, true, 'vào lại bằng link được, như người mới');
      assert.notEqual(back.token, guest.token);

      assert.equal((await emit(host.socket, 'start', { fillBots: true })).ok, true);
      assert.match((await emit(host.socket, 'kick', { seat: back.seat })).error, /cannot remove players now/);
      [host, guest].forEach((p) => p.socket.close());
    } finally { await server.close(); }
  });
}

test('start rules, hidden hands and server-side seats', async () => {
  const { server, base, post } = await startServer(60_000);
  try {
    const { id } = await post('/api/rooms');
    const ps = [];
    for (let i = 0; i < 4; i += 1) ps.push(await player(base, id, `P${i}`));
    assert.match((await emit(ps[1].socket, 'start', {})).error, /host/);
    assert.equal((await emit(ps[0].socket, 'start', {})).ok, true);
    const views = await Promise.all(ps.map((p) => p.waitFor((v) => v.room.phase === 'playing')));
    views.forEach((v, seat) => {
      assert.equal(v.you, seat);
      assert.equal(v.game.players[seat].hand.length, seat === 0 ? 10 : 9);
      assert.equal(v.game.deck, undefined);
      v.game.players.filter((x) => x.seat !== seat).forEach((x) => assert.equal(x.hand, undefined));
    });
    // The server uses the seat of the connection, not the one in the message.
    const spoof = await emit(ps[1].socket, 'action', { type: 'draw', seat: 0 });
    assert.equal(spoof.ok, false);
    assert.match(spoof.error, /not your turn/);
    assert.match((await emit(ps[0].socket, 'action', { type: 'launchRocket' })).error, /unknown action/);
    ps.forEach((p) => p.socket.close());
  } finally { await server.close(); }
});

test('the game cannot start with fewer than 4 players unless the host fills with bots', async () => {
  const { server, base, post } = await startServer(60_000);
  try {
    const { id } = await post('/api/rooms');
    const a = await player(base, id, 'A');
    assert.match((await emit(a.socket, 'start', {})).error, /4 players/);
    assert.equal((await emit(a.socket, 'start', { fillBots: true })).ok, true);
    const v = await a.waitFor((s) => s.room.phase === 'playing');
    assert.equal(v.room.members.filter((m) => m.isBot).length, 3);
    a.socket.close();
  } finally { await server.close(); }
});

// A very simple human: lets the shared bot pick its move, like a player who always follows the hints.
const autoplay = (p) => {
  const step = async (v) => {
    if (v.game.phase !== 'play' || v.game.turn !== v.you) return undefined;
    const action = botAction(v.game, v.you);
    if (!action) return undefined;
    const { seat, ...rest } = action;
    return emit(p.socket, 'action', rest);
  };
  p.socket.on('state', (v) => { if (v.game) void step(v); });
  if (p.view?.game) void step(p.view);
};

test('one human with three bots plays a whole game to the end', async () => {
  const { server, base, post } = await startServer(0);
  try {
    const { id } = await post('/api/rooms');
    const a = await player(base, id, 'A');
    autoplay(a);
    assert.equal((await emit(a.socket, 'start', { fillBots: true })).ok, true);
    const done = await a.waitFor((v) => v.room.phase === 'finished', 20_000);
    assert.equal(done.game.phase, 'finished');
    assert.equal(done.game.result.ranking.length, 4);
    assert.ok(done.game.result.loser >= 0);
    done.game.players.forEach((p) => assert.ok(Array.isArray(p.hand), 'hands are revealed at the end'));
    // rematch: winner goes first
    assert.equal((await emit(a.socket, 'rematch')).ok, true);
    const next = await a.waitFor((v) => v.room.phase === 'playing' || v.room.phase === 'finished');
    assert.ok(next.game);
    a.socket.close();
  } finally { await server.close(); }
});

test('a player who disconnects is replaced by a bot and gets the seat back with the token', async () => {
  const { server, base, post } = await startServer(0);
  try {
    const { id } = await post('/api/rooms');
    const ps = [];
    for (let i = 0; i < 4; i += 1) ps.push(await player(base, id, `P${i}`));
    await emit(ps[0].socket, 'start', {});
    await ps[0].waitFor((v) => v.room.phase === 'playing');
    const gone = ps[1];
    const { token, seat } = gone;
    gone.socket.close();
    await ps[0].waitFor((v) => v.room.members[seat].connected === false);
    // seat 0 discards, then the bot in seat 1 must move the turn on to seat 2
    const first = ps[0].view.game.players[0].hand[0];
    assert.equal((await emit(ps[0].socket, 'action', { type: 'discard', cardId: first.id })).ok, true);
    const moved = await ps[0].waitFor((v) => v.game.turn === 2 && v.game.turnStage === 'start');
    assert.equal(moved.game.players[1].discardCount, 1);
    // coming back with the token restores seat 1 and its hand
    const back = await player(base, id, 'P1 again', token);
    assert.equal(back.seat, 1);
    const view = await back.waitFor((v) => v.you === 1 && v.game);
    assert.ok(Array.isArray(view.game.players[1].hand));
    assert.equal(view.room.members[1].connected, true);
    ps.forEach((p) => p.socket.close()); back.socket.close();
  } finally { await server.close(); }
});

test('Phỏm rejects leave during play and accepts it while drawing and after drawing', async () => {
  const { server, base, post } = await startServer(60_000, 60_000);
  try {
    const { id } = await post('/api/rooms');
    const ps = [];
    for (let i = 0; i < 4; i += 1) ps.push(await player(base, id, `P${i}`));
    const room = server.rooms.get(id);
    room.seed = 7;
    assert.equal((await emit(ps[0].socket, 'start', {})).ok, true);
    const { game } = room;
    const members = structuredClone(room.members);
    assert.deepEqual(await emit(ps[0].socket, 'leave', {}), { ok: false, error: 'cannot leave while playing' });
    assert.deepEqual(room.members, members);
    assert.equal(room.host, 0);
    assert.equal(room.game, game);

    while (room.phase === 'playing') room.act(room.game.turn, botAction(room.game, room.game.turn));
    room.onChange(room);
    const artist = ps[room.face.artists[0]];
    const next = ps.find((p) => p !== artist);
    await artist.waitFor((v) => v.room.phase === 'draw-face' && v.game.result);
    assert.equal((await emit(artist.socket, 'leave', {})).ok, true);
    assert.equal(room.phase, 'draw-face');
    assert.equal(room.byToken(artist.token), undefined);

    room.finishFace();
    room.onChange(room);
    const result = await next.waitFor((v) => v.room.phase === 'finished');
    assert.ok(result.game.result);
    assert.equal((await emit(next.socket, 'leave', {})).ok, true);
    assert.equal(room.byToken(next.token), undefined);
    ps.forEach((p) => p.socket.close());
  } finally { await server.close(); }
});

test('strangers cannot join a running game, and a wrong token is not a seat', async () => {
  const { server, base, post } = await startServer(60_000);
  try {
    const { id } = await post('/api/rooms');
    const a = await player(base, id, 'A');
    await emit(a.socket, 'start', { fillBots: true });
    const stranger = await player(base, id, 'S', 'not-a-real-token');
    assert.equal(stranger.ok, false);
    assert.match(stranger.error, /already started|full/);
    a.socket.close(); stranger.socket.close();
  } finally { await server.close(); }
});
