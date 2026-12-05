import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canChi } from '../lib/newYear.mjs';

test('lunar year names', () => {
  assert.equal(canChi(2026), 'Bính Ngọ');
  assert.equal(canChi(2027), 'Đinh Mùi');
  assert.equal(canChi(2028), 'Mậu Thân');
  assert.equal(canChi(2030), 'Canh Tuất');
});
