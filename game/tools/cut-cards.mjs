#!/usr/bin/env node
// 52 card faces from ChatGPT (see game/PROMPTS-cards.md): art/cards/cards_<suit>_<1|2>.png, each a grid of cards on #00FF00
// → game/assets/processed/cards/<rank><suit>.webp (rank 1..13, suit s|c|d|h), 5:7, transparent corners, plus manifest.json
// listing the cards that exist, so the client knows which faces to load and draws the rest itself.
// Raw files are never changed. Run from the repo root: node game/tools/cut-cards.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const SUITS = { bich: 's', chuon: 'c', ro: 'd', co: 'h' };
export const SHEETS = { 1: [1, 2, 3, 4, 5, 6, 7], 2: [8, 9, 10, 11, 12, 13] };
export const CARD_W = 250;
export const CARD_H = 350;

const greenness = (r, g, b) => g - Math.max(r, b);

// Opaque (non-green) mask of an RGBA buffer, with the green keyed out and its spill pulled from the edges, in place.
export function keyGreen(data) {
  const mask = new Uint8Array(data.length / 4);
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    const k = greenness(data[i], data[i + 1], data[i + 2]);
    const a = Math.max(0, Math.min(1, (90 - k) / 65));
    data[i + 3] = Math.round(a * 255);
    if (k > 0) data[i + 1] = Math.max(data[i], data[i + 2]);
    mask[p] = data[i + 3] > 128 ? 1 : 0;
  }
  return mask;
}

// Bounding boxes of the big opaque blobs (the cards), in reading order: rows top to bottom, then left to right.
// Specks smaller than `minArea` of the image are ignored.
export function findCards(mask, width, height, { minArea = 0.01 } = {}) {
  const seen = new Uint8Array(mask.length);
  const boxes = [];
  const stack = [];
  for (let start = 0; start < mask.length; start += 1) {
    if (!mask[start] || seen[start]) continue;
    let [x0, y0, x1, y1, area] = [width, height, 0, 0, 0];
    stack.push(start); seen[start] = 1;
    while (stack.length) {
      const p = stack.pop();
      const x = p % width; const y = (p - x) / width;
      area += 1;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const q of [x > 0 ? p - 1 : -1, x < width - 1 ? p + 1 : -1, y > 0 ? p - width : -1, y < height - 1 ? p + width : -1]) {
        if (q >= 0 && mask[q] && !seen[q]) { seen[q] = 1; stack.push(q); }
      }
    }
    if (area >= minArea * width * height) boxes.push({ x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
  }
  // Group into rows: a card belongs to the current row while its top is above the middle of the row's first card.
  boxes.sort((a, b) => a.y - b.y);
  const rows = [];
  for (const b of boxes) {
    const row = rows.at(-1);
    if (row && b.y < row[0].y + row[0].h / 2) row.push(b); else rows.push([b]);
  }
  return rows.flatMap((row) => row.sort((a, b) => a.x - b.x));
}

// Cut one sheet into card PNG buffers, in reading order.
export async function cutSheet(input) {
  const { data, info } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const mask = keyGreen(data);
  const boxes = findCards(mask, info.width, info.height);
  const keyed = sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } });
  const cards = [];
  for (const box of boxes) {
    const png = await keyed.clone().extract({ left: box.x, top: box.y, width: box.w, height: box.h }).png().toBuffer();
    cards.push({ box, png: await sharp(png).resize(CARD_W, CARD_H, { fit: 'fill' }).png().toBuffer() });
  }
  return cards;
}

async function main() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const rawDir = path.join(root, 'art/cards');
  const outDir = path.join(root, 'game/assets/processed/cards');
  fs.mkdirSync(outDir, { recursive: true });
  let problems = 0;
  for (const [name, suit] of Object.entries(SUITS)) {
    for (const [part, ranks] of Object.entries(SHEETS)) {
      const file = `cards_${name}_${part}.png`;
      const src = path.join(rawDir, file);
      if (!fs.existsSync(src)) { console.log(`MISSING ${file}`); continue; }
      const cards = await cutSheet(src);
      if (cards.length !== ranks.length) {
        console.log(`WARN ${file}: found ${cards.length} cards, expected ${ranks.length} -> nothing written, redraw this image`);
        problems += 1;
        continue;
      }
      const sizes = cards.map((c) => c.box.w / c.box.h);
      for (const [i, card] of cards.entries()) {
        const id = `${ranks[i]}${suit}`;
        await sharp(card.png).webp({ quality: 90, alphaQuality: 100, effort: 6 }).toFile(path.join(outDir, `${id}.webp`));
        if (Math.abs(sizes[i] - 5 / 7) > 0.15) { console.log(`WARN ${file} card ${i + 1} (${id}): shape ${sizes[i].toFixed(2)}, expected 0.71`); problems += 1; }
      }
      console.log(`OK ${file} -> ${cards.map((_, i) => `${ranks[i]}${suit}`).join(' ')}`);
    }
  }
  const have = fs.readdirSync(outDir).filter((f) => /^\d+[scdh]\.webp$/.test(f)).map((f) => f.replace('.webp', '')).sort();
  fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify({ cards: have }, null, 2));
  console.log(`${have.length}/52 card faces ready.${problems ? ` ${problems} problem(s): look at them before using.` : ''}`);
  if (problems) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
