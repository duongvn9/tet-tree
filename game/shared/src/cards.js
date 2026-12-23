// 52-card deck. Rank 1..13 (A=1, J=11, Q=12, K=13), suits S (bích), C (chuồn), D (rô), H (cơ).
export const SUITS = ['S', 'C', 'D', 'H'];
export const RANKS = Array.from({ length: 13 }, (_, i) => i + 1);

export const makeCard = (rank, suit) => ({ id: `${rank}${suit}`, rank, suit });
export const createDeck = () => SUITS.flatMap((s) => RANKS.map((r) => makeCard(r, s)));

// Points of a leftover card: A=1, 2..10 face value, J=11, Q=12, K=13.
export const cardPoints = (card) => card.rank;
export const handPoints = (cards) => cards.reduce((sum, c) => sum + cardPoints(c), 0);

// Small seedable PRNG so games can be replayed in tests and on the server.
export const mulberry32 = (seed) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const shuffle = (cards, rng = Math.random) => {
  const out = [...cards];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};
