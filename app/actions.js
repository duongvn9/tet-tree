'use server';
import { randomBytes } from 'node:crypto';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { after } from 'next/server';
import sql from '../lib/db';
import { notifyOwner } from '../lib/mail';
import { clearSession, getSession, senderId, setSession, unsubscribeUid, verifyFirebaseToken } from '../lib/session';
import { imageType } from '../lib/imageType.mjs';
import { hangerIds, ORNAMENTS, SCENES, TREE_STYLES } from './catalog';

const WISH_CAP = 20; // wishes one network may send in 10 minutes: room for a family or a class on one wifi, not for a script

const clean = (v, max) => String(v ?? '').trim().slice(0, max);
const oneOf = (list, v) => (list.includes(v) ? v : list[0]);

// Exchanges a Firebase ID token (from Google sign-in in the browser) for our session cookie.
export async function signIn(idToken) {
  let user;
  try {
    user = await verifyFirebaseToken(String(idToken));
  } catch {
    return { error: 'Đăng nhập không thành công, thử lại nhé.' };
  }
  await sql`INSERT INTO users (uid, email, name, picture) VALUES (${user.uid}, ${user.email}, ${user.name}, ${user.picture})
            ON CONFLICT (uid) DO UPDATE SET email = EXCLUDED.email, name = EXCLUDED.name, picture = EXCLUDED.picture`;
  await setSession(user);
  return { ok: true };
}

export async function signOut() {
  await clearSession();
  redirect('/');
}

// Validated tree fields from the create/edit wizard, or null without a name.
function treeFields(formData) {
  const name = clean(formData.get('name'), 30);
  if (!name) return null;
  const style = oneOf(TREE_STYLES.map((s) => s.id), formData.get('style'));
  const topper = TREE_STYLES.find((s) => s.id === style).pot; // the pot comes with the tree, not picked
  const scene = oneOf(SCENES.map((s) => s.id), formData.get('scene'));
  const hangers = hangerIds(formData.get('hangers')).map((id) => id ?? '').join(',');
  return { name, style, topper, scene, hangers };
}

export async function createTree(formData) {
  const me = await getSession();
  if (!me) redirect('/create');
  const t = treeFields(formData);
  if (!t) return;
  const id = randomBytes(5).toString('base64url'); // 7 chars
  await sql`INSERT INTO trees (id, name, style, topper, scene, hangers, owner_uid)
            VALUES (${id}, ${t.name}, ${t.style}, ${t.topper}, ${t.scene}, ${t.hangers}, ${me.uid})`;
  redirect(`/t/${id}`);
}

// Same link, new look: only the signed-in owner can change name, tree, decorations and scene. Wishes stay.
export async function updateTree(id, formData) {
  const me = await getSession();
  const t = treeFields(formData);
  if (me && t) {
    await sql`UPDATE trees SET name = ${t.name}, style = ${t.style}, topper = ${t.topper}, scene = ${t.scene}, hangers = ${t.hangers}
              WHERE id = ${String(id)} AND owner_uid = ${me.uid}`;
  }
  redirect(`/t/${encodeURIComponent(String(id))}`);
}

// The owner's lì xì photo. The browser already shrank it; here only the size, the real image type and the owner are checked.
export async function setGift(treeId, formData) {
  const me = await getSession();
  const file = formData.get('photo');
  if (!me || !(file instanceof Blob) || file.size > 900_000) return { error: 'Ảnh quá lớn, thử ảnh khác nhé.' };
  const buf = Buffer.from(await file.arrayBuffer());
  const type = imageType(buf);
  if (!type) return { error: 'Chỉ nhận ảnh JPG, PNG hoặc WebP.' };
  const done = await sql`UPDATE trees SET gift = ${buf}, gift_type = ${type}, gift_at = now()
                         WHERE id = ${String(treeId)} AND owner_uid = ${me.uid} RETURNING 1`;
  if (!done.length) return { error: 'Chỉ chủ cây mới đổi được ảnh.' };
  revalidatePath(`/t/${treeId}`);
  return { ok: true };
}

