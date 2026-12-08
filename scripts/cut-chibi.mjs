// Chibi pet: art/chibi/<id>.webp (a row of 4 frames on #00FF00, from ChatGPT) → public/chibi/<id>.webp, the same 4 frames
// side by side on a transparent background, every frame cropped to one shared box so the character does not jump.
// node scripts/cut-chibi.mjs
import sharp from 'sharp';

const CHIBI = ['ao-dai_discard'];
const FRAMES = 4;
const H = 320; // px tall per frame: about 2x the largest size shown

// How green a pixel is beyond its red and blue: 0 on the character, high on the backdrop.
const greenness = (r, g, b) => g - Math.max(r, b);

for (const id of CHIBI) {
  const { data, info } = await sharp(`art/chibi/${id}.webp`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    const k = greenness(r, g, b);
    // Soft edge: fully see-through past 90, solid under 25, and pull the green spill out of the edge pixels.
    const a = Math.max(0, Math.min(1, (90 - k) / 65));
    data[i + 3] = Math.round(a * 255);
    if (k > 0) data[i + 1] = Math.max(r, b);
  }

  const cellW = Math.floor(width / FRAMES);
  // One box around the character in every frame, so the frames stay lined up.
  let [x0, y0, x1, y1] = [cellW, height, 0, 0];
  for (let f = 0; f < FRAMES; f++) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < cellW; x++) {
        if (data[(y * width + f * cellW + x) * 4 + 3] < 40) continue;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      }
    }
  }
  const pad = 4;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(cellW - 1, x1 + pad); y1 = Math.min(height - 1, y1 + pad);
  const box = { width: x1 - x0 + 1, height: y1 - y0 + 1 };
  const outW = Math.round((box.width * H) / box.height);

  const keyed = sharp(data, { raw: { width, height, channels: 4 } });
  const frames = await Promise.all(Array.from({ length: FRAMES }, async (_, f) =>
    sharp(await keyed.clone().extract({ left: f * cellW + x0, top: y0, ...box }).png().toBuffer())
      .resize({ width: outW, height: H }).png().toBuffer()));
  await sharp({ create: { width: outW * FRAMES, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite(frames.map((input, f) => ({ input, left: f * outW, top: 0 })))
    .webp({ quality: 88, alphaQuality: 100 })
    .toFile(`public/chibi/${id}.webp`);
  console.log(id, `${FRAMES} frames of ${outW}x${H}`, 'aspect', (outW / H).toFixed(4));
}
