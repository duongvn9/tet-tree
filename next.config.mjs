// Public assets keep fixed names (not hashed), so cache for a day and refresh in the background after that.
const cache = [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }];

export default {
  async headers() {
    return ['icons', 'music', 'pots', 'scenes', 'trees'].map((dir) => ({ source: `/${dir}/:path*`, headers: cache }));
  },
};
