// Vẽ bàn chơi bằng PixiJS, bố cục như một bàn phỏm thật: bàn oval ở giữa, ba người ngồi quanh (trên, trái, phải),
// mình ở dưới. Mỗi người có khung nhân vật, tên, số lá trên tay; bài đã đánh, lá đã ăn và phỏm đã hạ nằm phía trước họ,
// hướng vào giữa bàn; nọc ở tâm. Bài trên tay mình, lời nhắc và các nút nằm ở DOM (main.js).
// Mặt bàn, mặt sau và mặt lá bài dùng ảnh nếu có (/sprites/ui, /sprites/cards), không thì vẽ bằng code.
import { Application, Assets, Container, Graphics, Sprite, Text } from 'pixi.js';
import { characterForSeat, transientsFromEvents } from './animation.js';
import { cardImageUrl, loadCardArt } from './card-art.js';
import { CharacterView } from './characters.js';
import { at } from './paths.js';
import { phoneLandscape } from './mobile.js';
import { TURN_MS } from '@tet/phom-shared';
import { characterState, isRedCard, POSITIONS, rankLabel, relativePosition, SUIT_SYMBOL } from './ui-state.js';

const COLORS = {
  felt: 0x8e1219, rim: 0x5a2a12, rimLight: 0x8a4a22, gold: 0xe8b23a, cream: 0xfff6e0, paper: 0xfffaf0,
  ink: 0x2a1a12, red: 0xc0141c, back: 0xa3131a, eat: 0x37d67a, shade: 0x000000,
};
const FONT = '"Plus Jakarta Sans", system-ui, "Segoe UI", sans-serif';
const DISCARD_LIMIT = 4;
const CARD_ASPECT = 1.4;
const CARD_OVERLAP_STEP = 0.62;
const DECK_SCALE = 1.25;
const DECK_FAN = 4.5;
const TABLE_GAP = 12;
const LABEL_HEIGHT = 14;
const LABEL_GAP = 4;
// Điện thoại nằm ngang: hàng nút trên bàn cao 40, nhóm Tự hạ và xếp bài bên trái rộng chừng này (style.css).
const PHONE_BUTTONS = 44;
const PHONE_TOOLS_W = 224;
const art = { back: null, felt: null, faces: new Map() }; // texture ảnh; null/thiếu = vẽ bằng code

async function loadArt() {
  const load = (url) => Assets.load(url).catch(() => null);
  // Chữ trên canvas không tự vẽ lại khi font về sau, nên chờ cả phần chữ thường (a) lẫn chữ Việt (ă).
  const font = document.fonts.load('600 12px "Plus Jakarta Sans"', 'aă').catch(() => null);
  [art.back, art.felt] = await Promise.all([load(at('/sprites/ui/cardback.webp')), load(at('/sprites/ui/felt.webp'))]);
  await font;
  const faces = await loadCardArt();
  await Promise.all([...faces].map(async (key) => {
    const tex = await load(at(`/sprites/cards/${key}.webp`));
    if (tex) art.faces.set(key, tex);
  }));
}

const text = (value, size, fill = COLORS.cream, weight = '600') =>
  new Text({ text: value, style: { fontFamily: FONT, fontSize: size, fill, fontWeight: weight } });

// Một lá ngửa. Có ảnh thì dùng ảnh, không thì vẽ: số và chất ở góc, chất lớn (hoặc chữ J Q K) ở giữa.
export function drawCard(card, w, h, { glow = null } = {}) {
  const c = new Container();
  const r = Math.max(3, w * 0.09);
  const url = cardImageUrl(card);
  const tex = url && art.faces.get(url.split('/').pop().replace('.webp', ''));
  if (tex) {
    const s = new Sprite(tex); s.setSize(w, h); c.addChild(s);
  } else {
    c.addChild(new Graphics().roundRect(0, 0, w, h, r).fill(COLORS.paper).stroke({ width: 1, color: 0x8a7a66 }));
    const color = isRedCard(card) ? COLORS.red : COLORS.ink;
    const rank = text(rankLabel(card.rank), Math.round(h * 0.24), color, '700');
    rank.position.set(w * 0.08, h * 0.02);
    const small = text(SUIT_SYMBOL[card.suit], Math.round(h * 0.2), color, '400');
    small.position.set(w * 0.09, h * 0.24);
    const face = card.rank > 10 ? text(rankLabel(card.rank), Math.round(h * 0.42), color, '700') : text(SUIT_SYMBOL[card.suit], Math.round(h * 0.42), color, '400');
    face.anchor.set(0.5); face.position.set(w * 0.58, h * 0.64);
    c.addChild(rank, small, face);
  }
  if (glow !== null) c.addChild(new Graphics().roundRect(-1, -1, w + 2, h + 2, r + 1).stroke({ width: 3, color: glow }));
  return c;
}

