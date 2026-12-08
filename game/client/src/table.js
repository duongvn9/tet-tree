// Vẽ bàn chơi bằng PixiJS: ba người đối diện, chồng bài giữa, phỏm và bài đã đánh của mình.
// Bài trên tay mình và các nút nằm ở DOM (main.js) để bấm được bằng bàn phím và trình đọc màn hình.
// Mặt bàn và mặt sau lá bài dùng ảnh ở /sprites/ui (tools/process-ui.mjs); thiếu ảnh thì vẽ placeholder.
import { Application, Assets, Container, Graphics, Sprite, Text } from 'pixi.js';
import { characterForSeat, transientsFromEvents } from './animation.js';
import { CharacterView } from './characters.js';
import { characterState, isRedCard, POSITIONS, rankLabel, relativePosition, SUIT_SYMBOL } from './ui-state.js';

const COLORS = {
  felt: 0x7a1016, feltEdge: 0xe8b23a, panel: 0x5a0a0e, panelTurn: 0x8a5a00,
  cream: 0xfff6e0, ink: 0x3a1a12, red: 0xc0141c, gold: 0xe8b23a, back: 0xa3131a, highlight: 0x37d67a,
};
const ui = { back: null, felt: null }; // texture ảnh mặt bàn/mặt sau bài, null = dùng placeholder
async function loadUi() {
  const load = (name) => Assets.load(`/sprites/ui/${name}.png`).catch(() => null);
  [ui.back, ui.felt] = await Promise.all([load('cardback'), load('felt')]);
}
const FONT = 'system-ui, "Segoe UI", Roboto, sans-serif';

const text = (value, size, fill = COLORS.cream, weight = '600') =>
  new Text({ text: value, style: { fontFamily: FONT, fontSize: size, fill, fontWeight: weight } });

export function drawCard(card, w, h, { highlight = false } = {}) {
  const c = new Container();
  const g = new Graphics().roundRect(0, 0, w, h, Math.max(3, w * 0.1)).fill(COLORS.cream)
    .stroke({ width: highlight ? 3 : 1, color: highlight ? COLORS.highlight : COLORS.ink });
  c.addChild(g);
  const color = isRedCard(card) ? COLORS.red : COLORS.ink;
  const rank = text(rankLabel(card.rank), Math.round(h * 0.3), color, '700');
  rank.position.set(w * 0.1, h * 0.04);
  const suit = text(SUIT_SYMBOL[card.suit], Math.round(h * 0.38), color, '400');
  suit.anchor.set(0.5); suit.position.set(w / 2, h * 0.66);
  c.addChild(rank, suit);
  return c;
}

export function drawCardBack(w, h) {
  const c = new Container();
  if (ui.back) {
    const sprite = new Sprite(ui.back);
    sprite.setSize(w, h);
    c.addChild(sprite);
    return c;
  }
  c.addChild(new Graphics().roundRect(0, 0, w, h, Math.max(3, w * 0.1)).fill(COLORS.back).stroke({ width: 1, color: COLORS.gold }));
  c.addChild(new Graphics().roundRect(w * 0.15, h * 0.12, w * 0.7, h * 0.76, 2).stroke({ width: 1, color: COLORS.gold }));
  return c;
}

// Xếp một dãy lá chồng lên nhau sao cho vừa `maxW`.
function cardRow(cards, w, h, maxW, opts = {}) {
  const row = new Container();
  if (!cards.length) return row;
  const step = Math.min(w * 0.72, cards.length > 1 ? (maxW - w) / (cards.length - 1) : w);
  cards.forEach((card, i) => {
    const node = card ? drawCard(card, w, h, opts) : drawCardBack(w, h);
    node.x = i * step;
    row.addChild(node);
  });
  return row;
}

