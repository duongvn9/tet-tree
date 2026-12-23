import { createDeck, shuffle } from '../cards.js';
import { bestHand, compareHands } from './rank.js';

export const STARTING_STACK = 1000;
export const SMALL_BLIND = 5;
export const BIG_BLIND = 10;
export const MAX_SEATS = 4;
const STREETS = ['preflop', 'flop', 'turn', 'river'];

export class PokerError extends Error {}

function clockwise(players, after) {
  return [...players].sort((a, b) =>
    (a.seat - after + MAX_SEATS - 1) % MAX_SEATS - (b.seat - after + MAX_SEATS - 1) % MAX_SEATS);
}

function commit(player, amount) {
  player.stack -= amount;
  player.streetBet += amount;
  player.committed += amount;
}

export function createPokerHand({ seats, previous = null, handId = 1, deck = shuffle(createDeck()) }) {
  const players = seats.map(({ seat, stack }) => ({
    seat, stack, hand: [], folded: false, streetBet: 0, committed: 0, actedAt: null,
  }));
  const active = players.filter((player) => player.stack > 0);
  if (active.length < 2) throw new PokerError('waiting for 2 funded players');
  let button = previous ? clockwise(active, previous.button)[0] : clockwise(active, -1)[0];
  if (active.length === 2 && previous) {
    // When the table shrinks to two, move the big blind forward from its last seat.
    const nextBig = clockwise(active, previous.bigBlind)[0];
    button = active.find((player) => player !== nextBig);
  }
  const small = active.length === 2 ? button : clockwise(active, button.seat)[0];
  const big = clockwise(active, small.seat)[0];
  const shoe = [...deck];
  const dealOrder = clockwise(active, button.seat);
  for (let round = 0; round < 2; round += 1) {
    for (const player of dealOrder) player.hand.push(shoe.pop());
  }
  commit(small, Math.min(small.stack, SMALL_BLIND));
  commit(big, Math.min(big.stack, BIG_BLIND));
  return advance({
    players, deck: shoe, board: [], phase: 'play', street: 'preflop', handId, revision: 0,
    button: button.seat, smallBlind: small.seat, bigBlind: big.seat,
    turn: null, bet: BIG_BLIND, lastRaise: BIG_BLIND, result: null,
  }, big.seat);
}

const isLive = (player) => player.hand.length > 0 && !player.folded;

function settle(game, live) {
  const showdown = live.length > 1;
  const hands = showdown ? live.map((player) => ({
    seat: player.seat, ...bestHand([...player.hand, ...game.board]),
  })) : [];
  const scores = new Map(hands.map(({ seat, score }) => [seat, score]));
  const pots = [];
  const awards = new Map();
  const returned = [];
  const levels = [...new Set(game.players.map((player) => player.committed))].filter(Boolean).sort((a, b) => a - b);
  let previous = 0;
  for (const level of levels) {
    const contributors = game.players.filter((player) => player.committed >= level);
    const amount = (level - previous) * contributors.length;
    previous = level;
    if (contributors.length === 1) {
      contributors[0].stack += amount;
      returned.push({ seat: contributors[0].seat, amount });
      continue;
    }
    let winners = showdown ? contributors.filter(isLive) : live;
    if (showdown) {
      const best = winners.reduce((top, player) => {
        const score = scores.get(player.seat);
        return !top || compareHands(score, top) > 0 ? score : top;
      }, null);
      winners = winners.filter((player) => compareHands(scores.get(player.seat), best) === 0);
    }
    // Odd chips go to the first tied seat clockwise from the button.
    const ordered = clockwise(winners, game.button);
    pots.push({ amount, winners: ordered.map((player) => player.seat) });
    ordered.forEach((player, index) => {
      const win = Math.floor(amount / ordered.length) + Number(index < amount % ordered.length);
      player.stack += win;
      awards.set(player.seat, (awards.get(player.seat) ?? 0) + win);
    });
  }
  game.phase = 'finished';
  game.turn = null;
  game.result = {
    showdown, hands, pots, returned,
    payouts: [...awards].map(([seat, amount]) => ({ seat, amount })),
  };
  return game;
}

