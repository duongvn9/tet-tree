// Working name until the domain is picked; used in page titles, the header and emails.
export const BRAND = 'Cây Lời Chúc Tết';

// Ornaments are pictures in public/icons named by the emoji's codepoints (Icon.js), stored as the emoji in wishes.ornament.
// Mostly Fluent emoji (MIT); 🧨 and 福 (no emoji, the character itself) are licensed stock art.
export const ORNAMENTS = [
  ['🧧', 'Bao lì xì'], ['福', 'Chữ Phúc'], ['🏮', 'Đèn lồng đỏ'], ['🧨', 'Dây pháo'], ['🎆', 'Pháo hoa'], ['🎇', 'Pháo bông'], ['🎊', 'Quả cầu may mắn'],
  ['🌸', 'Hoa đào'], ['🌼', 'Hoa mai'], ['🪷', 'Hoa sen'], ['🍀', 'Cỏ bốn lá'], ['🍊', 'Quả quýt'], ['🍉', 'Dưa hấu'],
  ['🍑', 'Quả đào tiên'], ['🥭', 'Quả xoài'], ['🥥', 'Quả dừa'], ['🍌', 'Nải chuối'], ['🍬', 'Mứt kẹo'], ['🍵', 'Chén trà'],
  ['🍚', 'Bát cơm đầy'], ['🧋', 'Trà sữa'], ['🐐', 'Dê Đinh Mùi'], ['🐴', 'Ngựa Bính Ngọ'], ['🐉', 'Rồng vàng'], ['🐟', 'Cá chép'],
  ['🎏', 'Cờ cá chép'], ['🪭', 'Quạt giấy'], ['🪙', 'Đồng xu vàng'], ['💰', 'Túi tiền'], ['🎐', 'Chuông gió'], ['🥢', 'Đôi đũa'],
  ['🎁', 'Hộp quà'], ['🔔', 'Chuông vàng'], ['💌', 'Thư tay'], ['❤️', 'Trái tim'], ['⭐', 'Ngôi sao'], ['✨', 'Lấp lánh'],
].map(([emoji, name]) => ({ emoji, name }));

// 3D look per style lives in components/Blossom3D.js; `light` is the swatch colour, `pot` the default pot.
export const TREE_STYLES = [
  { id: 'mai', name: 'Mai vàng', light: '#ffc928', pot: 'da' },
  { id: 'mai-trang', name: 'Mai trắng', light: '#f4f6ea', pot: 'luc' },
  { id: 'dao-phai', name: 'Đào phai', light: '#ffb3c8', pot: 'luc' },
  { id: 'dao-bich', name: 'Đào bích', light: '#f0457e', pot: 'da' },
];

// Stored in trees.topper (the column the Christmas app used for toppers). Only the stone pots are offered now; trees saved
// with an older pot (lam, do, bac, dong) still render it, as Blossom3D keeps those models.
export const POTS = [
  { id: 'da', name: 'Chậu đá rồng', light: '#94968f' },
  { id: 'luc', name: 'Lục giác đá', light: '#7f817c' },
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

export const PROMPTS = [
  ['🧧', 'Chúc năm mới', 'Năm mới chúc bạn '],
  ['🌸', 'Kỷ niệm năm qua', 'Kỷ niệm đẹp nhất năm qua của mình với bạn là '],
  ['🍀', 'Điều ước đầu xuân', 'Điều mình mong nhất cho bạn năm Đinh Mùi là '],
  ['💌', 'Điều chưa từng nói', 'Có một điều mình chưa từng nói với bạn: '],
  ['🙏', 'Cảm ơn bạn', 'Cảm ơn bạn vì '],
  ['🎆', 'Hẹn năm mới', 'Năm mới mình hẹn bạn cùng '],
];
