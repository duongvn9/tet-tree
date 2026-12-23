import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addStroke, cleanStroke, createFaceSession, endFace, FACE_COLORS, FACE_LIMITS, FACE_WIDTHS, FaceError, faceOver,
} from './index.js';

const stroke = (extra = {}) => ({ color: FACE_COLORS[1], width: FACE_WIDTHS[0], points: [100, 200, 150, 260], ...extra });

test('vẽ mặt: ba người không bét vẽ, người bét chỉ xem', () => {
  const s = createFaceSession({ loser: 2, now: 0, durationMs: 15_000 });
  assert.deepEqual(s.artists, [0, 1, 3]);
  assert.throws(() => addStroke(s, 2, stroke(), 10), /loser cannot draw/);
  assert.throws(() => addStroke(s, 7, stroke(), 10), /not drawing/);
  const { session, stroke: st } = addStroke(s, 0, stroke(), 10);
  assert.deepEqual(st, { n: 0, seat: 0, color: FACE_COLORS[1], width: FACE_WIDTHS[0], points: [100, 200, 150, 260] });
  assert.equal(session.strokes.length, 1);
  assert.equal(s.strokes.length, 0, 'session cũ không bị đổi');
});

test('vẽ mặt: hết giờ thì dừng', () => {
  const s = createFaceSession({ loser: 0, now: 1000, durationMs: 15_000 });
  assert.equal(faceOver(s, 15_999), false);
  assert.equal(faceOver(s, 16_000), true);
  assert.throws(() => addStroke(s, 1, stroke(), 16_000), /time is up/);
  assert.throws(() => addStroke(endFace(s), 1, stroke(), 2000), /time is up/);
});

test('vẽ mặt: giới hạn số nét mỗi người', () => {
  let s = createFaceSession({ loser: 3, now: 0 });
  for (let i = 0; i < FACE_LIMITS.strokesPerArtist; i += 1) s = addStroke(s, 1, stroke(), 1).session;
  assert.throws(() => addStroke(s, 1, stroke(), 1), /too many strokes/);
  assert.equal(addStroke(s, 0, stroke(), 1).stroke.n, FACE_LIMITS.strokesPerArtist, 'người khác vẫn vẽ được');
});

test('vẽ mặt: nét sai dạng bị từ chối', () => {
  const bad = [
    null, stroke({ color: 'red' }), stroke({ width: 999 }), stroke({ points: [] }), stroke({ points: [1, 2, 3] }),
    stroke({ points: [1, 1001] }), stroke({ points: [1.5, 2] }), stroke({ points: [-1, 2] }), stroke({ points: '1,2' }),
    stroke({ points: Array(FACE_LIMITS.pointsPerStroke * 2 + 2).fill(5) }),
  ];
  for (const b of bad) assert.throws(() => cleanStroke(b), FaceError);
  // Trường lạ bị bỏ, một chấm (1 điểm) là hợp lệ.
  assert.deepEqual(cleanStroke({ ...stroke({ points: [5, 5] }), seat: 2, evil: true }), { color: FACE_COLORS[1], width: FACE_WIDTHS[0], points: [5, 5] });
});
