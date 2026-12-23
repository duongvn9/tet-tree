import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAction, botAction, createGame, handPoints, makeCard, mustShow, viewFor } from '@tet/phom-shared';
import {
  autoShowMelds, canLeaveRoom, cardLabel, characterState, deriveUi, detectEvents, LEAVE_HINT, relativePosition, scoreboard,
  sendTargets, sortHand, translateError,
} from '../src/ui-state.js';

const members = [0, 1, 2, 3].map((seat) => ({ seat, name: `P${seat}`, connected: true, isBot: false }));
const room = (phase = 'playing') => ({ id: 'abc', phase, host: 0, members });
const stateFor = (game, you, phase) => ({ room: room(phase ?? (game.phase === 'finished' ? 'finished' : 'playing')), you, game: viewFor(game, you) });
const step = (game) => {
  const a = botAction(game, game.turn);
  if (!a) throw new Error('nobody can act');
  return applyAction(game, a);
};

test('nhãn lá bài và sắp xếp', () => {
  assert.equal(cardLabel(makeCard(1, 'S')), 'A♠');
  assert.equal(cardLabel(makeCard(12, 'H')), 'Q♥');
  const hand = [makeCard(5, 'H'), makeCard(5, 'S'), makeCard(2, 'H')];
  assert.deepEqual(sortHand(hand, 'rank').map((c) => c.id), ['2H', '5S', '5H']);
  assert.deepEqual(sortHand(hand, 'suit').map((c) => c.id), ['5S', '2H', '5H']);
});

test('xếp theo bộ đặt phỏm ngang và phỏm dây liền nhau trước bài lẻ', () => {
  const hand = [
    makeCard(8, 'H'), makeCard(2, 'S'), makeCard(8, 'S'), makeCard(7, 'H'), makeCard(4, 'D'),
    makeCard(3, 'S'), makeCard(2, 'C'), makeCard(4, 'S'), makeCard(8, 'C'),
  ];
  assert.deepEqual(sortHand(hand, 'meld').map((c) => c.id), ['2S', '3S', '4S', '8S', '8C', '8H', '2C', '4D', '7H']);
  assert.equal(hand[0].id, '8H');

  const eatenHand = [makeCard(4, 'S'), makeCard(5, 'S'), makeCard(6, 'S'), makeCard(6, 'H'), makeCard(6, 'D')];
  assert.deepEqual(sortHand(eatenHand, 'meld', ['6S'], [['6S', '4S', '5S']]).map((c) => c.id),
    ['4S', '5S', '6S', '6D', '6H']);
});

