import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { io } from 'socket.io-client';
import { createServer } from '../src/server.js';

async function setup(t, options) {
  const server = await createServer(options);
  const sockets = [];
  t.after(async () => {
    sockets.forEach((socket) => socket.close());
    await server.close();
  });
  const base = `http://localhost:${server.port}`;
  return {
    base,
    create: async (gameType = 'poker') => (await fetch(`${base}/api/rooms?gameType=${gameType}`, { method: 'POST' })).json(),
    join: async (roomId, token) => {
      const socket = io(base, { transports: ['websocket'], forceNew: true });
      sockets.push(socket);
      const client = {
        socket, view: null, emit: (event, data) => socket.timeout(1500).emitWithAck(event, data),
        async waitFor(predicate) {
          if (predicate(this.view)) return this.view;
          const signal = AbortSignal.timeout(1500);
          for await (const [view] of states(socket, signal)) {
            if (predicate(view)) return view;
          }
        },
      };
      socket.on('state', (view) => { client.view = view; });
      await once(socket, 'connect');
      Object.assign(client, await client.emit('join', { roomId, token }));
      return client;
    },
  };
}

async function* states(socket, signal) {
  while (!signal.aborted) yield await once(socket, 'state', { signal });
}

function move(client, type, options = {}) {
  const { handId, revision } = client.view.game;
  return client.emit('action', { type, handId, revision, ...options });
}

test('Poker and Phỏm rooms run together; Poker keeps cards private and uses the shared emotes', { timeout: 6000 }, async (t) => {
  const { base, create, join } = await setup(t);
  const { id, gameType } = await create();
  assert.equal(gameType, 'poker');
  assert.equal((await (await fetch(`${base}/api/rooms/${id}`)).json()).gameType, 'poker');
  const phom = await create('phom');
  const other = await join(phom.id);
  const host = await join(id);
  const guest = await join(id);
  assert.equal(host.view.room.gameType, 'poker');
  assert.equal((await guest.emit('start', {})).ok, false);
  assert.equal((await host.emit('start', {})).ok, true);
  await guest.waitFor((view) => view?.game);
  assert.equal(host.view.game.players[0].hand.length, 2);
  assert.equal(host.view.game.players[1].hand, undefined);
  assert.equal(guest.view.game.players[0].hand, undefined);
  assert.equal(guest.view.game.deck, undefined);
  assert.equal(other.view.room.phase, 'lobby');
  assert.match((await move(guest, 'call', { seat: 0 })).error, /not your turn/);

  const emote = once(guest.socket, 'emote');
  assert.equal((await host.emit('emote', { kind: 'emoji', id: 'laugh' })).ok, true);
  assert.deepEqual((await emote)[0], { seat: 0, kind: 'emoji', id: 'laugh' });

  const savedHand = host.view.game.players[0].hand;
  const reconnected = await join(id, host.token);
  assert.equal(reconnected.seat, host.seat);
  assert.deepEqual(reconnected.view.game.players[0].hand, savedHand);
  assert.match((await move(host, 'fold')).error, /join a room/);
  const revision = reconnected.view.game.revision;
  assert.equal((await move(reconnected, 'call')).ok, true);
  assert.match((await move(guest, 'check', { revision })).error, /turn has changed/);
  assert.equal((await move(guest, 'fold')).ok, true);
  await reconnected.waitFor((view) => view?.game?.phase === 'finished');
  assert.equal(reconnected.view.room.phase, 'finished');
  assert.deepEqual(reconnected.view.game.result.payouts, [{ seat: 0, amount: 20 }]);
  assert.equal((await reconnected.emit('rematch', { handId: reconnected.view.game.handId })).ok, true);
  assert.equal(reconnected.view.game.button, 1);
  assert.equal(reconnected.view.game.players[0].stack, 1000);
  assert.equal(reconnected.view.game.players[1].stack, 985);
});

test('Poker turn timeout folds a disconnected player and a token restores their seat', { timeout: 4000 }, async (t) => {
  const { create, join } = await setup(t, { pokerTurnMs: 160 });
  const { id } = await create();
  const host = await join(id);
  const guest = await join(id);
  assert.equal((await host.emit('start', {})).ok, true);
  const finished = new Promise((resolve) => {
    guest.socket.on('state', (view) => { if (view.room.phase === 'finished') resolve(view); });
  });
  host.socket.close();
  const view = await finished;
  assert.deepEqual(view.game.result.payouts, [{ seat: 1, amount: 10 }]);
  const back = await join(id, host.token);
  assert.equal(back.seat, host.seat);
  assert.equal(back.view.game.players[0].hand.length, 2);
});
