import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canRead } from '../lib/privacy.mjs';

const created = '2026-12-05T00:00:00Z';
const priv = { is_public: false };

test('public wish is readable by anyone', () => {
  assert.equal(canRead({ is_public: true }, false, created, new Date('2026-12-06')), true);
});

test('private wish: hidden from visitors, even after Tết', () => {
  assert.equal(canRead(priv, false, created, new Date('2027-02-10')), false);
});

test('private wish: owner waits until 00:00 mùng 1 Tết Đinh Mùi (6/2/2027) Vietnam time', () => {
  assert.equal(canRead(priv, true, created, new Date('2027-02-05T16:59:59Z')), false);
  assert.equal(canRead(priv, true, created, new Date('2027-02-05T17:00:00Z')), true);
});

test('tree made in the weeks after Tết opens immediately for owner', () => {
  assert.equal(canRead(priv, true, '2027-02-10T00:00:00Z', new Date('2027-02-10T01:00:00Z')), true);
});

test('tree made mid-year waits for the next Tết (26/1/2028)', () => {
  assert.equal(canRead(priv, true, '2027-06-01T00:00:00Z', new Date('2028-01-25T16:59:59Z')), false);
  assert.equal(canRead(priv, true, '2027-06-01T00:00:00Z', new Date('2028-01-25T17:00:00Z')), true);
});

test('2030 uses the Vietnamese date, 2/2', () => {
  assert.equal(canRead(priv, true, '2029-12-01T00:00:00Z', new Date('2030-02-01T17:00:00Z')), true);
});

test('past the date table letters stay closed', () => {
  assert.equal(canRead(priv, true, '2031-01-01T00:00:00Z', new Date('2040-01-01')), false);
});
