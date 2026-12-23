// Đường gốc của game: '/' khi chạy dev, '/game/' khi build vào site cây Tết (vite build --base /game/).
// Mọi đường dẫn trong app viết như ở gốc ('/room/abc', '/sprites/...'); at() thêm đường gốc, appPath() bỏ nó đi.
export const BASE = import.meta.env?.BASE_URL ?? '/';
// Trang chủ Treo Lì Xì: cùng tên miền khi build vào site, còn khi chạy dev thì ở cổng riêng.
export const SITE = import.meta.env?.DEV ? 'http://localhost:3001/' : '/';
export const at = (path, base = BASE) => base + path.replace(/^\//, '');
export const appPath = (pathname, base = BASE) =>
  (pathname.startsWith(base) ? `/${pathname.slice(base.length)}` : pathname);
