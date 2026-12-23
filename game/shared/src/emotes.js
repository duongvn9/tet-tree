// Id đi qua mạng, nội dung chỉ dùng để hiển thị.
export const EMOTES = {
  emoji: [
    { id: 'laugh', text: '😂', label: 'Cười' },
    { id: 'cry', text: '😭', label: 'Khóc' },
    { id: 'angry', text: '😡', label: 'Giận' },
    { id: 'kiss', text: '😘', label: 'Hôn' },
    { id: 'shock', text: '😱', label: 'Sốc' },
    { id: 'sleep', text: '😴', label: 'Ngủ' },
    { id: 'clap', text: '👏', label: 'Vỗ tay' },
    { id: 'like', text: '👍', label: 'Thích' },
    { id: 'heart', text: '❤️', label: 'Tim' },
    { id: 'table-slap', text: '✊', label: 'Đập bàn' },
    { id: 'pray', text: '🙏', label: 'Cầu nguyện' },
    { id: 'cool', text: '😎', label: 'Ngầu' },
  ],
  phrase: [
    { id: 'hurry', text: 'Nhanh lên nào!' },
    { id: 'take-it', text: 'Ăn đi chứ!' },
    { id: 'nice-hand', text: 'Bài đẹp quá' },
    { id: 'well-played', text: 'Chơi hay đấy' },
    { id: 'almost-win', text: 'Sắp ù rồi nhé' },
    { id: 'new-year', text: 'Chúc mừng năm mới' },
    { id: 'hehe', text: 'Hehe' },
    { id: 'oh-no', text: 'Thôi xong' },
  ],
};

const byKind = new Map(Object.entries(EMOTES).map(([kind, entries]) => [
  kind, new Map(entries.map((entry) => [entry.id, entry])),
]));

export const getEmote = (kind, id) => byKind.get(kind)?.get(id);
