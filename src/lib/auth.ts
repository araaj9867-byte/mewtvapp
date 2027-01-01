import { CryptoDigestAlgorithm, CryptoEncoding, digestStringAsync, getRandomBytes, randomUUID } from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { ANIME_API_BASE } from './api';
import { secure } from './secure';
import { createStore } from './store';

/**
 * Signing in with AniList or Google. Both go through mewtv.cc, which already is
 * a registered app at both: it opens their official page and sends the phone
 * back here. AniList hands its token straight to the phone; for Google the
 * phone gets a one-time code and trades it for a MewTV session.
 */
export type Provider = 'anilist' | 'google';
export type Account = {
  provider: Provider;
  userId: string;
  name: string;
  avatar: string | null;
  /** The sign-in ran out; ask for it again. */
  expired?: boolean;
};

export const PROVIDER_NAME: Record<Provider, string> = { anilist: 'AniList', google: 'Google' };

const TOKEN_KEY = 'mewtv.auth.token';
const PENDING_KEY = 'mewtv.auth.pending';
const store = createStore<{ account: Account | null; guest: boolean }>('mewtv.account.v1', { account: null, guest: false });
// Accounts from the sign-ins that no longer exist.
{
  const { account } = store.get();
  if (account && !PROVIDER_NAME[account.provider]) store.set({ ...store.get(), account: null });
}

export const getAccount = () => store.get().account;
export const useAccount = () => store.use().account;
/** Chose "Continue as guest", so the app stops asking. */
export function useIsGuest() {
  const { guest, account } = store.use();
  return guest && !account;
}
export const onAccount = store.subscribe;
export const continueAsGuest = () => store.set({ account: null, guest: true });
export const getToken = () => secure.get(TOKEN_KEY);

export function markExpired() {
  const { account } = store.get();
  if (account && !account.expired) store.set({ ...store.get(), account: { ...account, expired: true } });
}

/** The user closed the sign-in page; not an error worth showing. */
export class AuthCancelled extends Error {}

