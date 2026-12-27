// Link preview pictures (og:image) into public/og/<style>.jpg: each tree's painted picture in front of a backdrop.
// JPEG at 1200x630, the size and format every chat app reads. Run again after repainting a tree: node scripts/render-og.mjs
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';

const SCENE = { mai: 'bagian', 'mai-trang': 'jade', 'dao-phai': 'spring', 'dao-bich': 'lantern' };
mkdirSync('public/og', { recursive: true });
for (const [tree, scene] of Object.entries(SCENE)) {
  const back = await sharp(`public/scenes/${scene}-wide.webp`).resize(1200, 800).extract({ left: 0, top: 150, width: 1200, height: 630 }).toBuffer();
  const front = await sharp(`public/trees/${tree}.webp`).trim().resize({ height: 600 }).toBuffer({ resolveWithObject: true });
  const info = await sharp(back)
    .composite([{ input: front.data, left: Math.round((1200 - front.info.width) / 2), top: 18 }])
    .jpeg({ quality: 82, mozjpeg: true })
    .toFile(`public/og/${tree}.jpg`);
  console.log(tree, `${Math.round(info.size / 1024)} KB`);
}
