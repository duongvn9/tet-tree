# Phỏm chibi (module đánh bài)

Chuyển nguyên từ dự án `tetsTutorial/game`, chưa nối với app Next.js ở thư mục gốc.

- `shared/`: luật phỏm thuần (có test), bot, luật vẽ mặt.
- `server/`: server phòng Socket.IO (cổng 3001, đổi bằng `PORT`).
- `client/`: Vite + PixiJS, bàn chơi, nhân vật chibi, vẽ mặt người bét.
- `assets/processed/`: sprite nhân vật và ảnh UI đã xử lý, client phục vụ qua `/sprites/`.

## Chạy

```
cd game/shared && npm test
cd game/server && npm install && npm test && npm start
cd game/client && npm install && npm test && npm run dev   # http://localhost:5173
cd game/client && npm run build                          # VITE_SERVER_URL trỏ tới server
```
