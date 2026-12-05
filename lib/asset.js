// URL of a file in public/ with the build's asset version (next.config.mjs), so it can be cached for good.
export const asset = (path) => `${path}?v=${process.env.NEXT_PUBLIC_ASSET_V}`;
