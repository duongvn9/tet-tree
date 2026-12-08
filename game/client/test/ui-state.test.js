import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, botAction, createGame, makeCard, viewFor } from '@tet/phom-shared';
import {
  cardLabel, characterState, deriveUi, detectEvents, relativePosition, scoreboard, sendTargets, sortHand, translateError,
} from '../src/ui-state.js';

const members = [0, 1, 2, 3].map((seat) => ({ seat, name: `P${seat}`, connected: true, isBot: false }));
const room = (phase = 'playing') => ({ id: 'abc', phase, host: 0, members });
const stateFor = (game, you, phase) => ({ room: room(phase ?? (game.phase === 'finished' ? 'finished' : 'playing')), you, game: viewFor(game, you) });
const step = (game) => {
  for (let seat = 0; seat < 4; seat += 1) { const a = botAction(game, seat); if (a) return applyAction(game, a); }
  throw new Error('nobody can act');
};

test('nhãn lá bài và sắp xếp', () => {
  assert.equal(cardLabel(makeCard(1, 'S')), 'A♠');
  assert.equal(cardLabel(makeCard(12, 'H')), 'Q♥');
  const hand = [makeCard(5, 'H'), makeCard(5, 'S'), makeCard(2, 'H')];
  assert.deepEqual(sortHand(hand, 'rank').map((c) => c.id), ['2H', '5S', '5H']);
  assert.deepEqual(sortHand(hand, 'suit').map((c) => c.id), ['5S', '2H', '5H']);
});

test('vị trí ghế: mình ở dưới, người đi sau ở bên phải', () => {
  assert.equal(relativePosition(2, 2), 0);
  assert.equal(relativePosition(3, 2), 1);
  assert.equal(relativePosition(0, 2), 2);
  assert.equal(relativePosition(1, 2), 3);
});

test('sảnh: chủ phòng mới bắt đầu được, đủ 4 người mới bắt đầu thường', () => {
  const lobby = (n, you) => ({ room: { id: 'x', phase: 'lobby', host: 0, members: members.slice(0, n) }, you, game: null });
  assert.equal(deriveUi(lobby(2, 0)).screen, 'lobby');
  assert.equal(deriveUi(lobby(2, 0)).canStart, false);
  assert.equal(deriveUi(lobby(2, 0)).canStartWithBots, true);
  assert.equal(deriveUi(lobby(4, 0)).canStart, true);
  assert.equal(deriveUi(lobby(4, 1)).canStart, false);
  assert.equal(deriveUi(null).screen, 'join');
});

test('người đi đầu có 10 lá: chỉ được đánh, phải chọn đúng một lá', () => {
  const game = createGame({ seed: 7, first: 0 });
  const s = stateFor(game, 0);
  assert.equal(deriveUi(s).can.draw, false);
  assert.equal(deriveUi(s).can.discard, false);
  const one = deriveUi(s, { selected: [s.game.players[0].hand[0].id] });
  assert.equal(one.can.discard, true);
  assert.equal(deriveUi(s, { selected: s.game.players[0].hand.slice(0, 2).map((c) => c.id) }).can.discard, false);
  // Người khác chỉ thấy đang chờ.
  const other = deriveUi(stateFor(game, 2));
  assert.equal(other.can.draw, false);
  assert.match(other.status, /P0/);
});

test('lượt sau: bốc được, và nút ăn xuất hiện khi lá vừa đánh ghép được phỏm', () => {
  const game = createGame({ seed: 3, first: 0 });
  // Sắp đặt: ghế 1 có 7♥ 8♥, ghế 0 đánh 9♥.
  game.players[0].hand[0] = makeCard(9, 'H');
  game.players[1].hand.splice(0, 2, makeCard(7, 'H'), makeCard(8, 'H'));
  const after = applyAction(game, { type: 'discard', seat: 0, cardId: '9H' });
  const ui = deriveUi(stateFor(after, 1));
  assert.equal(ui.can.draw, true);
  assert.ok(ui.eatChoices.some((e) => e.cardIds.includes('7H') && e.cardIds.includes('8H')));
  assert.match(ui.eatChoices[0].label, /9♥/);
});

