import { cache } from 'react';
import { notFound } from 'next/navigation';
import sql from '../../../lib/db';
import { getSession } from '../../../lib/session';
import { canRead, opensAt } from '../../../lib/privacy.mjs';
import { asset } from '../../../lib/asset';
import { BRAND } from '../../catalog';
import Tree from './Tree';

// One query per request, shared by the metadata and the page.
const getTree = cache(async (id) => (await sql`SELECT t.id, t.name, t.style, t.scene, t.hangers, t.owner_uid, t.created_at, t.gift_at, coalesce(u.show_gift, true) AS show_gift
  FROM trees t LEFT JOIN users u ON u.uid = t.owner_uid WHERE t.id = ${id}`)[0]);

export async function generateMetadata({ params }) {
  const { id } = await params;
  const tree = await getTree(id);
  if (!tree) return { title: 'Không tìm thấy cây' };
  return {
    title: `Cây của ${tree.name} · ${BRAND}`,
    openGraph: {
      title: `Treo lời chúc cho ${tree.name} 🌸`,
      description: `Viết lời chúc Tết, chọn một món rồi treo lên cây của ${tree.name}. Thư mở lúc giao thừa.`,
      images: [asset(`/og/${tree.style}.jpg`)],
    },
  };
}

export default async function TreePage({ params, searchParams }) {
  const { id } = await params;
  const { view, sent } = await searchParams;
  const [tree, me, rows] = await Promise.all([
    getTree(id),
    getSession(),
    sql`SELECT id, author, message, ornament, is_public FROM wishes WHERE tree_id = ${id} ORDER BY id`,
  ]);
  if (!tree) notFound();
  const isOwner = !!me && me.uid === tree.owner_uid;
  // Never send a message body the viewer may not read.
  const wishes = rows.map((w) => ({
    id: w.id,
    author: w.author,
    ornament: w.ornament,
    message: canRead(w, isOwner, tree.created_at) ? w.message : null,
  }));
  // How long until giao thừa, by the server's clock, so the page can count down and open the letters on the dot.
  const msLeft = opensAt(tree.created_at) - Date.now();
  return (
    <Tree
      tree={{ id: tree.id, name: tree.name, style: tree.style, scene: tree.scene, hangers: tree.hangers }}
      giftOn={tree.show_gift}
      gift={tree.show_gift ? tree.gift_at?.getTime() ?? null : null}
      wishes={wishes}
      isOwner={isOwner}
      opensIn={msLeft > 0 ? msLeft : null}
      festive={msLeft <= 0 && msLeft > -15 * 864e5} // until rằm tháng Giêng
      signedIn={!!me}
      initialView={view === '2d' ? '2d' : '3d'}
      sent={sent === '1'}
    />
  );
}
