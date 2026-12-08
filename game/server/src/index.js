import { createServer } from './server.js';

const { port } = await createServer({ port: Number(process.env.PORT) || 3001 });
console.log(`Phỏm server listening on http://localhost:${port}`);
