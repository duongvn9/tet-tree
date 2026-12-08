// Vẽ lên mặt người bét sau ván: luật thuần, dùng chung cho server (kiểm tra) và client (bảng màu, giới hạn).
// Tọa độ chuẩn hóa 0..1000 trên khung vuông, để mọi màn hình vẽ ra cùng một hình.
// Một "nét" là một đoạn bút ngắn (tối đa POINTS_PER_STROKE điểm); nét dài được client cắt thành nhiều đoạn nối nhau.

export const FACE_MS = 15_000;
export const FACE_SIZE = 1000;
export const FACE_COLORS = ['#111111', '#c0141c', '#1f5fd1', '#1a8f3a', '#e8b23a', '#ffffff'];
export const FACE_WIDTHS = [8, 16, 30, 50];
export const FACE_LIMITS = { strokesPerArtist: 150, pointsPerStroke: 64 };

export class FaceError extends Error {}
const fail = (message) => { throw new FaceError(message); };

// Ba người không bét là người vẽ; người bét chỉ xem.
export function createFaceSession({ loser, seats = [0, 1, 2, 3], now, durationMs = FACE_MS }) {
  if (!seats.includes(loser)) fail('the loser must be one of the seats');
  return { loser, artists: seats.filter((s) => s !== loser), endsAt: now + durationMs, over: false, strokes: [], counts: {} };
}

export const faceOver = (session, now) => session.over || now >= session.endsAt;
export const endFace = (session) => ({ ...session, over: true });

// Kiểm tra một nét client gửi lên và trả về bản sạch. Không tin bất cứ trường nào khác.
export function cleanStroke(raw) {
  if (!raw || typeof raw !== 'object') fail('bad stroke');
  if (!FACE_COLORS.includes(raw.color)) fail('bad color');
  if (!FACE_WIDTHS.includes(raw.width)) fail('bad width');
  const pts = raw.points;
  if (!Array.isArray(pts) || pts.length < 2 || pts.length % 2) fail('bad points');
  if (pts.length > FACE_LIMITS.pointsPerStroke * 2) fail('stroke too long');
  if (!pts.every((v) => Number.isInteger(v) && v >= 0 && v <= FACE_SIZE)) fail('bad points');
  return { color: raw.color, width: raw.width, points: [...pts] };
}

// Thêm một nét của ghế `seat` lúc `now`. Trả về { session, stroke } mới; không đổi session cũ.
export function addStroke(session, seat, raw, now) {
  if (faceOver(session, now)) fail('time is up');
  if (seat === session.loser) fail('the loser cannot draw');
  if (!session.artists.includes(seat)) fail('you are not drawing');
  const used = session.counts[seat] ?? 0;
  if (used >= FACE_LIMITS.strokesPerArtist) fail('too many strokes');
  const stroke = { n: session.strokes.length, seat, ...cleanStroke(raw) };
  return {
    session: { ...session, strokes: [...session.strokes, stroke], counts: { ...session.counts, [seat]: used + 1 } },
    stroke,
  };
}
