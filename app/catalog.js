// Working name until the domain is picked; used in page titles, the header and emails.
export const BRAND = 'Cây Lời Chúc Tết';

// Ornaments are pictures in public/icons (Icon.js), stored by key in wishes.ornament. The painted Tết set is keyed by slug
// (art/ornaments, generated); 🧨 and 福 are licensed stock art in the same style. The Fluent emoji (MIT) offered before
// left the list, but their pictures stay in public/icons so older wishes still show them.
export const ORNAMENTS = [
  ['福', 'Chữ Phúc'], ['loc', 'Chữ Lộc'], ['tho', 'Chữ Thọ'], ['an', 'Chữ An'], ['tai', 'Chữ Tài'], ['phat', 'Chữ Phát'],
  ['phuc-viet', 'Phúc'], ['loc-viet', 'Lộc'], ['tho-viet', 'Thọ'], ['xuan-2027', 'Xuân Đinh Mùi'], ['li-xi-mai', 'Lì xì hoa mai'], ['li-xi-de', 'Lì xì con dê'],
  ['an-khang', 'An Khang Thịnh Vượng'], ['van-su', 'Vạn Sự Như Ý'], ['tan-tai', 'Tấn Tài Tấn Lộc'], ['suc-khoe', 'Sức Khỏe Dồi Dào'], ['tien-vo', 'Tiền Vô Như Nước'], ['binh-an', 'Tết Bình An'],
  ['den-tron', 'Đèn lồng đỏ'], ['den-hoi-an', 'Đèn Hội An'], ['den-ong-sao', 'Đèn ông sao'], ['den-cung-dinh', 'Đèn cung đình'], ['🧨', 'Dây pháo'], ['nut-that', 'Nút thắt may mắn'],
  ['xau-tien', 'Xâu tiền xu'], ['thoi-vang', 'Thỏi vàng'], ['tui-gam', 'Túi gấm'], ['hu-vang', 'Hũ vàng'], ['ho-lo', 'Hồ lô vàng'], ['thuyen-vang', 'Thuận buồm xuôi gió'],
  ['qua-cau', 'Quả cầu may mắn'], ['chuong', 'Chuông vàng'], ['quat', 'Quạt hoa mai'], ['cuon-thu', 'Thư chúc Tết'], ['dau-lan', 'Đầu lân'], ['trong-lan', 'Trống lân'],
  ['ca-chep', 'Cá chép vàng'], ['de-vang', 'Dê vàng'], ['ngua-vang', 'Ngựa vàng'], ['sen-vang', 'Hoa sen vàng'], ['bong-mai', 'Hoa mai'], ['bong-dao', 'Hoa đào'],
  ['banh-chung', 'Bánh chưng'], ['banh-tet', 'Bánh tét'], ['dua-hau', 'Dưa hấu'], ['qua-dua', 'Quả dứa'], ['qua-luu', 'Quả lựu'], ['hop-mut', 'Hộp mứt'],
  ['non-la', 'Nón lá'], ['ao-dai', 'Áo dài'],
].map(([emoji, name]) => ({ emoji, name }));

// 3D look per style lives in components/Blossom3D.js; `light` is the swatch colour, `pot` the pot it always stands in
// (a Blossom3D POTS id, also saved in trees.topper; there is no pot choice).
export const TREE_STYLES = [
  { id: 'mai', name: 'Mai vàng', light: '#ffc928', pot: 'da' },
  { id: 'mai-trang', name: 'Mai trắng', light: '#f4f6ea', pot: 'luc' },
  { id: 'dao-phai', name: 'Đào phai', light: '#ffb3c8', pot: 'luc' },
  { id: 'dao-bich', name: 'Đào bích', light: '#f0457e', pot: 'da' },
];

// Painted backdrops in public/scenes; every image keeps the center empty and a floor at the bottom for the pot.
// fb: average top/bottom colour of the painting, shown as a gradient while it loads. indoor: no falling petals.
export const SCENES = [
  { id: 'spring', name: 'Hiên nhà ngày Tết', fb: ['#af681d', '#df713d'] },
  { id: 'lantern', name: 'Phố đèn lồng', fb: ['#9c6148', '#a25441'] },
  { id: 'eve', name: 'Đêm giao thừa', fb: ['#342b52', '#966859'] },
  { id: 'jade', name: 'Sương sớm Tây Bắc', fb: ['#8dafb5', '#dc8b4f'] },
  { id: 'market', name: 'Chợ hoa Tết', fb: ['#ad794a', '#c05d3e'] },
  { id: 'room', name: 'Phòng khách ngày Tết', fb: ['#6f2a0f', '#6a230b'], indoor: true },
  { id: 'river', name: 'Sông nước miền Tây', fb: ['#c9b7be', '#a86545'] },
  { id: 'lacquer', name: 'Sơn mài', fb: ['#5a0802', '#500e00'], indoor: true },
  { id: 'bagian', name: 'Nhà ba gian', fb: ['#9a8378', '#d97e59'] },
];

// Writing prompts [ornament picture key, chip label, text added to the letter].
export const PROMPTS = [
  ['li-xi-mai', 'Chúc năm mới', 'Năm mới chúc bạn '],
  ['bong-dao', 'Kỷ niệm năm qua', 'Kỷ niệm đẹp nhất năm qua của mình với bạn là '],
  ['den-ong-sao', 'Điều ước đầu xuân', 'Điều mình mong nhất cho bạn năm Đinh Mùi là '],
  ['cuon-thu', 'Điều chưa từng nói', 'Có một điều mình chưa từng nói với bạn: '],
  ['cam-on', 'Cảm ơn bạn', 'Cảm ơn bạn vì '],
  ['xuan-2027', 'Hẹn năm mới', 'Năm mới mình hẹn bạn cùng '],
];

// Decorations that hang from the two lowest branches and sway (Hangers.js). r = width / height of the picture, printed by
// scripts/cut-hangers.mjs, so each is sized by its height. The fish face the trunk when hung on their own side.
export const HANGERS = [
  { id: 'de-phuc', name: 'Dê Phúc', r: 0.508 },
  { id: 'de-tai', name: 'Dê Tài', r: 0.506 },
  { id: 'doi-phuc-loc', name: 'Phúc Lộc', r: 0.263 },
  { id: 'doi-an-khang', name: 'An Khang', r: 0.264 },
  { id: 'den-chuoi', name: 'Đèn lồng', r: 0.445 },
  { id: 'day-phao', name: 'Dây pháo', r: 0.309 },
  { id: 'ca-chep-trai', name: 'Cá chép trái', r: 0.519 },
  { id: 'ca-chep-phai', name: 'Cá chép phải', r: 0.506 },
  { id: 'chuoi-li-xi', name: 'Chuỗi lì xì', r: 0.142 },
];
// trees.hangers: the picked id per knot (Hangers.js knotsFor: left, right, left 2, right 2), comma-joined, '' where nothing
// hangs. Parsed to 4 entries, null for empty or unknown.
export const HANGER_SLOTS = 4;
export const hangerIds = (s) => String(s ?? '').split(',').concat(Array(HANGER_SLOTS).fill('')).slice(0, HANGER_SLOTS).map((id) => (HANGERS.some((h) => h.id === id) ? id : null));
