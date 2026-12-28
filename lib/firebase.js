'use client';
import { initializeApp } from 'firebase/app';
import { browserPopupRedirectResolver, GoogleAuthProvider, initializeAuth, signInWithPopup, signOut } from 'firebase/auth';

// Firebase web config is public by design (it identifies the project; access is enforced by Firebase and our server).
const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// Firebase loads more code from Google before it opens the sign-in window, and browsers block a window that opens more than about
// 5 s after the click. So the click opens the window itself (googleIdToken) and Firebase is handed that one, and the code loads
// with the page to keep the wait short. Both lean on Firebase internals: check sign-in after upgrading it.
let auth;
let popup;
export function prepareSignIn() {
  if (auth) return auth;
  // Made here, not at the top of the file: on the server, which also renders the button, Firebase has no such class to extend.
  class EarlyResolver extends browserPopupRedirectResolver {
    get _shouldInitProactively() { return true; }
    async _openPopup(...args) {
      const { open } = window;
      window.open = (url) => { popup.location = url; return popup; };
      try { return await super._openPopup(...args); } finally { window.open = open; }
    }
  }
  auth = initializeAuth(initializeApp(config), { popupRedirectResolver: EarlyResolver });
  return auth;
}

// Google popup → ID token. Firebase's own browser session is dropped right away: our cookie is the session.
export async function googleIdToken() {
  // First thing, before any await: see above.
  popup = window.open('', '_blank', `width=500,height=600,left=${(screen.availWidth - 500) / 2},top=${(screen.availHeight - 600) / 2}`);
  if (!popup) throw Object.assign(new Error('popup blocked'), { code: 'auth/popup-blocked' });
  try {
    popup.document.body.textContent = 'Đang mở trang đăng nhập Google…';
    const auth = prepareSignIn();
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const { user } = await signInWithPopup(auth, provider);
    const token = await user.getIdToken();
    await signOut(auth);
    return token;
  } finally {
    popup.close();
  }
}