test('hạ phỏm: chỉ ghép được nhóm hợp lệ và chưa ghép', () => {
  let game = createGame({ seed: 11 });
  while (game.phase === 'play') game = step(game);
  assert.equal(game.phase, 'show');
  const seat = game.players.findIndex((p) => !p.shown);
  game.players[seat].hand = [makeCard(4, 'S'), makeCard(4, 'C'), makeCard(4, 'D'), makeCard(9, 'H'), makeCard(1, 'C')];
  const s = stateFor(game, seat);
  assert.equal(deriveUi(s, { selected: ['4S', '4C', '4D'] }).can.group, true);
  assert.equal(deriveUi(s, { selected: ['4S', '4C', '9H'] }).can.group, false);
  assert.equal(deriveUi(s, { selected: ['4S', '4C', '4D'], pending: [['4S', '4C', '4D']] }).can.group, false);
  const ui = deriveUi(s, { selected: [], pending: [['4S', '4C', '4D']] });
  assert.equal(ui.can.show, true);
  assert.match(ui.hint, /10 điểm/);
  assert.deepEqual(ui.lockedIds.sort(), ['4C', '4D', '4S']);
});

test('gửi bài: chỉ gợi ý phỏm nhận được lá đó', () => {
  const game = {
    players: [
      { seat: 0, exposed: [[makeCard(3, 'S'), makeCard(4, 'S'), makeCard(5, 'S')]] },
      { seat: 1, exposed: [[makeCard(9, 'D'), makeCard(9, 'C'), makeCard(9, 'H')]] },
      { seat: 2, exposed: [] }, { seat: 3, exposed: [] },
    ],
  };
  assert.deepEqual(sendTargets(game, makeCard(6, 'S')), [{ targetSeat: 0, meldIndex: 0 }]);
  assert.deepEqual(sendTargets(game, makeCard(9, 'S')), [{ targetSeat: 1, meldIndex: 0 }]);
  assert.deepEqual(sendTargets(game, makeCard(7, 'S')), []);
});

test('một ván đầy đủ với bot: giao diện không vỡ ở pha nào, cuối ván có bảng điểm và trạng thái nhân vật', () => {
  let game = createGame({ seed: 42 });
  let prev = null;
  const seen = new Set();
  const kinds = new Set();
  for (let guard = 0; game.phase !== 'finished' && guard < 500; guard += 1) {
    for (let you = 0; you < 4; you += 1) { const ui = deriveUi(stateFor(game, you)); assert.equal(ui.screen, 'table'); assert.ok(ui.status); }
    const view = viewFor(game, 0);
    detectEvents(prev, view).forEach((e) => kinds.add(e.kind));
    prev = view; seen.add(game.phase);
    game = step(game);
  }
  assert.equal(game.phase, 'finished');
  assert.ok(kinds.has('discard'));
  assert.ok(kinds.has('draw'));
  const s = stateFor(game, 1);
  const board = scoreboard(s);
  assert.equal(board.length, 4);
  assert.deepEqual(board.map((r) => r.place), [1, 2, 3, 4]);
  assert.equal(board[3].title, 'Bét');
  assert.ok(['Nhất', 'Ù'].includes(board[0].title));
  const states = [0, 1, 2, 3].map((seat) => characterState(s.game, seat));
  assert.equal(states.filter((x) => x === 'kneel').length, 1);
  assert.equal(states[game.result.loser], 'kneel');
  assert.equal(states.filter((x) => x === 'laugh').length, 3);
});

test('ván đang chơi: người tới lượt cầm bài, người khác lắc lư', () => {
  const game = createGame({ seed: 1, first: 2 });
  const v = viewFor(game, 0);
  assert.deepEqual([0, 1, 2, 3].map((s) => characterState(v, s)), ['idle', 'idle', 'hold', 'idle']);
});

test('dịch lỗi server sang tiếng Việt', () => {
  assert.equal(translateError('not your turn'), 'Chưa tới lượt bạn.');
  assert.match(translateError('weird'), /weird/);
});