// Một khu của một người chơi: nhân vật + tên + số lá, rồi bài đã đánh, phỏm đã hạ, (cuối ván) bài còn lại.
// Trả về panel và chỗ đặt nhân vật (toạ độ trên stage); nhân vật vẽ ở lớp riêng để hoạt ảnh không bị dựng lại.
function seatPanel({ player, member, isTurn, isMe, rect, small, sendTargets, finished }) {
  const panel = new Container();
  panel.position.set(rect.x, rect.y);
  panel.addChild(new Graphics().roundRect(0, 0, rect.w, rect.h, 10)
    .fill({ color: isTurn ? COLORS.panelTurn : COLORS.panel, alpha: 0.85 })
    .stroke({ width: isTurn ? 3 : 1, color: COLORS.gold }));

  const pad = 6;
  let y = pad;
  let x0 = pad;
  // Ô sprite 512 có lề quanh nhân vật nên khung avatar phải đủ lớn mới thấy rõ nhân vật.
  const avatar = Math.round(Math.min(isMe ? 112 : 104, rect.h * (isMe ? 0.5 : 0.36), rect.w * (isMe ? 0.3 : 0.4)));
  if (isMe) {
    const name = text('Bạn', 12, COLORS.gold);
    name.anchor.set(0.5, 0); name.position.set(pad + avatar / 2, pad + avatar + 2);
    panel.addChild(name);
    x0 = avatar + pad * 2; // bài đã đánh và phỏm của mình nằm bên phải nhân vật
  } else {
    const nameW = rect.w - avatar - pad * 3;
    const name = text(member?.name ?? `Ghế ${player.seat + 1}`, 13);
    name.style.wordWrap = true; name.style.breakWords = true; name.style.wordWrapWidth = nameW;
    name.position.set(pad * 2 + avatar, y);
    const flags = [member?.isBot ? 'bot' : '', member && !member.connected ? 'mất kết nối, bot đánh thay' : ''].filter(Boolean).join(' · ');
    const info = text(`${player.handCount} lá${flags ? ` · ${flags}` : ''}`, 11, COLORS.gold, '500');
    const narrow = rect.w < 170; // khu hai bên trên mobile: dòng thông tin xuống dưới nhân vật
    info.style.wordWrap = true;
    info.style.wordWrapWidth = narrow ? rect.w - pad * 2 : nameW;
    info.position.set(narrow ? pad : pad * 2 + avatar, narrow ? y + avatar + 2 : y + 18);
    panel.addChild(name, info);
    y += avatar + pad + (narrow ? info.height + 2 : 0);
  }

  const inner = rect.w - x0 - pad;
  const line = (label, cards, opts) => {
    if (!cards.length || y + small.h > rect.h) return;
    const tag = text(label, 10, COLORS.gold, '500');
    tag.position.set(x0, y);
    panel.addChild(tag);
    y += 13;
    const row = cardRow(cards, small.w, small.h, inner, opts);
    row.position.set(x0, y);
    panel.addChild(row);
    y += small.h + 4;
  };

  line('Đã đánh', player.discards);
  player.exposed.forEach((meld, i) => {
    const highlight = sendTargets.some((t) => t.targetSeat === player.seat && t.meldIndex === i);
    line(highlight ? `Phỏm ${i + 1} (gửi được)` : `Phỏm ${i + 1}`, meld, { highlight });
  });
  if (!isMe && finished && player.hand?.length) line('Bài lẻ', player.hand);
  return { panel, avatar: { x: rect.x + pad, y: rect.y + pad, size: avatar } };
}

