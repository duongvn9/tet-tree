import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const serverUrl = process.env.PHOM_SERVER ?? 'http://localhost:3001';
const processed = fileURLToPath(new URL('../assets/processed', import.meta.url));

// Sprite nhân vật nằm ở assets/processed (sinh bằng tools/process-sprites.mjs). Chỉ phục vụ thư mục này
// dưới /sprites/, không bao giờ assets/raw. File thiếu trả 404 để client dùng placeholder.
const sprites = () => ({
  name: 'phom-sprites',
  configureServer(server) {
    server.middlewares.use('/sprites', (req, res) => {
      const rel = decodeURIComponent((req.url ?? '').split('?')[0]);
      const file = path.join(processed, rel);
      const ok = /^\/[a-z-]+\/[a-z0-9]+\.(webp|json)$/.test(rel) && file.startsWith(processed + path.sep) && fs.existsSync(file);
      if (!ok) { res.statusCode = 404; res.end('not found'); return; }
      res.setHeader('Content-Type', file.endsWith('.webp') ? 'image/webp' : 'application/json');
      fs.createReadStream(file).pipe(res);
    });
  },
  writeBundle(options) {
    if (fs.existsSync(processed)) fs.cpSync(processed, path.join(options.dir, 'sprites'), { recursive: true });
  },
});

// Luật phỏm dùng thẳng game/shared (dependency "file:../shared"), không sao chép.
export default defineConfig({
  plugins: [sprites()],
  server: {
    port: 5173,
    fs: { allow: ['..', '../../public/scenes'] }, // ảnh nền chung với trang cây
    // Khi dev, client và server cùng origin qua proxy nên không vướng CORS.
    proxy: {
      '/api': serverUrl,
      '/socket.io': { target: serverUrl, ws: true },
    },
  },
});
