import { cache } from 'react';
import { notFound } from 'next/navigation';
import sql from '../../../../lib/db';
import WishWizard from './WishWizard';

// One query per request, shared by the metadata and the page.
const getTree = cache(async (id) => (await sql`SELECT id, name, style FROM trees WHERE id = ${id}`)[0]);

export async function generateMetadata({ params }) {
  const { id } = await params;
  const tree = await getTree(id);
  return { title: tree ? `Lời chúc cho ${tree.name}` : 'Không tìm thấy cây' };
}

export default async function WishPage({ params }) {
  const { id } = await params;
  const tree = await getTree(id);
  if (!tree) notFound();
  return <WishWizard tree={{ ...tree }} />;
}
