// Ảnh mặt lá bài (game/tools/cut-cards.mjs -> assets/processed/cards/<số><chất>.webp, phục vụ ở /sprites/cards/).
// manifest.json liệt kê các lá đã có; lá nào chưa có ảnh thì giao diện tự vẽ lá bằng code.
let have = new Set();
let ready = null;

export const cardKey = (card) => `${card.rank}${card.suit.toLowerCase()}`;

export function loadCardArt() {
  ready ??= fetch('/sprites/cards/manifest.json')
    .then((res) => (res.ok ? res.json() : { cards: [] }))
    .then((m) => { have = new Set(Array.isArray(m.cards) ? m.cards : []); return have; })
    .catch(() => have);
  return ready;
}

export const cardImageUrl = (card) => (card && have.has(cardKey(card)) ? `/sprites/cards/${cardKey(card)}.webp` : null);
