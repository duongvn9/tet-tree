// Trang `/` tạo phòng, trang `/room/<id>` vào phòng. Giao diện DOM cho sảnh, bài trên tay, nút và bảng điểm;
// bàn chơi vẽ bằng PixiJS (table.js). Mọi quyết định luật nằm ở server; ở đây chỉ gợi ý và gửi hành động.
import { createFaceView } from './face-view.js';
import { connectRoom, createRoom, roomInfo, savedName, savedToken } from './net.js';
import { cardImageUrl, loadCardArt } from './card-art.js';
import { createTable } from './table.js';
import {
  cardLabel, deriveUi, detectEvents, isRedCard, rankLabel, scoreboard, sortHand, suggestMelds, SUIT_SYMBOL, translateError,
} from './ui-state.js';

const app = document.getElementById('app');
const toastEl = document.getElementById('toast');
const SUIT_NAME = { S: 'bích', C: 'chuồn', D: 'rô', H: 'cơ' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const spoken = (card) => `${rankLabel(card.rank)} ${SUIT_NAME[card.suit]}`;
const mini = (cards) => cards.map((c) => `<span class="${isRedCard(c) ? 'red' : ''}">${esc(cardLabel(c))}</span>`).join(' ');

let toastTimer;
function toast(message) {
  toastEl.textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.textContent = ''; }, 3500);
}

// Mặt lá trên tay: ảnh nếu có (game/tools/cut-cards.mjs), không thì vẽ bằng chữ.
const faceHtml = (c) => {
  const url = cardImageUrl(c);
  if (url) return `<img src="${esc(url)}" alt="" draggable="false">`;
  const big = c.rank > 10 ? esc(rankLabel(c.rank)) : SUIT_SYMBOL[c.suit];
  return `<span class="r">${esc(rankLabel(c.rank))}<br>${SUIT_SYMBOL[c.suit]}</span><span class="s">${big}</span>`;
};

// ---------- Trang chủ ----------
function homePage() {
  document.title = 'Phỏm Tết';
  app.innerHTML = `
    <main class="page"><div class="box">
      <h1>Phỏm Tết</h1>
      <p>Tạo phòng rồi gửi link cho 3 người nữa. Chơi vui, không tiền, không cá cược.</p>
      <div class="row"><button class="btn" id="create">Tạo phòng</button></div>
      <p class="error" id="err" role="alert"></p>
      <form id="go">
        <label for="code">Hoặc nhập mã phòng</label>
        <div class="row"><input id="code" autocomplete="off" maxlength="12" placeholder="vd. k7m2pq" style="flex:1" />
        <button class="btn gold">Vào</button></div>
      </form>
    </div></main>`;
  app.querySelector('#create').onclick = async (e) => {
    e.target.disabled = true;
    try { const { id } = await createRoom(); navigate(`/room/${id}`); } catch (err) {
      app.querySelector('#err').textContent = `Không tạo được phòng (${err.message}). Server đã chạy chưa?`;
      e.target.disabled = false;
    }
  };
  app.querySelector('#go').onsubmit = (e) => {
    e.preventDefault();
    const code = app.querySelector('#code').value.trim().toLowerCase();
    if (code) navigate(`/room/${encodeURIComponent(code)}`);
  };
}

