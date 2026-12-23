import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANIMATIONS, CHARACTERS, characterForSeat, currentFrame, durationMs, parseSpriteMeta, placeholderPose, spriteUrl,
  STATES, transientsFromEvents,
} from '../src/animation.js';

test('mã nhân vật và trạng thái khớp PROMPTS.md / tools/process-sprites.mjs', () => {
  assert.deepEqual(CHARACTERS, ['ao-dai', 'ong-dia', 'khan-dong', 'ba-noi']);
  assert.deepEqual(STATES, ['idle', 'hold', 'draw', 'discard', 'kneel', 'laugh']);
  assert.deepEqual(Object.keys(ANIMATIONS).sort(), [...STATES].sort());
  assert.deepEqual([0, 1, 2, 3].map(characterForSeat), CHARACTERS);
  assert.equal(spriteUrl('ao-dai', 'kneel'), '/sprites/ao-dai/kneel.json');
  assert.equal(spriteUrl('ao-dai', 'kneel', 'webp'), '/sprites/ao-dai/kneel.webp');
});

test('đọc JSON do process-sprites sinh ra', () => {
  // Đúng dạng tools/process-sprites.mjs ghi ra.
  const json = {
    source: 'ao-dai_idle.png', width: 2048, height: 512, frames: 4, cell: [512, 512], baseline: 496,
    report: [0, 1, 2, 3].map((frame) => ({ frame, x: frame * 512, y: 0, w: 512, h: 512, warnings: [] })),
  };
  const meta = parseSpriteMeta(json);
  assert.equal(meta.frames.length, 4);
  assert.deepEqual(meta.frames[2], { x: 1024, y: 0, w: 512, h: 512 });
  assert.equal(meta.baseline, 496);
  // Frame rỗng bị bỏ qua thay vì hiện ô trống.
  json.report[3] = { frame: 3, empty: true, warnings: ['frame is empty'] };
  assert.equal(parseSpriteMeta(json).frames.length, 3);
  // JSON không phải hoạt ảnh (vd. ảnh mặt A3) hoặc hỏng -> null, dùng placeholder.
  assert.equal(parseSpriteMeta({ source: 'ao-dai_face.png', width: 512, height: 512 }), null);
  assert.equal(parseSpriteMeta(null), null);
  assert.equal(parseSpriteMeta({ frames: 4, cell: [0, 512] }), null);
});

test('hoạt ảnh lặp: idle quay vòng 4 frame', () => {
  const at = (ms) => currentFrame({ base: 'idle', transient: null, now: ms }).frame;
  assert.deepEqual([0, 250, 500, 750, 1000, 1250].map(at), [0, 1, 2, 3, 0, 1]);
});

test('hoạt ảnh ngắn: bốc/đánh chạy một lần rồi về trạng thái nền', () => {
  const transient = { state: 'discard', start: 10_000 };
  const f = (now) => currentFrame({ base: 'idle', transient, now });
  assert.equal(durationMs('discard'), 500);
  assert.deepEqual(f(10_000), { state: 'discard', frame: 0, done: false });
  assert.deepEqual(f(10_380), { state: 'discard', frame: 3, done: false });
  const after = f(10_600);
  assert.equal(after.state, 'idle');
  assert.equal(after.done, true);
});

test('cuối ván quỳ/cười thắng hoạt ảnh ngắn', () => {
  const r = currentFrame({ base: 'kneel', transient: { state: 'discard', start: 0 }, now: 10 });
  assert.equal(r.state, 'kneel');
});

test('giảm chuyển động: luôn frame đầu, placeholder không lắc', () => {
  assert.equal(currentFrame({ base: 'laugh', transient: null, now: 777, reducedMotion: true }).frame, 0);
  assert.deepEqual(placeholderPose('none', 0), { dx: 0, dy: 0, rot: 0, scaleY: 1 });
});

test('sự kiện -> hoạt ảnh: ăn dùng động tác bốc', () => {
  const t = transientsFromEvents([{ seat: 1, kind: 'draw' }, { seat: 2, kind: 'eat' }, { seat: 3, kind: 'discard' }, { seat: 0, kind: 'other' }], 5);
  assert.deepEqual(t, [
    { seat: 1, state: 'draw', start: 5 }, { seat: 2, state: 'draw', start: 5 }, { seat: 3, state: 'discard', start: 5 },
  ]);
});

test('placeholder: quỳ thấp hơn và lùn hơn, idle lắc qua lại', () => {
  const kneel = placeholderPose('kneel', 0);
  assert.ok(kneel.dy > 0 && kneel.scaleY < 1);
  const rots = [0, 1, 2, 3].map((f) => placeholderPose('idle', f).rot);
  assert.ok(Math.max(...rots) > 0 && Math.min(...rots) < 0);
});