export async function removeGift(treeId) {
  const me = await getSession();
  if (!me) return;
  await sql`UPDATE trees SET gift = NULL, gift_type = NULL, gift_at = NULL WHERE id = ${String(treeId)} AND owner_uid = ${me.uid}`;
  revalidatePath(`/t/${treeId}`);
}

export async function addWish(treeId, _prev, formData) {
  const author = clean(formData.get('author'), 30);
  const message = clean(formData.get('message'), 1000);
  const ornament = formData.get('ornament');
  if (!author || !message) return { error: 'Vui lòng nhập lời chúc và tên của bạn.' };
  if (!ORNAMENTS.some((o) => o.emoji === ornament)) return { error: 'Hãy chọn một món trang trí.' };
  const [tree] = await sql`SELECT 1 FROM trees WHERE id = ${treeId}`;
  if (!tree) return { error: 'Cây không tồn tại.' };
  const shownAuthor = formData.get('hide') === 'on' ? 'Ẩn danh' : author;
  const isPublic = formData.get('public') === 'on';
  const ip = (await headers()).get('x-real-ip'); // set by Vercel, a visitor can't fake it; missing on a local run, which has no cap
  const sender = ip && senderId(ip);
  // shortcut: sends landing at the same instant on several servers can slip a few past the cap; lock per sender if that matters.
  const sent = await sql`INSERT INTO wishes (tree_id, author, message, ornament, is_public, sender)
            SELECT ${treeId}, ${shownAuthor}, ${message}, ${ornament}, ${isPublic}::boolean, ${sender}::text
            WHERE (SELECT count(*) FROM wishes WHERE sender = ${sender}::text AND created_at > now() - interval '10 minutes') < ${WISH_CAP}
            RETURNING 1`;
  if (!sent.length) return { error: 'Mạng bạn đang dùng vừa gửi rất nhiều lời chúc. Đợi khoảng 10 phút rồi bấm gửi lại nhé, thư vẫn còn đây.' };
  revalidatePath(`/t/${treeId}`);
  // Mail the owner after the response, so the writer is not kept waiting and a mail error can't lose the wish.
  after(() => notifyOwner(treeId).catch((e) => console.error('notifyOwner failed', e)));
  redirect(`/t/${treeId}?sent=1`);
}

// Only the tree's owner can take a wish down, for good.
export async function deleteWish(treeId, wishId) {
  const me = await getSession();
  if (!me) return;
  const gone = await sql`DELETE FROM wishes w USING trees t
                         WHERE w.id = ${Number(wishId) || 0} AND w.tree_id = ${String(treeId)} AND t.id = w.tree_id AND t.owner_uid = ${me.uid} RETURNING 1`;
  revalidatePath(`/t/${treeId}`);
  return { ok: gone.length > 0 };
}

// "Cây của tôi" switch. Turning it back on starts fresh, so the next mail doesn't count wishes from while it was off.
export async function setNotify(on) {
  const me = await getSession();
  if (!me) redirect('/create?next=/me');
  await sql`UPDATE users SET notify_wishes = ${on === true} WHERE uid = ${me.uid}`;
  if (on === true) await sql`UPDATE wishes SET notified = true WHERE NOT notified AND tree_id IN (SELECT id FROM trees WHERE owner_uid = ${me.uid})`;
  revalidatePath('/me');
}

// "Cây của tôi" switch: show the lì xì box on my trees or not.
export async function setShowGift(on) {
  const me = await getSession();
  if (!me) redirect('/create?next=/me');
  await sql`UPDATE users SET show_gift = ${on === true} WHERE uid = ${me.uid}`;
  revalidatePath('/me');
}

// "Tắt thông báo" link in the email: a button on /unsubscribe, so mail scanners that open links don't turn it off.
export async function unsubscribe(formData) {
  const uid = await unsubscribeUid(formData.get('t'));
  if (uid) await sql`UPDATE users SET notify_wishes = false WHERE uid = ${uid}`;
  redirect(uid ? '/unsubscribe?done=1' : '/unsubscribe');
}
