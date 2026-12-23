import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PHASE_DEVELOPMENT_SERVER } from 'next/constants.js';

// Public assets keep fixed names, so lib/asset.js adds ?v=<hash of everything in public/> to their URLs. The hash only
// changes when a file is added, edited or removed, so the URLs can be cached for good.
const dir = fileURLToPath(new URL('./public/', import.meta.url));
const hash = createHash('sha1');
for (const f of readdirSync(dir, { recursive: true }).sort()) {
  if (statSync(dir + f).isFile()) hash.update(f).update(readFileSync(dir + f));
}
const v = hash.digest('hex').slice(0, 10);

export default (phase) => ({
  env: { NEXT_PUBLIC_ASSET_V: v },
  // Titles always in <head>, for every visitor: with loading.js they would stream into <body>, which link previews may not read.
  htmlLimitedBots: /.*/,
  // next/image (wizard thumbnails) only for these folders, and only at the current version.
  images: { localPatterns: ['/hangers/**', '/scenes/**', '/trees/**'].map((pathname) => ({ pathname, search: `?v=${v}` })) },
  async headers() {
    if (phase === PHASE_DEVELOPMENT_SERVER) return []; // files get swapped in place while working
    const forever = [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }];
    return ['hangers', 'icons', 'music', 'pots', 'scenes', 'trees'].map((d) => ({ source: `/${d}/:path*`, headers: forever }));
  },
});
