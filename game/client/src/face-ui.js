// Phần vẽ mặt người bét, phần thuần (không đụng DOM) để test được.
// Luật (màu, cỡ bút, giới hạn) lấy từ game/shared/src/face.js, server kiểm tra lại mọi nét.
import { FACE_COLORS, FACE_LIMITS, FACE_SIZE, FACE_WIDTHS } from '@tet/phom-shared';
import { characterForSeat } from './animation.js';
import { at } from './paths.js';

export { FACE_COLORS, FACE_WIDTHS };
export const COLOR_NAMES = ['Đen', 'Đỏ', 'Xanh dương', 'Xanh lá', 'Vàng', 'Trắng'];
export const WIDTH_NAMES = ['Nhỏ', 'Vừa', 'To', 'Rất to'];

// Ảnh mặt (PROMPTS.md mục A3) sau khi chạy tools/process-sprites.mjs.
export const faceImageUrl = (seat) => at(`/sprites/${characterForSeat(seat)}/face.webp`);
export const faceRawName = (seat) => `assets/raw/${characterForSeat(seat)}_face.png`;

// Vị trí con trỏ trên canvas -> tọa độ chuẩn 0..1000 (số nguyên, nằm trong khung).
export function toFaceCoord(clientX, clientY, rect) {
  const clamp = (v) => Math.max(0, Math.min(FACE_SIZE, Math.round(v)));
  return [clamp(((clientX - rect.left) / rect.width) * FACE_SIZE), clamp(((clientY - rect.top) / rect.height) * FACE_SIZE)];
}

// Ai đang làm gì trong phần vẽ mặt. null khi không có phiên vẽ.
export function faceRole(state) {
  const face = state?.face;
  if (!face) return null;
  const name = (seat) => state.room.members.find((m) => m.seat === seat)?.name ?? `Ghế ${seat + 1}`;
  const drawing = state.room.phase === 'draw-face';
  const isLoser = state.you === face.loser;
  const humans = face.artists.filter((s) => !state.room.members.find((m) => m.seat === s)?.isBot);
  return {
    drawing,
    isLoser,
    canDraw: drawing && !isLoser && face.artists.includes(state.you),
    loser: face.loser,
    loserName: name(face.loser),
    artistNames: humans.map(name),
    strokeCount: face.strokes.length,
  };
}

// Nét dài được cắt thành nhiều đoạn gửi dần (để người khác thấy ngay), đoạn sau bắt đầu từ điểm cuối đoạn trước.
export class StrokeBuffer {
  constructor(max = FACE_LIMITS.pointsPerStroke) { this.max = max; this.points = []; this.fresh = false; }

  start([x, y]) { this.points = [x, y]; this.fresh = true; }

  // Thêm một điểm; trả về đoạn đầy (để gửi) hoặc null.
  add([x, y]) {
    const n = this.points.length;
    if (!n || (this.points[n - 2] === x && this.points[n - 1] === y)) return null;
    this.points.push(x, y); this.fresh = true;
    return this.points.length >= this.max * 2 ? this.flush() : null;
  }

  // Lấy phần chưa gửi. Chỉ còn điểm nối từ đoạn trước thì không có gì để gửi.
  flush() {
    if (!this.fresh || !this.points.length) return null;
    const out = this.points;
    this.points = out.slice(-2); this.fresh = false;
    return out;
  }

  end() { const out = this.flush(); this.points = []; return out; }
  get live() { return this.points; }
}

// Gộp một nét server phát xuống vào danh sách (bỏ trùng theo số thứ tự `n`, giữ đúng thứ tự vẽ).
export function mergeStroke(list, stroke) {
  if (list.some((s) => s.n === stroke.n)) return list;
  return [...list, stroke].sort((a, b) => a.n - b.n);
}

export const secondsLeft = (deadline, now) => Math.max(0, Math.ceil((deadline - now) / 1000));

export function faceFileName(name) {
  const slug = String(name ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `mat-${slug || 'nguoi-bet'}.png`;
}
