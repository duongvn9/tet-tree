// A simple stand-in player: used when someone leaves the room and in the full-game simulation test.
import { cardPoints } from './cards.js';
import { canExtend, canWin, findBestMelds } from './melds.js';
import { eatOptions } from './game.js';

export function botAction(state, seat) {
  const me = state.players[seat];
  if (state.phase === 'play' && seat === state.turn) {
    if (state.turnStage === 'start') {
      const options = eatOptions(state, seat);
      return options.length ? { type: 'eat', seat, cardIds: options[0] } : { type: 'draw', seat };
    }
    if (canWin(me.hand)) return { type: 'declareWin', seat };
    const { leftover } = findBestMelds(me.hand);
    const pool = leftover.length ? leftover : me.hand;
    const worst = [...pool].sort((a, b) => cardPoints(b) - cardPoints(a))[0];
    return { type: 'discard', seat, cardId: worst.id };
  }
  if (state.phase === 'show' && !me.shown) {
    return { type: 'show', seat, melds: findBestMelds(me.hand).melds.map((m) => m.map((c) => c.id)) };
  }
  if (state.phase === 'send' && !me.sendDone) {
    if (me.exposed.length) {
      for (const card of [...me.hand].sort((a, b) => cardPoints(b) - cardPoints(a))) {
        for (const target of state.players) {
          const meldIndex = target.exposed.findIndex((meld) => canExtend(meld, card));
          if (meldIndex >= 0) return { type: 'send', seat, cardId: card.id, targetSeat: target.seat, meldIndex };
        }
      }
    }
    return { type: 'endSend', seat };
  }
  return null;
}
