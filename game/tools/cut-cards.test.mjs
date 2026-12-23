import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { CARD_H, CARD_W, cutSheet, findCards } from './cut-cards.mjs';

// A test sheet: plain cream rectangles (not card art) on #00FF00, 4 on top and 3 below, plus a green-ish speck.
const sheet = async () => {
  const card = (shade) => sharp({ create: { width: 100, height: 140, channels: 4, background: { r: 250, g: 240, b: shade, alpha: 1 } } }).png().toBuffer();
  const places = [[20, 30], [150, 40], [280, 25], [410, 35], [30, 220], [160, 215], [290, 225]];
  return sharp({ create: { width: 540, height: 400, channels: 4, background: { r: 0, g: 255, b: 0, alpha: 1 } } })
    .composite([
      ...await Promise.all(places.map(async ([left, top], i) => ({ input: await card(200 + i), left, top }))),
      { input: await sharp({ create: { width: 3, height: 3, channels: 4, background: '#ffffff' } }).png().toBuffer(), left: 500, top: 380 },
    ])
    .png().toBuffer();
};

test('finds every card in reading order even when rows are a little uneven, and skips specks', async () => {
  const cards = await cutSheet(await sheet());
  assert.equal(cards.length, 7);
  assert.deepEqual(cards.map((c) => [c.box.x, c.box.y]), [[20, 30], [150, 40], [280, 25], [410, 35], [30, 220], [160, 215], [290, 225]]);
  const out = await sharp(cards[0].png).metadata();
  assert.deepEqual([out.width, out.height], [CARD_W, CARD_H]);
});

test('the green backdrop becomes transparent', async () => {
  const [first] = await cutSheet(await sheet());
  const { data } = await sharp(first.png).raw().toBuffer({ resolveWithObject: true });
  assert.equal(data[3], 255, 'card pixels stay opaque');
});

test('findCards on a tiny mask', () => {
  const W = 10; const H = 4;
  const mask = new Uint8Array(W * H);
  for (const [x, y] of [[1, 1], [2, 1], [7, 1], [8, 1], [7, 2]]) mask[y * W + x] = 1;
  assert.deepEqual(findCards(mask, W, H, { minArea: 0 }), [{ x: 1, y: 1, w: 2, h: 1 }, { x: 7, y: 1, w: 2, h: 2 }]);
});
