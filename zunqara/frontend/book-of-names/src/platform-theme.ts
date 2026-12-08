import { useState } from 'react';

export type PlatformTheme = 'campus' | 'library';
export const surroundings: Record<PlatformTheme, string> = { campus: 'Кампус знаний', library: 'Библиотека' };
export const platformArt = (name: string) => '/art/platform/' + name;

export function usePlatformTheme() {
  const [theme, setTheme] = useState<PlatformTheme>(() => {
    try { return localStorage.getItem('zungara.platform.theme') === 'library' ? 'library' : 'campus'; }
    catch { return 'campus'; }
  });
  const chooseTheme = (next: PlatformTheme) => {
    setTheme(next);
    try { localStorage.setItem('zungara.platform.theme', next); } catch { /* The current session still uses this theme. */ }
  };
  return [theme, chooseTheme] as const;
}
