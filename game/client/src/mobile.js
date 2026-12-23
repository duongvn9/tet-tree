export const phoneLandscape = '(pointer: coarse) and (max-width: 900px) and (orientation: landscape)';
const phonePortrait = '(pointer: coarse) and (max-width: 900px) and (orientation: portrait)';

// iPhone không có API toàn màn hình cho trang web (Chrome trên iPhone cũng vậy), chỉ thêm vào màn hình chính mới được.
export const canFullscreen = () => Boolean(document.documentElement.requestFullscreen);
export async function goFullscreen() {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    await screen.orientation?.lock?.('landscape');
  } catch {
    // Trình duyệt từ chối thì vẫn chơi bình thường.
  }
}
// Chỉ hiện trên điện thoại, khi chưa toàn màn hình (style.css). main.js bắt sự kiện bấm qua data-full.
export const fullButton = `<button type="button" class="full-btn" data-full aria-label="Toàn màn hình"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" /></svg><span>Toàn màn hình</span></button>`;

export function mountRotatePrompt(game) {
  const media = matchMedia(phonePortrait);
  const prompt = document.createElement('div');
  prompt.className = 'rotate-prompt';
  prompt.setAttribute('role', 'dialog');
  prompt.setAttribute('aria-modal', 'true');
  prompt.setAttribute('aria-labelledby', 'rotate-title');
  prompt.hidden = true;
  prompt.innerHTML = `
    <span class="rotate-phone" aria-hidden="true"></span>
    <h1 id="rotate-title">Xoay ngang điện thoại để chơi</h1>
    <button type="button" class="btn gold" data-full>Toàn màn hình</button>`;
  game.after(prompt);
  const button = prompt.querySelector('button');
  let previousFocus = null;
  const sync = () => {
    if (media.matches === !prompt.hidden) return;
    if (media.matches) previousFocus = document.activeElement;
    prompt.hidden = !media.matches;
    game.inert = media.matches;
    if (media.matches) {
      button.focus({ preventScroll: true });
    } else if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
  };
  media.addEventListener('change', sync);
  sync();
  return () => {
    media.removeEventListener('change', sync);
    game.inert = false;
    prompt.remove();
  };
}
