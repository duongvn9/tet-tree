import { createHmac } from 'node:crypto';
import { cookies } from 'next/headers';
import { SignJWT, jwtVerify, createRemoteJWKSet } from 'jose';

// Sign-in: the browser signs in with Google through Firebase Auth and hands us its ID token once;
// we verify it against Google's public keys and keep our own signed session cookie (no Firebase on the server).
const COOKIE = 'session';
const MAX_AGE = 60 * 60 * 24 * 30;
const FIREBASE_KEYS = createRemoteJWKSet(new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'));

// `purpose` gives each kind of token its own key, so an email unsubscribe token can never pass as a session.
function secret(purpose = '') {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('SESSION_SECRET must be set (at least 32 characters)');
  return new TextEncoder().encode(s + purpose);
}

export async function verifyFirebaseToken(idToken) {
  const project = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  if (!project) throw new Error('NEXT_PUBLIC_FIREBASE_PROJECT_ID is not set');
  const { payload } = await jwtVerify(idToken, FIREBASE_KEYS, {
    issuer: `https://securetoken.google.com/${project}`,
    audience: project,
    algorithms: ['RS256'],
  });
  if (!payload.sub) throw new Error('Token has no subject');
  return { uid: payload.sub, email: payload.email ?? null, name: payload.name ?? null, picture: payload.picture ?? null };
}

// Only callable from a Server Action or Route Handler (cookies can't be set while rendering).
export async function setSession(user) {
  const token = await new SignJWT({ name: user.name, picture: user.picture })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.uid)
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: MAX_AGE,
    path: '/',
  });
}

export async function getSession() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ['HS256'] });
    return { uid: payload.sub, name: payload.name ?? null, picture: payload.picture ?? null };
  } catch {
    return null; // expired or tampered: treat as signed out
  }
}

export async function clearSession() {
  (await cookies()).delete(COOKIE);
}

// Stands in for a visitor's IP address in the database, which never holds the address itself.
export const senderId = (ip) => createHmac('sha256', secret('|sender')).update(ip).digest('base64url');

// Never-expiring token for the "turn off" link in notification emails (works without signing in).
export const unsubscribeToken = (uid) => new SignJWT({}).setProtectedHeader({ alg: 'HS256' }).setSubject(uid).sign(secret('|unsubscribe'));

export async function unsubscribeUid(token) {
  try {
    return (await jwtVerify(String(token), secret('|unsubscribe'), { algorithms: ['HS256'] })).payload.sub ?? null;
  } catch {
    return null;
  }
}