test('chỉ người bốc nhận diện được lá mới trên tay', () => {
  const game = createGame({ seed: 3, first: 0 });
  const before = applyAction(game, { type: 'discard', seat: 0, cardId: game.players[0].hand[0].id });
  const after = applyAction(before, { type: 'draw', seat: 1 });

  assert.deepEqual(detectEvents(viewFor(before, 1), viewFor(after, 1)), [{ seat: 1, kind: 'draw', card: before.deck[0] }]);
  assert.deepEqual(detectEvents(viewFor(before, 0), viewFor(after, 0)), [{ seat: 1, kind: 'draw' }]);
  assert.deepEqual(detectEvents(viewFor(after, 1), viewFor(after, 1)), []);
  assert.deepEqual(detectEvents(null, viewFor(after, 1)), []);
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

test('quyền rời phòng cập nhật theo pha phòng mà server gửi', () => {
  assert.equal(canLeaveRoom(null), false);
  for (const gameType of ['phom', 'poker']) {
    assert.equal(canLeaveRoom({ gameType, phase: 'lobby' }), true);
    assert.equal(canLeaveRoom({ gameType, phase: 'playing' }), false);
    assert.equal(canLeaveRoom({ gameType, phase: 'finished' }), true);
  }
  assert.equal(canLeaveRoom({ gameType: 'phom', phase: 'draw-face' }), true);
  assert.equal(translateError('cannot leave while playing'), LEAVE_HINT);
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

// Chạy bot tới khi người tới lượt vừa bốc/ăn ở lượt cuối (phải hạ phỏm trước khi đánh).
const toLastTurn = (seed) => {
  let game = createGame({ seed });
  while (!(game.turnStage === 'drawn' && mustShow(game, game.turn))) game = step(game);
  return game;
};

test('hạ phỏm ở lượt cuối: chỉ ghép được nhóm hợp lệ và chưa ghép, chưa hạ thì chưa đánh được', () => {
  const game = toLastTurn(11);
  const seat = game.turn;
  game.players[seat].hand = [makeCard(4, 'S'), makeCard(4, 'C'), makeCard(4, 'D'), makeCard(9, 'H'), makeCard(1, 'C')];
  game.players[seat].eaten = [];
  const s = stateFor(game, seat);
  assert.equal(deriveUi(s).mode, 'show');
  assert.equal(deriveUi(s).multiSelect, true);
  assert.equal(deriveUi(s, { selected: ['9H'] }).can.discard, false);
  assert.equal(deriveUi(s, { selected: ['4S', '4C', '4D'] }).can.group, true);
  assert.equal(deriveUi(s, { selected: ['4S', '4C', '9H'] }).can.group, false);
  assert.equal(deriveUi(s, { selected: ['4S', '4C', '4D'], pending: [['4S', '4C', '4D']] }).can.group, false);
  const ui = deriveUi(s, { selected: [], pending: [['4S', '4C', '4D']] });
  assert.equal(ui.can.show, true);
  assert.match(ui.hint, /10 điểm/);
  assert.deepEqual(ui.lockedIds.sort(), ['4C', '4D', '4S']);
});

test('lá đã ăn: bị khóa, phải ghép vào phỏm mới hạ được', () => {
  const game = toLastTurn(11);
  const seat = game.turn;
  game.players[seat].hand = [makeCard(4, 'S'), makeCard(4, 'C'), makeCard(4, 'D'), makeCard(9, 'H'), makeCard(1, 'C')];
  game.players[seat].eaten = [makeCard(4, 'D')];
  const s = stateFor(game, seat);
  assert.deepEqual(deriveUi(s).eatenIds, ['4D']);
  assert.equal(deriveUi(s).can.show, false, 'lá ăn chưa nằm trong phỏm');
  assert.match(deriveUi(s).hint, /lá đã ăn/);
  assert.equal(deriveUi(s, { pending: [['4S', '4C', '4D']] }).can.show, true);
});

test('lá dùng để ăn bị khóa khi đánh và vẫn chọn được cùng phỏm khi hạ', () => {
  let game = createGame({ seed: 1 });
  game.players[0].hand = [makeCard(12, 'C')];
  game.players[1].hand = [makeCard(12, 'S'), makeCard(12, 'D'), makeCard(12, 'H'), makeCard(2, 'C')];
  game = applyAction(game, { type: 'discard', seat: 0, cardId: '12C' });
  game = applyAction(game, { type: 'eat', seat: 1, cardIds: ['12D', '12H'] });
  const s = stateFor(game, 1);
  assert.deepEqual(deriveUi(s).discardLockedIds.sort(), ['12C', '12D', '12H']);
  assert.equal(deriveUi(s, { selected: ['12H'] }).can.discard, false);
  assert.equal(deriveUi(s, { selected: ['12S'] }).can.discard, true);

  s.game.mustShow = true;
  assert.equal(deriveUi(s, { selected: ['12C', '12D', '12S'] }).can.group, false);
  const ui = deriveUi(s, { selected: ['12C', '12D', '12H'] });
  assert.equal(ui.can.group, true);
  assert.deepEqual(ui.discardLockedIds, []);
  const [meld] = autoShowMelds(ui, s.game.players[1].hand);
  assert.deepEqual([...meld].sort(), ['12C', '12D', '12H', '12S']);
});

test('gửi bài: chỉ gợi ý phỏm của người đã hạ trước, không gửi vào phỏm của mình', () => {
  const game = {
    players: [
      { seat: 0, shown: true, exposed: [[makeCard(3, 'S'), makeCard(4, 'S'), makeCard(5, 'S')]] },
      { seat: 1, shown: true, exposed: [[makeCard(9, 'D'), makeCard(9, 'C'), makeCard(9, 'H')]] },
      { seat: 2, shown: false, exposed: [] }, { seat: 3, shown: true, exposed: [[makeCard(11, 'C'), makeCard(12, 'C'), makeCard(13, 'C')]] },
    ],
  };
  assert.deepEqual(sendTargets(game, 2, makeCard(6, 'S')), [{ targetSeat: 0, meldIndex: 0 }]);
  assert.deepEqual(sendTargets(game, 2, makeCard(9, 'S')), [{ targetSeat: 1, meldIndex: 0 }]);
  assert.deepEqual(sendTargets(game, 0, makeCard(6, 'S')), []);
  assert.deepEqual(sendTargets(game, 2, makeCard(1, 'D')), []);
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
  assert.equal(translateError('timeout'), 'Chưa nối được máy chủ. Bạn thử lại nhé.');
  assert.match(translateError('weird'), /weird/);
});

test('ù: người ù cười, cả ba người còn lại quỳ và đều ghi Thua', () => {
  const game = createGame({ seed: 5, first: 0 });
  game.players[0].hand = ['5S', '5C', '5D', '2H', '3H', '4H', '8C', '9C', '10C', '13H'].map((id) => {
    const rank = Number(id.slice(0, -1)); return makeCard(rank, id.at(-1));
  });
  const done = applyAction(game, { type: 'declareWin', seat: 0 });
  const s = stateFor(done, 1);
  assert.match(deriveUi(s).status, /Ù! Cả bàn thua/);
  assert.deepEqual([0, 1, 2, 3].map((seat) => characterState(s.game, seat)), ['laugh', 'kneel', 'kneel', 'kneel']);
  const board = scoreboard(s);
  assert.equal(board[0].title, 'Ù');
  assert.deepEqual(board.slice(1).map((r) => r.title).sort(), ['Bét', 'Thua', 'Thua']);
});

test('bảng điểm khi ù sớm tách phỏm người chưa hạ và để lá dư của người ù ngoài điểm lẻ', () => {
  let game = createGame({ seed: 5 });
  while (game.phase === 'play') game = step(game);
  assert.equal(game.result.viaU, true);
  assert.equal(game.players[2].shown, false);

  const board = scoreboard(stateFor(game, 0));
  const thirdSeat = board.find((row) => row.seat === 2);
  assert.equal(handPoints(game.players[2].hand), 43);
  assert.equal(thirdSeat.points, 25);
  assert.deepEqual(thirdSeat.exposed.map((meld) => meld.map((card) => card.id)), [['6D', '6C', '6S']]);
  assert.ok(board.every((row) => handPoints(row.leftover) === row.points));
  assert.equal(board[0].title, 'Ù');
  assert.deepEqual(board[0].unscored.map((card) => card.id), ['3H']);
});

test('hạ tự động: chỉ ở lượt cuối, không khi ù được, lấy phỏm tốt nhất có lá đã ăn', () => {
  const game = toLastTurn(11);
  const seat = game.turn;
  game.players[seat].hand = [makeCard(4, 'S'), makeCard(4, 'C'), makeCard(4, 'D'), makeCard(9, 'H'), makeCard(1, 'C')];
  game.players[seat].eaten = [makeCard(4, 'D')];
  const s = stateFor(game, seat);
  const hand = s.game.players[seat].hand;
  assert.deepEqual(autoShowMelds(deriveUi(s), hand).map((m) => [...m].sort()), [['4C', '4D', '4S']]);
  const notMine = stateFor(game, (seat + 1) % 4);
  assert.equal(autoShowMelds(deriveUi(notMine), notMine.game.players[(seat + 1) % 4].hand), null);
});
