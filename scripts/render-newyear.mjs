// Renders the New Year card into public/mail/newyear-<year>.jpg with the local Chrome, at 2x for sharp text on phones.
// With `npm run dev` running: node scripts/render-newyear.mjs [http://localhost:3001] [2027]
import { execFileSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';

const [base = 'http://localhost:3001', year = '2027'] = process.argv.slice(2);
const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(existsSync);
if (!chrome) throw new Error('No Chrome or Edge found');

const shot = join(tmpdir(), `newyear-${year}.png`);
// A tall window; the black below the card is trimmed off afterwards.
execFileSync(chrome, ['--headless=new', '--hide-scrollbars', '--force-device-scale-factor=2', '--window-size=600,2000',
  '--virtual-time-budget=5000', `--screenshot=${shot}`, `${base}/preview/newyear?card`], { stdio: 'ignore' });
const out = `public/mail/newyear-${year}.jpg`;
const info = await sharp(shot).trim({ background: '#000000', threshold: 4 }).jpeg({ quality: 82, mozjpeg: true }).toFile(out);
rmSync(shot);
console.log(out, `${info.width}x${info.height}`, `${Math.round(info.size / 1024)} KB`);
