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

// Before it can open Google's window, Firebase loads more code from Google, and browsers block a window that opens more than
// about 5 s after the click: on a slow connection the first click always failed. So load it with the page. Firebase only does
// that by itself on phones and Safari; should a new version drop this internal switch, it is back to loading on the click.
let auth;
export function prepareSignIn() {
  if (auth) return auth;
  // Made here, not at the top of the file: on the server, which also renders the button, Firebase has no such class to extend.
  class EarlyResolver extends browserPopupRedirectResolver {
    get _shouldInitProactively() { return true; }
  }
  auth = initializeAuth(initializeApp(config), { popupRedirectResolver: EarlyResolver });
  return auth;
}

// Google popup → ID token. Firebase's own browser session is dropped right away: our cookie is the session.
export async function googleIdToken() {
  const auth = prepareSignIn();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const { user } = await signInWithPopup(auth, provider);
  const token = await user.getIdToken();
  await signOut(auth);
  return token;
}
