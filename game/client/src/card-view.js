import { cardImageUrl } from './card-art.js';
import { cardLabel, isRedCard, rankLabel, SUIT_SYMBOL } from './ui-state.js';

const SUIT_NAME = { S: 'bích', C: 'chuồn', D: 'rô', H: 'cơ' };
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ENTITIES[char]);
export const spoken = (card) => `${rankLabel(card.rank)} ${SUIT_NAME[card.suit]}`;

export const scoreCards = (cards) => `<span class="result-cards">${cards.map((card) =>
  `<span class="result-card${isRedCard(card) ? ' red' : ''}" role="img" aria-label="${esc(spoken(card))}">${esc(cardLabel(card))}</span>`).join('')}</span>`;

// Mặt lá dùng ảnh từ bộ bài chung, với ký hiệu chữ cho ảnh chưa có.
export function faceHtml(card) {
  const url = cardImageUrl(card);
  if (url) return `<img src="${esc(url)}" alt="" draggable="false">`;
  const big = card.rank > 10 ? esc(rankLabel(card.rank)) : SUIT_SYMBOL[card.suit];
  return `<span class="r">${esc(rankLabel(card.rank))}<br>${SUIT_SYMBOL[card.suit]}</span><span class="s">${big}</span>`;
}
