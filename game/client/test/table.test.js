import test from 'node:test';
import assert from 'node:assert/strict';
import { ringPoint } from '../src/table.js';

test('the turn ring has a point everywhere, also around avatars smaller than its corners', () => {
  for (const half of [9, 13.5, 14, 23, 51]) {
    for (let i = 0; i <= 120; i += 1) {
      const point = ringPoint(half, 14, i / 120);
      assert.ok(point?.every((v) => Math.abs(v) <= half + 1e-9), `half ${half}, step ${i}: ${point}`);
    }
  }
});
