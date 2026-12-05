import { newYearCard, newYearHtml } from '../../../lib/newYear.mjs';

// The giao thừa email as it arrives: /preview/newyear. The card it is rendered from: /preview/newyear?card.
export function GET(req) {
  const url = new URL(req.url);
  const make = url.searchParams.has('card') ? newYearCard : newYearHtml;
  return new Response(make({ year: 2027, site: url.origin }), { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