export function drawCardBack(w, h) {
  const c = new Container();
  if (art.back) { const s = new Sprite(art.back); s.setSize(w, h); c.addChild(s); return c; }
  c.addChild(new Graphics().roundRect(0, 0, w, h, Math.max(3, w * 0.09)).fill(COLORS.back).stroke({ width: 1, color: COLORS.gold }));
  c.addChild(new Graphics().roundRect(w * 0.14, h * 0.1, w * 0.72, h * 0.8, 2).stroke({ width: 1, color: COLORS.gold }));
  return c;
}

const rowFactor = (n) => 1 + (n - 1) * CARD_OVERLAP_STEP;

// Một dãy lá chồng lên nhau. `glowAt(i)` cho màu viền của lá thứ i (hoặc null).
function cardRow(cards, w, h, glowAt = () => null) {
  const row = new Container();
  cards.forEach((card, i) => {
    const node = drawCard(card, w, h, { glow: glowAt(i) });
    node.x = i * w * CARD_OVERLAP_STEP;
    row.addChild(node);
  });
  return row;
}

// Các phỏm chung một nhãn, từng nhóm vẫn có khoảng cách và viền riêng.
function labeledRows(lines, lane, cardW) {
  const strip = new Container();
  const groups = lines.map((line, i) => {
    const tag = line.label === lines[i - 1]?.label ? null : text(line.label, 10, COLORS.ink, '700');
    return { ...line, tag, labelWidth: tag ? tag.width + 8 : 0, factor: rowFactor(line.cards.length) };
  });
  const groupGap = 8;
  const groupWidth = (group, w) => Math.max(group.labelWidth, group.factor * w);
  const widthAt = (line, w) => (line.length - 1) * groupGap + line.reduce((sum, g) => sum + groupWidth(g, w), 0);
  const heightAt = (w) => LABEL_HEIGHT + LABEL_GAP + w * CARD_ASPECT;
  const maxW = lane.right - lane.left;
  const widthLimit = (w) => {
    return lane.halfWidth ? Math.min(maxW, lane.halfWidth(lane.top + heightAt(w)) * 2) : maxW;
  };
  const fit = (rows) => {
    const rowH = (lane.bottom - lane.top - (rows.length - 1) * groupGap) / rows.length;
    let w = Math.max(1, Math.floor(Math.min(cardW, (rowH - LABEL_HEIGHT - LABEL_GAP) / CARD_ASPECT)));
    while (w > 1 && rows.some((line) => widthAt(line, w) > widthLimit(w))) w -= 1;
    return w;
  };
  let rows = [groups];
  let w = fit(rows);
  if (lane.wrap && w < cardW) {
    for (let i = 1; i < groups.length; i += 1) {
      const split = [groups.slice(0, i), groups.slice(i)];
      const splitW = fit(split);
      if (splitW > w) { w = splitW; rows = split; }
    }
  }
  const totalH = rows.length * heightAt(w) + (rows.length - 1) * groupGap;
  let y = lane.halfWidth || lane.fromTop ? lane.top : (lane.top + lane.bottom - totalH) / 2;
  for (const line of rows) {
    let x = lane.left;
    if (lane.align === 'center') x += (maxW - widthAt(line, w)) / 2;
    if (lane.align === 'right') x = lane.right - widthAt(line, w);
    for (const group of line) {
      if (group.tag) {
        const bg = new Graphics().roundRect(x, y, group.labelWidth, LABEL_HEIGHT, 7)
          .fill(group.label === 'Ăn' ? COLORS.gold : COLORS.cream);
        group.tag.position.set(x + 4, y);
        strip.addChild(bg, group.tag);
      }
      const row = cardRow(group.cards, w, w * CARD_ASPECT, group.glowAt);
      row.position.set(x, y + LABEL_HEIGHT + LABEL_GAP);
      strip.addChild(row);
      x += groupWidth(group, w) + groupGap;
    }
    y += heightAt(w) + groupGap;
  }
  return strip;
}

