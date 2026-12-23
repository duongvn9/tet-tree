# Prompt vẽ 52 lá bài (ChatGPT)

Tám ảnh: mỗi chất hai ảnh, ảnh 1 là **A đến 7** (7 lá), ảnh 2 là **8 đến K** (6 lá). Chia nhỏ để lá đủ to và GPT ít vẽ sai số chấm.

## Cách làm

1. Mở **một cuộc chat mới** và dùng nó cho cả 8 ảnh, để 52 lá cùng một phong cách. Dán ảnh đầu tiên đã ưng vào các prompt sau và thêm câu: `Same card design as the attached image.`
2. Tải ảnh PNG, đặt tên đúng như bảng dưới, để vào `art/cards/` (thư mục `art/` không được đưa lên git, giống `art/hangers`).
3. Chạy `node game/tools/cut-cards.mjs`. Script xóa nền xanh, tách từng lá theo thứ tự đọc (trái sang phải, trên xuống dưới), xuất `game/assets/processed/cards/<số><chất>.png`.
4. Script báo ảnh nào tách ra sai số lá. Sau đó tôi xem từng lá bằng mắt (số chấm, chất, góc) và báo lá nào cần vẽ lại. Lá thiếu thì game tự vẽ lá bằng code thay thế.

| File | Chất | Các lá, đúng thứ tự |
|---|---|---|
| `cards_bich_1.png` | ♠ bích (spades) | A 2 3 4 5 6 7 |
| `cards_bich_2.png` | ♠ bích | 8 9 10 J Q K |
| `cards_chuon_1.png` | ♣ chuồn (clubs) | A 2 3 4 5 6 7 |
| `cards_chuon_2.png` | ♣ chuồn | 8 9 10 J Q K |
| `cards_ro_1.png` | ♦ rô (diamonds) | A 2 3 4 5 6 7 |
| `cards_ro_2.png` | ♦ rô | 8 9 10 J Q K |
| `cards_co_1.png` | ♥ cơ (hearts) | A 2 3 4 5 6 7 |
| `cards_co_2.png` | ♥ cơ | 8 9 10 J Q K |

Bích và chuồn màu đen, rô và cơ màu đỏ.

## Khối CARD STYLE (dán vào mọi prompt)

> CARD STYLE: a playing card face in a clean, modern, very readable style with a light Vietnamese Lunar New Year (Tết) touch. Cream white card with rounded corners and a thin gold border. Large bold rank and suit symbol in the top-left corner, and the same upside down in the bottom-right corner. Black for spades and clubs, red for hearts and diamonds. Number cards use the standard pip layout with exactly the right number of suit symbols. Court cards (J, Q, K) show a half-length figure mirrored top and bottom like a classic court card, dressed in traditional Vietnamese royal costume (áo nhật bình / long bào) in red, gold and dark blue, flat colors, thick clean outline. Tiny gold plum blossom ornament inside the border. No text other than the rank letter or number. Flat illustration, no shadow, no 3D, no perspective, every card perfectly upright and facing the camera.

## Prompt ảnh 1 (A đến 7)

> Draw 7 playing cards of the suit **SPADES (♠)**, in this exact order: A, 2, 3, 4, 5, 6, 7. Layout: a grid of 4 cards on the top row and 3 cards on the bottom row, read left to right. All cards the same size, portrait, aspect ratio 5:7, upright, not overlapping, not touching each other or the image edge, with a clear gap of green between them. Background: flat solid pure green #00FF00, no gradient, no texture, no shadow. CARD STYLE: …(dán khối CARD STYLE)…

## Prompt ảnh 2 (8 đến K)

> Draw 6 playing cards of the suit **SPADES (♠)**, in this exact order: 8, 9, 10, J, Q, K. Layout: a grid of 3 cards on the top row and 3 cards on the bottom row, read left to right. All cards the same size, portrait, aspect ratio 5:7, upright, not overlapping, not touching each other or the image edge, with a clear gap of green between them. Background: flat solid pure green #00FF00, no gradient, no texture, no shadow. CARD STYLE: …(dán khối CARD STYLE)…

Với ba chất còn lại, đổi `SPADES (♠)` thành `CLUBS (♣)`, `DIAMONDS (♦)` hoặc `HEARTS (♥)`.

## Kiểm tra trước khi tải về

- Đủ số lá, đúng thứ tự, không lá nào bị cắt hoặc chạm nhau.
- Đếm số chấm: lá 7 phải có đúng 7 chất. GPT hay vẽ thừa hoặc thiếu, nhất là lá 8, 9, 10. Sai thì bảo GPT vẽ lại riêng lá đó.
- Nền xanh phẳng `#00FF00`, không viền xanh lẫn vào mép lá.
- Mặt sau lá bài đã có sẵn (`assets/processed/ui/cardback.png`), không cần vẽ lại.
