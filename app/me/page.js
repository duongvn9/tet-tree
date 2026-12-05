import Link from 'next/link';
import { redirect } from 'next/navigation';
import sql from '../../lib/db';
import { getSession } from '../../lib/session';
import { setNotify, setShowGift, signOut } from '../actions';
import { BRAND, TREE_STYLES } from '../catalog';
import Pencil from '../components/Pencil';
import Arrow from '../components/Arrow';

export const metadata = { title: `Cây của tôi · ${BRAND}` };

export default async function MyTrees() {
  const me = await getSession();
  if (!me) redirect('/create?next=/me');
  const [trees, [user]] = await Promise.all([
    sql`SELECT t.id, t.name, t.style, count(w.id)::int AS wishes
        FROM trees t LEFT JOIN wishes w ON w.tree_id = t.id
        WHERE t.owner_uid = ${me.uid} GROUP BY t.id ORDER BY t.created_at DESC`,
    sql`SELECT email, notify_wishes, show_gift FROM users WHERE uid = ${me.uid}`,
  ]);
  return (
    <div className="me-page">
      <header className="wiz-head">
        <Link href="/" className="icon-btn bare" aria-label="Trang chủ"><Arrow dir="left" /></Link>
        <h1>Cây của tôi</h1>
        <span />
      </header>
      <div className="me-user">
        {me.picture && <img src={me.picture} alt="" className="me-avatar" referrerPolicy="no-referrer" />}
        <strong>{me.name ?? 'Bạn'}</strong>
        <form action={signOut}><button className="link-btn">Đăng xuất</button></form>
      </div>
      {user?.email && (
        <form action={setNotify.bind(null, !user.notify_wishes)} className="notify-row">
          <span id="notify-lbl">Email báo khi có lời chúc mới<small>{user.email}</small></span>
          <button className="switch" role="switch" aria-checked={user.notify_wishes} aria-labelledby="notify-lbl" />
        </form>
      )}
      {user && (
        <form action={setShowGift.bind(null, !user.show_gift)} className="notify-row">
          <span id="gift-lbl">Hiện ô lì xì dưới gốc cây<small>Ô ảnh để bạn bè lì xì chúc Tết</small></span>
          <button className="switch" role="switch" aria-checked={user.show_gift} aria-labelledby="gift-lbl" />
        </form>
      )}
      {trees.length === 0 ? (
        <p className="muted center-text">Bạn chưa có cây nào.</p>
      ) : (
        <ul className="my-trees">
          {trees.map((t) => (
            <li key={t.id}>
              <Link href={`/t/${t.id}`}>
                <i style={{ background: TREE_STYLES.find((s) => s.id === t.style)?.light }} aria-hidden />
                <span className="nm">{t.name}</span>
                <span className="count">💌 {t.wishes}</span>
              </Link>
              <Link href={`/t/${t.id}/edit`} className="edit" aria-label={`Sửa cây ${t.name}`} title="Sửa cây"><Pencil /></Link>
            </li>
          ))}
        </ul>
      )}
      <Link href="/create" className="btn btn-red btn-block">Tạo cây mới <Arrow /></Link>
    </div>
  );
}
