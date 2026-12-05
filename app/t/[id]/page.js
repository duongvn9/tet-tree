import { notFound } from 'next/navigation';
import sql from '../../../lib/db';
import { getSession } from '../../../lib/session';
import { canRead } from '../../../lib/privacy.mjs';
import { BRAND } from '../../catalog';
import Tree from './Tree';

export async function generateMetadata({ params }) {
  const { id } = await params;
  const [tree] = await sql`SELECT name FROM trees WHERE id = ${id}`;
  return { title: tree ? `Cây của ${tree.name} · ${BRAND}` : 'Không tìm thấy cây' };
}

export default async function TreePage({ params, searchParams }) {
  const { id } = await params;
  const { view, sent } = await searchParams;
  const [tree] = await sql`SELECT id, name, style, topper, scene, owner_uid, created_at FROM trees WHERE id = ${id}`;
  if (!tree) notFound();
  const me = await getSession();
  const isOwner = !!me && me.uid === tree.owner_uid;
  const rows = await sql`SELECT id, author, message, ornament, is_public FROM wishes WHERE tree_id = ${id} ORDER BY id`;
  // Never send a message body the viewer may not read.
  const wishes = rows.map((w) => ({
    id: w.id,
    author: w.author,
    ornament: w.ornament,
    message: canRead(w, isOwner, tree.created_at) ? w.message : null,
  }));
  return (
    <Tree
      tree={{ id: tree.id, name: tree.name, style: tree.style, topper: tree.topper, scene: tree.scene }}
      wishes={wishes}
      isOwner={isOwner}
      signedIn={!!me}
      initialView={view === '2d' ? '2d' : '3d'}
      sent={sent === '1'}
    />
  );
}
