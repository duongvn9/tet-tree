// Trang `/` tạo phòng, trang `/room/<id>` vào phòng. Giao diện DOM cho sảnh, bài trên tay, nút và bảng điểm;
// bàn chơi vẽ bằng PixiJS (table.js). Mọi quyết định luật nằm ở server; ở đây chỉ gợi ý và gửi hành động.
import { createFaceView } from './face-view.js';
import { createEmoteView } from './emote-view.js';
import { canFullscreen, fullButton, goFullscreen, mountRotatePrompt } from './mobile.js';
import { connectRoom, createRoom, publicRooms, roomInfo, savedName, savedToken } from './net.js';
import { appPath, at, BASE, SITE } from './paths.js';
import { loadCardArt } from './card-art.js';
import { esc, faceHtml, scoreCards, spoken } from './card-view.js';
import { createPokerView, pokerError } from './poker-view.js';
import { createTable } from './table.js';
import {
  autoShowMelds, canLeaveRoom, cardLabel, deriveUi, detectEvents, isRedCard, LEAVE_HINT, scoreboard, sortHand,
  suggestMelds, translateError,
} from './ui-state.js';

const app = document.getElementById('app');
const toastEl = document.getElementById('toast');
const PHOM_STEPS = { take: 'Bốc / Ăn', show: 'Hạ bài', discard: 'Đánh bài' };
let toastTimer;
function toast(message) {
  toastEl.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.textContent = ''; }, 3500);
}

// Báo lỗi ngay dưới ô nhập thay cho bong bóng của trình duyệt (các form đều có novalidate). '' là hết lỗi.
function fieldError(input, message) {
  document.getElementById(input.getAttribute('aria-describedby')).textContent = message;
  input.setAttribute('aria-invalid', String(Boolean(message)));
  if (message) input.focus();
}

// Hộp hỏi lại thay cho confirm() của trình duyệt. Esc, bấm ra ngoài hay "Huỷ" đều là không.
function ask(title, detail, yes, no = 'Huỷ') {
  const box = document.createElement('dialog');
  box.className = 'box ask';
  box.setAttribute('aria-labelledby', 'ask-title');
  box.setAttribute('aria-describedby', 'ask-detail');
  box.innerHTML = `
    <form method="dialog">
      <h1 id="ask-title">${esc(title)}</h1>
      <p id="ask-detail">${esc(detail)}</p>
      <div class="row"><button class="btn" value="yes">${esc(yes)}</button>${no ? `<button class="btn ghost" value="">${esc(no)}</button>` : ''}</div>
    </form>`;
  document.body.append(box);
  box.showModal();
  return new Promise((resolve) => {
    box.onclick = (e) => { if (e.target === box) box.close(); };
    box.onclose = () => { box.remove(); resolve(box.returnValue === 'yes'); };
  });
}

const FULL_HELP = `Trình duyệt này không cho trang web tự bật toàn màn hình. Trên iPhone, bạn làm một lần như sau:
1. Bấm nút Chia sẻ của trình duyệt.
2. Chọn "Thêm vào MH chính".
3. Mở game từ biểu tượng hoa mai trên màn hình chính, rồi nhập mã phòng.`;
document.documentElement.classList.toggle('no-full', !canFullscreen());
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-full]')) return;
  if (canFullscreen()) void goFullscreen();
  else void ask('Chơi toàn màn hình', FULL_HELP, 'Đã hiểu', '');
});

// Nút về trang cây, cùng mũi tên với app/components/Arrow.js.
const siteLink = `<a href="${SITE}" class="site-link"><svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M10.5303 5.46967C10.8232 5.76256 10.8232 6.23744 10.5303 6.53033L5.81066 11.25H20C20.4142 11.25 20.75 11.5858 20.75 12C20.75 12.4142 20.4142 12.75 20 12.75H5.81066L10.5303 17.4697C10.8232 17.7626 10.8232 18.2374 10.5303 18.5303C10.2374 18.8232 9.76256 18.8232 9.46967 18.5303L3.46967 12.5303C3.17678 12.2374 3.17678 11.7626 3.46967 11.4697L9.46967 5.46967C9.76256 5.17678 10.2374 5.17678 10.5303 5.46967Z" /></svg>Trang chủ</a>`;

