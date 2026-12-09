import { randomInt } from 'node:crypto';
import { createDeck, shuffle } from '../../shared/src/cards.js';
import {
  applyPokerAction, BIG_BLIND, createPokerHand, legalPokerActions, PokerError, pokerViewFor, STARTING_STACK,
} from '../../shared/src/poker/game.js';
import { Room, RoomError } from './room.js';

function botMove(game, seat, legal) {
  if (legal.check) return 'check';
  const player = game.players.find((entry) => entry.seat === seat);
  const [first, second] = player.hand;
  const strong = first.rank === second.rank || [first.rank, second.rank].every((rank) => rank === 1 || rank >= 11);
  return legal.call <= BIG_BLIND * 2 || (strong && legal.call <= player.stack / 5) ? 'call' : 'fold';
}

export class PokerRoom extends Room {
  constructor(id, options = {}) {
    super(id, options);
    this.gameType = 'poker';
    this.turnMs = options.pokerTurnMs ?? 30_000;
    this.deadline = null;
    this.scheduled = null;
    this.handId = 0;
  }

  get host() { return this.members.find((member) => !member.isBot && member.connected)?.seat ?? null; }

  start(seat, { fillBots = false } = {}) {
    if (seat !== this.host) throw new RoomError('only the host can start');
    if (this.phase !== 'lobby') throw new RoomError('the game has already started');
    if (this.members.length < 2 && !fillBots) throw new RoomError('waiting for 2 players');
    if (fillBots) this.fillWithBots();
    this.deal(true);
  }

  participants() {
    return this.members.filter((member) => !member.left);
  }

  nextHand() {
    const players = this.participants();
    if (players.length < 2) return null;
    const remaining = this.game?.players.filter((player) => player.stack > 0
      && players.some((member) => member.seat === player.seat)) ?? [];
    return remaining.length >= 2 ? 'deal' : 'reset';
  }

  rematch(seat, message) {
    if (seat !== this.host) throw new RoomError('only the host can start a new game');
    if (this.phase !== 'finished') throw new RoomError('the game is not finished');
    if (message?.handId !== this.game.handId) throw new RoomError('the turn has changed');
    const next = this.nextHand();
    if (!next) throw new RoomError('waiting for 2 players');
    this.deal(next === 'reset');
  }

  deal(reset) {
    const previous = this.game;
    const seats = this.participants().map(({ seat }) => ({
      seat, stack: reset ? STARTING_STACK : previous.players.find((player) => player.seat === seat).stack,
    }));
    const deck = shuffle(createDeck(), () => randomInt(2 ** 32) / 2 ** 32);
    this.game = createPokerHand({ seats, previous, handId: ++this.handId, deck });
    this.updatePhase();
    this.pump();
  }

  act(seat, message) {
    if (this.phase !== 'playing') throw new RoomError('there is no game running');
    const { handId, revision, type, amount } = message ?? {};
    if (handId !== this.game.handId || revision !== this.game.revision) throw new RoomError('the turn has changed');
    try {
      this.playPoker({ seat, type, amount });
    } catch (error) {
      if (error instanceof PokerError) throw new RoomError(error.message);
      throw error;
    }
  }

  playPoker(action) {
    this.game = applyPokerAction(this.game, action);
    this.updatePhase();
    this.pump();
  }

  updatePhase() {
    this.phase = this.game.phase === 'finished' ? 'finished' : 'playing';
    this.touched = Date.now();
  }

  leave(seat) {
    const member = this.bySeat(seat);
    if (member) member.left = true;
    super.leave(seat);
  }

  pump() {
    if (this.scheduled === this.game) return;
    this.scheduled = this.game;
    clearTimeout(this.timer);
    this.timer = null;
    this.deadline = null;
    if (this.phase !== 'playing') return;
    const game = this.game;
    const seat = game.turn;
    const isBot = this.bySeat(seat).isBot;
    const delay = isBot ? this.botDelayMs : this.turnMs;
    this.deadline = Date.now() + delay;
    this.timer = setTimeout(() => {
      if (this.game !== game) return;
      const legal = legalPokerActions(game, seat);
      const type = isBot ? botMove(game, seat, legal) : legal.check ? 'check' : 'fold';
      this.playPoker({ seat, type });
      this.onChange(this);
    }, delay);
    this.timer.unref?.();
  }

  view(seat) {
    return {
      room: { ...this.publicRoom(), gameType: this.gameType, nextHand: this.phase === 'finished' ? this.nextHand() : null },
      you: seat,
      game: this.game ? { ...pokerViewFor(this.game, seat), remainingMs: this.deadline === null ? null : Math.max(0, this.deadline - Date.now()) } : null,
    };
  }
}
