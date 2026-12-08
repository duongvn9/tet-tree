// Vẽ bàn chơi bằng PixiJS, bố cục như một bàn phỏm thật: bàn oval ở giữa, ba người ngồi quanh (trên, trái, phải),
// mình ở dưới. Mỗi người có khung nhân vật, tên, số lá trên tay; bài đã đánh, lá đã ăn và phỏm đã hạ nằm phía trước họ,
// hướng vào giữa bàn; nọc ở tâm. Bài trên tay mình, lời nhắc và các nút nằm ở DOM (main.js).
// Mặt bàn, mặt sau và mặt lá bài dùng ảnh nếu có (/sprites/ui, /sprites/cards), không thì vẽ bằng code.
import { Application, Assets, Container, Graphics, Sprite, Text } from 'pixi.js';
import { characterForSeat, transientsFromEvents } from './animation.js';
import { cardImageUrl, loadCardArt } from './card-art.js';
import { CharacterView } from './characters.js';
import { characterState, isRedCard, POSITIONS, rankLabel, relativePosition, SUIT_SYMBOL } from './ui-state.js';

const COLORS = {
  felt: 0x8e1219, rim: 0x5a2a12, rimLight: 0x8a4a22, gold: 0xe8b23a, cream: 0xfff6e0, paper: 0xfffaf0,
  ink: 0x2a1a12, red: 0xc0141c, back: 0xa3131a, eat: 0x37d67a, shade: 0x000000,
};
const FONT = 'system-ui, "Segoe UI", Roboto, sans-serif';
const art = { back: null, felt: null, faces: new Map() }; // texture ảnh; null/thiếu = vẽ bằng code

async function loadArt() {
  const load = (url) => Assets.load(url).catch(() => null);
  [art.back, art.felt] = await Promise.all([load('/sprites/ui/cardback.png'), load('/sprites/ui/felt.png')]);
  const faces = await loadCardArt();
  await Promise.all([...faces].map(async (key) => {
    const tex = await load(`/sprites/cards/${key}.png`);
    if (tex) art.faces.set(key, tex);
  }));
}

const text = (value, size, fill = COLORS.cream, weight = '700') =>
  new Text({ text: value, style: { fontFamily: FONT, fontSize: size, fill, fontWeight: weight } });

