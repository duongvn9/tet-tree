export const phoneLandscape = '(pointer: coarse) and (max-width: 900px) and (orientation: landscape)';
const phonePortrait = '(pointer: coarse) and (max-width: 900px) and (orientation: portrait)';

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
    <button type="button" class="btn gold">Toàn màn hình</button>`;
  game.after(prompt);
  const button = prompt.querySelector('button');
  let previousFocus = null;
  button.onclick = async () => {
    try {
      if (!document.fullscreenElement) await document.documentElement.requestFullscreen?.();
      await screen.orientation?.lock?.('landscape');
    } catch {
      // Trình duyệt không hỗ trợ thì tiếp tục nhắc xoay máy bằng tay.
    }
  };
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