// ---------- Trang chủ ----------
const ROOMS_REFRESH_MS = 5000;
function homePage() {
  document.title = 'Chơi bài Tết';
  app.innerHTML = `
    <main class="page">${siteLink}${fullButton}<div class="home-cards"><div class="box game-chooser">
      <h1>Chơi bài Tết</h1>
      <fieldset class="room-kind">
        <legend>Loại phòng</legend>
        <label><input type="radio" name="kind" value="private" checked /><span>Riêng tư <small>Có mã hoặc link mới vào được</small></span></label>
        <label><input type="radio" name="kind" value="public" /><span>Công khai <small>Ai cũng thấy và vào được</small></span></label>
      </fieldset>
      <p class="pick-game" id="pick-game">Chọn trò để tạo phòng</p>
      <div class="game-options" role="group" aria-labelledby="pick-game">
        <button class="btn ghost" data-game="phom" type="button">Phỏm / Tá Lả <small>4 ghế</small></button>
        <button class="btn ghost" data-game="poker" type="button">Poker <small>Texas Hold’em · 2–4 ghế</small></button>
      </div>
      <p class="error" id="err" role="alert"></p>
      <form id="go" novalidate>
        <label for="code">Hoặc nhập mã phòng</label>
        <div class="row"><input id="code" autocomplete="off" inputmode="numeric" required pattern="\\s*\\d{3}\\s?\\d{3}\\s*" maxlength="12" placeholder="vd. 482 915" aria-describedby="code-err" />
        <button class="btn gold">Vào</button></div>
        <p class="error" id="code-err" role="alert"></p>
      </form>
    </div>
    <section class="box rooms-box" aria-labelledby="rooms-title">
      <h2 id="rooms-title">Phòng công khai đang chờ <span id="rooms-count"></span></h2>
      <p class="muted" id="rooms-note" role="status">Đang tải danh sách phòng…</p>
      <ul class="seats rooms" id="rooms" aria-labelledby="rooms-title"></ul>
    </section></div></main>`;
  const choices = [...app.querySelectorAll('[data-game]')];
  const error = app.querySelector('#err');
  for (const button of choices) {
    button.onclick = async () => {
      choices.forEach((choice) => { choice.disabled = true; });
      error.textContent = '';
      // Máy chủ miễn phí ngủ khi vắng người; lần gọi đầu có thể chờ tới một phút.
      const waking = setTimeout(() => { error.className = 'muted'; error.textContent = 'Đang đánh thức máy chủ lần đầu, nó ngủ hơi say nên chờ tầm 1 phút nhé. Nhà chưa có kinh phí mua server xịn, mong quý vị thông cảm\u00a0🧧'; }, 3000);
      try {
        const { link } = await createRoom(button.dataset.game, app.querySelector('[name="kind"]:checked').value === 'public');
        clearTimeout(waking);
        if (button.isConnected) navigate(link);
      } catch (err) {
        clearTimeout(waking);
        error.className = 'error';
        error.textContent = err.message === 'poker unavailable' ? 'Máy chủ này chưa hỗ trợ Poker.'
          : 'Chưa tạo được phòng. Bạn thử lại nhé.';
        choices.forEach((choice) => { choice.disabled = false; });
      }
    };
  }
  const code = app.querySelector('#code');
  code.oninput = () => fieldError(code, '');
  app.querySelector('#go').onsubmit = (e) => {
    e.preventDefault();
    if (code.validity.valid) navigate(`/room/${code.value.replace(/\D/g, '')}`);
    else fieldError(code, code.value.trim() ? 'Mã phòng gồm 6 chữ số, bạn xem lại nhé.' : 'Bạn chưa nhập mã phòng.');
  };
  return watchRooms(app.querySelector('#rooms'), app.querySelector('#rooms-note'), app.querySelector('#rooms-count'));
}

// Danh sách phòng công khai, tự làm mới khi trang đang mở. Trả về hàm dừng.
function watchRooms(list, note, count) {
  let timer;
  let stopped = false;
  let shown;
  async function refresh() {
    if (!document.hidden) {
      try {
        const rooms = await publicRooms();
        if (stopped) return;
        const key = JSON.stringify(rooms);
        if (key !== shown) { // không đổi thì không dựng lại, để khỏi mất chỗ đang chọn bằng bàn phím
          const focused = list.contains(document.activeElement) && document.activeElement.getAttribute('href');
          list.innerHTML = rooms.map((room) => `<li>
            <span><b>${esc(room.host)}</b><small>${room.gameType === 'poker' ? 'Poker' : 'Phỏm'} · ${room.players}/4 người</small></span>
            <a class="btn small" data-link href="${at(`/room/${room.id}`)}" aria-label="Vào phòng của ${esc(room.host)}">Vào</a></li>`).join('');
          if (focused) list.querySelector(`[href="${focused}"]`)?.focus();
          count.textContent = rooms.length;
          shown = key;
        }
        const message = rooms.length ? '' : 'Chưa có phòng nào. Bạn tạo phòng công khai đầu tiên nhé.';
        if (note.textContent !== message) note.textContent = message;
      } catch {
        if (stopped) return;
        list.innerHTML = '';
        count.textContent = '';
        shown = undefined;
        note.textContent = 'Chưa tải được danh sách phòng, đang thử lại…';
      }
    }
    timer = setTimeout(refresh, ROOMS_REFRESH_MS);
  }
  void refresh();
  return () => { stopped = true; clearTimeout(timer); };
}

