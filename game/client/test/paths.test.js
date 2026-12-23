import assert from 'node:assert/strict';
import test from 'node:test';
import { appPath, at, BASE } from '../src/paths.js';

test('outside Vite the game sits at the root', () => {
  assert.equal(BASE, '/');
  assert.equal(at('/room/abc'), '/room/abc');
  assert.equal(appPath('/room/abc'), '/room/abc');
});

test('under /game/ paths gain and lose the prefix', () => {
  assert.equal(at('/room/abc', '/game/'), '/game/room/abc');
  assert.equal(at('/', '/game/'), '/game/');
  assert.equal(at('/sprites/ui/felt.webp', '/game/'), '/game/sprites/ui/felt.webp');
  assert.equal(appPath('/game/room/abc', '/game/'), '/room/abc');
  assert.equal(appPath('/game/', '/game/'), '/');
  assert.equal(appPath('/game', '/game/'), '/game'); // not a room: falls back to the home page
});
