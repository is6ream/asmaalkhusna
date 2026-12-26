import type { LessonPackage } from './types';

export const canDownload = import.meta.env.PROD && 'serviceWorker' in navigator && 'indexedDB' in window;

export function downloadFiles(packet: LessonPackage, group: 'names' | 'letters') {
  const media = [...packet.attempt.cards, ...packet.steps].flatMap(item => item.media ?? []).map(item => item.url);
  return cacheLessonFiles(media, group);
}

export async function cacheLessonFiles(media: string[], group: 'names' | 'letters' | 'adult') {
  if (!canDownload) throw new Error('Скачивание доступно в собранной версии приложения.');
  const registration = await navigator.serviceWorker.register('/offline-worker.js');
  const worker = registration.installing ?? registration.waiting ?? registration.active;
  if (!worker) throw new Error('Не удалось подготовить скачивание.');
  if (worker.state !== 'activated') await new Promise<void>((resolve, reject) => {
    const timeout = window.setTimeout(() => finish(false), 60000);
    function finish(ok: boolean) {
      window.clearTimeout(timeout);
      worker!.removeEventListener('statechange', check);
      if (ok) resolve(); else reject(new Error('Не удалось обновить офлайн-материалы.'));
    }
    function check() {
      if (worker!.state === 'activated') finish(true);
      else if (worker!.state === 'redundant') finish(false);
    }
    worker.addEventListener('statechange', check);
    check();
  });
  await new Promise<void>((resolve, reject) => {
    const channel = new MessageChannel();
    const timer = window.setTimeout(() => finish(false), 60_000);
    function finish(ready: boolean) {
      window.clearTimeout(timer);
      channel.port1.close();
      if (ready) resolve();
      else reject(new Error('Не удалось скачать все материалы. Проверьте подключение и повторите попытку.'));
    }
    channel.port1.onmessage = event => finish(event.data?.ready === true);
    worker.postMessage({ type: 'download-rahman', media, group }, [channel.port2]);
  });
}


export async function discardLessonMedia(urls: string[]) {
  if (!urls.length) return;
  const cache = await caches.open('zungara-book-lesson-media-1');
  await Promise.all(urls.map(url => cache.delete(url)));
}