// ---------- Phòng ----------
function roomPage(roomId) {
  document.title = `Phòng ${roomId} · Phỏm Tết`;
  const local = { selected: [], pending: [], sort: 'rank', joinError: '', net: 'connecting' };
  let state = null;
  let table = null;
  let tablePromise = null;
  let screen = null;
  let events = []; // ai vừa bốc/ăn/đánh, để table.js chạy hoạt ảnh ngắn
  let faceView = null; // khung vẽ mặt người bét, dựng cùng khung bàn chơi

  const net = connectRoom(roomId, {
    onState: (s) => {
      events = detectEvents(state?.game, s?.game);
      // Vừa vẽ xong: giữ khung mở để mọi người xem mặt và tải PNG; ván mới thì đóng.
      if (state?.room.phase === 'draw-face' && s?.room.phase === 'finished') local.showFace = true;
      if (s?.room.phase === 'playing') local.showFace = false;
      state = s; tidySelection(); render();
      events = [];
    },
    onStatus: (status) => { local.net = status; render(); },
    onJoinError: (error) => { local.joinError = translateError(error); state = null; render(); },
    onFaceStroke: (stroke) => faceView?.addStroke(stroke),
  });

  // Bỏ các lá đã chọn nếu chúng không còn trên tay (đã đánh, đã hạ...).
  function tidySelection() {
    const hand = state?.game?.players?.[state.you]?.hand ?? [];
    const ids = new Set(hand.map((c) => c.id));
    local.selected = local.selected.filter((id) => ids.has(id));
    local.pending = local.pending.filter((m) => m.every((id) => ids.has(id)));
    if (state?.game?.phase !== 'show') local.pending = [];
    if (state?.game?.phase === 'finished') local.selected = [];
    else local.hideResult = false; // ván mới: lần sau hết ván lại hiện bảng điểm
  }

  async function send(promise) {
    const ack = await promise;
    if (!ack?.ok) toast(ack?.error === 'offline' ? 'Đang mất kết nối, thử lại sau.' : translateError(ack?.error));
    return ack;
  }

  function render() {
    const ui = deriveUi(state, local);
    if (ui.screen !== screen) { screen = ui.screen; table?.destroy(); table = null; tablePromise = null; faceView?.destroy(); faceView = null; }
    if (ui.screen === 'join') return renderJoin();
    if (ui.screen === 'lobby') return renderLobby(ui);
    return renderTable(ui);
  }

  function renderJoin() {
    if (net.hasToken() && !local.joinError) {
      app.innerHTML = `<main class="page"><div class="box"><p>Đang vào lại phòng <b>${esc(roomId)}</b>…</p></div></main>`;
      return;
    }
    if (app.querySelector('#join')) { app.querySelector('#jerr').textContent = local.joinError; return; }
    app.innerHTML = `
      <main class="page"><div class="box">
        <h1>Phòng ${esc(roomId)}</h1>
        <form id="join">
          <label for="name">Tên của bạn</label>
          <input id="name" maxlength="20" autocomplete="nickname" required value="${esc(savedName())}" />
          <p class="error" id="jerr" role="alert">${esc(local.joinError)}</p>
          <div class="row"><button class="btn">Vào phòng</button><a href="/" data-link class="muted">Về trang chủ</a></div>
        </form>
      </div></main>`;
    app.querySelector('#join').onsubmit = async (e) => {
      e.preventDefault();
      const name = app.querySelector('#name').value.trim();
      if (!name) return;
      local.joinError = '';
      const ack = await net.join(name);
      if (!ack.ok) { local.joinError = translateError(ack.error); render(); }
    };
    app.querySelector('#name').focus();
  }

  function renderLobby(ui) {
    const { room, you } = state;
    const link = `${location.origin}/room/${room.id}`;
    const seats = [0, 1, 2, 3].map((seat) => {
      const m = room.members.find((x) => x.seat === seat);
      if (!m) return `<li class="empty">Ghế ${seat + 1}: còn trống</li>`;
      const tags = [m.seat === room.host ? 'chủ phòng' : '', m.seat === you ? 'bạn' : ''].filter(Boolean).join(', ');
      return `<li><span>${esc(m.name)}</span><span class="muted">${tags}</span></li>`;
    }).join('');
    app.innerHTML = `
      <main class="page"><div class="box">
        <h1>Phòng ${esc(room.id)}</h1>
        <p class="muted">${netLabel()}</p>
        <p>Gửi link này cho bạn bè:</p>
        <div class="link" id="link">${esc(link)}</div>
        <div class="row" style="margin-top:8px"><button class="btn small gold" id="copy">Sao chép link</button></div>
        <ul class="seats" aria-label="Các ghế">${seats}</ul>
        <p><b>${esc(ui.status)}</b></p>
        ${ui.isHost ? `<div class="row">
          <button class="btn" id="start" ${ui.canStart ? '' : 'disabled'}>Bắt đầu</button>
          <button class="btn gold" id="bots">Chơi thử với bot</button></div>
          <p class="muted">"Chơi thử với bot" điền bot vào các ghế trống.</p>`
        : '<p class="muted">Chờ chủ phòng bắt đầu.</p>'}
        <div class="row" style="margin-top:12px"><button class="btn ghost small" id="leave">Rời phòng</button></div>
      </div></main>`;
    app.querySelector('#copy').onclick = async () => {
      try { await navigator.clipboard.writeText(link); toast('Đã sao chép link'); } catch { toast('Không sao chép được, hãy chép tay.'); }
    };
    app.querySelector('#start')?.addEventListener('click', () => send(net.start(false)));
    app.querySelector('#bots')?.addEventListener('click', () => send(net.start(true)));
    app.querySelector('#leave').onclick = leave;
  }

  const netLabel = () => ({ online: 'Đã kết nối', connecting: 'Đang kết nối…', reconnecting: 'Mất kết nối, đang thử lại…', offline: 'Mất kết nối' })[local.net];

  async function leave() {
    if (!confirm('Rời phòng? Ghế của bạn sẽ do bot đánh thay nếu ván đang chơi.')) return;
    await net.leave();
    navigate('/');
  }

  // Khung bàn chơi dựng một lần, các phần bên trong cập nhật theo từng state.
  function ensureTableShell() {
    if (app.querySelector('.game')) return;
    app.innerHTML = `
      <div class="game">
        <div class="bar"><span class="status" id="status" aria-live="polite"></span><span class="net" id="net"></span>
          <button class="btn ghost small" id="leave">Rời</button></div>
        <div id="offline"></div>
        <div id="table"><div class="center-ui"><p class="hint" id="hint" aria-live="polite"></p><div class="center-actions" id="center-actions"></div></div></div>
        <div class="dock">
          <div class="actions" id="actions"></div>
          <div class="hand" id="hand" role="group" aria-label="Bài trên tay"></div>
        </div>
        <div id="modal"></div>
        <div id="face"></div>
      </div>`;
    faceView = createFaceView(app.querySelector('#face'), {
      sendStroke: (stroke) => net.stroke(stroke),
      onClose: () => { local.showFace = false; render(); },
      toast: (error) => toast(error === 'offline' ? 'Đang mất kết nối.' : translateError(error)),
    });
    app.querySelector('#leave').onclick = leave;
    app.querySelector('#hand').addEventListener('click', onHandClick);
    app.querySelector('#actions').addEventListener('click', onAction);
    app.querySelector('#center-actions').addEventListener('click', onAction);
    app.querySelector('#modal').addEventListener('click', onAction);
  }

  function renderTable(ui) {
    ensureTableShell();
    const focusKey = document.activeElement?.dataset?.key;
    const { game, you, room } = state;
    const me = game.players[you];
    const hand = sortHand(me?.hand ?? [], local.sort);

    app.querySelector('#status').textContent = ui.status;
    const netEl = app.querySelector('#net');
    netEl.textContent = local.net === 'online' ? 'Trực tuyến' : 'Mất kết nối';
    netEl.className = `net ${local.net === 'online' ? '' : 'bad'}`;
    app.querySelector('#offline').innerHTML = local.net === 'online' ? ''
      : '<div class="offline" role="alert">Mất kết nối. Đang tự vào lại bằng mã ghế đã lưu…</div>';
    const myTurn = game.phase === 'play' && game.turn === you;
    app.querySelector('#hint').textContent = ui.hint || (myTurn ? ui.status : '');

    // Bài trên tay: nút bấm được, chồng lên nhau cho vừa màn hình.
    const handEl = app.querySelector('#hand');
    const cardW = Math.min(92, Math.max(46, window.innerWidth * 0.135)); // = --card-w trong style.css
    const room4 = handEl.clientWidth - 8;
    const overlap = hand.length > 1 ? Math.min(4, (room4 - cardW) / (hand.length - 1) - cardW) : 0;
    handEl.style.setProperty('--overlap', `${Math.max(-cardW * 0.7, overlap)}px`);
    const groupOf = (id) => local.pending.findIndex((m) => m.includes(id));
    handEl.innerHTML = hand.map((c) => {
      const g = groupOf(c.id);
      const eaten = ui.eatenIds.includes(c.id);
      const tag = g >= 0 ? `P${g + 1}` : eaten ? 'Ăn' : '';
      return `<button class="card ${isRedCard(c) ? 'red' : ''} ${g >= 0 ? 'grouped' : ''} ${eaten ? 'eaten' : ''}" data-card="${esc(c.id)}" data-key="card-${esc(c.id)}"
        aria-pressed="${local.selected.includes(c.id)}" aria-label="${esc(spoken(c))}${eaten ? ', lá đã ăn' : ''}${g >= 0 ? `, phỏm ${g + 1}` : ''}">
        ${faceHtml(c)}
        ${tag ? `<span class="tag">${tag}</span>` : ''}</button>`;
    }).join('');

    app.querySelector('#actions').innerHTML = actionButtons(ui, game);
    app.querySelector('#center-actions').innerHTML = centerButtons(ui);
    const faceOpen = Boolean(state.face) && (room.phase === 'draw-face' || local.showFace);
    faceView.update(state, { open: faceOpen });
    app.querySelector('#modal').innerHTML = game.phase === 'finished' && !local.hideResult && !faceOpen ? resultModal(ui, room) : '';

    if (focusKey) app.querySelector(`[data-key="${CSS.escape(focusKey)}"]`)?.focus();

    if (!tablePromise) tablePromise = createTable(app.querySelector('#table')).then((t) => { table = t; return t; });
    const fresh = events;
    tablePromise.then((t) => { if (t === table) t.render(state, ui, fresh); });
  }

  // Giữa bàn: nút Bốc bài lớn và các cách ăn, như bàn phỏm thật.
  function centerButtons(ui) {
    if (ui.mode !== 'take') return '';
    const eat = ui.eatChoices.map((choice, i) =>
      `<button class="btn gold" data-action="eat" data-arg="${i}" data-key="act-eat-${i}">${esc(choice.label)}</button>`).join('');
    return `<button class="btn draw" data-action="draw" data-key="act-draw" ${ui.can.draw ? '' : 'disabled'}>Bốc bài</button>${eat}`;
  }

  function actionButtons(ui, game) {
    const b = (action, label, { cls = '', disabled = false, extra = '' } = {}) =>
      `<button class="btn ${cls}" data-action="${action}" data-key="act-${action}${extra ? `-${esc(extra)}` : ''}" ${extra ? `data-arg="${esc(extra)}"` : ''} ${disabled ? 'disabled' : ''}>${esc(label)}</button>`;
    const out = [];
    if (ui.can.win) out.push(b('win', 'Ù!', { cls: 'gold' }));
    if (ui.mode === 'show') {
      out.push(b('group', 'Ghép phỏm', { disabled: !ui.can.group }));
      if (ui.can.suggest) out.push(b('suggest', 'Gợi ý', { cls: 'gold' }));
      if (ui.can.ungroup) out.push(b('ungroup', 'Bỏ ghép', { cls: 'ghost' }));
      out.push(b('show', local.pending.length ? `Hạ ${local.pending.length} phỏm` : 'Móm, không hạ', { disabled: !ui.can.show }));
    }
    if (ui.mode === 'send') {
      const name = (seat) => state.room.members.find((m) => m.seat === seat)?.name ?? `Ghế ${seat + 1}`;
      ui.sendTargets.forEach((t) => {
        const meld = game.players[t.targetSeat].exposed[t.meldIndex];
        out.push(b('send', `Gửi vào ${meld.map(cardLabel).join(' ')} (${name(t.targetSeat)})`, { cls: 'gold', extra: `${t.targetSeat}:${t.meldIndex}` }));
      });
    }
    if (ui.mode === 'send' || ui.mode === 'discard') out.push(b('discard', 'Đánh', { disabled: !ui.can.discard }));
    if (game.phase === 'finished' && local.hideResult) out.push(b('showResult', 'Bảng điểm', { cls: 'gold' }));
    if (game.phase !== 'finished') out.push(b('sort', local.sort === 'rank' ? 'Xếp theo chất' : 'Xếp theo số', { cls: 'ghost small' }));
    return out.join('');
  }

  function resultModal(ui, room) {
    const rows = scoreboard(state).map((r) => `
      <tr><td>${r.place}</td>
        <td>${esc(r.name)}${r.seat === state.you ? ' (bạn)' : ''}
          ${r.title ? `<span class="badge ${r.title === 'Bét' ? 'lose' : 'win'}">${r.title === 'Bét' ? 'Bét, quỳ!' : esc(r.title)}</span>` : ''}
          ${r.mom ? '<span class="badge lose">Móm</span>' : ''}
          <div class="mini">Lẻ: ${r.leftover.length ? mini(r.leftover) : 'không'}</div>
          ${r.exposed.length ? `<div class="mini">Phỏm: ${r.exposed.map(mini).join(' | ')}</div>` : ''}</td>
        <td class="pts">${r.points}</td></tr>`).join('');
    return `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="rtitle"><div class="box">
      <h1 id="rtitle">${esc(ui.status)}</h1>
      <p class="muted">Điểm là tổng lá lẻ. Thấp nhất là nhất, cao nhất là bét. Móm (không có phỏm) luôn xếp cuối.</p>
      <table class="score"><thead><tr><th>#</th><th>Người chơi</th><th>Điểm</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="row">
      ${ui.isHost ? '<button class="btn" data-action="rematch" data-key="act-rematch">Chơi lại</button>'
    : `<p>Chờ ${esc(room.members.find((m) => m.seat === room.host)?.name ?? 'chủ phòng')} bấm Chơi lại.</p>`}
      <button class="btn ghost" data-action="hideResult" data-key="act-hideResult">Xem bàn</button>
      ${state.face ? '<button class="btn gold" data-action="showFace" data-key="act-showFace">Xem mặt người bét</button>' : ''}</div>
    </div></div>`;
  }

  function onHandClick(e) {
    const id = e.target.closest('[data-card]')?.dataset.card;
    if (!id) return;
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
      case 'draw': return send(net.act({ type: 'draw' }));
      case 'eat': return send(net.act({ type: 'eat', cardIds: ui.eatChoices[Number(arg)].cardIds }));
      case 'discard': { const ack = await send(net.act({ type: 'discard', cardId: local.selected[0] })); if (ack.ok) local.selected = []; return render(); }
      case 'win': return send(net.act({ type: 'declareWin' }));
      case 'group': local.pending = [...local.pending, [...local.selected]]; local.selected = []; return render();
      case 'ungroup': local.pending = []; return render();
      case 'suggest': local.pending = suggestMelds(hand, ui.eatenIds); local.selected = []; return render();
      case 'show': { const ack = await send(net.act({ type: 'show', melds: local.pending })); if (ack.ok) local.pending = []; return render(); }
      case 'send': {
        const [targetSeat, meldIndex] = arg.split(':').map(Number);
        const ack = await send(net.act({ type: 'send', cardId: local.selected[0], targetSeat, meldIndex }));
        if (ack.ok) local.selected = [];
        return render();
      }
      case 'sort': local.sort = local.sort === 'rank' ? 'suit' : 'rank'; return render();
      case 'rematch': return send(net.rematch());
      case 'hideResult': local.hideResult = true; return render();
      case 'showResult': local.hideResult = false; return render();
      case 'showFace': local.showFace = true; return render();
      default: return undefined;
    }
  }

  // Có token: socket tự join khi kết nối. Không có: kiểm tra phòng tồn tại rồi hiện form nhập tên.
  if (!savedToken(roomId)) {
    roomInfo(roomId).then((info) => { if (!info.exists) { local.joinError = 'Không tìm thấy phòng. Có thể phòng đã hết hạn.'; render(); } })
      .catch(() => {});
  }
  render();
  loadCardArt().then(() => { if (state) render(); }); // có ảnh mặt lá thì vẽ lại bài trên tay bằng ảnh
  return () => { net.close(); table?.destroy(); };
}

// ---------- Định tuyến ----------
let cleanup = null;
function route() {
  cleanup?.(); cleanup = null;
  const m = /^\/room\/([a-z0-9]{1,12})\/?$/i.exec(location.pathname);
  if (m) cleanup = roomPage(m[1].toLowerCase());
  else homePage();
}
function navigate(path) { history.pushState(null, '', path); route(); }
document.addEventListener('click', (e) => {
  const a = e.target.closest('a[data-link]');
  if (a) { e.preventDefault(); navigate(a.getAttribute('href')); }
});
window.addEventListener('popstate', route);
route();
