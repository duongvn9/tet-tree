import { cache } from 'react';
import { notFound } from 'next/navigation';
import sql from '../../../lib/db';
import { getSession } from '../../../lib/session';
import { canRead } from '../../../lib/privacy.mjs';
import { BRAND } from '../../catalog';
import Tree from './Tree';

// One query per request, shared by the metadata and the page.
const getTree = cache(async (id) => (await sql`SELECT t.id, t.name, t.style, t.scene, t.owner_uid, t.created_at, t.gift_at, coalesce(u.show_gift, true) AS show_gift
  FROM trees t LEFT JOIN users u ON u.uid = t.owner_uid WHERE t.id = ${id}`)[0]);

export async function generateMetadata({ params }) {
  const { id } = await params;
  const tree = await getTree(id);
  return { title: tree ? `Cây của ${tree.name} · ${BRAND}` : 'Không tìm thấy cây' };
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
  return (
    <Tree
      tree={{ id: tree.id, name: tree.name, style: tree.style, scene: tree.scene }}
      giftOn={tree.show_gift}
      gift={tree.show_gift ? tree.gift_at?.getTime() ?? null : null}
      wishes={wishes}
      isOwner={isOwner}
      signedIn={!!me}
      initialView={view === '2d' ? '2d' : '3d'}
      sent={sent === '1'}
    />
  );
}
