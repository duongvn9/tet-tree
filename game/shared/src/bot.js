// Shared policy for stand-in players and automatic discards.
import { cardPoints, handPoints, SUITS } from './cards.js';
import { canWin, eligibleMelds, findBestMelds } from './melds.js';
import { discardBlockReason, eatOptions, mustShow, sendTargets } from './game.js';

const byPointsDesc = (cards) => [...cards].sort((a, b) => cardPoints(b) - cardPoints(a));

// Call once the player is allowed to discard. Returns a card from the hand, or null.
export function chooseAutoDiscard(player) {
  const { hand, shown } = player;
  const legal = hand.filter((card) => !discardBlockReason(player, card.id)).sort((a, b) =>
    cardPoints(b) - cardPoints(a) || SUITS.indexOf(a.suit) - SUITS.indexOf(b.suit));
  if (!legal.length) return null;

  const locked = shown ? [] : player.eaten.map((card) => card.id);
  const eatMelds = shown ? [] : player.eatMelds;
  const inMeld = new Set(eligibleMelds(hand, locked, eatMelds).flat().map((card) => card.id));
  const loose = legal.find((card) => !inMeld.has(card.id));
  if (loose) return loose;

  // Overlapping melds can cover every legal card. Compare the best lay-down after each discard.
  let best = null;
  let bestPoints = Infinity;
  let bestCount = Infinity;
  for (const card of legal) {
    const plan = findBestMelds(hand.filter((other) => other.id !== card.id), locked, eatMelds);
    if (!plan) continue;
    const points = handPoints(plan.leftover);
    if (points < bestPoints || (points === bestPoints && plan.leftover.length < bestCount)) {
      best = card;
      bestPoints = points;
      bestCount = plan.leftover.length;
    }
  }
  return best;
}

export function botAction(state, seat) {
  if (state.phase !== 'play' || seat !== state.turn) return null;
  const me = state.players[seat];
  const locked = me.eaten.map((c) => c.id);

  if (state.turnStage === 'start') {
    const options = eatOptions(state, seat);
    if (options.length) return { type: 'eat', seat, cardIds: options[0] };
    return { type: 'draw', seat };
  }

  if (!me.shown && canWin(me.hand, locked, me.eatMelds)) return { type: 'declareWin', seat };

  if (mustShow(state, seat)) {
    const { melds } = findBestMelds(me.hand, locked, me.eatMelds);
    return { type: 'show', seat, melds: melds.map((m) => m.map((c) => c.id)) };
  }

  if (me.shown && me.exposed.length && me.hand.length > 1) {
    for (const card of byPointsDesc(me.hand)) {
      const [target] = sendTargets(state, seat, card);
      if (target) return { type: 'send', seat, cardId: card.id, ...target };
    }
  }

  const card = chooseAutoDiscard(me);
  return card ? { type: 'discard', seat, cardId: card.id } : null;
}
