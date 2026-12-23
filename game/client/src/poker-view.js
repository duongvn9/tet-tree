import { HAND_NAMES } from '../../shared/src/poker/rank.js';
import { esc, faceHtml, scoreCards, spoken } from './card-view.js';
import { fullButton } from './mobile.js';
import { createTable } from './table.js';
import { canLeaveRoom, isRedCard, LEAVE_HINT, translateError } from './ui-state.js';

const STREETS = { preflop: 'Pre-flop', flop: 'Flop', turn: 'Turn', river: 'River' };
const ERRORS = {
  'waiting for 2 players': 'Cần ít nhất 2 người để bắt đầu.',
  'the turn has changed': 'Lượt đã đổi. Hãy thử lại khi đến lượt bạn.',
  'invalid bet amount': 'Số chip nằm ngoài mức cược cho phép.',
  'cannot check facing a bet': 'Cần theo cược hoặc bỏ bài.',
  'cannot raise now': 'Bạn chưa thể tố ở lượt này.',
  'nothing to call': 'Hiện không có cược để theo.',
  'offline': 'Đang mất kết nối, thử lại sau.',
};
export const pokerError = (error) => ERRORS[error] ?? translateError(error);
const chips = (value) => value.toLocaleString('vi-VN');

export function createPokerView(app, { net, emotes, toast, leave }) {
  app.innerHTML = `
    <div class="game poker-game">
      <header class="bar">
        <strong>Poker</strong><span class="status" id="poker-status" role="status"></span>
        <span id="poker-clock" role="timer" aria-label="Thời gian còn lại"></span>
        <span class="net" id="poker-net"></span>
        ${fullButton}<button class="btn ghost small" id="poker-leave" type="button">Rời</button>
        <span class="visually-hidden" id="poker-leave-hint">${LEAVE_HINT}</span>
      </header>
      <div id="table">
        <div class="table-emote-tools poker-emote-tools" data-emote-mount></div>
        <div class="emote-layer" aria-live="polite"></div>
        <div id="poker-public" class="draw-status"></div>
      </div>
      <div class="poker-dock">
        <div class="hand poker-hand" aria-label="Bài của bạn" role="group"></div>
        <div id="poker-controls"></div>
      </div>
    </div>`;
  const get = (selector) => app.querySelector(selector);
  const status = get('#poker-status');
  const connection = get('#poker-net');
  const clock = get('#poker-clock');
  const controls = get('#poker-controls');
  const privateHand = get('.poker-hand');
  const publicBoard = get('#poker-public');
  const tableEl = get('#table');
  const leaveButton = get('#poker-leave');
  let state;
  let table;
  let online = false;
  let disposed = false;
  let submitting = false;
  let controlsKey;
  let handKey;
  let deadline = 0;

  leaveButton.onclick = leave;
  emotes.mount(get('[data-emote-mount]'), get('.emote-layer'));
  createTable(tableEl, () => emotes.place()).then((result) => {
    if (disposed) { result.destroy(); return; }
    table = result;
    if (state) table.render(state, { turnEnd: deadline });
  }).catch(() => {
    if (disposed) return;
    publicBoard.classList.remove('draw-status');
    publicBoard.classList.add('poker-public-fallback');
  });

  function name(seat) {
    return seat === state.you ? 'Bạn' : state.room.members.find((member) => member.seat === seat)?.name ?? `Ghế ${seat + 1}`;
  }

  function updateClock() {
    const seconds = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
    const value = deadline > 0 ? `${seconds}s` : '';
    if (clock.textContent !== value) clock.textContent = value;
  }
  const timer = setInterval(updateClock, 250);

  function resultMarkup({ game, room, you }) {
    const { payouts, pots, hands, returned } = game.result;
    const winners = payouts.map(({ seat, amount }) => `<strong>${esc(name(seat))}</strong> +${chips(amount)}`).join(' · ');
    const details = hands.map(({ seat, score, cards }) => {
      const player = game.players.find((entry) => entry.seat === seat);
      return `<li><strong>${esc(name(seat))}</strong> ${scoreCards(player.hand)}
        <span>${HAND_NAMES[score[0]]} ${scoreCards(cards)}</span></li>`;
    }).join('');
    const potsText = pots.length > 1 ? pots.map(({ amount, winners: seats }, index) =>
      `<li>${index ? `Pot phụ ${index}` : 'Pot chính'} ${chips(amount)} · ${esc(seats.map(name).join(', '))}</li>`).join('') : '';
    const returns = returned.map(({ seat, amount }) => `<li>Hoàn ${chips(amount)} chip cho ${esc(name(seat))}</li>`).join('');
    const next = room.nextHand && room.host === you
      ? `<button class="btn gold" type="button" data-move="rematch" ${online ? '' : 'disabled'}>${room.nextHand === 'reset' ? 'Bắt đầu phiên mới' : 'Ván tiếp theo'}</button>`
      : `<span>${room.nextHand ? 'Chờ chủ phòng' : 'Cần hai người để chơi tiếp'}</span>`;
    return `<div class="poker-result">
      <div><span>Thắng pot · </span>${winners}</div>${next}
      ${details || potsText || returns ? `<details><summary>${details ? 'Xem bài và chip' : 'Xem chip trả lại'}</summary>
        <ul>${details}${potsText}${returns}</ul></details>` : ''}
    </div>`;
  }

  function renderControls() {
    const { game, room } = state;
    const key = [game.handId, game.revision, room.host, room.nextHand, online].join(':');
    if (key === controlsKey) return;
    controlsKey = key;
    const focus = controls.contains(document.activeElement) ? document.activeElement.dataset.move : null;
    const legal = game.legal;
    if (game.result) controls.innerHTML = resultMarkup(state);
    else if (!online) controls.textContent = 'Đang kết nối lại…';
    else if (!legal) controls.textContent = 'Chờ đến lượt bạn';
    else {
      const { wager } = legal;
      controls.innerHTML = `
        <div class="poker-actions" aria-label="Nước đi">
          <button class="btn ghost" type="button" data-move="fold">Bỏ bài</button>
          ${legal.check ? '<button class="btn gold" type="button" data-move="check">Xem</button>'
            : `<button class="btn gold" type="button" data-move="call">Theo ${chips(legal.call)}</button>`}
          ${legal.allIn ? '<button class="btn ghost" type="button" data-move="allIn">Tất tay</button>' : ''}
        </div>
        ${wager ? `<form class="poker-wager" novalidate>
          <input aria-label="Mức cược tổng trong vòng này" type="number" inputmode="numeric" name="amount"
            min="${wager.min}" max="${wager.max}" value="${wager.min}" step="1" required>
          <button class="btn" data-move="${wager.type}">${wager.type === 'bet' ? 'Cược' : 'Tố đến'}</button>
        </form>` : ''}`;
    }
    if (focus) [...controls.querySelectorAll('[data-move]')].find((button) => button.dataset.move === focus)?.focus();
  }

  function update(nextState, isOnline, leavePending) {
    const { game, room, you } = nextState;
    if (state?.game.handId !== game.handId || state?.game.revision !== game.revision) {
      deadline = game.remainingMs === null ? 0 : performance.now() + game.remainingMs;
    }
    state = nextState;
    online = isOnline;
    leaveButton.setAttribute('aria-disabled', String(leavePending || !canLeaveRoom(room)));
    if (room.phase === 'playing') leaveButton.setAttribute('aria-describedby', 'poker-leave-hint');
    else leaveButton.removeAttribute('aria-describedby');
    const message = game.result ? `Ván ${game.handId} · Kết quả`
      : `Ván ${game.handId} · ${STREETS[game.street]} · ${game.turn === you ? 'Đến lượt bạn' : `Lượt ${name(game.turn)}`}`;
    if (status.textContent !== message) status.textContent = message;
    connection.textContent = online ? 'Trực tuyến' : 'Mất kết nối';
    connection.classList.toggle('bad', !online);
    updateClock();

    const cards = game.players.find((player) => player.seat === you)?.hand ?? [];
    const handMarkup = cards.length ? cards.map((card) =>
        `<span class="card${isRedCard(card) ? ' red' : ''}" role="img" aria-label="${esc(spoken(card))}">${faceHtml(card)}</span>`).join('')
      : '<span>Nghỉ ván này</span>';
    if (handKey !== handMarkup) {
      handKey = handMarkup;
      privateHand.innerHTML = handMarkup;
    }
    publicBoard.innerHTML = `<p>Pot ${chips(game.pot)} chip · Bài chung ${game.board.length ? scoreCards(game.board) : 'chưa mở'}</p>
      <ul>${game.players.map((player) => `<li>${esc(name(player.seat))} · ${chips(player.stack)} chip
        ${player.folded ? ' · Bỏ bài' : player.streetBet && !game.result ? ` · Cược ${chips(player.streetBet)}` : ''}</li>`).join('')}</ul>`;
    renderControls();
    table?.render(state, { turnEnd: deadline });
  }

  async function move(type, amount) {
    if (submitting || !online) return;
    submitting = true;
    controls.setAttribute('aria-busy', 'true');
    const { handId, revision } = state.game;
    try {
      const ack = await (type === 'rematch' ? net.rematch(handId) : net.act({ type, amount, handId, revision }));
      if (!disposed && !ack?.ok) toast(pokerError(ack?.error));
    } finally {
      submitting = false;
      controls.removeAttribute('aria-busy');
    }
  }
  controls.addEventListener('click', (event) => {
    const button = event.target.closest('button[type="button"][data-move]');
    if (button) void move(button.dataset.move);
  });
  controls.addEventListener('submit', (event) => {
    event.preventDefault();
    const { wager } = state.game.legal ?? {};
    if (!wager) return;
    const { amount } = event.target.elements;
    amount.setAttribute('aria-invalid', String(!amount.validity.valid));
    if (amount.validity.valid) { void move(wager.type, amount.valueAsNumber); return; }
    toast(`Nhập số chip từ ${chips(wager.min)} đến ${chips(wager.max)} nhé.`);
    amount.focus();
  });

  return {
    update,
    seatAnchor: (seat) => table?.seatAnchor(seat),
    destroy() {
      disposed = true;
      clearInterval(timer);
      table?.destroy();
    },
  };
}
