import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { canDownload } from './files';
import { Icon } from '../ui';

const storageKey = 'zungara.autoDownload';
const changed = 'zungara-download-preference';
let temporary = true;
function enabled() {
  try { return localStorage.getItem(storageKey) !== 'off'; } catch { return temporary; }
}
function subscribe(notify: () => void) {
  function storage(event: StorageEvent) {
    if (!event.key || event.key === storageKey) notify();
  }
  window.addEventListener('storage', storage);
  window.addEventListener(changed, notify);
  return () => { window.removeEventListener('storage', storage); window.removeEventListener(changed, notify); };
}

export function AutoDownloadSetting({ library = false }: { library?: boolean } = {}) {
  const value = useSyncExternalStore(subscribe, enabled);
  if (!canDownload) return null;
  return <label className={library ? 'library-preference-row' : 'switch panel'}>
    {library && <i><Icon name="download" /></i>}
    <span><strong>Автоскачивание уроков</strong><small>{library ? 'На этом устройстве для занятий без интернета' :
      'Сохранять открытый урок на этом устройстве для занятий без интернета.'}</small></span>
    <input type="checkbox" role={library ? 'switch' : undefined} aria-label={library ? 'Автоскачивание уроков' : undefined} checked={value} onChange={event => {
      temporary = event.currentTarget.checked;
      try { localStorage.setItem(storageKey, temporary ? 'on' : 'off'); } catch { /* Keep the setting for this visit. */ }
      window.dispatchEvent(new Event(changed));
    }} />
  </label>;
}

// Installation is best effort. Playing online and uploading saved answers are independent of this setting.
export function useAutomaticDownload(key: string | undefined, install: (current: () => boolean) => Promise<void>) {
  const allowed = useSyncExternalStore(subscribe, enabled);
  const latest = useRef(install);
  useLayoutEffect(() => { latest.current = install; });
  useEffect(() => {
    if (!allowed || !canDownload || !key) return;
    let live = true;
    let busy = false;
    let delay = 5000;
    let timer: number | undefined;
    const current = () => live && enabled() && navigator.onLine;
    async function run() {
      if (busy || !current()) return;
      busy = true;
      window.clearTimeout(timer);
      try { await latest.current(current); }
      catch {
        if (current()) {
          timer = window.setTimeout(run, delay);
          delay = Math.min(60000, delay * 2);
        }
      } finally { busy = false; }
    }
    void run();
    window.addEventListener('online', run);
    return () => { live = false; window.clearTimeout(timer); window.removeEventListener('online', run); };
  }, [allowed, key]);
}
