import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanStroke, FACE_LIMITS } from '@tet/phom-shared';
import {
  COLOR_NAMES, FACE_COLORS, FACE_WIDTHS, faceFileName, faceImageUrl, faceRawName, faceRole, mergeStroke, secondsLeft,
  StrokeBuffer, toFaceCoord, WIDTH_NAMES,
} from '../src/face-ui.js';

const room = (phase) => ({
  id: 'x', phase, host: 0,
  members: [{ seat: 0, name: 'An' }, { seat: 1, name: 'Bot 2', isBot: true }, { seat: 2, name: 'Chi' }, { seat: 3, name: 'Dũng' }],
});
const face = { loser: 3, artists: [0, 1, 2], over: false, remainingMs: 9000, strokes: [] };

test('mỗi màu và cỡ bút có tên đọc được', () => {
  assert.equal(COLOR_NAMES.length, FACE_COLORS.length);
  assert.equal(WIDTH_NAMES.length, FACE_WIDTHS.length);
  assert.equal(faceImageUrl(3), '/sprites/ba-noi/face.webp');
  assert.equal(faceRawName(0), 'assets/raw/ao-dai_face.png');
});

test('vai trò: người bét chỉ xem, người khác vẽ trong pha draw-face', () => {
  assert.equal(faceRole({ room: room('playing'), you: 0, face: null }), null);
  const artist = faceRole({ room: room('draw-face'), you: 0, face });
  assert.equal(artist.canDraw, true);
  assert.equal(artist.loserName, 'Dũng');
  assert.deepEqual(artist.artistNames, ['An', 'Chi'], 'bot không vẽ nên không kể tên');
  const loser = faceRole({ room: room('draw-face'), you: 3, face });
  assert.equal(loser.isLoser, true);
  assert.equal(loser.canDraw, false);
  assert.equal(faceRole({ room: room('finished'), you: 0, face: { ...face, over: true } }).canDraw, false, 'hết giờ thì thôi vẽ');
});

test('tọa độ con trỏ -> 0..1000, kẹp trong khung', () => {
  const rect = { left: 10, top: 20, width: 200, height: 200 };
  assert.deepEqual(toFaceCoord(110, 120, rect), [500, 500]);
  assert.deepEqual(toFaceCoord(-50, 999, rect), [0, 1000]);
});

test('nét dài được cắt thành các đoạn nối nhau và đều qua được kiểm tra của server', () => {
  const buf = new StrokeBuffer(4);
  buf.start([0, 0]);
  assert.equal(buf.add([0, 0]), null, 'bỏ điểm trùng');
  assert.equal(buf.add([1, 1]), null);
  assert.equal(buf.add([2, 2]), null);
  const full = buf.add([3, 3]);
  assert.deepEqual(full, [0, 0, 1, 1, 2, 2, 3, 3]);
  assert.equal(buf.flush(), null, 'không có điểm mới thì không gửi');
  buf.add([4, 4]);
  assert.deepEqual(buf.end(), [3, 3, 4, 4], 'đoạn sau nối từ điểm cuối đoạn trước');
  assert.equal(buf.end(), null);
  // Chạm một cái (không di chuyển) vẫn là một chấm.
  buf.start([7, 8]);
  assert.deepEqual(buf.end(), [7, 8]);
  // Đoạn mặc định không vượt giới hạn của server.
  const big = new StrokeBuffer();
  big.start([0, 0]);
  let chunk = null;
  for (let i = 1; !chunk; i += 1) chunk = big.add([i, i]);
  assert.equal(chunk.length, FACE_LIMITS.pointsPerStroke * 2);
  assert.doesNotThrow(() => cleanStroke({ color: FACE_COLORS[0], width: FACE_WIDTHS[0], points: chunk }));
});

test('gộp nét từ server: bỏ trùng, giữ thứ tự', () => {
  let list = [];
  for (const n of [1, 0, 1, 2]) list = mergeStroke(list, { n });
  assert.deepEqual(list.map((s) => s.n), [0, 1, 2]);
});

test('đồng hồ và tên file PNG', () => {
  assert.equal(secondsLeft(10_000, 0), 10);
  assert.equal(secondsLeft(10_000, 9_001), 1);
  assert.equal(secondsLeft(10_000, 12_000), 0);
  assert.equal(faceFileName('Đặng Thị Ánh'), 'mat-dang-thi-anh.png');
  assert.equal(faceFileName('!!!'), 'mat-nguoi-bet.png');
});
