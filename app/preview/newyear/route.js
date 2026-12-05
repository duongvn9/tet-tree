import { newYearHtml } from '../../../lib/newYear.mjs';

// What the giao thừa email looks like, with a sample name: /preview/newyear.
export function GET(req) {
  const url = new URL(req.url);
  const html = newYearHtml({ year: 2027, name: 'Dương Vũ', site: url.origin });
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
