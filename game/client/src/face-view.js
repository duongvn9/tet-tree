// Khung vẽ mặt người bét (DOM + canvas 2D). Dựng một lần, cập nhật theo state, không bị render lại xóa mất nét.
// Nền là ảnh mặt (PROMPTS.md mục A3) nếu có; chưa có thì PLACEHOLDER hình oval ghi rõ tên file cần đặt.
// Mask: nét vẽ chỉ hiện trong vùng mặt (phần không trong suốt của ảnh, hoặc hình oval khi chưa có ảnh).
import {
  COLOR_NAMES, FACE_COLORS, FACE_WIDTHS, faceFileName, faceImageUrl, faceRawName, faceRole, mergeStroke, secondsLeft,
  StrokeBuffer, toFaceCoord, WIDTH_NAMES,
} from './face-ui.js';

const PX = 800; // độ phân giải canvas và ảnh PNG xuất ra
const SEND_EVERY_MS = 80;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const images = new Map(); // seat -> Promise<HTMLImageElement | null>
function loadFace(seat) {
  if (!images.has(seat)) {
    images.set(seat, new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = faceImageUrl(seat);
    }));
  }
  return images.get(seat);
}

// Ảnh mặt đặt vừa khung vuông, giữ tỉ lệ.
const fit = (img) => {
  const k = Math.min(PX / img.width, PX / img.height);
  const w = img.width * k; const h = img.height * k;
  return [(PX - w) / 2, (PX - h) / 2, w, h];
};
const ovalPath = (ctx) => { ctx.beginPath(); ctx.ellipse(PX / 2, PX * 0.5, PX * 0.33, PX * 0.42, 0, 0, Math.PI * 2); };

function drawStroke(ctx, { color, width, points }) {
  const k = PX / 1000;
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width * k;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (points.length === 2) { ctx.beginPath(); ctx.arc(points[0] * k, points[1] * k, (width * k) / 2, 0, Math.PI * 2); ctx.fill(); return; }
  ctx.beginPath(); ctx.moveTo(points[0] * k, points[1] * k);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i] * k, points[i + 1] * k);
  ctx.stroke();
}

