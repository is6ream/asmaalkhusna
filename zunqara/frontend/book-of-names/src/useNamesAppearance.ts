import { useEffect, useRef, useState } from 'react';
import type { Api } from './api';
import type { Theme, ThemePreference } from './lesson-scenes';

export function readNamesAppearance(profile?: string): ThemePreference {
  try {
    const stored = profile && JSON.parse(localStorage.getItem('zungara.book.appearance.' + profile) ?? 'null');
    if (stored && ['paper', 'garden'].includes(stored.theme) && typeof stored.people === 'boolean') return stored;
  } catch {
    // Default appearance works without browser storage.
  }
  return { theme: 'paper', people: true };
}

function stored(key: string) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function persist(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch { /* The current session also keeps its selection in memory. */ }
}

export function rememberNamesAppearance(profile: string, preference: ThemePreference) {
  const key = 'zungara.book.appearance.' + profile;
  persist(key, JSON.stringify(preference));
  persist(key + '.pending', preference.theme);
}

export function useNamesAppearance(api: Api, profile: string, onError: (error: unknown) => void,
  initial?: ThemePreference) {
  const key = 'zungara.book.appearance.' + profile;
  const guardianKey = key + '.people-allowed';
  const [value, setValue] = useState(() => initial ?? readNamesAppearance(profile));
  const [peopleAllowed, setPeopleAllowed] = useState(() => stored(guardianKey) !== 'off');
  const [ready, setReady] = useState(() => !navigator.onLine);
  const pending = useRef(initial?.theme ?? (stored(key + '.pending') as Theme | null));
  const local = useRef(value);
  const sync = useRef<() => void>(() => {});
  useEffect(() => {
    let alive = true;
    let busy = false;
    async function reconcile() {
      if (busy || !navigator.onLine || !alive) return;
      busy = true;
      try {
        const remote = await api.account();
        if (!alive) return;
        if (typeof remote.namesPeopleAllowed === 'boolean') {
          persist(guardianKey, remote.namesPeopleAllowed ? 'on' : 'off');
          setPeopleAllowed(remote.namesPeopleAllowed);
        }
        if (!pending.current && remote.namesTheme && remote.namesTheme !== local.current.theme) {
          local.current = { ...local.current, theme: remote.namesTheme };
          persist(key, JSON.stringify(local.current));
          setValue(local.current);
        }
        if (!remote.namesTheme && !pending.current && local.current.theme === 'garden') pending.current = 'garden';
        while (alive && pending.current) {
          const theme = pending.current;
          await api.setNamesTheme(theme);
          if (alive && pending.current === theme) {
            pending.current = null;
            persist(key + '.pending', null);
          }
        }
      } catch (error) { if (alive) onError(error); }
      finally { busy = false; if (alive) setReady(true); }
    }
    sync.current = reconcile;
    void reconcile();
    window.addEventListener('online', reconcile);
    window.addEventListener('focus', reconcile);
    const reconnect = () => { if (!document.hidden) void reconcile(); };
    document.addEventListener('visibilitychange', reconnect);
    return () => {
      alive = false;
      window.removeEventListener('online', reconcile);
      window.removeEventListener('focus', reconcile);
      document.removeEventListener('visibilitychange', reconnect);
    };
  }, [api, guardianKey, key, onError]);
  function change(changes: Partial<ThemePreference>) {
    const next = { ...local.current, ...changes };
    if (next.theme !== local.current.theme) {
      pending.current = next.theme;
      persist(key + '.pending', next.theme);
    }
    local.current = next;
    persist(key, JSON.stringify(next));
    setValue(next);
    if (pending.current) sync.current();
  }
  return [{ ...value, people: value.people && peopleAllowed }, change, peopleAllowed, ready] as const;
}
