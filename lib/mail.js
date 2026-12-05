import sql from './db';
import { unsubscribeToken } from './session';
import { BRAND } from '../app/catalog';

// Set both once the domain is picked (see .env.example).
const SITE = process.env.SITE_URL ?? 'http://localhost:3000';
const FROM = process.env.MAIL_FROM;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// Emails a tree's owner about wishes not mailed yet, at most once an hour per tree; wishes inside that hour ride on the next mail.
// shortcut: wishes that arrive inside the hour with none after it are never mailed; add a daily Vercel Cron sweep if that matters.
export async function notifyOwner(treeId) {
  // Claiming the hour is one conditional UPDATE, so two wishes at the same moment still send one mail.
  const [tree] = await sql`UPDATE trees t SET notified_at = now() FROM users u
    WHERE t.id = ${treeId} AND u.uid = t.owner_uid AND u.notify_wishes AND u.email IS NOT NULL
      AND (t.notified_at IS NULL OR t.notified_at < now() - interval '1 hour')
    RETURNING t.name, u.uid, u.email`;
  if (!tree) return;
  const wishes = await sql`UPDATE wishes SET notified = true WHERE tree_id = ${treeId} AND NOT notified RETURNING author`;
  if (!wishes.length) return;

  const n = wishes.length;
  const names = [...new Set(wishes.map((w) => w.author))];
  const from = names.slice(0, 3).join(', ') + (names.length > 3 ? ` và ${names.length - 3} người khác` : '');
  const treeUrl = `${SITE}/t/${treeId}`;
  const offUrl = `${SITE}/unsubscribe?t=${await unsubscribeToken(tree.uid)}`;
  // The letters stay private: only who wrote and how many, never the message.
  await sendMail({
    to: tree.email,
    subject: n === 1 ? `${names[0]} vừa treo lời chúc lên cây của bạn 🧧` : `Cây của bạn có ${n} lời chúc mới 🧧`,
    headers: { 'List-Unsubscribe': `<${offUrl}>` },
    html: `<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;max-width:480px;margin:0 auto;padding:24px;color:#2c3a33">
  <h2 style="margin:0 0 12px">🌸 Cây “${esc(tree.name)}” có ${n} lời chúc mới</h2>
  <p style="margin:0 0 20px;line-height:1.5">Từ <b>${esc(from)}</b>. Vào cây để xem nhé!</p>
  <a href="${treeUrl}" style="display:inline-block;background:#c74449;color:#fff;padding:12px 22px;border-radius:12px;text-decoration:none;font-weight:600">Xem cây</a>
  <p style="margin:28px 0 0;color:#8a948e;font-size:12px">Bạn nhận email này vì là chủ cây trên ${BRAND}. <a href="${offUrl}" style="color:#8a948e">Tắt thông báo</a></p>
</div>`,
  });
}

async function sendMail(mail) {
  const key = process.env.RESEND_API_KEY;
  if (!key || !FROM) {
    if (process.env.NODE_ENV !== 'production') console.log('[mail] no RESEND_API_KEY or MAIL_FROM, skipped:', mail.subject, mail.headers['List-Unsubscribe']);
    return;
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, ...mail }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}