// Điểm trên viền hình vuông bo góc, đi theo kim đồng hồ từ giữa cạnh trên; `t` từ 0 đến 1 là đúng một vòng.
const RING_POINTS = 120;
export function ringPoint(half, radius, t) {
  const r = Math.min(radius, half); // khung nhỏ hơn góc bo (điện thoại nằm ngang) thì viền thành hình tròn
  const side = 2 * (half - r); const arc = (Math.PI * r) / 2;
  let d = t * 4 * (side + arc) + side / 2; // tính từ đầu cạnh trên
  const turn = Math.floor(d / (side + arc)); d -= turn * (side + arc);
  const a = Math.max(0, d - side) / r;
  const x = Math.min(d, side) - side / 2 + r * Math.sin(a); const y = -half + r * (1 - Math.cos(a));
  return [[x, y], [-y, x], [-x, -y], [y, -x]][turn % 4];
}
// Viền đếm giờ: hụt dần theo kim đồng hồ, `left` là phần thời gian còn lại (0 đến 1).
function drawRing(g, half, r, left) {
  g.clear();
  if (left <= 0) return;
  g.moveTo(...ringPoint(half, r, 1 - left));
  for (let i = Math.floor((1 - left) * RING_POINTS) + 1; i <= RING_POINTS; i += 1) g.lineTo(...ringPoint(half, r, i / RING_POINTS));
  if (left === 1) g.closePath();
  g.stroke({ width: 4, color: COLORS.gold, cap: 'round', join: 'round' });
}

// Khung tên dưới nhân vật và huy hiệu số lá trên tay ở góc khung.
function nameplate(name, width, isTurn) {
  const c = new Container();
  const label = text(name, 12, isTurn ? COLORS.ink : COLORS.cream);
  label.style.wordWrap = false;
  const w = Math.min(width + 24, Math.max(width, label.width + 14));
  c.addChild(new Graphics().roundRect(-w / 2, 0, w, 20, 10).fill({ color: isTurn ? COLORS.gold : 0x2a0a0c, alpha: 0.92 })
    .stroke({ width: 1, color: COLORS.gold }));
  if (label.width > w - 10) label.scale.set((w - 10) / label.width);
  label.anchor.set(0.5, 0.5); label.position.set(0, 10);
  c.addChild(label);
  return c;
}
// Mặt sau có số ở giữa: phủ đúng màu đỏ của ảnh lên hoa mai để số không đè lên hoa.
function drawPlainBack(w, h) {
  const c = drawCardBack(w, h);
  if (art.back) c.addChild(new Graphics().rect(w * 0.22, h * 0.3, w * 0.56, h * 0.4).fill(0xc4010c));
  return c;
}
function countBadge(n, size) {
  const c = new Container();
  const w = size * 0.36; const h = w * 1.4;
  c.addChild(drawPlainBack(w, h));
  const t = text(String(n), Math.round(w * 0.62), COLORS.cream, '700');
  t.anchor.set(0.5); t.position.set(w / 2, h / 2);
  t.style.stroke = { color: COLORS.ink, width: 3 };
  c.addChild(t);
  return c;
}

