import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { fetch as expoFetch } from 'expo/fetch';
import Constants from 'expo-constants';

export const normalizeBaseUrl = value => (value || '').trim().replace(/\/+$/, '');

// Set by the npm start scripts, or by you in mobile/.env.local (see mobile/.env.example).
const ENV_API_URL = normalizeBaseUrl(process.env.EXPO_PUBLIC_API_URL);
export const DEFAULT_API_URL = ENV_API_URL || 'http://127.0.0.1:8000';
const SERVER_KEY = 'wardnet_api_url';
const TOKEN_KEY = 'wardnet_auth_token';

export async function loadSetting(key) {
  if (Platform.OS === 'web') return window.sessionStorage.getItem(key);
  return SecureStore.getItemAsync(key);
}
export async function saveSetting(key, value) {
  if (Platform.OS === 'web') {
    if (value == null) window.sessionStorage.removeItem(key);
    else window.sessionStorage.setItem(key, value);
    return;
  }
  if (value == null) await SecureStore.deleteItemAsync(key);
  else await SecureStore.setItemAsync(key, value);
}
export const keys = { SERVER_KEY, TOKEN_KEY };

export async function request(base, path, { method = 'GET', token, body, multipart = false } = {}) {
  const clean = normalizeBaseUrl(base);
  if (!/^https?:\/\/[^/]+(?::\d+)?$/.test(clean)) throw new Error('Please enter a full API address, e.g. http://127.0.0.1:8000');
  const url = clean + path;
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body && !multipart) headers['Content-Type'] = 'application/json';
  let response;
  try {
    response = await (Platform.OS === 'web' ? fetch : expoFetch)(url, {
      method, headers,
      body: body ? (multipart ? body : JSON.stringify(body)) : undefined,
    });
  } catch (error) {
    throw new Error(`Unable to reach ${url}: ${error.message}. Check FastAPI, API address, and browser CORS settings.`);
  }
  const raw = await response.text();
  let data;
  try { data = raw ? JSON.parse(raw) : null; } catch { data = raw; }
  if (!response.ok) {
    const detail = data?.detail;
    const message = typeof detail === 'string' ? detail
      : Array.isArray(detail) ? detail.map(x => `${(x.loc || []).join('.')}: ${x.msg}`).join('\n')
      : `Request failed (${response.status})`;
    const err = new Error(message);
    err.status = response.status;
    throw err;
  }
  return data;
}

// ---------- Automatic server discovery ----------
const API_PORT = 8000;

function candidateServers(saved) {
  const list = [];
  const add = (u) => { const v = normalizeBaseUrl(u); if (v && !list.includes(v)) list.push(v); };
  add(ENV_API_URL); // an explicit address beats one remembered from an earlier network
  add(saved);
  // Browser: the API runs on the same machine that serves the page
  if (Platform.OS === 'web' && typeof window !== 'undefined') add(`http://${window.location.hostname}:${API_PORT}`);
  // Expo Go: the phone already knows the PC's LAN IP from the dev server (e.g. "192.168.0.106:8081")
  const hostUri = Constants.expoConfig?.hostUri
    || Constants.expoGoConfig?.debuggerHost
    || Constants.manifest2?.extra?.expoGo?.debuggerHost;
  const host = hostUri ? hostUri.split(':')[0] : null;
  if (host) add(`http://${host}:${API_PORT}`);
  add(DEFAULT_API_URL);
  if (Platform.OS === 'android') add(`http://10.0.2.2:${API_PORT}`); // Android emulator → host PC
  add(`http://127.0.0.1:${API_PORT}`);
  return list;
}

async function isAlive(base, ms = 2500) {
  try {
    const res = await Promise.race([
      request(base, '/health'),
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
    ]);
    return res?.service === 'WardNet'; // ignore other apps that happen to use the same port
  } catch {
    return false;
  }
}

/** Finds a reachable WardNet API, remembers it, and returns its URL (or null). */
export async function discoverServer() {
  const saved = await loadSetting(SERVER_KEY);
  const list = candidateServers(saved);
  // Internet tunnels answer more slowly than a computer on the same network.
  const alive = await Promise.all(list.map((b) => isAlive(b, b.startsWith('https:') ? 6000 : 2500)));
  const found = list[alive.indexOf(true)] || null;
  if (found && found !== saved) await saveSetting(SERVER_KEY, found);
  return found;
}

export async function fetchPrivateImage(base, path, token) {
  const response = await fetch(normalizeBaseUrl(base) + path, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error(`Could not load evidence (${response.status})`);
  return response.blob();
}
