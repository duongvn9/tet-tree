import { createServer } from './server.js';

// faceMs: 0 tạm tắt vẽ mặt người bét; bỏ đi là bật lại.
const { port } = await createServer({ port: Number(process.env.PORT) || 3001, faceMs: 0 });
console.log(`Card game server listening on http://localhost:${port}`);