export async function createTable(el, onLayout = () => {}) {
  const app = new Application();
  await loadArt();
  await app.init({
    resizeTo: el, antialias: true, backgroundAlpha: 0,
    resolution: Math.min(window.devicePixelRatio || 1, 2), autoDensity: true,
  });
  app.canvas.setAttribute('aria-hidden', 'true');
  el.prepend(app.canvas);
  const centerUi = el.querySelector('.center-ui');
  const landscapeMedia = matchMedia(phoneLandscape);
  const anchors = new Map();
  let deckCenter;
  let last = null;
  let ring = null; // viền đếm giờ của người đang tới lượt: { g, half, end, left }
  const board = new Container(); // dựng lại mỗi state
  const charLayer = new Container(); // nhân vật giữ nguyên để hoạt ảnh chạy liên tục
  const top = new Container(); // khung tên, số lá: vẽ trên nhân vật
  app.stage.addChild(board, charLayer, top);
  const chars = new Map(); // seat -> CharacterView
  if (import.meta.env?.DEV) window.__phomChars = chars; // chỉ để kiểm tra khi dev, không có trong bản build
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  app.ticker.add(() => {
    const now = performance.now();
    chars.forEach((c) => c.update(now, Boolean(reduced?.matches)));
    if (ring) {
      // Chỉ vẽ lại khi viền ngắn đi thấy được; ai tắt chuyển động thì viền nhích từng giây như đồng hồ.
      const steps = reduced?.matches ? TURN_MS / 1000 : 600;
      const left = ring.end ? Math.ceil(Math.min(1, Math.max(0, (ring.end - now) / TURN_MS)) * steps) / steps : 1;
      if (left !== ring.left) { ring.left = left; drawRing(ring.g, ring.half, 14, left); }
    }
  });
  const charFor = (seat) => {
    if (!chars.has(seat)) { const c = new CharacterView(characterForSeat(seat)); chars.set(seat, c); charLayer.addChild(c.view); }
    return chars.get(seat);
  };

  function renderSeat({ player, member, pos, place, size, isTurn, pose, showCount, turnEnd }) {
    const { ax, ay } = place;
    const opensLeft = pos === 'right';
    anchors.set(player.seat, {
      x: ax + (opensLeft ? -1 : 1) * (size / 2 + 8),
      y: ay - size * 0.18,
      opensLeft,
    });
    const frame = new Graphics().roundRect(ax - size / 2 - 3, ay - size / 2 - 3, size + 6, size + 6, 14)
      .fill({ color: 0x2a0a0c, alpha: 0.9 }).stroke({ width: 2, color: 0x9a6a3a });
    board.addChild(frame);
    if (isTurn) {
      const g = new Graphics();
      g.position.set(ax, ay);
      board.addChild(g);
      ring = { g, half: size / 2 + 3, end: member?.isBot ? 0 : turnEnd }; // bot đánh ngay nên viền đứng yên
    }
    const ch = charFor(player.seat);
    ch.view.visible = true;
    ch.setSize(size);
    ch.view.position.set(ax - size / 2, ay - size / 2);
    ch.setBase(pose);
    const flags = member?.isBot ? ' · bot' : member && !member.connected ? ' · mất mạng' : '';
    const plate = nameplate(`${member?.name ?? `Ghế ${player.seat + 1}`}${flags}`, size, isTurn);
    plate.position.set(ax, ay + size / 2 + 2);
    top.addChild(plate);
    if (showCount) {
      const badge = countBadge(player.handCount, size);
      badge.position.set(opensLeft ? ax - size / 2 - 6 : ax + size / 2 - size * 0.36 + 6, ay + 4);
      top.addChild(badge);
    }
  }

  function renderPoker({ room, game, you }, { W, H, cx, cy, landscape, turnEnd }) {
    const tight = landscape || (H < 380 && W > H * 1.4);
    const size = Math.max(24, Math.min(96, H * (tight ? 0.165 : 0.19), W * 0.15));
    const side = Math.max(size / 2 + 12, W * 0.15);
    const upper = (tight ? 5 : 8) + size / 2;
    const lower = H - size / 2 - 62;
    const places = tight ? {
      top: { ax: W - side, ay: upper }, right: { ax: W - side, ay: lower },
      left: { ax: side, ay: upper }, bottom: { ax: side, ay: lower },
    } : {
      top: { ax: cx, ay: upper }, right: { ax: W - side, ay: cy - size * 0.28 },
      left: { ax: side, ay: cy - size * 0.28 }, bottom: { ax: cx, ay: lower },
    };
    const positions = game.players.length === 2 ? ['bottom', 'top']
      : game.players.length === 3 ? ['bottom', 'right', 'left'] : POSITIONS;
    const players = [...game.players].sort((a, b) => relativePosition(a.seat, you) - relativePosition(b.seat, you));
    const winners = new Set(game.result?.payouts.map(({ seat }) => seat));

    players.forEach((player, index) => {
      const pos = positions[index];
      const place = places[pos];
      const isTurn = game.turn === player.seat;
      const pose = winners.has(player.seat) ? 'laugh' : isTurn ? 'hold' : 'idle';
      renderSeat({
        player, pos, place, size, isTurn, pose, turnEnd,
        member: room.members.find((member) => member.seat === player.seat),
        showCount: player.seat !== you && !player.folded && player.handCount > 0 && game.phase === 'play',
      });
      const role = player.seat === game.smallBlind ? 'SB' : player.seat === game.bigBlind ? 'BB' : '';
      const marks = [player.seat === game.button ? 'D' : '', role].filter(Boolean).join(' / ');
      const info = player.folded ? `Bỏ bài · ${player.stack.toLocaleString('vi-VN')}` : !player.handCount ? 'Nghỉ'
        : game.phase === 'play' && !player.stack ? 'Tất tay' : `${player.stack.toLocaleString('vi-VN')} chip`;
      const label = text([marks, info].filter(Boolean).join(' · '), tight ? 10 : 12, COLORS.cream);
      label.anchor.set(0.5, 0);
      label.position.set(place.ax, place.ay + size / 2 + 24);
      label.style.stroke = { color: COLORS.ink, width: 3 };
      top.addChild(label);
      if (player.streetBet && game.phase === 'play') {
        const bet = text(`Cược ${player.streetBet.toLocaleString('vi-VN')}`, tight ? 10 : 12, COLORS.gold);
        bet.anchor.set(0.5, 0);
        bet.position.set(place.ax, label.y + label.height + 1);
        bet.style.stroke = { color: COLORS.ink, width: 3 };
        top.addChild(bet);
      }
    });

    const gap = tight ? 4 : 6;
    const cardW = Math.max(18, Math.min(64, (W * 0.48 - gap * 4) / 5, H * 0.16));
    const cardH = cardW * CARD_ASPECT;
    const first = cx - (cardW * 5 + gap * 4) / 2;
    for (let i = 0; i < 5; i += 1) {
      const card = game.board[i];
      const node = card ? drawCard(card, cardW, cardH)
        : new Graphics().roundRect(0, 0, cardW, cardH, 5).stroke({ width: 1, color: COLORS.gold, alpha: 0.48 });
      node.position.set(first + i * (cardW + gap), cy - cardH / 2);
      board.addChild(node);
    }
    const pot = text(`Pot ${game.pot.toLocaleString('vi-VN')}`, tight ? 13 : 17, COLORS.cream);
    pot.anchor.set(0.5, 0);
    pot.position.set(cx, cy + cardH / 2 + 6);
    pot.style.stroke = { color: COLORS.ink, width: 3 };
    board.addChild(pot);
  }

  // events: kết quả detectEvents(view trước, view mới) -> hoạt ảnh bốc/ăn/đánh ngắn.
  function render(state, ui, events = []) {
    last = [state, ui];
    for (const layer of [board, top]) layer.removeChildren().forEach((c) => c.destroy({ children: true }));
    anchors.clear();
    ring = null;
    const { room, game, you } = state ?? {};
    if (!game) return;
    chars.forEach((character) => { character.view.visible = false; });
    transientsFromEvents(events, performance.now()).forEach((t) => charFor(t.seat).play(t.state, t.start));
    const landscape = landscapeMedia.matches;
    const W = app.screen.width;
    const fullH = app.screen.height;
    // Điện thoại nằm ngang: bàn Phỏm vẽ cả sau bài trên tay, còn mọi thứ trên bàn xếp trong phần phía trên bài.
    const dockH = landscape ? el.parentElement.querySelector('.dock')?.offsetHeight ?? 0 : 0;
    const H = fullH - dockH;
    const m = Math.min(W, H);

    // Bàn oval: viền gỗ, chỉ vàng, mặt nỉ đỏ (ảnh nếu có).
    const cx = W / 2; const cy = H * 0.5;
    deckCenter = { x: cx, y: cy };
    const rx = W * 0.47; const ry = fullH * 0.45; const ovalY = fullH / 2;
    board.addChild(new Graphics().ellipse(cx, ovalY + 4, rx, ry).fill({ color: COLORS.shade, alpha: 0.35 }));
    board.addChild(new Graphics().ellipse(cx, ovalY, rx, ry).fill(COLORS.rim).stroke({ width: 2, color: COLORS.rimLight }));
    const inset = Math.max(8, m * 0.03);
    const feltShape = new Graphics().ellipse(cx, ovalY, rx - inset, ry - inset).fill(COLORS.felt);
    board.addChild(feltShape);
    if (art.felt) {
      const felt = new Sprite(art.felt);
      const k = Math.max((rx * 2) / felt.texture.width, (ry * 2) / felt.texture.height);
      felt.scale.set(k); felt.position.set(cx - (felt.texture.width * k) / 2, ovalY - (felt.texture.height * k) / 2);
      const mask = new Graphics().ellipse(cx, ovalY, rx - inset, ry - inset).fill(0xffffff);
      felt.mask = mask;
      board.addChild(felt, mask);
    }
    board.addChild(new Graphics().ellipse(cx, ovalY, rx - inset, ry - inset).stroke({ width: 2, color: COLORS.gold, alpha: 0.8 }));

    if (room.gameType === 'poker') {
      renderPoker(state, { W, H, cx, cy, landscape, turnEnd: ui.turnEnd });
      onLayout();
      return;
    }

    const pad = landscape ? 4 : 8;
    const sidePad = landscape ? 14 : pad;
    const nameH = 22;
    const A = Math.round(landscape ? Math.min(48, H * 0.235) : Math.min(H * 0.22, Math.max(54, Math.min(104, m * 0.17))));
    const topSeatBottom = pad + A + nameH;
    const rowFactor4 = rowFactor(DISCARD_LIMIT);
    const feltRx = rx - inset;
    const feltRy = ry - inset;
    const gap = landscape ? 8 : TABLE_GAP;
    // Chừa chỗ cho hai hàng bên nọc và một dải Ăn/Phỏm dưới tên người ngồi trên.
    const fitW = (feltRx * 0.96 - gap - DECK_FAN - pad) / (rowFactor4 + DECK_SCALE / 2);
    const topDetailMinH = LABEL_HEIGHT + LABEL_GAP + 26;
    // Điện thoại nằm ngang: hàng bài trên, nọc và hàng bài dưới vừa đúng chiều cao bàn.
    const fitH = landscape ? (cy - 2 * gap) / (1 + DECK_SCALE / 2) : (cy - topSeatBottom - 2 * gap - DECK_FAN - topDetailMinH) / (1 + DECK_SCALE / 2);
    const sw = Math.max(1, Math.floor(Math.min(landscape ? Math.min(36, W * 0.045) : Math.max(28, Math.min(54, m * 0.085)), fitW, fitH / CARD_ASPECT)));
    const sh = Math.round(sw * CARD_ASPECT);
    const dw = Math.round(sw * DECK_SCALE);
    const dh = Math.round(dw * CARD_ASPECT);
    const deckTop = cy - dh / 2;
    // Điện thoại nằm ngang không đủ chỗ dưới nọc nên số lá ghi ngay trên nọc.
    const onDeck = landscape && game.deckCount > 0;
    const count = text(onDeck ? String(game.deckCount) : `Nọc ${game.deckCount}`, onDeck ? 17 : 12, COLORS.cream, onDeck ? '700' : '600');
    count.style.stroke = { color: COLORS.ink, width: 3 };
    count.anchor.set(0.5, landscape ? 0.5 : 0);
    count.position.set(cx, landscape ? cy : deckTop + dh + LABEL_GAP);

    const sideEdge = dw / 2 + DECK_FAN + gap;
    const discardLanes = {
      top: { x: cx, y: deckTop - DECK_FAN - gap - sh, align: 0.5 },
      left: { x: cx - sideEdge, y: cy - sh / 2, align: 1 },
      right: { x: cx + sideEdge, y: cy - sh / 2, align: 0 },
      bottom: { x: cx, y: count.y + count.height + gap, align: 0.5 },
    };
    if (landscape) {
      // Hàng trên và hàng dưới bắt đầu từ mép trái nọc rồi chạy sang phải, chừa bên trái cho phỏm.
      Object.assign(discardLanes.top, { x: cx - dw / 2, align: 0 });
      Object.assign(discardLanes.bottom, { x: cx - dw / 2, y: deckTop + dh + gap, align: 0 });
    }
    const controlsTop = discardLanes.bottom.y + sh + gap;
    el.style.setProperty('--center-ui-top', `${controlsTop}px`);
    el.style.setProperty('--center-ui-x', `${cx}px`);

    const halfFeltAt = (y) => feltRx * Math.sqrt(Math.max(0, 1 - ((y - cy) / feltRy) ** 2));
    const sideHandX = sidePad + A + gap;
    const sideDiscardX = discardLanes.left.x - sw * rowFactor4;
    const compact = !landscape && sideDiscardX - gap - sideHandX < 3 * sw;
    const detailH = sh + LABEL_HEIGHT + LABEL_GAP;
    const sideDetailH = detailH + (compact ? sh * 0.65 : 0);
    const sideDetailBottom = discardLanes.left.y - gap / 2;
    const sideAy = compact ? sideDetailBottom - sideDetailH - gap / 2 - nameH - A / 2
      : landscape ? Math.min(H - PHONE_BUTTONS - nameH - 4 - A / 2, Math.max(cy - A * 0.45, 46 + A / 2)) // giữa nút Rời và hàng nút
        : cy - A * 0.45;
    const sideDetailTop = compact ? sideDetailBottom - sideDetailH : sideAy - sideDetailH / 2;
    const sideDetailLeft = compact ? cx - halfFeltAt(sideDetailTop) + gap : sideHandX;
    const sideDetailRight = compact ? cx - sw * rowFactor4 / 2 - gap : sideDiscardX - gap;
    const sideDetails = {
      left: sideDetailLeft, right: sideDetailRight, top: sideDetailTop,
      bottom: sideDetailTop + sideDetailH, align: 'left', wrap: compact,
    };
    const bottomDetailTop = Math.min(H - pad - nameH - A, cy + feltRy * 0.45);
    const bottomDetailEnd = Math.min(bottomDetailTop + detailH, cy + feltRy - gap);
    const bottomDetailLeft = Math.max(sideHandX, cx - halfFeltAt(bottomDetailEnd) + gap);
    const controlsLeft = cx - (centerUi?.offsetWidth ?? 0) / 2;
    const controlsBottom = controlsTop + (centerUi?.offsetHeight ?? 0);
    const bottomDetails = {
      left: bottomDetailLeft, right: controlsLeft - gap, top: bottomDetailTop, bottom: bottomDetailEnd, align: 'left',
    };
    if (bottomDetails.right - bottomDetails.left < 3 * sw) {
      const belowControls = Math.max(H * 0.82, controlsBottom + gap / 2);
      const feltBottom = cy + feltRy - gap / 2;
      if (feltBottom - belowControls >= topDetailMinH) {
        Object.assign(bottomDetails, {
          left: sideHandX, right: W - sideHandX, top: belowControls, bottom: feltBottom, align: 'center',
          halfWidth: (y) => Math.max(0, halfFeltAt(y) - gap),
        });
      } else {
        // Khi nhiều nút Ăn xuống dòng, dùng phần nỉ bên trái hàng bài của mình.
        const end = discardLanes.bottom.y + sh;
        Object.assign(bottomDetails, {
          left: cx - halfFeltAt(end) + gap, right: cx - sw * rowFactor4 / 2 - gap,
          top: discardLanes.bottom.y, bottom: end, align: 'right',
        });
      }
    }
    const topDetailBottom = discardLanes.top.y - gap / 2;
    const topDetailHalfW = compact && sideDetailTop < topDetailBottom ? cx - sideDetailRight - gap / 2 : W * 0.23;
    const details = {
      top: { left: cx - topDetailHalfW, right: cx + topDetailHalfW, top: topSeatBottom + gap / 2, bottom: topDetailBottom, align: 'center', wrap: compact },
      left: sideDetails,
      right: { ...sideDetails, left: W - sideDetailRight, right: W - sideDetailLeft, align: 'right' },
      bottom: bottomDetails,
    };
    const eatable = game.lastDiscard;
    const canEatNow = ui.eatChoices?.length > 0;

    // Trên màn hình hẹp, nhấc hai ghế bên lên để dành chỗ cho bài ở phía trước.
    const mySeatLift = !landscape && W <= 540 ? 30 : 0;
    const places = {
      top: { ax: landscape ? W * 0.25 : cx, ay: pad + A / 2 },
      left: { ax: sidePad + A / 2, ay: sideAy },
      right: { ax: W - sidePad - A / 2, ay: sideAy },
      bottom: { ax: pad + A / 2, ay: H - pad - nameH - A / 2 - mySeatLift },
    };
    el.style.setProperty('--my-emote-x', `${places.bottom.ax}px`);
    el.style.setProperty('--my-emote-y', `${places.bottom.ay + A / 2 + nameH + 4}px`);
    if (landscape) {
      const rowLeft = cx - dw / 2;
      const rowRight = rowLeft + sw * rowFactor4 + gap;
      places.bottom = { ax: 41, ay: fullH - pad - nameH - A / 2 }; // bên trái bài trên tay
      // Nút đánh, hạ, bốc nằm giữa hàng bài mình đã đánh và nút biểu cảm ở góc phải.
      el.parentElement.style.setProperty('--actions-w', `${Math.max(216, W - 62 - rowRight)}px`);
      details.top = {
        left: places.top.ax + A / 2 + 12 + gap, right: rowLeft - gap,
        top: pad, bottom: discardLanes.left.y - 4, align: 'left', wrap: true,
      };
      details.left = {
        left: sidePad + A + 10 + gap, right: Math.min(PHONE_TOOLS_W, sideDiscardX - gap),
        top: topSeatBottom + 2, bottom: H - PHONE_BUTTONS - 2, align: 'left', wrap: true,
      };
      details.right = {
        left: cx + sideEdge + sw * rowFactor4 + gap, right: W - sidePad - A - 10 - gap,
        top: 46, bottom: H - PHONE_BUTTONS - 2, align: 'right', wrap: true, fromTop: true, // nút xếp hai hàng thì che bớt phía dưới
      };
      details.bottom = {
        left: PHONE_TOOLS_W + gap, right: rowLeft - gap,
        top: discardLanes.left.y + sh + 4, bottom: H - 4, align: 'right', wrap: true,
      };
    }

    for (const player of game.players) {
      const pos = POSITIONS[relativePosition(player.seat, you)];
      const place = places[pos];
      const member = room.members.find((x) => x.seat === player.seat);
      const isTurn = game.phase === 'play' && game.turn === player.seat;
      const isMe = pos === 'bottom';
      renderSeat({
        player, member, pos, place, size: A, isTurn, turnEnd: ui.turnEnd, pose: characterState(game, player.seat),
        showCount: !isMe && game.phase !== 'finished',
      });

      if (player.discards.length) {
        const discards = player.discards.slice(-DISCARD_LIMIT);
        const lane = discardLanes[pos];
        const row = cardRow(discards, sw, sh, (i) =>
          canEatNow && eatable?.seat === player.seat && i === discards.length - 1 ? COLORS.eat : null);
        row.position.set(lane.x - lane.align * sw * rowFactor(discards.length), lane.y);
        board.addChild(row);
      }

      // Lá ăn, phỏm đã hạ và bài lẻ cuối ván nằm phía trước khung nhân vật.
      const lines = [];
      if (!player.shown && player.eaten?.length) lines.push({ cards: player.eaten, glowAt: () => COLORS.gold, label: 'Ăn' });
      player.exposed.forEach((meld, i) => lines.push({
        cards: meld, label: 'Phỏm',
        glowAt: () => (ui.sendTargets?.some((t) => t.targetSeat === player.seat && t.meldIndex === i) ? COLORS.eat : null),
      }));
      if (!isMe && game.phase === 'finished' && player.hand?.length) lines.push({ cards: player.hand, label: 'Lẻ' });
      if (lines.length) board.addChild(labeledRows(lines, details[pos], sw));
    }

    // Nọc ở tâm bàn: chồng vài lá úp và số lá còn lại.
    const deck = new Container();
    const layers = Math.min(4, Math.ceil(game.deckCount / 4));
    for (let i = 0; i < layers; i += 1) { const b = onDeck && i === layers - 1 ? drawPlainBack(dw, dh) : drawCardBack(dw, dh); b.position.set(-i * 1.5, -i * 1.5); deck.addChild(b); }
    deck.position.set(cx - dw / 2, deckTop);
    if (game.deckCount > 0) board.addChild(deck);
    if (onDeck) count.position.set(cx - (layers - 1) * 1.5, cy - (layers - 1) * 1.5);
    board.addChild(count);
    onLayout();
  }

  app.renderer.on('resize', () => { if (last) render(...last); });
  const updateForOrientation = () => { if (last) render(...last); };
  landscapeMedia.addEventListener('change', updateForOrientation);
  // Chiều cao bàn cũng thay đổi khi các nút ở dưới tay bài xuống dòng.
  const resizeObserver = new ResizeObserver(() => {
    if (el.clientWidth !== app.screen.width || el.clientHeight !== app.screen.height) app.resize();
  });
  resizeObserver.observe(el);
  return {
    render,
    seatAnchor: (seat) => anchors.get(seat),
    deckAnchor: () => {
      if (!deckCenter) return null;
      const bounds = el.getBoundingClientRect();
      return { x: bounds.left + deckCenter.x, y: bounds.top + deckCenter.y };
    },
    destroy: () => {
      landscapeMedia.removeEventListener('change', updateForOrientation);
      resizeObserver.disconnect();
      app.destroy(true, { children: true });
    },
  };
}