// Một lá ngửa. Có ảnh thì dùng ảnh, không thì vẽ: số và chất ở góc, chất lớn (hoặc chữ J Q K) ở giữa.
export function drawCard(card, w, h, { glow = null } = {}) {
  const c = new Container();
  const r = Math.max(3, w * 0.09);
  const url = cardImageUrl(card);
  const tex = url && art.faces.get(url.split('/').pop().replace('.png', ''));
  if (tex) {
    const s = new Sprite(tex); s.setSize(w, h); c.addChild(s);
  } else {
    c.addChild(new Graphics().roundRect(0, 0, w, h, r).fill(COLORS.paper).stroke({ width: 1, color: 0x8a7a66 }));
    const color = isRedCard(card) ? COLORS.red : COLORS.ink;
    const rank = text(rankLabel(card.rank), Math.round(h * 0.24), color, '800');
    rank.position.set(w * 0.08, h * 0.02);
    const small = text(SUIT_SYMBOL[card.suit], Math.round(h * 0.2), color, '400');
    small.position.set(w * 0.09, h * 0.24);
    const face = card.rank > 10 ? text(rankLabel(card.rank), Math.round(h * 0.42), color, '800') : text(SUIT_SYMBOL[card.suit], Math.round(h * 0.42), color, '400');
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

// Một dãy lá chồng lên nhau, vừa trong `maxW`. `glowAt(i)` cho màu viền của lá thứ i (hoặc null).
function cardRow(cards, w, h, maxW, glowAt = () => null) {
  const row = new Container();
  if (!cards.length) return row;
  const step = cards.length > 1 ? Math.min(w * 0.62, (maxW - w) / (cards.length - 1)) : 0;
  cards.forEach((card, i) => {
    const node = drawCard(card, w, h, { glow: glowAt(i) });
    node.x = i * Math.max(w * 0.22, step);
    row.addChild(node);
  });
  return row;
}
const rowWidth = (n, w, maxW) => (n <= 1 ? w * n : Math.min(maxW, w + (n - 1) * w * 0.62));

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
function countBadge(n, size) {
  const c = new Container();
  const w = size * 0.36; const h = w * 1.4;
  c.addChild(drawCardBack(w, h));
  const t = text(String(n), Math.round(w * 0.62), COLORS.cream, '800');
  t.anchor.set(0.5); t.position.set(w / 2, h / 2);
  t.style.stroke = { color: COLORS.ink, width: 3 };
  c.addChild(t);
  return c;
}

export async function createTable(el) {
  const app = new Application();
  await loadArt();
  await app.init({
    resizeTo: el, antialias: true, backgroundAlpha: 0,
    resolution: Math.min(window.devicePixelRatio || 1, 2), autoDensity: true,
  });
  app.canvas.setAttribute('aria-hidden', 'true');
  el.prepend(app.canvas);
  let last = null;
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
  });
  const charFor = (seat) => {
    if (!chars.has(seat)) { const c = new CharacterView(characterForSeat(seat)); chars.set(seat, c); charLayer.addChild(c.view); }
    return chars.get(seat);
  };

  // events: kết quả detectEvents(view trước, view mới) -> hoạt ảnh bốc/ăn/đánh ngắn.
  function render(state, ui, events = []) {
    last = [state, ui];
    for (const layer of [board, top]) layer.removeChildren().forEach((c) => c.destroy({ children: true }));
    const { room, game, you } = state ?? {};
    if (!game) return;
    transientsFromEvents(events, performance.now()).forEach((t) => charFor(t.seat).play(t.state, t.start));
    const W = app.screen.width;
    const H = app.screen.height;
    const m = Math.min(W, H);

    // Bàn oval: viền gỗ, chỉ vàng, mặt nỉ đỏ (ảnh nếu có).
    const cx = W / 2; const cy = H * 0.5;
    const rx = W * 0.47; const ry = H * 0.45;
    board.addChild(new Graphics().ellipse(cx, cy + 4, rx, ry).fill({ color: COLORS.shade, alpha: 0.35 }));
    board.addChild(new Graphics().ellipse(cx, cy, rx, ry).fill(COLORS.rim).stroke({ width: 2, color: COLORS.rimLight }));
    const inset = Math.max(8, m * 0.03);
    const feltShape = new Graphics().ellipse(cx, cy, rx - inset, ry - inset).fill(COLORS.felt);
    board.addChild(feltShape);
    if (art.felt) {
      const felt = new Sprite(art.felt);
      const k = Math.max((rx * 2) / felt.texture.width, (ry * 2) / felt.texture.height);
      felt.scale.set(k); felt.position.set(cx - (felt.texture.width * k) / 2, cy - (felt.texture.height * k) / 2);
      const mask = new Graphics().ellipse(cx, cy, rx - inset, ry - inset).fill(0xffffff);
      felt.mask = mask;
      board.addChild(felt, mask);
    }
    board.addChild(new Graphics().ellipse(cx, cy, rx - inset, ry - inset).stroke({ width: 2, color: COLORS.gold, alpha: 0.8 }));

    const A = Math.round(Math.max(54, Math.min(104, m * 0.17))); // khung nhân vật
    const sw = Math.round(Math.max(28, Math.min(54, m * 0.085))); const sh = Math.round(sw * 1.4); // lá nhỏ trên bàn
    const pad = 8;
    const nameH = 22;
    const eatable = game.lastDiscard;
    const canEatNow = ui.eatChoices?.length > 0;

    // Chỗ ngồi theo vị trí so với mình: tâm khung nhân vật, và vùng bài phía trước họ.
    const places = {
      top: { ax: cx, ay: pad + A / 2 },
      left: { ax: pad + A / 2, ay: cy - A * 0.45 },
      right: { ax: W - pad - A / 2, ay: cy - A * 0.45 },
      bottom: { ax: pad + A / 2, ay: H - pad - nameH - A / 2 },
    };
    const lanes = { // nơi đặt các dãy bài: x, y góc trái trên của dòng đầu; dir = hướng các dòng sau; maxW
      top: { x: null, y: places.top.ay + A / 2 + nameH + 4, dir: 1, maxW: W * 0.5, center: true },
      left: { x: pad + A + 10, y: places.left.ay - sh / 2, dir: 1, maxW: cx - (pad + A + 10) - 10 },
      right: { x: null, right: W - pad - A - 10, y: places.right.ay - sh / 2, dir: 1, maxW: W - pad - A - 10 - cx - 10 },
      bottom: { x: pad + A + 12, y: H - pad - sh - 6, dir: -1, maxW: W - (pad + A + 12) - pad },
    };

    for (const player of game.players) {
      const pos = POSITIONS[relativePosition(player.seat, you)];
      const place = places[pos];
      const lane = lanes[pos];
      const member = room.members.find((x) => x.seat === player.seat);
      const isTurn = game.phase === 'play' && game.turn === player.seat;
      const isMe = pos === 'bottom';

      // Khung nhân vật, vòng sáng khi tới lượt.
      const frame = new Graphics().roundRect(place.ax - A / 2 - 3, place.ay - A / 2 - 3, A + 6, A + 6, 14)
        .fill({ color: 0x2a0a0c, alpha: 0.9 }).stroke({ width: isTurn ? 4 : 2, color: isTurn ? COLORS.gold : 0x9a6a3a });
      board.addChild(frame);
      const ch = charFor(player.seat);
      ch.setSize(A);
      ch.view.position.set(place.ax - A / 2, place.ay - A / 2);
      ch.setBase(characterState(game, player.seat));

      const flags = member?.isBot ? ' · bot' : member && !member.connected ? ' · mất mạng' : '';
      const plate = nameplate(`${isMe ? 'Bạn' : member?.name ?? `Ghế ${player.seat + 1}`}${flags}`, A, isTurn);
      plate.position.set(place.ax, place.ay + A / 2 + 2);
      top.addChild(plate);
      if (!isMe && game.phase !== 'finished') {
        const badge = countBadge(player.handCount, A);
        badge.position.set(pos === 'right' ? place.ax - A / 2 - 6 : place.ax + A / 2 - A * 0.36 + 6, place.ay + A / 2 - A * 0.5 + 4);
        top.addChild(badge);
      }

      // Các dòng bài phía trước người chơi: bài đã đánh, lá đã ăn (viền vàng), phỏm đã hạ, cuối ván là bài lẻ.
      const lines = [];
      lines.push({ cards: player.discards, glowAt: (i) => (canEatNow && eatable?.seat === player.seat && i === player.discards.length - 1 ? COLORS.eat : null) });
      if (!player.shown && player.eaten?.length) lines.push({ cards: player.eaten, glowAt: () => COLORS.gold, label: 'Ăn' });
      player.exposed.forEach((meld, i) => lines.push({
        cards: meld, label: 'Phỏm',
        glowAt: () => (ui.sendTargets?.some((t) => t.targetSeat === player.seat && t.meldIndex === i) ? COLORS.eat : null),
      }));
      if (!isMe && game.phase === 'finished' && player.hand?.length) lines.push({ cards: player.hand, label: 'Lẻ' });

      // Nhiều dòng thì thu nhỏ lá cho vừa chỗ.
      const k = lines.length > 2 ? 0.78 : 1;
      const w = Math.round(sw * k); const h = Math.round(sh * k);
      let y = lane.y;
      for (const line of lines) {
        if (!line.cards.length) continue;
        const width = rowWidth(line.cards.length, w, lane.maxW);
        const x = lane.center ? cx - width / 2 : lane.right ? lane.right - width : lane.x;
        const row = cardRow(line.cards, w, h, lane.maxW, line.glowAt);
        row.position.set(x, y);
        board.addChild(row);
        if (line.label) {
          const tag = text(line.label, 10, COLORS.ink, '800');
          const bg = new Graphics().roundRect(0, 0, tag.width + 8, 14, 7).fill(line.label === 'Ăn' ? COLORS.gold : COLORS.cream);
          const t = new Container(); t.addChild(bg, tag); tag.position.set(4, 0);
          t.position.set(x - 2, y - 8);
          top.addChild(t);
        }
        y += lane.dir * (h + 6);
      }
    }

    // Nọc ở tâm bàn: chồng vài lá úp và số lá còn lại.
    const dw = Math.round(sw * 1.25); const dh = Math.round(dw * 1.4);
    const deck = new Container();
    const layers = Math.min(4, Math.ceil(game.deckCount / 4));
    for (let i = 0; i < layers; i += 1) { const b = drawCardBack(dw, dh); b.position.set(-i * 1.5, -i * 1.5); deck.addChild(b); }
    deck.position.set(cx - dw / 2, cy - dh * 0.95);
    const count = text(`Nọc ${game.deckCount}`, 12, COLORS.cream);
    count.anchor.set(0.5, 0); count.position.set(cx, cy - dh * 0.95 + dh + 4);
    count.style.stroke = { color: COLORS.ink, width: 3 };
    if (game.deckCount > 0) board.addChild(deck);
    board.addChild(count);
  }

  app.renderer.on('resize', () => { if (last) render(...last); });
  return { render, destroy: () => app.destroy(true, { children: true }) };
}
