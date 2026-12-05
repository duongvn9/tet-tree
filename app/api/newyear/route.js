import sql from '../../../lib/db';
import { TET } from '../../../lib/privacy.mjs';
import { unsubscribeToken } from '../../../lib/session';
import { newYearHtml, newYearSubject } from '../../../lib/newYear.mjs';

const SITE = process.env.SITE_URL ?? 'http://localhost:3000';
const AHEAD = 29 * 864e5; // Resend schedules at most 30 days ahead

// Vercel Cron, once a day (vercel.json). In the month before Tết it hands Resend the New Year email for every user not yet
// greeted, timed for 00:00 mùng 1 Tết Vietnam time; people who sign up later are picked up by the next day's run.
// ?to=<a user's email> sends that one user the email right away, to try it in a real inbox; nothing is marked.
// shortcut: 100 users a run (one Resend batch) and Resend Free delivers 100 a day; upgrade Resend past ~100 users.
export async function GET(req) {
  if (!process.env.CRON_SECRET || req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) {
    return new Response('Unauthorized', { status: 401 });
  }
  const tet = TET.find((t) => t > Date.now());
  const test = new URL(req.url).searchParams.get('to');
  if (!tet || (!test && tet - Date.now() > AHEAD)) return Response.json({ scheduled: 0, tet });

  const users = test
    ? await sql`SELECT uid, email, name FROM users WHERE email = ${test}`
    : await sql`SELECT uid, email, name FROM users
        WHERE email IS NOT NULL AND notify_wishes AND greeted_for IS DISTINCT FROM ${tet} LIMIT 100`;
  if (!users.length) return Response.json({ scheduled: 0, tet });

  const year = new Date(tet.getTime() + 7 * 36e5).getUTCFullYear();
  const mails = await Promise.all(users.map(async (u) => {
    const offUrl = `${SITE}/unsubscribe?t=${await unsubscribeToken(u.uid)}`;
    return {
      from: process.env.MAIL_FROM,
      to: u.email,
      subject: newYearSubject(year),
      html: newYearHtml({ year, name: u.name, site: SITE }),
      headers: { 'List-Unsubscribe': `<${offUrl}>` }, // mail apps show their own unsubscribe button from this
      ...(test ? {} : { scheduled_at: tet.toISOString() }),
    };
  }));
  if (!process.env.RESEND_API_KEY || !process.env.MAIL_FROM) return Response.json({ dryRun: mails.map((m) => m.to), at: tet });

  const res = await fetch('https://api.resend.com/emails/batch', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(mails),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`); // nothing marked, so tomorrow's run retries
  if (test) return Response.json({ sent: test });
  await sql`UPDATE users SET greeted_for = ${tet} WHERE uid IN ${sql(users.map((u) => u.uid))}`;
  return Response.json({ scheduled: users.length, at: tet });
}
