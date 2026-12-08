// A simple stand-in player: used when someone leaves the room and in the full-game simulation test.
import { cardPoints } from './cards.js';
import { canWin, findBestMelds } from './melds.js';
import { eatOptions, mustShow, sendTargets } from './game.js';

const byPointsDesc = (cards) => [...cards].sort((a, b) => cardPoints(b) - cardPoints(a));

export function botAction(state, seat) {
  if (state.phase !== 'play' || seat !== state.turn) return null;
  const me = state.players[seat];
  const locked = me.eaten.map((c) => c.id);

  if (state.turnStage === 'start') {
    const options = eatOptions(state, seat);
    if (options.length) return { type: 'eat', seat, cardIds: options[0] };
    return { type: 'draw', seat };
  }

  if (!me.shown && canWin(me.hand, locked)) return { type: 'declareWin', seat };

  if (mustShow(state, seat)) {
    const { melds } = findBestMelds(me.hand, locked);
    return { type: 'show', seat, melds: melds.map((m) => m.map((c) => c.id)) };
  }

  if (me.shown && me.exposed.length && me.hand.length > 1) {
    for (const card of byPointsDesc(me.hand)) {
      const [target] = sendTargets(state, seat, card);
      if (target) return { type: 'send', seat, cardId: card.id, ...target };
    }
  }

  // Throw the highest card that no meld needs, never an eaten one.
  const pool = me.shown ? me.hand : findBestMelds(me.hand, locked).leftover;
  const free = (c) => !locked.includes(c.id) || me.shown;
  const card = byPointsDesc(pool).find(free)
    ?? byPointsDesc(me.hand).find((c) => free(c) && findBestMelds(me.hand.filter((x) => x.id !== c.id), locked));
  return { type: 'discard', seat, cardId: card.id };
}
