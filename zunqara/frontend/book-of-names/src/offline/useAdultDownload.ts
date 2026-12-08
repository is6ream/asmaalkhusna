import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, type Api } from '../api';
import type { AdultLesson } from '../adult-types';
import { adultClient, loadAdult, saveAdult, uploadAdult, type AdultDownload } from './adult-download';
import { cacheLessonFiles, canDownload } from './files';

const supported = canDownload && !!navigator.locks;

export function useAdultDownload(server: Api, profile: string, onError: (error: unknown) => void) {
  const key = 'adult/' + profile;
  const [record, setRecord] = useState<AdultDownload>();
  const [confirmed, setConfirmed] = useState<AdultDownload>();
  const [online, setOnline] = useState(navigator.onLine);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');
  const active = useRef(true);
  const running = useRef(false);
  const addedWhileRunning = useRef(false);
  const timer = useRef<number | undefined>(undefined);

  const read = useCallback(async () => supported ? loadAdult(key).catch(() => undefined) : undefined, [key]);
  const sync = useCallback(async function synchronize() {
    if (!supported || !active.current || !navigator.onLine || running.current) return;
    running.current = true;
    window.clearTimeout(timer.current);
    let failed = false;
    try {
      await navigator.locks.request(key, async () => {
        if (!active.current || !navigator.onLine) return;
        let saved = await read();
        if (!saved?.queue.length) {
          if (saved && active.current) setRecord(saved);
          return;
        }
        setSyncing(true);
        setError('');
        while (active.current && navigator.onLine && saved.queue.length) {
          saved = await uploadAdult(server, key, saved);
          if (active.current) setRecord(saved);
        }
        if (!saved.queue.length && active.current) {
          setConfirmed(saved);
          try {
            const [lesson, catalog, quotes, preferences] = await Promise.all([
              server.adultLesson(saved.lesson.nameCode, saved.lesson.revisionId), server.adultCatalog(),
              server.adultQuotes(), server.adultProfile(),
            ]);
            const revision = saved.lesson.revisionId;
            const current = await saveAdult(key, latest => {
              if (!latest) return saved!;
              return latest.queue.length || latest.lesson.revisionId !== revision ? latest :
                { ...latest, lesson, catalog, quotes, profile: preferences };
            });
            if (active.current) { setRecord(current); if (!current.queue.length) setConfirmed(current); }
          } catch (problem) {
            if (problem instanceof ApiError && problem.status === 401) onError(problem);
          }
        }
      });
    } catch (problem) {
      failed = true;
      if (!active.current) return;
      onError(problem);
      const temporary = problem instanceof ApiError && (problem.status === 0 || problem.status >= 500 || problem.status === 429);
      setError(temporary ? 'Изменения сохранены. Повторим отправку, когда появится связь с сервером.' :
        'Сервер пока не принял изменения. Они сохранены на устройстве.');
      if (temporary) timer.current = window.setTimeout(() => void synchronize(), 5000);
    } finally {
      running.current = false;
      if (active.current) setSyncing(false);
      if (addedWhileRunning.current) {
        addedWhileRunning.current = false;
        if (!failed) void synchronize();
      }
    }
  }, [key, onError, read, server]);

  useEffect(() => {
    active.current = true;
    void read().then(saved => { if (active.current) setRecord(saved); });
    function updateNetwork() { setOnline(navigator.onLine); if (navigator.onLine) void sync(); }
    function onVisible() { if (document.visibilityState === 'visible') updateNetwork(); }
    window.addEventListener('online', updateNetwork);
    window.addEventListener('offline', updateNetwork);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active.current = false;
      window.clearTimeout(timer.current);
      window.removeEventListener('online', updateNetwork);
      window.removeEventListener('offline', updateNetwork);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [read, sync]);

  useEffect(() => {
    if (online && record?.queue.length) void sync();
  }, [record?.queue.length, online, sync]);

  const onLocalChange = useCallback((saved: AdultDownload) => {
    if (active.current) setRecord(saved);
    if (running.current) addedWhileRunning.current = true;
    else if (saved.queue.length) void sync();
  }, [sync]);
  const api = useMemo(() => supported ? adultClient(server, key, onLocalChange) : server, [server, key, onLocalChange]);

  async function download(lesson: AdultLesson, currentView: () => boolean) {
    if (!supported || lesson.nameCode !== 'ar-rahman') throw new Error('Скачивание пока доступно для «Ар-Рахмана».');
    const previous = await read();
    if (previous?.lesson.revisionId === lesson.revisionId) {
      if (currentView()) setRecord(previous);
      return;
    }
    await cacheLessonFiles(lesson.audio ? [lesson.audio.url] : [], 'adult');
    if (!currentView()) return;
    const [downloaded, catalog, profile, quotes] = await Promise.all([
      server.adultLesson(lesson.nameCode, lesson.revisionId), server.adultCatalog(), server.adultProfile(), server.adultQuotes(),
    ]);
    if (!currentView()) return;
    const saved = await saveAdult(key, previous => {
      if (!currentView()) throw new Error('Открыт другой урок.');
      if (previous?.lesson.revisionId === downloaded.revisionId) return previous;
      if (previous?.queue.length) throw new Error('Сначала отправьте сохранённые изменения.');
      return { lesson: downloaded, catalog, profile, quotes, queue: [] };
    });
    if (currentView()) setRecord(saved);
  }

  return { api, read, record, confirmed, online, syncing, error, sync, download, supported };
}
