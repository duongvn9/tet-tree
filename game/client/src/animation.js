// Hoạt ảnh nhân vật, phần thuần (không đụng PixiJS) để test được.
// Sprite sheet do tools/process-sprites.mjs sinh: assets/processed/<nhan-vat>/<trang-thai>.webp + .json,
// 4 frame xếp ngang, mỗi ô `cell` = [w, h], chân nằm trên hàng `baseline`.
import { at } from './paths.js';

export const CHARACTERS = ['ao-dai', 'ong-dia', 'khan-dong', 'ba-noi'];
export const STATES = ['idle', 'hold', 'draw', 'discard', 'kneel', 'laugh'];

// Mỗi ghế một nhân vật cố định (ghế 1 áo dài, ghế 2 ông địa, ghế 3 khăn đóng, ghế 4 bà nội).
export const characterForSeat = (seat) => CHARACTERS[((seat % CHARACTERS.length) + CHARACTERS.length) % CHARACTERS.length];

// Đường dẫn phục vụ bởi plugin trong vite.config.js (dev) và được chép vào dist/sprites khi build.
export const spriteUrl = (character, state, ext = 'json') => at(`/sprites/${character}/${state}.${ext}`);

// loop: lặp mãi; không loop: chạy một lần rồi trở về trạng thái nền.
export const ANIMATIONS = {
  idle: { fps: 4, loop: true },
  hold: { fps: 3, loop: true },
  draw: { fps: 8, loop: false },
  discard: { fps: 8, loop: false },
  kneel: { fps: 3, loop: true },
  laugh: { fps: 6, loop: true },
};

// Đọc JSON của sprite sheet, trả về các ô frame. JSON hỏng hoặc không phải hoạt ảnh -> null (dùng placeholder).
export function parseSpriteMeta(json) {
  const frames = Number(json?.frames);
  const [w, h] = Array.isArray(json?.cell) ? json.cell.map(Number) : [];
  if (!Number.isInteger(frames) || frames < 1 || !(w > 0) || !(h > 0)) return null;
  const empty = new Set((json.report ?? []).filter((r) => r.empty).map((r) => r.frame));
  const rects = Array.from({ length: frames }, (_, i) => ({ x: i * w, y: 0, w, h }))
    .filter((_, i) => !empty.has(i));
  if (!rects.length) return null;
  return { frames: rects, cell: [w, h], baseline: Number(json.baseline) || h };
}

// Hoạt ảnh ngắn do sự kiện (detectEvents): ăn bài cũng là động tác với tay lấy lá nên dùng `draw`.
const EVENT_STATE = { draw: 'draw', eat: 'draw', discard: 'discard' };
export const transientsFromEvents = (events, now) => events
  .filter((e) => EVENT_STATE[e.kind])
  .map((e) => ({ seat: e.seat, state: EVENT_STATE[e.kind], start: now }));

// Thời lượng một lần chạy của hoạt ảnh không lặp.
export const durationMs = (state, frameCount = 4) => (frameCount / ANIMATIONS[state].fps) * 1000;

// Trạng thái + frame đang hiện của một ghế tại thời điểm `now`.
// `base` lấy từ characterState (idle/hold/kneel/laugh); `transient` là hoạt ảnh ngắn đang chạy (hoặc null).
// Cuối ván (kneel/laugh) luôn thắng hoạt ảnh ngắn.
export function currentFrame({ base, transient, now, frameCount = 4, reducedMotion = false }) {
  const useTransient = transient && base !== 'kneel' && base !== 'laugh'
    && now - transient.start < durationMs(transient.state, frameCount);
  const state = useTransient ? transient.state : base;
  if (reducedMotion) return { state, frame: 0, done: !useTransient };
  const elapsed = Math.max(0, now - (useTransient ? transient.start : 0));
  const raw = Math.floor((elapsed / 1000) * ANIMATIONS[state].fps);
  const frame = ANIMATIONS[state].loop ? raw % frameCount : Math.min(raw, frameCount - 1);
  return { state, frame, done: !useTransient };
}

// Chuyển động thay thế khi chưa có sprite: dịch, xoay, co giãn khung placeholder (đơn vị: tỉ lệ cỡ khung, radian).
export function placeholderPose(state, frame, frameCount = 4) {
  const t = frame / frameCount;
  const wave = Math.sin(t * Math.PI * 2);
  switch (state) {
    case 'idle': return { dx: 0, dy: 0, rot: wave * 0.08, scaleY: 1 };
    case 'hold': return { dx: 0, dy: wave * 0.03, rot: 0, scaleY: 1 };
    case 'draw': return { dx: 0, dy: -Math.sin(t * Math.PI) * 0.15, rot: 0, scaleY: 1 };
    case 'discard': return { dx: 0, dy: 0, rot: Math.sin(t * Math.PI) * 0.3, scaleY: 1 };
    case 'kneel': return { dx: 0, dy: 0.08 + wave * 0.02, rot: 0, scaleY: 0.7 };
    case 'laugh': return { dx: wave * 0.06, dy: 0, rot: wave * 0.05, scaleY: 1 };
    default: return { dx: 0, dy: 0, rot: 0, scaleY: 1 };
  }
}
