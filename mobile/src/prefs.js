// App-wide preferences: dark/light mode, text size, language (saved on the device)
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { setThemeMode } from './styles';
import { translate } from './i18n';

export const SCALE_MIN = 0.85;
export const SCALE_MAX = 1.35;
export const SCALE_PRESETS = [
  { key: 'small', value: 0.9 },
  { key: 'medium', value: 1 },
  { key: 'large', value: 1.2 },
];

export async function getPref(key) {
  try {
    if (Platform.OS === 'web') return window.localStorage.getItem(`wardnet_${key}`);
    return await SecureStore.getItemAsync(`wardnet_${key}`);
  } catch { return null; }
}
export async function setPref(key, value) {
  try {
    if (Platform.OS === 'web') {
      if (value == null) window.localStorage.removeItem(`wardnet_${key}`);
      else window.localStorage.setItem(`wardnet_${key}`, String(value));
      return;
    }
    if (value == null) await SecureStore.deleteItemAsync(`wardnet_${key}`);
    else await SecureStore.setItemAsync(`wardnet_${key}`, String(value));
  } catch { /* storage unavailable: keep the in-memory value */ }
}

const PrefsContext = createContext({
  mode: 'dark', scale: 1, lang: 'en',
  setMode() {}, setScale() {}, saveScale() {}, setLang() {},
  t: (key, vars) => translate('en', key, vars),
});
export const usePrefs = () => useContext(PrefsContext);

export function PrefsProvider({ children }) {
  const [mode, setModeState] = useState('dark');
  const [scale, setScaleState] = useState(1);
  const [lang, setLangState] = useState('en');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    (async () => {
      const [m, sc, l] = await Promise.all([getPref('theme'), getPref('scale'), getPref('lang')]);
      if (m === 'light' || m === 'dark') { setThemeMode(m); setModeState(m); }
      const n = parseFloat(sc);
      if (n >= SCALE_MIN && n <= SCALE_MAX) setScaleState(n);
      if (l === 'en' || l === 'ar') setLangState(l);
      setReady(true);
    })();
  }, []);

  const setMode = useCallback((m) => { setThemeMode(m); setModeState(m); setPref('theme', m); }, []);
  // setScale updates live (e.g. while dragging); saveScale also stores it
  const setScale = useCallback((v) => setScaleState(Math.min(SCALE_MAX, Math.max(SCALE_MIN, v))), []);
  const saveScale = useCallback((v) => { const c = Math.min(SCALE_MAX, Math.max(SCALE_MIN, v)); setScaleState(c); setPref('scale', c.toFixed(2)); }, []);
  const setLang = useCallback((l) => { setLangState(l); setPref('lang', l); }, []);
  const t = useCallback((key, vars) => translate(lang, key, vars), [lang]);

  const value = useMemo(() => ({ mode, scale, lang, setMode, setScale, saveScale, setLang, t }),
    [mode, scale, lang, setMode, setScale, saveScale, setLang, t]);

  if (!ready) return null;
  return <PrefsContext.Provider value={value}>{children}</PrefsContext.Provider>;
}
