import { test } from 'node:test';
import assert from 'node:assert/strict';
import { timeLeft } from '../lib/timeLeft.mjs';

test('days with a running clock, then the clock alone on the last day', () => {
  assert.equal(timeLeft(40 * 864e5 + 11 * 36e5 + 5e5), '40 ngày 11:08:20');
  assert.equal(timeLeft(864e5), '1 ngày 00:00:00');
  assert.equal(timeLeft(864e5 - 1000), '23:59:59');
  assert.equal(timeLeft(61_000), '00:01:01');
});

test('stops at zero', () => {
  assert.equal(timeLeft(1), '00:00:01');
  assert.equal(timeLeft(0), '00:00:00');
  assert.equal(timeLeft(-5000), '00:00:00');
});