export async function signOut() {
  const account = getAccount();
  const token = getToken();
  if (account?.provider === 'google' && token) {
    // Ends this phone's session on the server, so the token stops working even if it was copied.
    fetch(`${ANIME_API_BASE}/api/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(() => undefined);
  }
  await secure.remove(TOKEN_KEY);
  store.set({ account: null, guest: true });
}

/** Where the browser comes back to: mewtv://auth, or the Expo Go address while developing. */
export const redirectUri = () => Linking.createURL('auth');

function paramsOf(url: string) {
  // AniList answers in the #fragment, Google's code comes in the query.
  const out = new URLSearchParams();
  const hash = url.indexOf('#');
  const query = url.indexOf('?');
  if (query >= 0 && (hash < 0 || query < hash)) new URLSearchParams(url.slice(query + 1, hash > query ? hash : undefined)).forEach((v, k) => out.set(k, v));
  if (hash >= 0) new URLSearchParams(url.slice(hash + 1)).forEach((v, k) => out.set(k, v));
  return out;
}

const hex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

type Pending = { provider: Provider; state: string; verifier: string };
function readPending(): Pending | null {
  try {
    const raw = secure.get(PENDING_KEY);
    return raw ? (JSON.parse(raw) as Pending) : null;
  } catch {
    return null;
  }
}

/** Opens the provider's own sign-in page and finishes when it comes back. */
export async function signIn(provider: Provider) {
  const offline = 'Couldn’t reach MewTV. Check your internet and try again.';
  const check = await fetch(`${ANIME_API_BASE}/api/auth/app/start?check=1`, { headers: { Accept: 'application/json' } }).catch(() => {
    throw new Error(offline);
  });
  if (check.status === 404) throw new Error('Sign-in isn’t switched on yet. You can keep using MewTV as a guest.');
  if (!check.ok) throw new Error('Sign-in isn’t working right now. Try again in a few minutes.');

  const verifier = hex(getRandomBytes(32));
  const state = randomUUID();
  const challenge = (await digestStringAsync(CryptoDigestAlgorithm.SHA256, verifier, { encoding: CryptoEncoding.BASE64 })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  secure.set(PENDING_KEY, JSON.stringify({ provider, state, verifier } satisfies Pending));
  const query = new URLSearchParams({ provider, challenge, state, return: redirectUri() });
  const res = await WebBrowser.openAuthSessionAsync(`${ANIME_API_BASE}/api/auth/app/start?${query.toString()}`, redirectUri());
  if (res.type === 'success') return finishSignIn(res.url);

  // Android can report "closed" a moment before the link back arrives; that link opens /auth, which finishes it.
  for (let i = 0; i < 8 && !finishing; i++) await new Promise((done) => setTimeout(done, 200));
  if (finishing) return finishing;
  if (getAccount()?.provider === provider && !getAccount()?.expired) return;
  throw new AuthCancelled('Sign-in cancelled');
}

let finishing: Promise<void> | null = null;

/** Called with the address the browser came back to. Safe to call twice for one sign-in. */
export function finishSignIn(url: string): Promise<void> {
  finishing ??= finish(url).finally(() => {
    // Kept a moment for the second caller (see signIn).
    setTimeout(() => (finishing = null), 3000);
  });
  return finishing;
}

async function finish(url: string) {
  const p = paramsOf(url);
  const pending = readPending();
  if (!pending) {
    if (getAccount()) return; // already done
    throw new Error('This sign-in has ended. Please start again.');
  }
  if (p.get('state') !== pending.state) throw new Error('Couldn’t verify this sign-in. Please start again.');
  await secure.remove(PENDING_KEY);
  const error = p.get('error');
  if (error) {
    if (/cancel|access_denied/.test(error)) throw new AuthCancelled('Sign-in cancelled');
    throw new Error(`${PROVIDER_NAME[pending.provider]} sign-in didn’t work. Please try again.`);
  }
  const { account, token } = pending.provider === 'anilist' ? await aniListUser(p.get('access_token')) : await googleUser(p.get('code'), pending.verifier);
  secure.set(TOKEN_KEY, token);
  store.set({ account, guest: false });
}

async function aniListUser(token: string | null): Promise<{ account: Account; token: string }> {
  if (!token) throw new Error('AniList didn’t finish the sign-in. Please try again.');
  const res = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ query: '{ Viewer { id name avatar { large } } }' }),
  });
  const json = (await res.json().catch(() => ({}))) as { data?: { Viewer: { id: number; name: string; avatar: { large: string | null } | null } | null } };
  const v = json.data?.Viewer;
  if (!v) throw new Error(res.status === 429 ? 'AniList is busy. Wait a minute and try again.' : 'Couldn’t load your AniList profile. Please try again.');
  return { account: { provider: 'anilist', userId: String(v.id), name: v.name, avatar: v.avatar?.large ?? null }, token };
}

async function googleUser(code: string | null, verifier: string): Promise<{ account: Account; token: string }> {
  const failed = new Error('Google sign-in didn’t finish. Please try again.');
  if (!code) throw failed;
  const res = await fetch(`${ANIME_API_BASE}/api/auth/app/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ code, verifier }),
  });
  const { token } = (await res.json().catch(() => ({}))) as { token?: string };
  if (!res.ok || !token) throw failed;
  const me = await fetch(`${ANIME_API_BASE}/api/auth/me`, { headers: { Accept: 'application/json', Authorization: `Bearer ${token}` } });
  const { user } = (await me.json().catch(() => ({}))) as { user?: { id: string; displayName?: string | null; username?: string | null; avatar?: string | null } | null };
  if (!user) throw failed;
  const avatar = user.avatar ? (user.avatar.startsWith('http') ? user.avatar : `${ANIME_API_BASE}${user.avatar}`) : null;
  return { account: { provider: 'google', userId: String(user.id), name: user.displayName || user.username || 'MewTV user', avatar }, token };
}