export async function createTable(el) {
  const app = new Application();
  await loadUi();
  await app.init({
    resizeTo: el, antialias: true, background: COLORS.felt,
    resolution: Math.min(window.devicePixelRatio || 1, 2), autoDensity: true,
  });
  app.canvas.setAttribute('aria-hidden', 'true');
  el.appendChild(app.canvas);
  let last = null;
  const board = new Container(); // dựng lại mỗi state
  const charLayer = new Container(); // nhân vật giữ nguyên để hoạt ảnh chạy liên tục
  app.stage.addChild(board, charLayer);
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
    board.removeChildren().forEach((c) => c.destroy({ children: true }));
    const { room, game, you } = state ?? {};
    if (!game) return;
    transientsFromEvents(events, performance.now()).forEach((t) => charFor(t.seat).play(t.state, t.start));
    const W = app.screen.width;
    const H = app.screen.height;
    const wide = W >= 700;
    const small = wide ? { w: 34, h: 48 } : { w: 24, h: 34 };

    // Mặt bàn: ảnh phủ kín (cover) rồi một lớp tối nhẹ để panel và chữ vẫn dễ đọc.
    if (ui.felt) {
      const felt = new Sprite(ui.felt);
      const k = Math.max(W / felt.texture.width, H / felt.texture.height);
      felt.scale.set(k);
      felt.position.set((W - felt.texture.width * k) / 2, (H - felt.texture.height * k) / 2);
      board.addChild(felt, new Graphics().rect(0, 0, W, H).fill({ color: 0x000000, alpha: 0.18 }));
    } else {
      board.addChild(new Graphics().rect(4, 4, W - 8, H - 8).stroke({ width: 2, color: COLORS.feltEdge, alpha: 0.6 }));
    }

    const gap = 6;
    const sideW = wide ? Math.min(260, W * 0.26) : W * 0.31;
    const topH = wide ? H * 0.3 : H * 0.27;
    const myH = wide ? H * 0.32 : H * 0.3;
    const rects = {
      top: { x: sideW + gap * 2, y: gap, w: W - sideW * 2 - gap * 4, h: topH },
      left: { x: gap, y: gap, w: sideW, h: H - myH - gap * 3 },
      right: { x: W - sideW - gap, y: gap, w: sideW, h: H - myH - gap * 3 },
      bottom: { x: gap, y: H - myH - gap - 14, w: W - gap * 2, h: myH },
    };
    if (!wide) { // Mobile dọc: người trên chiếm cả bề ngang, hai bên nằm dưới nó.
      rects.top = { x: gap, y: gap, w: W - gap * 2, h: topH };
      rects.left.y = rects.right.y = topH + gap * 2;
      rects.left.h = rects.right.h = H - topH - myH - gap * 4 - 14;
    }

    for (const player of game.players) {
      const pos = POSITIONS[relativePosition(player.seat, you)];
      const { panel, avatar } = seatPanel({
        player, member: room.members.find((m) => m.seat === player.seat), finished: game.phase === 'finished',
        isTurn: game.phase === 'play' && game.turn === player.seat, isMe: pos === 'bottom',
        rect: rects[pos], small, sendTargets: ui.sendTargets,
      });
      board.addChild(panel);
      const ch = charFor(player.seat);
      ch.setSize(avatar.size);
      ch.view.position.set(avatar.x, avatar.y);
      ch.setBase(characterState(game, player.seat));
    }

    // Chồng bài giữa bàn.
    const cx = W / 2;
    const cy = wide ? H * 0.48 : rects.left.y + rects.left.h / 2;
    const deckW = wide ? 52 : 38;
    const deck = drawCardBack(deckW, deckW * 1.4);
    deck.position.set(cx - deckW / 2, cy - deckW * 0.7 - 8);
    const count = text(`Nọc: ${game.deckCount}`, 12, COLORS.cream);
    count.anchor.set(0.5, 0); count.position.set(cx, cy + deckW * 0.7 - 4);
    const phase = text({ play: '', show: 'Hạ phỏm', send: 'Gửi bài', finished: 'Hết ván' }[game.phase] ?? '', 13, COLORS.gold, '700');
    phase.anchor.set(0.5, 0); phase.position.set(cx, cy + deckW * 0.7 + 12);
    board.addChild(deck, count, phase);
  }

  app.renderer.on('resize', () => { if (last) render(...last); });
  return { render, destroy: () => app.destroy(true, { children: true }) };
}