function advance(game, afterSeat) {
  const live = game.players.filter(isLive);
  if (live.length === 1) return settle(game, live);
  const able = live.filter((player) => player.stack > 0);
  for (;;) {
    let pending = able.filter((player) => player.actedAt === null || player.streetBet < game.bet);
    if (able.length === 1) {
      // With no opponent left to bet, only an actual outstanding call needs a turn.
      game.bet = Math.max(...live.map((player) => player.streetBet));
      pending = able.filter((player) => player.streetBet < game.bet);
    }
    if (pending.length) {
      game.turn = clockwise(pending, afterSeat)[0].seat;
      return game;
    }
    if (game.street === 'river') return settle(game, live);
    game.street = STREETS[STREETS.indexOf(game.street) + 1];
    game.deck.pop(); // burn before dealing the next street
    const count = game.street === 'flop' ? 3 : 1;
    for (let i = 0; i < count; i += 1) game.board.push(game.deck.pop());
    for (const player of game.players) {
      player.streetBet = 0;
      player.actedAt = null;
    }
    game.bet = 0;
    game.lastRaise = BIG_BLIND;
    afterSeat = game.button;
  }
}

export function legalPokerActions(game, seat) {
  if (game.phase !== 'play' || game.turn !== seat) return null;
  const player = game.players.find((entry) => entry.seat === seat);
  const owed = game.bet - player.streetBet;
  const call = Math.min(player.stack, owed);
  const max = player.streetBet + player.stack;
  const min = game.bet + game.lastRaise;
  const canRaise = game.players.some((other) => other !== player && isLive(other) && other.stack > 0)
    && (player.actedAt === null || game.bet - player.actedAt >= game.lastRaise);
  return {
    check: owed === 0, call, allIn: max <= game.bet || canRaise,
    wager: canRaise && max >= min ? { type: game.bet ? 'raise' : 'bet', min, max } : null,
  };
}

export function applyPokerAction(game, { seat, type, amount }) {
  const legal = legalPokerActions(game, seat);
  if (!legal) throw new PokerError('not your turn');
  const next = {
    ...game, revision: game.revision + 1, players: game.players.map((player) => ({ ...player })),
    deck: [...game.deck], board: [...game.board],
  };
  const player = next.players.find((entry) => entry.seat === seat);
  let target = player.streetBet;
  switch (type) {
    case 'fold': player.folded = true; break;
    case 'check':
      if (!legal.check) throw new PokerError('cannot check facing a bet');
      break;
    case 'call':
      if (!legal.call) throw new PokerError('nothing to call');
      target += legal.call;
      break;
    case 'bet':
    case 'raise':
      if (legal.wager?.type !== type || !Number.isSafeInteger(amount) || amount < legal.wager.min || amount > legal.wager.max) {
        throw new PokerError('invalid bet amount');
      }
      target = amount;
      break;
    case 'allIn':
      if (!legal.allIn) throw new PokerError('cannot raise now');
      target += player.stack;
      break;
    default: throw new PokerError('unknown action');
  }
  commit(player, target - player.streetBet);
  if (target > next.bet) {
    const increase = target - next.bet;
    if (increase >= next.lastRaise) next.lastRaise = increase;
    next.bet = target;
  }
  player.actedAt = next.bet;
  return advance(next, seat);
}

export function pokerViewFor(game, seat) {
  const show = new Set(game.result?.hands.map((hand) => hand.seat));
  return {
    phase: game.phase, street: game.street, handId: game.handId, revision: game.revision,
    turn: game.turn, board: game.board, button: game.button, smallBlind: game.smallBlind, bigBlind: game.bigBlind,
    pot: game.result ? game.result.pots.reduce((total, pot) => total + pot.amount, 0)
      : game.players.reduce((total, player) => total + player.committed, 0),
    players: game.players.map((player) => ({
      seat: player.seat, stack: player.stack, streetBet: player.streetBet, folded: player.folded,
      handCount: player.hand.length, hand: player.seat === seat || show.has(player.seat) ? player.hand : undefined,
    })),
    legal: legalPokerActions(game, seat), result: game.result,
  };
}
