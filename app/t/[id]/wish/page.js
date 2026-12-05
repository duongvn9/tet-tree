import { notFound } from 'next/navigation';
import sql from '../../../../lib/db';
import WishWizard from './WishWizard';

export async function generateMetadata({ params }) {
  const { id } = await params;
  const [tree] = await sql`SELECT name FROM trees WHERE id = ${id}`;
  return { title: tree ? `Lời chúc cho ${tree.name}` : 'Không tìm thấy cây' };
}

export default async function WishPage({ params }) {
  const { id } = await params;
  const [tree] = await sql`SELECT id, name, style FROM trees WHERE id = ${id}`;
  if (!tree) notFound();
  return <WishWizard tree={{ ...tree }} />;
}
