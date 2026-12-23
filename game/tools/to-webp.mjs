// Converts every PNG under game/assets/processed to WebP next to it and removes the PNG.
// assets/raw is never touched. Run from the repo root: node game/tools/to-webp.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const processed = fileURLToPath(new URL('../assets/processed', import.meta.url));
const QUALITY = 90;

const pngsUnder = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const full = path.join(dir, entry.name);
  if (entry.isDirectory()) return pngsUnder(full);
  return entry.name.endsWith('.png') ? [full] : [];
});

let before = 0;
let after = 0;
for (const png of pngsUnder(processed)) {
  const webp = png.replace(/\.png$/, '.webp');
  await sharp(png).webp({ quality: QUALITY, alphaQuality: 100, effort: 6 }).toFile(webp);
  before += fs.statSync(png).size;
  after += fs.statSync(webp).size;
  fs.rmSync(png);
}
const mb = (bytes) => (bytes / 1024 / 1024).toFixed(1);
console.log(`PNG ${mb(before)} MB -> WebP ${mb(after)} MB`);
