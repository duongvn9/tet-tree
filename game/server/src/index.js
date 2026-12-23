import { createServer } from './server.js';

const { port } = await createServer({ port: Number(process.env.PORT) || 3001 });
console.log(`Card game server listening on http://localhost:${port}`);
