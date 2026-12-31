import { getRandomBytes, randomUUID } from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { API_BASE } from './api';
import { secure } from './secure';
import { createStore } from './store';

WebBrowser.maybeCompleteAuthSession();

export type Provider = 'mewtv' | 'anilist' | 'mal';
export type Account = { provider: Provider; userId: string; name: string; avatar: string | null };

export const PROVIDER_NAME: Record<Provider, string> = { mewtv: 'MewTV', anilist: 'AniList', mal: 'MyAnimeList' };

const TOKEN_KEY = 'mewtv.auth.token';
const store = createStore<{ account: Account | null }>('mewtv.account.v1', { account: null });

export const useAccount = () => store.use().account;
export const getToken = () => secure.get(TOKEN_KEY);

/** Thrown for setup problems (missing client id) so the screen can explain them. */
export class AuthSetupError extends Error {}
/** The user closed the sign-in page; not an error worth showing. */
export class AuthCancelled extends Error {}

function save(account: Account, token: string) {
  secure.set(TOKEN_KEY, token);
  store.set({ account });
}

export async function signOut() {
  const acc = store.get().account;
  const token = getToken();
  if (acc?.provider === 'mewtv' && token) {
    // Ends this phone's session on the server, so the token stops working even if it was copied.
    fetch(`${API_BASE}/api/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${token}` } }).catch(() => undefined);
  }
  await secure.remove(TOKEN_KEY);
  store.set({ account: null });
}

/** Where AniList / MAL send the user back to (mewtv://auth, or the Expo Go URL while developing). */
export const redirectUri = () => Linking.createURL('auth');

function params(url: string) {
  // AniList returns the token in the #fragment, MAL returns ?code= in the query.
  const out = new URLSearchParams();
  const hash = url.indexOf('#');
  const query = url.indexOf('?');
  if (query >= 0) new URLSearchParams(url.slice(query + 1, hash > query ? hash : undefined)).forEach((v, k) => out.set(k, v));
  if (hash >= 0) new URLSearchParams(url.slice(hash + 1)).forEach((v, k) => out.set(k, v));
  return out;
}

async function openAuth(url: string) {
  const res = await WebBrowser.openAuthSessionAsync(url, redirectUri());
  if (res.type !== 'success') throw new AuthCancelled('Sign-in cancelled');
  return params(res.url);
}

// ── MewTV website account ──────────────────────────────────────────────
export async function signInWebsite(identifier: string, password: string) {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ identifier: identifier.trim(), password }),
    });
  } catch {
    throw new Error('MewTV server tak nahi pahunch paaye. Internet aur server check karo.');
  }
  const data = (await res.json().catch(() => ({}))) as {
    token?: string;
    error?: string;
    user?: { id?: string | number; _id?: string; username?: string; email?: string; avatar?: string | null };
  };
  if (!res.ok || !data.token) throw new Error(data.error || 'Email/username ya password galat hai.');
  const u = data.user ?? {};
  save({ provider: 'mewtv', userId: String(u.id ?? u._id ?? identifier), name: u.username || identifier.split('@')[0], avatar: u.avatar ?? null }, data.token);
}

// ── AniList (implicit grant) ───────────────────────────────────────────
export async function signInAniList() {
  const clientId = process.env.EXPO_PUBLIC_ANILIST_CLIENT_ID;
  if (!clientId) throw new AuthSetupError('AniList client ID set nahi hai. .env mein EXPO_PUBLIC_ANILIST_CLIENT_ID daalo (README dekho).');
  const p = await openAuth(`https://anilist.co/api/v2/oauth/authorize?client_id=${encodeURIComponent(clientId)}&response_type=token`);
  const token = p.get('access_token');
  if (!token) throw new Error(p.get('error_description') || 'AniList ne token nahi diya.');
  const res = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ query: '{ Viewer { id name avatar { large } } }' }),
  });
  const json = (await res.json()) as { data?: { Viewer: { id: number; name: string; avatar: { large: string | null } } } };
  const v = json.data?.Viewer;
  if (!v) throw new Error('AniList profile load nahi hua.');
  save({ provider: 'anilist', userId: String(v.id), name: v.name, avatar: v.avatar.large }, token);
}

// ── MyAnimeList (authorization code + PKCE) ────────────────────────────
function base64url(bytes: Uint8Array) {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += abc[(n >> 18) & 63] + abc[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += abc[(n >> 6) & 63];
    if (i + 2 < bytes.length) out += abc[n & 63];
  }
  return out;
}

export async function signInMal() {
  const clientId = process.env.EXPO_PUBLIC_MAL_CLIENT_ID;
  if (!clientId) throw new AuthSetupError('MyAnimeList client ID set nahi hai. .env mein EXPO_PUBLIC_MAL_CLIENT_ID daalo (README dekho).');
  const verifier = base64url(getRandomBytes(48)); // MAL only supports the "plain" challenge
  const state = randomUUID();
  const redirect = redirectUri();
  const p = await openAuth(
    `https://myanimelist.net/v1/oauth2/authorize?response_type=code&client_id=${encodeURIComponent(clientId)}&code_challenge=${verifier}&code_challenge_method=plain&state=${state}&redirect_uri=${encodeURIComponent(redirect)}`,
  );
  if (p.get('state') !== state) throw new Error('Sign-in verify nahi hua, dobara try karo.');
  const code = p.get('code');
  if (!code) throw new Error(p.get('error_description') || 'MyAnimeList ne code nahi diya.');
  const body = new URLSearchParams({ client_id: clientId, grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: redirect });
  const tokRes = await fetch('https://myanimelist.net/v1/oauth2/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });
  const tok = (await tokRes.json()) as { access_token?: string; error?: string; message?: string };
  if (!tok.access_token) throw new Error(tok.message || tok.error || 'MyAnimeList token nahi mila.');
  const me = (await (await fetch('https://api.myanimelist.net/v2/users/@me?fields=picture', { headers: { Authorization: `Bearer ${tok.access_token}` } })).json()) as {
    id?: number;
    name?: string;
    picture?: string;
  };
  if (!me.id) throw new Error('MyAnimeList profile load nahi hua.');
  save({ provider: 'mal', userId: String(me.id), name: me.name ?? 'MAL user', avatar: me.picture ?? null }, tok.access_token);
}
