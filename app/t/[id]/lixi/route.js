import sql from '../../../../lib/db';

// The owner's lì xì photo. The page links it as ?v=<gift_at>, so a new photo is a new URL and each one can be cached forever.
// shortcut: the browser and CDN keep an old URL's copy after the photo is changed or removed; fine for a photo meant to be shared.
export async function GET(_req, { params }) {
  const { id } = await params;
  const [row] = await sql`SELECT t.gift, t.gift_type FROM trees t LEFT JOIN users u ON u.uid = t.owner_uid
                         WHERE t.id = ${id} AND t.gift IS NOT NULL AND coalesce(u.show_gift, true)`;
  if (!row) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  return new Response(row.gift, {
    headers: {
      'Content-Type': row.gift_type,
      'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
