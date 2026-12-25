# Chơi bài Tết

Chọn **Phỏm / Tá Lả** hoặc **Poker (Texas Hold’em)** để tạo phòng. Cả hai dùng chung mã và link phòng, bộ bài, bàn chibi và menu emo. Lối vào **Chơi bài** ở trang chủ Next.js dùng `NEXT_PUBLIC_GAME_URL`.

Khi tạo phòng, chọn **Riêng tư** (có mã hoặc link mới vào được) hoặc **Công khai** (hiện ở danh sách trên trang chủ khi đang chờ người và còn ghế).

- `shared/`: bộ bài chung, luật Phỏm và luật Poker, bot Phỏm, luật vẽ mặt.
- `server/`: server phòng Socket.IO (cổng 3001, đổi bằng `PORT`).
- `client/`: Vite + PixiJS, bàn chơi, nhân vật chibi, emo và vẽ mặt người bét ở Phỏm.
- `assets/processed/`: sprite nhân vật và ảnh UI đã xử lý, client phục vụ qua `/sprites/`.

Poker dùng chip ảo. Bàn có 2–4 ghế, 1.000 chip mỗi ghế khi bắt đầu phiên, blind 5/10 và 30 giây mỗi lượt. Chọn **Chơi thử với bot** để điền các ghế trống.

Nếu phục vụ bản build bằng host tĩnh, cấu hình đường dẫn `/room/*` trả về `index.html` để mở trực tiếp link mời. Cập nhật client và server phòng cùng đợt để người dùng tạo được phòng Poker.

## Chạy

```
cd game/shared && npm test
cd game/server && npm install && npm test && npm start
cd game/client && npm install && npm test && npm run dev   # http://localhost:5173
cd game/client && npm run build                          # VITE_SERVER_URL trỏ tới server
```
