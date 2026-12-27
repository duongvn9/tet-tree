import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants.js';

// Public assets keep fixed names, so lib/asset.js adds ?v=<hash of everything in public/> to their URLs. The hash only
// changes when a file is added, edited or removed, so the URLs can be cached for good.
const dir = fileURLToPath(new URL('./public/', import.meta.url));
const hash = createHash('sha1');
for (const f of readdirSync(dir, { recursive: true }).sort()) {
  if (/^game([\\/]|$)/.test(f)) continue; // the built card game: a change there must not make visitors fetch every picture again
  if (statSync(dir + f).isFile()) hash.update(f).update(readFileSync(dir + f));
}
const v = hash.digest('hex').slice(0, 10);

// The card game is built into public/game (game/tools/build-site.mjs) only when GAME_SERVER_URL is set.
const gameUrl = process.env.NEXT_PUBLIC_GAME_URL || (process.env.GAME_SERVER_URL ? '/game' : '');

export default (phase) => ({
  env: { NEXT_PUBLIC_ASSET_V: v, ...(gameUrl && { NEXT_PUBLIC_GAME_URL: gameUrl }) },
  // Titles always in <head>, for every visitor: with loading.js they would stream into <body>, which link previews may not read.
  htmlLimitedBots: /.*/,
  // The game is a single page: /game and its room links /game/room/<id> all load public/game/index.html.
  async rewrites() {
    return [
      { source: '/game', destination: '/game/index.html' },
      { source: '/game/room/:id', destination: '/game/index.html' },
    ];
  },
  // next/image (wizard thumbnails, small tree pictures) only for these folders, and only at the current version.
  images: { localPatterns: ['/hangers/**', '/scenes/**', '/trees/**'].map((pathname) => ({ pathname, search: `?v=${v}` })) },
  async headers() {
    if (phase === PHASE_DEVELOPMENT_SERVER) return []; // files get swapped in place while working
    const forever = [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }];
    return [
      ...['chibi', 'game/assets', 'hangers', 'icons', 'music', 'og', 'pots', 'scenes', 'trees'].map((d) => ({ source: `/${d}/:path*`, headers: forever })),
      // A tree, its wishes and the lì xì photo (often a bank QR) are for people with the link, not for search results.
      { source: '/t/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex' }] },
      // The game's pictures have no version in their address: kept a day, then refreshed behind the scenes.
      { source: '/game/sprites/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }] },
    ];
  },
});
