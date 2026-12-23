import { EMOTES, getEmote } from '../../shared/src/emotes.js';

const MUTE_KEY = 'phom-mute-emotes';
const BUBBLE_MS = 2500;

export function createEmoteView({ send, notify, ownSeat, seatAnchor }) {
  const picker = document.createElement('div');
  picker.className = 'emote-picker';
  picker.innerHTML = `
    <button type="button" class="btn gold emote-toggle" aria-label="Mở biểu cảm" aria-expanded="false" aria-controls="emote-panel">
      <svg class="emote-icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true">
        <circle cx="12" cy="12" r="9.5" /><path d="M8.9 9.6h.01M15.1 9.6h.01" stroke-width="2.6" /><path d="M7.8 14.2a4.9 4.9 0 0 0 8.4 0" /></svg>
    </button>
    <div class="emote-panel" id="emote-panel" hidden>
      <div class="emote-tabs" role="tablist" aria-label="Loại biểu cảm">
        <button type="button" role="tab" id="emote-tab-emoji" aria-controls="emote-emoji" data-tab="emoji">Biểu cảm</button>
        <button type="button" role="tab" id="emote-tab-phrase" aria-controls="emote-phrase" data-tab="phrase">Câu nói</button>
      </div>
      <div id="emote-emoji" class="emote-choices emoji" role="tabpanel" aria-labelledby="emote-tab-emoji"></div>
      <div id="emote-phrase" class="emote-choices phrase" role="tabpanel" aria-labelledby="emote-tab-phrase" hidden></div>
      <button type="button" class="emote-mute" aria-pressed="false">Ẩn biểu cảm của người khác</button>
    </div>`;
  const trigger = picker.querySelector('.emote-toggle');
  const panel = picker.querySelector('.emote-panel');
  const mute = picker.querySelector('.emote-mute');
  const tabs = [...picker.querySelectorAll('[role="tab"]')];
  const bubbles = new Map();
  let muted = localStorage.getItem(MUTE_KEY) === 'on';
  let board;
  let lobby;
  for (const [kind, entries] of Object.entries(EMOTES)) {
    const choices = picker.querySelector(`#emote-${kind}`);
    for (const item of entries) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.kind = kind;
      button.dataset.id = item.id;
      button.textContent = item.text;
      if (item.label) button.setAttribute('aria-label', item.label);
      choices.append(button);
    }
  }

  function selectTab(kind) {
    for (const tab of tabs) {
      const active = tab.dataset.tab === kind;
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      picker.querySelector(`#${tab.getAttribute('aria-controls')}`).hidden = !active;
    }
  }

  function openPanel(open, focus = true) {
    panel.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
    if (focus) (open ? tabs.find((tab) => tab.tabIndex === 0) : trigger).focus();
  }

  function removeBubble(seat) {
    const bubble = bubbles.get(seat);
    if (!bubble) return;
    clearTimeout(bubble.timer);
    bubble.node.remove();
    bubbles.delete(seat);
  }

  function place() {
    for (const [seat, { node }] of bubbles) {
      const anchor = board && seatAnchor(seat);
      const host = board ?? lobby?.querySelector(`[data-emote-seat="${seat}"]`);
      node.hidden = !host || Boolean(board && !anchor);
      if (!host) continue;
      node.classList.toggle('at-seat', Boolean(board));
      if (anchor) {
        node.style.setProperty('--bubble-x', `${anchor.x}px`);
        node.style.setProperty('--bubble-y', `${anchor.y}px`);
        node.classList.toggle('opens-left', anchor.opensLeft);
      }
      if (node.parentElement !== host) host.append(node);
    }
  }

  const outside = (event) => {
    if (!panel.hidden && !picker.contains(event.target)) openPanel(false, false);
  };
  document.addEventListener('pointerdown', outside);
  selectTab('emoji');
  mute.setAttribute('aria-pressed', String(muted));
  trigger.onclick = () => {
    if (panel.hidden && picker.parentElement?.classList.contains('table-emote-tools')) selectTab('emoji');
    openPanel(panel.hidden);
  };
  mute.onclick = () => {
    muted = !muted;
    localStorage.setItem(MUTE_KEY, muted ? 'on' : 'off');
    mute.setAttribute('aria-pressed', String(muted));
    if (muted) for (const seat of bubbles.keys()) if (seat !== ownSeat()) removeBubble(seat);
  };
  picker.addEventListener('click', async ({ target }) => {
    const tab = target.closest('[data-tab]');
    if (tab) selectTab(tab.dataset.tab);
    const choice = target.closest('[data-kind]');
    if (!choice) return;
    openPanel(false);
    const { kind, id } = choice.dataset;
    const ack = await send({ kind, id });
    if (!ack?.ok) notify(ack?.error);
  });
  picker.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.hidden) {
      event.stopPropagation();
      openPanel(false);
    }
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key) || !tabs.includes(event.target)) return;
    event.preventDefault();
    const tab = event.key === 'Home' ? tabs[0] : event.key === 'End' ? tabs.at(-1) : tabs.find((item) => item !== event.target);
    selectTab(tab.dataset.tab);
    tab.focus();
  });

  return {
    mount(host, layer = null, seats = null) {
      board = layer;
      lobby = seats;
      if (host && picker.parentElement !== host) host.append(picker);
      if (!host) { picker.remove(); openPanel(false, false); }
      place();
    },
    place,
    show({ seat, kind, id }) {
      if (!Number.isInteger(seat) || seat < 0 || seat > 3 || (muted && seat !== ownSeat())) return;
      const item = getEmote(kind, id);
      if (!item) return;
      removeBubble(seat);
      const node = document.createElement('span');
      node.className = 'emote-bubble';
      node.dataset.seat = seat;
      node.dataset.emote = id;
      const content = document.createElement('span');
      content.className = `emote-content ${kind}`;
      if (kind === 'emoji') {
        const glyph = document.createElement('span');
        glyph.className = 'emote-glyph';
        glyph.setAttribute('role', 'img');
        glyph.setAttribute('aria-label', item.label);
        glyph.textContent = item.text;
        content.append(glyph);
      } else {
        content.textContent = item.text;
      }
      node.append(content);
      bubbles.set(seat, { node, timer: setTimeout(() => removeBubble(seat), BUBBLE_MS) });
      place();
    },
    destroy() {
      document.removeEventListener('pointerdown', outside);
      for (const seat of bubbles.keys()) removeBubble(seat);
      picker.remove();
    },
  };
}
