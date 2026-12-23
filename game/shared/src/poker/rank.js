export const HAND_NAMES = [
  'Bài cao', 'Một đôi', 'Hai đôi', 'Bộ ba', 'Sảnh',
  'Thùng', 'Cù lũ', 'Tứ quý', 'Thùng phá sảnh',
];

export function compareHands(a, b) {
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

function rankFive(cards) {
  const ranks = cards.map((card) => card.rank === 1 ? 14 : card.rank).sort((a, b) => b - a);
  const counts = new Map();
  for (const rank of ranks) counts.set(rank, (counts.get(rank) ?? 0) + 1);
  const groups = [...counts].sort(([rankA, countA], [rankB, countB]) => countB - countA || rankB - rankA);
  const [first, second] = groups;
  const ordered = groups.map(([rank]) => rank);
  const flush = cards.every((card) => card.suit === cards[0].suit);
  let straight = 0;
  if (counts.size === 5) {
    if (ranks[0] - ranks[4] === 4) straight = ranks[0];
    else if (ranks[0] === 14 && ranks[1] === 5 && ranks[4] === 2) straight = 5;
  }

  if (flush && straight) return [8, straight];
  if (first[1] === 4) return [7, ...ordered];
  if (first[1] === 3 && second[1] === 2) return [6, ...ordered];
  if (flush) return [5, ...ranks];
  if (straight) return [4, straight];
  if (first[1] === 3) return [3, ...ordered];
  if (first[1] === 2 && second[1] === 2) return [2, ...ordered];
  if (first[1] === 2) return [1, ...ordered];
  return [0, ...ranks];
}

export function bestHand(cards) {
  // Omit each possible pair from the seven cards to compare all 21 five-card hands.
  let best = null;
  for (let i = 0; i < cards.length - 1; i += 1) {
    for (let j = i + 1; j < cards.length; j += 1) {
      const five = cards.filter((_, index) => index !== i && index !== j);
      const score = rankFive(five);
      if (!best || compareHands(score, best.score) > 0) best = { score, cards: five };
    }
  }
  return best;
}
