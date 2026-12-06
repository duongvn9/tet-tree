import { notFound, redirect } from 'next/navigation';
import sql from '../../../../lib/db';
import { getSession } from '../../../../lib/session';
import { updateTree } from '../../../actions';
import CreateWizard from '../../../create/CreateWizard';
import { BRAND } from '../../../catalog';

export const metadata = { title: `Sửa cây · ${BRAND}` };

// Owner-only: the create wizard prefilled with the tree; saving keeps the same link and all wishes.
export default async function EditTreePage({ params }) {
  const { id } = await params;
  const [tree] = await sql`SELECT id, name, style, scene, hangers, owner_uid FROM trees WHERE id = ${id}`;
  if (!tree) notFound();
  const me = await getSession();
  if (!me || me.uid !== tree.owner_uid) redirect(`/t/${id}`);
  return (
    <CreateWizard
      tree={{ id: tree.id, name: tree.name, style: tree.style, scene: tree.scene, hangers: tree.hangers }}
      action={updateTree.bind(null, tree.id)}
    />
  );
}
