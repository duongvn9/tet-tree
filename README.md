# 🌸 Cây Lời Chúc Tết

Tạo cây mai, cây đào ảo ngày Tết, gửi link cho bạn bè để họ treo lời chúc lên cây. Thư được mở lúc giao thừa.

Tách từ dự án Cây Lời Chúc Giáng Sinh (ChrismassTree).

## Tính năng

- **Tạo cây:** đăng nhập Google, đặt tên, chọn cây (mai vàng, mai trắng, đào phai, đào bích), chậu và phông nền.
- **Cây 3D dựng bằng code** (`app/components/Blossom3D.js`): thân, cành, hoa, nụ, lá, chậu đều sinh bằng three.js, không dùng file mô hình. Xem thử 4 cây ở `/preview`.
- **Gửi lời chúc:** bạn bè không cần đăng nhập, viết thư, chọn một món treo (bao lì xì, đèn lồng, quả quýt…), có thể ẩn tên.
- **Thư riêng tư:** mặc định chỉ chủ cây đọc được, từ 00:00 mùng 1 Tết (giờ Việt Nam). Ngày Tết lấy từ bảng trong `lib/privacy.mjs` (đến 2030).
- **Xem cây 3D/2D:** 3D kéo để xoay; 2D đứng yên, 12 món mỗi trang. Món treo nằm đúng trên chùm hoa của cây.
- **Cây của tôi** và **email báo lời chúc mới** (tối đa 1 email/giờ mỗi cây) như bản Giáng Sinh.

## Chạy

```
npm ci
npm run db:init   # cần DATABASE_URL trong .env.local, xem .env.example
npm run dev
npm test
```

## Nguồn tài nguyên

- Icon emoji 3D: [Microsoft Fluent Emoji](https://github.com/microsoft/fluentui-emoji) (MIT).