export function createFaceView(root, { sendStroke, onClose, onLeave, toast }) {
  root.innerHTML = `
    <div class="modal face" role="dialog" aria-modal="true" aria-labelledby="ftitle" hidden><div class="box">
      <div class="modal-emote-tools" data-emote-mount></div>
      <div class="face-head"><h1 id="ftitle" tabindex="-1"></h1><span class="timer" id="ftimer" aria-hidden="true"></span></div>
      <p class="muted" id="fsub" aria-live="polite"></p>
      <canvas id="fcanvas" width="${PX}" height="${PX}" role="img"></canvas>
      <div class="face-tools" id="ftools">
        <div class="swatches" role="group" aria-label="Màu bút">${FACE_COLORS.map((c, i) => `
          <button class="swatch" data-color="${c}" style="--c:${c}" aria-label="${COLOR_NAMES[i]}" aria-pressed="${i === 1}"></button>`).join('')}</div>
        <div class="widths" role="group" aria-label="Cỡ bút">${FACE_WIDTHS.map((w, i) => `
          <button class="btn ghost small" data-width="${w}" aria-pressed="${i === 1}">${WIDTH_NAMES[i]}</button>`).join('')}</div>
      </div>
      <div class="row">
        <button class="btn gold" id="fsave">Tải ảnh PNG</button>
        <button class="btn ghost" id="fclose">Xem bảng điểm</button>
        <button class="btn ghost" id="face-leave" type="button">Rời phòng</button>
      </div>
    </div></div>`;
  const modal = root.querySelector('.modal');
  const title = root.querySelector('#ftitle');
  const close = root.querySelector('#fclose');
  const save = root.querySelector('#fsave');
  const leave = root.querySelector('#face-leave');
  const canvas = root.querySelector('#fcanvas');
  const ctx = canvas.getContext('2d');
  const layer = document.createElement('canvas'); // lớp nét vẽ, cắt theo mask rồi mới chồng lên nền
  layer.width = layer.height = PX;
  const lctx = layer.getContext('2d');

  let state = null; let role = null;
  let strokes = []; let pending = []; // pending: đoạn mình đã gửi, chờ server phát lại
  let img = null; let imgSeat = null;
  let deadline = 0;
  let pen = { color: FACE_COLORS[1], width: FACE_WIDTHS[1] };
  const buffer = new StrokeBuffer();
  let drawing = false; let sendTimer = null; let dirty = true; let raf = 0; let wasDrawing = false;

  function paint() {
    ctx.clearRect(0, 0, PX, PX);
    ctx.fillStyle = '#fff6e0'; ctx.fillRect(0, 0, PX, PX);
    if (img) ctx.drawImage(img, ...fit(img));
    else if (role) {
      ovalPath(ctx); ctx.fillStyle = '#f2c9a0'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#8a1a1f'; ctx.stroke();
      ctx.fillStyle = '#8a1a1f'; ctx.textAlign = 'center'; ctx.font = '600 26px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('PLACEHOLDER: chưa có ảnh mặt', PX / 2, PX - 44);
      ctx.font = '22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText(`cần đặt ${faceRawName(role.loser)}`, PX / 2, PX - 16);
    }
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, PX, PX);
    for (const s of strokes) drawStroke(lctx, s);
    for (const s of pending) drawStroke(lctx, s);
    if (drawing && buffer.live.length) drawStroke(lctx, { ...pen, points: buffer.live });
    lctx.globalCompositeOperation = 'destination-in'; // mask: chỉ giữ phần nằm trên mặt
    if (img) lctx.drawImage(img, ...fit(img)); else { ovalPath(lctx); lctx.fillStyle = '#000'; lctx.fill(); }
    ctx.drawImage(layer, 0, 0);
  }

  function tick() {
    raf = requestAnimationFrame(tick);
    if (role?.drawing) root.querySelector('#ftimer').textContent = `${secondsLeft(deadline, performance.now())}s`;
    if (dirty) { dirty = false; paint(); }
  }

  async function send(points) {
    if (!points) return;
    const chunk = { ...pen, points };
    pending.push(chunk); dirty = true;
    const ack = await sendStroke(chunk);
    if (!ack?.ok) {
      pending = pending.filter((c) => c !== chunk); dirty = true;
      toast(ack?.error);
      stopDrawing();
    }
  }

  function stopDrawing() {
    if (!drawing) return;
    drawing = false; clearInterval(sendTimer); sendTimer = null;
    void send(buffer.end());
  }

  const point = (e) => toFaceCoord(e.clientX, e.clientY, canvas.getBoundingClientRect());
  canvas.addEventListener('pointerdown', (e) => {
    if (!role?.canDraw) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    drawing = true; buffer.start(point(e)); dirty = true;
    sendTimer = setInterval(() => void send(buffer.flush()), SEND_EVERY_MS);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    for (const ev of e.getCoalescedEvents?.() ?? [e]) { const full = buffer.add(point(ev)); if (full) void send(full); }
    dirty = true;
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, stopDrawing);

  root.addEventListener('click', (e) => {
    const c = e.target.closest('[data-color]'); const w = e.target.closest('[data-width]');
    if (c) { pen = { ...pen, color: c.dataset.color }; root.querySelectorAll('[data-color]').forEach((b) => b.setAttribute('aria-pressed', String(b === c))); }
    if (w) { pen = { ...pen, width: Number(w.dataset.width) }; root.querySelectorAll('[data-width]').forEach((b) => b.setAttribute('aria-pressed', String(b === w))); }
  });
  close.onclick = onClose;
  leave.onclick = onLeave;
  save.onclick = () => {
    paint();
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = faceFileName(role?.loserName);
    a.click();
  };

  function update(next, { open, leaveDisabled }) {
    state = next;
    role = faceRole(state);
    if (!role || !open) { modal.hidden = true; stopDrawing(); pending = []; cancelAnimationFrame(raf); raf = 0; return; }
    // State đầy đủ luôn chứa mọi nét tới lúc đó (socket giữ thứ tự), nên lấy nguyên danh sách.
    strokes = [...state.face.strokes];
    if (role.drawing) deadline = performance.now() + state.face.remainingMs;
    if (!role.canDraw) stopDrawing();
    if (imgSeat !== role.loser) {
      imgSeat = role.loser; img = null;
      loadFace(role.loser).then((found) => { if (imgSeat === role?.loser) { img = found; dirty = true; } });
    }

    const you = role.isLoser ? 'bạn' : role.loserName;
    title.textContent = role.drawing ? `Vẽ lên mặt ${you}!` : `Mặt ${you} sau ván này`;
    const who = role.artistNames.length ? role.artistNames.join(', ') : 'không ai (chỉ có bot)';
    root.querySelector('#fsub').textContent = role.isLoser
      ? (role.drawing ? `Bạn bét. ${who} đang vẽ lên mặt bạn.` : 'Bạn bét ván này.')
      : role.canDraw ? 'Kéo ngón tay hoặc chuột trên mặt để vẽ. Nét ngoài mặt sẽ không hiện.'
        : role.drawing ? `${who} đang vẽ.` : `Người vẽ: ${who}. ${role.strokeCount} nét.`;
    root.querySelector('#ftimer').hidden = !role.drawing;
    root.querySelector('#ftools').hidden = !role.canDraw;
    save.hidden = close.hidden = role.drawing;
    leave.disabled = leaveDisabled;
    canvas.classList.toggle('can-draw', role.canDraw);
    canvas.setAttribute('aria-label', `Mặt của ${role.loserName}${role.strokeCount ? `, đã có ${role.strokeCount} nét vẽ` : ''}`);
    const justOpened = modal.hidden || wasDrawing; // mở khung, hoặc vừa hết giờ
    modal.hidden = false;
    wasDrawing = role.drawing;
    if (justOpened) (role.drawing ? title : save).focus({ preventScroll: true });
    dirty = true;
    if (!raf) raf = requestAnimationFrame(tick);
  }

  // Nét server vừa phát. Nét của chính mình thì bỏ một đoạn đang chờ tương ứng.
  function addStroke(stroke) {
    strokes = mergeStroke(strokes, stroke);
    if (stroke.seat === state?.you) pending.shift();
    dirty = true;
  }

  function destroy() { stopDrawing(); cancelAnimationFrame(raf); root.innerHTML = ''; }
  return { update, addStroke, destroy };
}
