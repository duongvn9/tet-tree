import { notFound } from 'next/navigation';
import Viewer from './Viewer';

// Dev-only tools under /preview: 404 on the live site.
export default function Preview() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <Viewer />;
}
