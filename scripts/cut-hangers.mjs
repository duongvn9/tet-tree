// Hanging decorations: art/hangers/<id>.png (from ChatGPT) → public/hangers/<id>.webp (the body) and <id>-tail.webp (the
// tassel, cut off at `split` of the trimmed height so it can swing on its own, a beat behind the body), plus <id>-thumb.webp,
// the whole thing small for the picker.
// node scripts/cut-hangers.mjs
import sharp from 'sharp';

// id → where the swinging tail starts, 0 top .. 1 bottom of the trimmed picture: the tassels, or the whole firecracker string.
const HANGERS = {
  'de-phuc': 0.84, 'de-tai': 0.84, 'doi-phuc-loc': 0.81, 'doi-an-khang': 0.81, 'den-chuoi': 0.79,
  'day-phao': 0.38, 'ca-chep-trai': 0.71, 'ca-chep-phai': 0.71, 'chuoi-li-xi': 0.87,
};
const H = 640; // px tall: about 2x the largest size shown
const OVERLAP = 0.025; // of the width: the tail reaches up under the body (CSS margin-top -2.5%), so no gap shows as they swing

for (const [id, split] of Object.entries(HANGERS)) {
  const trimmed = await sharp(`art/hangers/${id}.png`).trim().png().toBuffer();
  const img = sharp(trimmed).resize({ height: H });
  const { data, info } = await img.png().toBuffer({ resolveWithObject: true });
  const cut = Math.round(info.height * split);
  await sharp(data).extract({ left: 0, top: 0, width: info.width, height: cut }).webp({ quality: 85 }).toFile(`public/hangers/${id}.webp`);
  await sharp(data).extract({ left: 0, top: cut - Math.round(info.width * OVERLAP), width: info.width, height: info.height - cut + Math.round(info.width * OVERLAP) }).webp({ quality: 85 }).toFile(`public/hangers/${id}-tail.webp`);
  await sharp(trimmed).resize({ height: 160 }).webp({ quality: 85 }).toFile(`public/hangers/${id}-thumb.webp`);
  console.log(id, `${info.width}x${info.height}`, 'cut at', cut, 'w/h', (info.width / info.height).toFixed(3));
}