// ---------- Phòng ----------
function roomPage(roomId) {
  let gameType;
  const roomName = () => gameType === 'poker' ? 'Poker' : gameType === 'phom' ? 'Phỏm' : '';
  const roomCode = roomId.replace(/^(\d{3})(\d{3})$/, '$1 $2'); // 482915 -> 482 915 cho dễ đọc
  const roomTitle = () => `Phòng ${roomCode}${roomName() ? ` · ${roomName()}` : ''}`;
  document.title = roomTitle();
  const AUTO_SHOW = 'phom-auto-show';
  const local = {
    selected: [], pending: [], sort: 'meld', joinError: '', net: 'connecting',
    autoShow: localStorage.getItem(AUTO_SHOW) !== 'off', autoShowSent: null,
  };
  let state = null;
  let table = null;
  let tablePromise = null;
  let poker = null;
  let screen = null;
  let events = []; // ai vừa bốc/ăn/đánh, để table.js chạy hoạt ảnh ngắn
  let faceView = null; // khung vẽ mặt người bét, dựng cùng khung bàn chơi
  let stopRotatePrompt;
  let handObserver;
  let drawPreview = null;
  let handKey = null; // bài trên tay đang hiện; chỉ dựng lại khi đổi, để lá đang rê chuột không bị giật
  let clockEnd = 0;
  let clockTimer;
  let disposed = false;
  let leavePending = false;
  const leaveDisabled = () => leavePending || !canLeaveRoom(state?.room);

  const emotes = createEmoteView({
    send: (message) => net.sendEmote(message),
    notify: (error) => toast(error === 'slow down' ? 'Chậm lại chút nhé'
      : error === 'offline' ? 'Đang mất kết nối, thử lại sau.' : 'Chưa gửi được biểu cảm.'),
    ownSeat: () => state?.you,
    seatAnchor: (seat) => poker?.seatAnchor(seat) ?? table?.seatAnchor(seat),
  });

  const net = connectRoom(roomId, {
    onState: (s) => {
      gameType = s.room.gameType ?? 'phom';
      document.title = roomTitle();
      if (gameType === 'poker') {
        state = s;
        render();
        return;
      }
      const decision = s.game?.decision;
      const sameDecision = decision && state?.game?.decision?.id === decision.id;
      const end = decision ? performance.now() + decision.remainingMs : 0;
      clockEnd = sameDecision ? Math.min(clockEnd, end) : end;
      events = detectEvents(state?.game, s?.game);
      const drawn = events.find((event) => event.kind === 'draw' && event.seat === s.you)?.card;
      const origin = drawn && table?.deckAnchor();
      if (drawn || state?.game?.decision?.id !== decision?.id) stopDrawPreview();
      if (drawn) local.sort = 'meld';
      // Vừa vẽ xong: giữ khung mở để mọi người xem mặt và tải PNG; ván mới thì đóng.
      if (state?.room.phase === 'draw-face' && s?.room.phase === 'finished') local.showFace = true;
      if (s?.room.phase === 'playing') local.showFace = false;
      state = s; tidySelection(); render();
      events = [];
      if (drawn) void revealDraw(drawn, origin);
      maybeAutoShow();
    },
    onStatus: (status) => { local.net = status; render(); if (status === 'online') maybeAutoShow(); },
    onJoinError: (error) => { local.joinError = translateError(error); state = null; render(); },
    onFaceStroke: (stroke) => faceView?.addStroke(stroke),
    onEmote: (event) => emotes.show(event),
  });

  // Bỏ các lá đã chọn nếu chúng không còn trên tay (đã đánh, đã hạ...).
  function tidySelection() {
    const hand = state?.game?.players?.[state.you]?.hand ?? [];
    const ids = new Set(hand.map((c) => c.id));
    local.selected = local.selected.filter((id) => ids.has(id));
    local.pending = local.pending.filter((m) => m.every((id) => ids.has(id)));
    const g = state?.game;
    if (!(g?.mustShow && g.turn === state.you)) local.pending = [];
    if (state?.game?.phase === 'finished') local.selected = [];
    else local.hideResult = false; // ván mới: lần sau hết ván lại hiện bảng điểm
  }

  // Hạ tự động (bật mặc định, tắt được): tới lượt cuối là tự lấy các phỏm tốt nhất rồi hạ, mỗi lượt gửi một lần.
  // Bài ù được thì không tự hạ, để người chơi bấm Ù.
  async function maybeAutoShow() {
    if (!local.autoShow || !state?.game || drawPreview || local.net !== 'online' || gameType !== 'phom') return;
    const ui = deriveUi(state, local);
    const hand = state.game.players[state.you]?.hand ?? [];
    const melds = autoShowMelds(ui, hand);
    const key = state.game.decision?.id ?? `${state.game.deckCount}:${state.game.turn}:${hand.length}`;
    if (!melds || local.autoShowSent === key) return;
    local.autoShowSent = key;
    const ack = await actPhom({ type: 'show', melds });
    if (ack?.error === 'offline' && local.autoShowSent === key) local.autoShowSent = null;
    if (ack?.ok) toast(melds.length ? `Đã tự hạ ${melds.length} phỏm` : 'Móm: không có phỏm để hạ');
  }

  function actPhom(action) {
    return send(net.act({ ...action, decisionId: state.game.decision?.id }));
  }

  async function send(promise) {
    const ack = await promise;
    if (!ack?.ok) toast(gameType === 'poker' ? pokerError(ack?.error)
      : ack?.error === 'offline' ? 'Đang mất kết nối, thử lại sau.' : translateError(ack?.error));
    return ack;
  }

  function stopDrawPreview() {
    drawPreview?.getAnimations().forEach((animation) => animation.cancel());
    drawPreview?.remove(); drawPreview = null;
  }

  function destroyTable() {
    stopDrawPreview();
    clearInterval(clockTimer); clockTimer = undefined;
    stopRotatePrompt?.(); stopRotatePrompt = null;
    handObserver?.disconnect(); handObserver = null;
    table?.destroy(); table = null; tablePromise = null;
    handKey = null;
    poker?.destroy(); poker = null;
    faceView?.destroy(); faceView = null;
  }

  function render() {
    if (disposed) return;
    if (state?.game && state.room.gameType === 'poker') {
      if (!poker) {
        screen = 'poker';
        destroyTable();
        poker = createPokerView(app, { net, emotes, toast, leave });
      }
      return poker.update(state, local.net === 'online', leavePending);
    }
    const pokerLobby = state?.room.gameType === 'poker';
    const players = state?.room.members.length;
    if (pokerLobby) {
      if (screen !== 'lobby') { screen = 'lobby'; destroyTable(); }
      return renderLobby({
        isHost: state.you === state.room.host, canStart: players >= 2,
        status: players < 2 ? 'Cần thêm 1 người hoặc chơi với bot' : `${players}/4 ghế · Sẵn sàng bắt đầu`,
      });
    }
    const ui = deriveUi(state, local);
    if (ui.screen !== screen) { screen = ui.screen; destroyTable(); }
    if (ui.screen === 'join') { emotes.mount(null); return renderJoin(); }
    if (ui.screen === 'lobby') return renderLobby(ui);
    return renderTable(ui);
  }

  function renderJoin() {
    if (net.hasToken() && !local.joinError) {
      app.innerHTML = `<main class="page"><div class="box"><p>Đang vào lại phòng <b>${esc(roomCode)}</b>…</p></div></main>`;
      return;
    }
    if (app.querySelector('#join')) {
      app.querySelector('#join-title').textContent = roomTitle();
      app.querySelector('#jerr').textContent = local.joinError;
      return;
    }
    app.innerHTML = `
      <main class="page">${siteLink}${fullButton}<div class="box">
        <h1 id="join-title">${esc(roomTitle())}</h1>
        <form id="join" novalidate>
          <label for="name">Tên của bạn</label>
          <input id="name" maxlength="20" autocomplete="nickname" required value="${esc(savedName())}" aria-describedby="jerr" />
          <p class="error" id="jerr" role="alert">${esc(local.joinError)}</p>
          <div class="row"><button class="btn">Vào phòng</button><a href="${BASE}" data-link class="btn ghost">Chọn trò khác</a></div>
        </form>
      </div></main>`;
    const nameInput = app.querySelector('#name');
    nameInput.oninput = () => {
      if (nameInput.getAttribute('aria-invalid') === 'true') fieldError(nameInput, local.joinError = '');
    };
    app.querySelector('#join').onsubmit = async (e) => {
      e.preventDefault();
      const name = nameInput.value.trim();
      fieldError(nameInput, local.joinError = name ? '' : 'Bạn chưa nhập tên.');
      if (!name) return;
      const button = e.target.querySelector('button');
      button.disabled = true;
      const ack = await net.join(name);
      button.disabled = false;
      if (!ack.ok) { local.joinError = translateError(ack.error); render(); }
    };
    nameInput.focus();
  }

  function renderLobby(ui) {
    const { room, you } = state;
    const link = `${location.origin}${at(`/room/${room.id}`)}`;
    const seats = [0, 1, 2, 3].map((seat) => {
      const m = room.members.find((x) => x.seat === seat);
      if (!m) return `<li class="empty">Ghế ${seat + 1}: còn trống</li>`;
      const tags = [m.seat === room.host ? 'chủ phòng' : '', m.seat === you ? 'bạn' : '',
        m.connected ? '' : 'mất kết nối'].filter(Boolean).join(', ');
      return `<li data-emote-seat="${seat}"><span>${esc(m.name)}</span><span class="muted">${tags}</span>${ui.isHost && seat !== you
        ? `<button class="btn ghost small kick" type="button" data-kick="${seat}" aria-label="Kick ${esc(m.name)} khỏi phòng">Kick</button>` : ''}</li>`;
    }).join('');
    app.innerHTML = `
      <main class="page"><div class="box">
        <div class="lobby-head"><h1>${esc(roomTitle())}</h1><div data-emote-mount></div></div>
        <p class="muted">${netLabel()}</p>
        <p>${room.isPublic ? '<b>Phòng công khai</b>: ai cũng thấy và vào được. Bạn vẫn có thể gửi link này:' : '<b>Phòng riêng tư</b>: gửi link này cho bạn bè để vào.'}</p>
        <div class="link" id="link">${esc(link)}</div>
        <div class="row" style="margin-top:8px"><button class="btn small gold" id="copy">Sao chép link</button></div>
        <ul class="seats" aria-label="Các ghế">${seats}</ul>
        <p><b>${esc(ui.status)}</b></p>
        ${gameType === 'poker' ? '<p class="muted">1.000 chip ảo mỗi ghế · Blind 5/10</p>' : ''}
        ${ui.isHost ? `<div class="row">
          <button class="btn" id="start" ${ui.canStart ? '' : 'disabled'}>Bắt đầu</button>
          <button class="btn gold" id="bots">Chơi thử với bot</button></div>
          <p class="muted">"Chơi thử với bot" điền bot vào các ghế trống.</p>`
        : '<p class="muted">Chờ chủ phòng bắt đầu.</p>'}
        <div class="row" style="margin-top:12px"><button class="btn ghost small" id="leave" type="button"
          ${leaveDisabled() ? 'disabled' : ''}>Rời phòng</button></div>
      </div></main>`;
    app.querySelector('#copy').onclick = async () => {
      try { await navigator.clipboard.writeText(link); toast('Đã sao chép link'); } catch { toast('Không sao chép được, hãy chép tay.'); }
    };
    app.querySelector('#start')?.addEventListener('click', () => send(net.start(false)));
    app.querySelector('#bots')?.addEventListener('click', () => send(net.start(true)));
    app.querySelectorAll('[data-kick]').forEach((button) => {
      const m = room.members.find((x) => x.seat === Number(button.dataset.kick));
      button.onclick = async () => {
        if (m.connected && !await ask(`Kick ${m.name}?`, 'Người này đang ở trong phòng và sẽ bị đưa ra ngoài.', 'Kick')) return;
        // Trong lúc hỏi, ghế có thể đã đổi sang người khác.
        if (state?.room.members.find((x) => x.seat === m.seat)?.name === m.name) send(net.kick(m.seat));
      };
    });
    app.querySelector('#leave').onclick = leave;
    emotes.mount(app.querySelector('[data-emote-mount]'), null, app.querySelector('.seats'));
  }

  const netLabel = () => ({ online: 'Đã kết nối', connecting: 'Đang kết nối…', reconnecting: 'Mất kết nối, đang thử lại…', offline: 'Mất kết nối' })[local.net];

  async function leave() {
    const blocked = () => {
      if (state?.room.phase === 'playing') toast(LEAVE_HINT);
      return disposed || leaveDisabled();
    };
    // Hỏi xong phải xem lại: ván có thể đã bắt đầu trong lúc hộp hỏi đang mở.
    if (blocked() || !await ask('Rời phòng?', 'Bạn sẽ mất ghế đang ngồi.', 'Rời phòng') || blocked()) return;
    leavePending = true;
    render();
    try {
      const ack = await send(net.leave());
      if (ack?.ok && !disposed) navigate('/');
    } finally {
      leavePending = false;
      render();
    }
  }

  // Khung bàn chơi dựng một lần, các phần bên trong cập nhật theo từng state.
  function ensureTableShell() {
    if (app.querySelector('.game')) return;
    app.innerHTML = `
      <div class="game">
        <div class="bar"><span class="status" id="status" aria-live="polite"></span>
          <span class="phom-clock" id="phom-clock" role="timer" hidden></span><span class="net" id="net"></span>
          ${fullButton}<button class="btn ghost small" id="leave" type="button">Rời</button>
          <span class="visually-hidden" id="leave-hint">${LEAVE_HINT}</span></div>
        <div id="offline"></div>
        <div id="table">
          <div class="center-ui"><p class="hint" id="hint" aria-live="polite"></p><div class="center-actions" id="center-actions"></div></div>
          <div class="table-emote-tools" data-emote-mount></div>
          <div class="emote-layer" aria-live="polite"></div>
        </div>
        <div class="dock">
          <div class="actions" id="actions">
            <div class="turn-actions" id="turn-actions"></div>
            <div class="hand-tools">
              <div id="auto-show"></div>
              <div class="hand-sort" id="hand-sort" role="radiogroup" aria-label="Xếp bài trên tay theo">
                <span aria-hidden="true">Xếp</span>
                <label><input type="radio" name="hand-sort" value="meld" /><span>Bộ</span></label>
                <label><input type="radio" name="hand-sort" value="suit" /><span>Chất</span></label>
                <label><input type="radio" name="hand-sort" value="rank" /><span>Số</span></label>
              </div>
            </div>
          </div>
          <div class="hand" id="hand" role="group" aria-label="Bài trên tay"></div>
        </div>
        <span id="draw-status" class="draw-status" role="status"></span>
        <div id="modal"></div>
        <div id="face"></div>
      </div>`;
    stopRotatePrompt = mountRotatePrompt(app.querySelector('.game'));
    faceView = createFaceView(app.querySelector('#face'), {
      sendStroke: (stroke) => net.stroke(stroke),
      onLeave: leave,
      onClose: () => { local.showFace = false; render(); },
      toast: (error) => toast(error === 'offline' ? 'Đang mất kết nối.' : translateError(error)),
    });
    app.querySelector('#leave').onclick = leave;
    app.querySelector('#hand').addEventListener('click', onHandClick);
    app.querySelector('#actions').addEventListener('click', onAction);
    app.querySelector('#hand-sort').addEventListener('change', (e) => {
      local.sort = e.target.value;
      render();
    });
    app.querySelector('#center-actions').addEventListener('click', onAction);
    app.querySelector('#modal').addEventListener('click', onAction);
    app.querySelector('#modal').addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        local.hideResult = true;
        render();
      }
      if (event.key !== 'Tab') return;
      const controls = [...event.currentTarget.querySelectorAll('button:not(:disabled, [tabindex="-1"]), summary')]
        .filter((el) => el.getClientRects().length);
      const edge = event.shiftKey ? controls[0] : controls.at(-1);
      if (document.activeElement === edge || !controls.includes(document.activeElement)) {
        event.preventDefault();
        (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
      }
    });
    handObserver = new ResizeObserver(fitHand);
    handObserver.observe(app.querySelector('#hand'));
    clockTimer = setInterval(updateDecisionClock, 200);
  }

  function updateDecisionClock() {
    const clock = app.querySelector('#phom-clock');
    const decision = state?.game?.decision;
    clock.hidden = !decision;
    if (!decision) return;
    const seconds = Math.max(0, Math.ceil((clockEnd - performance.now()) / 1000));
    const text = `${PHOM_STEPS[decision.step]} · ${seconds} giây`;
    if (clock.textContent !== text) clock.textContent = text;
  }

  function fitHand() {
    const hand = app.querySelector('#hand');
    const count = hand?.childElementCount ?? 0;
    if (count < 2) return;
    const cardW = hand.firstElementChild.offsetWidth;
    const available = hand.clientWidth - 8;
    const gap = Math.min(4, (available - cardW) / (count - 1) - cardW);
    hand.style.setProperty('--overlap', `${Math.max(-cardW * 0.8, gap)}px`);
  }

  async function revealDraw(card, origin) {
    const findCard = () => app.querySelector(`#hand [data-card="${CSS.escape(card.id)}"]`);
    const target = findCard();
    if (!target) return;
    app.querySelector('#draw-status').textContent = `Vừa bốc ${spoken(card)}`;
    if (typeof target.animate !== 'function') return;

    const rect = target.getBoundingClientRect();
    const preview = document.createElement('div');
    preview.className = `card draw-preview${isRedCard(card) ? ' red' : ''}`;
    preview.dataset.drawn = card.id;
    preview.setAttribute('aria-hidden', 'true');
    preview.innerHTML = faceHtml(card);

    drawPreview = preview;
    target.classList.add('draw-slot');
    app.querySelector('.game').append(preview);

    const aboveHand = `translate(${rect.left}px, ${Math.max(8, rect.top - rect.height - 10)}px)`;
    preview.style.transform = aboveHand;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const easeOut = 'cubic-bezier(0.16, 1, 0.3, 1)';
    try {
      if (reduced) {
        await preview.animate([{ opacity: 0.9 }, { opacity: 1 }], 620).finished;
      } else {
        const tableRect = app.querySelector('#table').getBoundingClientRect();
        const from = origin ?? { x: tableRect.left + tableRect.width / 2, y: tableRect.top + tableRect.height / 2 };
        const atDeck = `translate(${from.x - rect.width / 2}px, ${from.y - rect.height / 2}px) scale(0.42)`;
        await preview.animate([
          { transform: atDeck, easing: easeOut },
          { transform: aboveHand, offset: 0.38 },
          { transform: aboveHand },
        ], 740).finished;
        const destination = findCard()?.getBoundingClientRect();
        if (destination) {
          await preview.animate([
            { transform: aboveHand },
            { transform: `translate(${destination.left}px, ${destination.top}px)` },
          ], { duration: 190, easing: easeOut, fill: 'forwards' }).finished;
        }
      }
    } catch (error) {
      if (error.name !== 'AbortError') throw error;
    } finally {
      preview.remove();
      if (drawPreview === preview) {
        drawPreview = null;
        findCard()?.classList.remove('draw-slot');
        maybeAutoShow();
      }
    }
  }

  function renderTable(ui) {
    ensureTableShell();
    const focusKey = document.activeElement?.dataset?.key;
    const { game, you, room } = state;
    const me = game.players[you];
    const hand = sortHand(me?.hand ?? [], local.sort, ui.eatenIds, me?.eatMelds);

    app.querySelector('#status').textContent = ui.status;
    updateDecisionClock();
    const leaveButton = app.querySelector('#leave');
    leaveButton.setAttribute('aria-disabled', String(leaveDisabled()));
    if (room.phase === 'playing') leaveButton.setAttribute('aria-describedby', 'leave-hint');
    else leaveButton.removeAttribute('aria-describedby');
    const netEl = app.querySelector('#net');
    netEl.textContent = local.net === 'online' ? 'Trực tuyến' : 'Mất kết nối';
    netEl.className = `net ${local.net === 'online' ? '' : 'bad'}`;
    app.querySelector('#offline').innerHTML = local.net === 'online' ? ''
      : '<div class="offline" role="alert">Mất kết nối. Đang tự vào lại bằng mã ghế đã lưu…</div>';
    const myTurn = game.phase === 'play' && game.turn === you;
    const hint = app.querySelector('#hint');
    hint.textContent = ui.hint || (myTurn ? ui.status : '');
    hint.classList.toggle('is-status', !ui.hint);

    // Bài trên tay: nút bấm được, chồng lên nhau cho vừa màn hình.
    const handEl = app.querySelector('#hand');
    const groupOf = (id) => local.pending.findIndex((m) => m.includes(id));
    const eatMeldIds = new Set(ui.eatMelds.flat());
    const handMarkup = hand.map((c) => {
      const g = groupOf(c.id);
      const eaten = ui.eatenIds.includes(c.id);
      const locked = ui.discardLockedIds.includes(c.id);
      const supporting = eatMeldIds.has(c.id) || locked;
      const tag = g >= 0 ? `P${g + 1}` : eaten ? 'Ăn' : supporting ? 'Giữ' : '';
      const label = `${spoken(c)}${eaten ? ', lá đã ăn' : supporting ? ', lá giữ phỏm' : ''}${g >= 0 ? `, phỏm ${g + 1}` : ''}`;
      return `<button class="card ${isRedCard(c) ? 'red' : ''} ${g >= 0 ? 'grouped' : ''} ${eaten ? 'eaten' : ''}" data-card="${esc(c.id)}" data-key="card-${esc(c.id)}"
        aria-pressed="${!locked && local.selected.includes(c.id)}" aria-label="${esc(label)}" ${locked ? 'disabled' : ''}>
        ${faceHtml(c)}
        ${tag ? `<span class="tag">${tag}</span>` : ''}</button>`;
    }).join('');
    if (handKey !== handMarkup) {
      handKey = handMarkup;
      handEl.innerHTML = handMarkup;
    }
    // Lá vừa bốc còn đang bay về tay thì chừa chỗ trống.
    for (const el of handEl.children) el.classList.toggle('draw-slot', el.dataset.card === drawPreview?.dataset.drawn);

    const actions = actionButtons(ui, game);
    app.querySelector('#turn-actions').innerHTML = actions;
    const sort = app.querySelector('#hand-sort');
    sort.hidden = game.phase === 'finished';
    app.querySelector('#auto-show').innerHTML = sort.hidden ? ''
      : `<button class="btn ghost small" data-action="toggleAutoShow" data-key="act-toggleAutoShow">Tự hạ: ${local.autoShow ? 'Bật' : 'Tắt'}</button>`;
    sort.querySelector(`[value="${local.sort}"]`).checked = true;
    app.querySelector('#actions').hidden = sort.hidden && !actions;
    fitHand();
    app.querySelector('#center-actions').innerHTML = centerButtons(ui);
    const faceOpen = Boolean(state.face) && (room.phase === 'draw-face' || local.showFace);
    faceView.update(state, { open: faceOpen, leaveDisabled: leaveDisabled() });
    const modal = app.querySelector('#modal');
    const previousBody = modal.querySelector('.result-body');
    const showResult = game.phase === 'finished' && !local.hideResult && !faceOpen;
    const openSeats = new Set([...modal.querySelectorAll('details[open]')].map((el) => el.dataset.resultSeat));
    const scroll = previousBody?.scrollTop ?? 0;
    modal.innerHTML = showResult ? resultModal(ui, room, openSeats) : '';
    for (const el of app.querySelectorAll('.bar, #offline, #table, .dock')) el.inert = showResult || faceOpen;
    const emoteHost = app.querySelector('.modal:not([hidden]) [data-emote-mount]') ?? app.querySelector('#table [data-emote-mount]');
    emotes.mount(emoteHost, showResult ? null : app.querySelector('.emote-layer'), showResult ? modal : null);

    if (showResult) {
      modal.querySelector('.result-body').scrollTop = scroll;
      if (!previousBody) modal.querySelector('#rtitle').focus({ preventScroll: true });
    } else if (previousBody && game.phase === 'finished' && !faceOpen) {
      app.querySelector('[data-action="showResult"]')?.focus();
    }
    if (focusKey) app.querySelector(`[data-key="${CSS.escape(focusKey)}"]`)?.focus();

    if (!tablePromise) {
      const host = app.querySelector('#table');
      tablePromise = createTable(host, emotes.place).then((t) => {
        if (host.isConnected) table = t;
        else t.destroy();
        return t;
      });
    }
    const fresh = events;
    tablePromise.then((t) => { if (t === table) t.render(state, { ...ui, turnEnd: clockEnd }, fresh); });
  }

  // Giữa bàn: nút Bốc bài lớn và các cách ăn, như bàn phỏm thật.
  function centerButtons(ui) {
    if (ui.can.win) return '<button class="btn draw win" data-action="win" data-key="act-win">Ù!</button>';
    if (ui.mode !== 'take') return '';
    const eat = ui.eatChoices.map((choice, i) =>
      `<button class="btn gold" data-action="eat" data-arg="${i}" data-key="act-eat-${i}">${esc(choice.label)}</button>`).join('');
    return `<button class="btn draw" data-action="draw" data-key="act-draw" ${ui.can.draw ? '' : 'disabled'}>Bốc bài</button>${eat}`;
  }

  function actionButtons(ui, game) {
    const b = (action, label, { cls = '', disabled = false, extra = '' } = {}) =>
      `<button class="btn ${cls}" data-action="${action}" data-key="act-${action}${extra ? `-${esc(extra)}` : ''}" ${extra ? `data-arg="${esc(extra)}"` : ''} ${disabled ? 'disabled' : ''}>${esc(label)}</button>`;
    const out = [];
    if (ui.mode === 'send' || ui.mode === 'discard') {
      out.push(`<div class="discard-action">${b('discard', 'Đánh', { disabled: !ui.can.discard })}</div>`);
    }
    if (ui.mode === 'show') {
      out.push(b('autoShowNow', 'Hạ tự động', { cls: 'gold' }));
      out.push('<div class="group-actions">', b('group', 'Ghép phỏm', { disabled: !ui.can.group }));
      if (ui.can.suggest) out.push(b('suggest', 'Gợi ý', { cls: 'gold' }));
      if (ui.can.ungroup) out.push(b('ungroup', 'Bỏ ghép', { cls: 'ghost' }));
      out.push('</div>');
      out.push(b('show', local.pending.length ? `Hạ ${local.pending.length} phỏm` : 'Móm, không hạ', { disabled: !ui.can.show }));
    }
    if (ui.mode === 'send') {
      const name = (seat) => state.room.members.find((m) => m.seat === seat)?.name ?? `Ghế ${seat + 1}`;
      ui.sendTargets.forEach((t) => {
        const meld = game.players[t.targetSeat].exposed[t.meldIndex];
        out.push(b('send', `Gửi vào ${meld.map(cardLabel).join(' ')} (${name(t.targetSeat)})`, { cls: 'gold', extra: `${t.targetSeat}:${t.meldIndex}` }));
      });
    }
    if (game.phase === 'finished' && local.hideResult) out.push(b('showResult', 'Bảng điểm', { cls: 'gold' }));
    return out.join('');
  }

  function resultModal(ui, room, openSeats) {
    const board = scoreboard(state);
    const rows = board.map((r) => {
      const player = `${r.name}${r.seat === state.you ? ' (bạn)' : ''}`;
      const marks = [r.title, r.mom ? 'Móm' : ''].filter(Boolean);
      const description = [`Hạng ${r.place}`, player, `${r.points} điểm`, ...marks, 'Chi tiết bài'].join(', ');
      return `<li>
        <details data-result-seat="${r.seat}" class="result-entry${r.place === 1 ? ' result-winner' : ''}"${openSeats.has(String(r.seat)) ? ' open' : ''}>
          <summary class="result-columns" data-key="result-seat-${r.seat}" aria-label="${esc(description)}">
            <span class="result-rank">${r.place}</span>
            <span class="result-player"><strong>${esc(r.name)}</strong>${r.seat === state.you ? '<span class="result-you">Bạn</span>' : ''}
              ${marks.map((mark) => `<span class="result-mark">${esc(mark)}</span>`).join('')}
              <span class="result-reaction" data-emote-seat="${r.seat}" aria-live="polite"></span>
            </span>
            <strong class="result-points">${r.points}</strong><span class="result-chevron" aria-hidden="true"></span>
          </summary>
          <dl class="result-detail">
            <dt>Bài lẻ</dt><dd>${r.leftover.length ? scoreCards(r.leftover) : 'Không có'}</dd>
            ${r.exposed.length ? `<dt>Phỏm</dt><dd>${r.exposed.map(scoreCards).join('')}</dd>` : ''}
            ${r.unscored.length ? `<dt>Lá dư khi ù</dt><dd>${scoreCards(r.unscored)}<span class="result-unscored">Không tính điểm</span></dd>` : ''}
          </dl>
        </details>
      </li>`;
    }).join('');
    const winner = board[0];
    const subtitle = state.game.result.viaU ? `${winner.name} ù. Ba ghế còn lại thua.`
      : 'Điểm thấp xếp trước. Có phỏm xếp trên móm.';
    return `<div class="modal result-modal" role="dialog" aria-modal="true" aria-labelledby="rtitle">
      <div class="result-panel" data-ui>
        <header class="result-head">
          <div><h1 id="rtitle" tabindex="-1">Kết quả ván</h1><p>${esc(subtitle)}</p></div>
          <div class="result-emote-tools" data-emote-mount></div>
        </header>
        <section class="result-body" aria-label="Xếp hạng">
          <div class="result-columns result-labels" aria-hidden="true"><span>Hạng</span><span>Người chơi</span><span>Điểm</span></div>
          <ol class="result-list" role="list">${rows}</ol>
        </section>
        <footer class="result-actions">
          ${ui.isHost ? '<button class="btn" data-action="rematch" data-key="act-rematch">Chơi lại</button>'
        : `<p class="result-waiting">Chờ ${esc(room.members.find((m) => m.seat === room.host)?.name ?? 'chủ phòng')} bắt đầu ván mới.</p>`}
          <button class="btn ghost" data-action="hideResult" data-key="act-hideResult">Xem bàn</button>
          ${state.face ? '<button class="btn result-face-action" data-action="showFace" data-key="act-showFace">Xem mặt người bét</button>' : ''}
          <button class="btn ghost" type="button" data-action="leave" data-key="act-leave" ${leaveDisabled() ? 'disabled' : ''}>Rời phòng</button>
        </footer>
      </div>
    </div>`;
  }

  function onHandClick(e) {
    const button = e.target.closest('[data-card]');
    if (!button || button.disabled) return;
    const id = button.dataset.card;
    const { multiSelect } = deriveUi(state, local);
    if (local.selected.includes(id)) local.selected = local.selected.filter((x) => x !== id);
    else local.selected = multiSelect ? [...local.selected, id] : [id];
    render();
  }

  async function onAction(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const { action, arg } = btn.dataset;
    const ui = deriveUi(state, local);
    const hand = state.game.players[state.you].hand ?? [];
    switch (action) {
      case 'draw': return actPhom({ type: 'draw' });
      case 'eat': return actPhom({ type: 'eat', cardIds: ui.eatChoices[Number(arg)].cardIds });
      case 'discard': {
        if (!ui.can.discard) return;
        const ack = await actPhom({ type: 'discard', cardId: local.selected[0] });
        if (ack.ok) local.selected = [];
        return render();
      }
      case 'win': return actPhom({ type: 'declareWin' });
      case 'group': local.pending = [...local.pending, [...local.selected]]; local.selected = []; return render();
      case 'ungroup': local.pending = []; return render();
      case 'suggest': local.pending = suggestMelds(hand, ui.eatenIds, ui.eatMelds); local.selected = []; return render();
      case 'autoShowNow': { const ack = await actPhom({ type: 'show', melds: suggestMelds(hand, ui.eatenIds, ui.eatMelds) }); if (ack.ok) local.pending = []; return render(); }
      case 'toggleAutoShow': local.autoShow = !local.autoShow; localStorage.setItem(AUTO_SHOW, local.autoShow ? 'on' : 'off'); render(); return maybeAutoShow();
      case 'show': { const ack = await actPhom({ type: 'show', melds: local.pending }); if (ack.ok) local.pending = []; return render(); }
      case 'send': {
        const [targetSeat, meldIndex] = arg.split(':').map(Number);
        const ack = await actPhom({ type: 'send', cardId: local.selected[0], targetSeat, meldIndex });
        if (ack.ok) local.selected = [];
        return render();
      }
      case 'rematch': return send(net.rematch());
      case 'hideResult': local.hideResult = true; return render();
      case 'showResult': local.hideResult = false; return render();
      case 'showFace': local.showFace = true; return render();
      case 'leave': return leave();
      default: return undefined;
    }
  }

  // Có token: socket tự join khi kết nối. Không có: kiểm tra phòng tồn tại rồi hiện form nhập tên.
  if (!savedToken(roomId)) {
    roomInfo(roomId).then((info) => {
      if (disposed || state) return;
      if (info.exists) {
        gameType = info.gameType ?? 'phom';
        document.title = roomTitle();
      } else local.joinError = 'Không tìm thấy phòng. Có thể phòng đã hết hạn.';
      render();
    })
      .catch(() => {});
  }
  render();
  loadCardArt().then(() => { if (state) render(); }); // có ảnh mặt lá thì vẽ lại bài trên tay bằng ảnh
  return () => { disposed = true; net.close(); destroyTable(); emotes.destroy(); };
}

// ---------- Định tuyến ----------
let cleanup = null;
function route() {
  document.querySelector('dialog')?.close();
  cleanup?.(); cleanup = null;
  const m = /^\/room\/([a-z0-9]{1,12})\/?$/i.exec(appPath(location.pathname));
  if (m) cleanup = roomPage(m[1].toLowerCase());
  else cleanup = homePage();
}
function navigate(path) { history.pushState(null, '', at(path)); route(); } // path viết như ở gốc: '/', '/room/abc'
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-link]');
  if (a) { e.preventDefault(); navigate(appPath(a.getAttribute('href'))); }
});
window.addEventListener('popstate', route);
route();
