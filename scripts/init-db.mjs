import postgres from 'postgres';
import { readFileSync } from 'node:fs';

// Pull request previews have no database; production without one must still fail.
if (process.env.VERCEL_ENV === 'preview' && !process.env.DATABASE_URL) {
  console.log('Preview without a database: skipping the schema.');
  process.exit(0);
}

const sql = postgres(process.env.DATABASE_URL);
await sql.unsafe(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'));
console.log('Schema ready');
await sql.end();
