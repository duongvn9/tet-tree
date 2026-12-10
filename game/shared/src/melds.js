// Phỏm rules: a meld is 3+ cards of one rank with different suits (set), or 3+ consecutive cards of one suit (run).
// Aces are low only (A-2-3 is a run, Q-K-A is not).
import { handPoints } from './cards.js';

export const isSet = (cards) =>
  cards.length >= 3 && cards.length <= 4
  && cards.every((c) => c.rank === cards[0].rank)
  && new Set(cards.map((c) => c.suit)).size === cards.length;

export const isRun = (cards) => {
  if (cards.length < 3) return false;
  if (!cards.every((c) => c.suit === cards[0].suit)) return false;
  const ranks = cards.map((c) => c.rank).sort((a, b) => a - b);
  return ranks.every((r, i) => i === 0 || r === ranks[i - 1] + 1);
};

export const isMeld = (cards) => isSet(cards) || isRun(cards);

// Would `card` still make a valid meld when added to `meld`? (used for "gửi bài")
export const canExtend = (meld, card) => !meld.some((c) => c.id === card.id) && isMeld([...meld, card]);

const combinations = (items, size) => {
  const out = [];
  const walk = (start, picked) => {
    if (picked.length === size) { out.push([...picked]); return; }
    for (let i = start; i < items.length; i += 1) { picked.push(items[i]); walk(i + 1, picked); picked.pop(); }
  };
  walk(0, []);
  return out;
};

// Every valid meld that can be cut from `cards`.
export const candidateMelds = (cards) => {
  const melds = [];
  const byRank = new Map();
  const bySuit = new Map();
  for (const c of cards) {
    byRank.set(c.rank, [...(byRank.get(c.rank) ?? []), c]);
    bySuit.set(c.suit, [...(bySuit.get(c.suit) ?? []), c]);
  }
  for (const group of byRank.values()) {
    for (const size of [3, 4]) if (group.length >= size) melds.push(...combinations(group, size));
  }
  for (const group of bySuit.values()) {
    const sorted = [...group].sort((a, b) => a.rank - b.rank);
    for (let i = 0; i < sorted.length; i += 1) {
      for (let j = i + 2; j < sorted.length; j += 1) {
        const slice = sorted.slice(i, j + 1);
        if (isRun(slice)) melds.push(slice);
      }
    }
  }
  return melds;
};

// A meld that uses any card from an eat must keep the entire group together.
export const keepsEatMelds = (ids, eatMelds = []) => eatMelds.every((group) =>
  !group.some((id) => ids.includes(id)) || group.every((id) => ids.includes(id)));

export const eligibleMelds = (hand, locked = [], eatMelds = []) => candidateMelds(hand).filter((meld) =>
  meld.filter((c) => locked.includes(c.id)).length <= 1 && keepsEatMelds(meld.map((c) => c.id), eatMelds));

// Arrange a hand into disjoint melds leaving the fewest points (then the fewest cards) uncovered.
// `locked` are ids of eaten cards: every one must end up in a meld, and no meld may hold two of them.
// `eatMelds` holds the full card ids used for each eat, including the eaten card.
// Returns null when the locked cards cannot be placed that way.
export const findBestMelds = (hand, locked = [], eatMelds = []) => {
  const must = new Set(locked);
  const lockedIn = (meld) => meld.filter((c) => must.has(c.id)).length;
  const candidates = eligibleMelds(hand, locked, eatMelds);
  let best = null;
  let bestScore = null;
  const walk = (from, used, chosen, covered) => {
    if (covered === must.size) {
      const leftover = hand.filter((c) => !used.has(c.id));
      const score = [handPoints(leftover), leftover.length];
      if (!bestScore || score[0] < bestScore[0] || (score[0] === bestScore[0] && score[1] < bestScore[1])) {
        best = { melds: chosen.map((m) => [...m]), leftover }; bestScore = score;
      }
    }
    for (let i = from; i < candidates.length; i += 1) {
      const meld = candidates[i];
      if (meld.some((c) => used.has(c.id))) continue;
      meld.forEach((c) => used.add(c.id)); chosen.push(meld);
      walk(i + 1, used, chosen, covered + lockedIn(meld));
      chosen.pop(); meld.forEach((c) => used.delete(c.id));
    }
  };
  walk(0, new Set(), [], 0);
  return best;
};

export const U_MELDS = 3;

// "Ù": 3 melds (the 10th card is the one thrown away), or no leftover at all (0 điểm). Eaten cards must each sit in a
// meld of their own. Returns the winning arrangement (fewest leftover points first), or null when there is none.
export const findWinMelds = (hand, locked = [], eatMelds = []) => {
  if (!hand.length) return null;
  const must = new Set(locked);
  const lockedIn = (meld) => meld.filter((c) => must.has(c.id)).length;
  const candidates = eligibleMelds(hand, locked, eatMelds);
  let best = null;
  let bestPoints = Infinity;
  const walk = (from, used, chosen, covered) => {
    if (covered === must.size) {
      const leftover = hand.filter((c) => !used.has(c.id));
      const wins = chosen.length >= U_MELDS || leftover.length === 0;
      const points = handPoints(leftover);
      if (wins && points < bestPoints) { best = { melds: chosen.map((m) => [...m]), leftover }; bestPoints = points; }
    }
    for (let i = from; i < candidates.length; i += 1) {
      const meld = candidates[i];
      if (meld.some((c) => used.has(c.id))) continue;
      meld.forEach((c) => used.add(c.id)); chosen.push(meld);
      walk(i + 1, used, chosen, covered + lockedIn(meld));
      chosen.pop(); meld.forEach((c) => used.delete(c.id));
    }
  };
  walk(0, new Set(), [], 0);
  return best;
};

export const canWin = (hand, locked = [], eatMelds = []) => findWinMelds(hand, locked, eatMelds) !== null;

// Ways to "ăn" `card`: pick 2 or 3 hand cards that form a meld with it. Returns arrays of hand card ids, smallest first.
export const findEatMelds = (hand, card) => {
  const out = [];
  for (const size of [2, 3]) {
    for (const combo of combinations(hand, size)) if (isMeld([card, ...combo])) out.push(combo.map((c) => c.id));
  }
  return out;
};
