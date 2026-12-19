import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, isEditionWithdrawn, type Api } from '../api';
import type { AdultLesson } from '../adult-types';
import { adultClient, loadAdult, saveAdult, uploadAdult, withDeviceCopies, type AdultDownload } from './adult-download';
import { cacheLessonFiles, canDownload, discardLessonMedia } from './files';

const supported = canDownload && !!navigator.locks;

async function closeDownload(server: Api, key: string, saved: AdultDownload) {
  const [catalog, quotes] = await Promise.all([server.adultCatalog(), server.adultQuotes()]);
  const { audio, pronunciation, definitionAudio } = saved.lesson;
  const urls = [audio, pronunciation, definitionAudio].flatMap(track => track ? [track.url] : []);
  const closed = await saveAdult(key, latest => {
    if (!latest) throw new Error('Скачанный урок недоступен.');
    if (latest.lesson.revisionId !== saved.lesson.revisionId) return latest;
    const queue = latest.queue.filter(operation => operation.kind === 'removeQuote');
    const localQuotes = latest.quotes.map(quote =>
      latest.queue.some(operation => operation.kind === 'saveQuote' && operation.quote.revisionId === quote.revisionId &&
        operation.quote.anchor === quote.anchor)
        ? { ...quote, sourceAvailable: false, isCurrent: false, deviceOnly: true }
        : quote);
    const visibleQuotes = quotes.filter(quote => !queue.some(operation =>
      operation.kind === 'removeQuote' && operation.quote.revisionId === quote.revisionId && operation.quote.anchor === quote.anchor));
    return {
      ...latest, catalog, withdrawn: true, queue,
      discardedChanges: !!latest.discardedChanges ||
        latest.queue.some(operation => operation.kind !== 'removeQuote' && operation.kind !== 'saveQuote'),
      quotes: withDeviceCopies(visibleQuotes, localQuotes),
      lesson: { ...latest.lesson, sections: [], passages: [], definition: '', readingPosition: null,
        audio: null, pronunciation: null, definitionAudio: null, audioProgress: null, readyToComplete: false },
    };
  });
  await discardLessonMedia(urls).catch(() => undefined);
  return closed;
}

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
  const sync = useCallback(async function synchronize(checkEdition = false) {
    if (!supported || !active.current || !navigator.onLine || running.current) return;
    running.current = true;
    window.clearTimeout(timer.current);
    let failed = false;
    try {
      await navigator.locks.request(key, async () => {
        if (!active.current || !navigator.onLine) return;
        let saved = await read();
        if (!saved) return;
        if (checkEdition && !saved.withdrawn) {
          try {
            await server.adultLesson(saved.lesson.nameCode, saved.lesson.revisionId);
          } catch (problem) {
            if (isEditionWithdrawn(problem)) {
              saved = await closeDownload(server, key, saved);
              if (active.current) setConfirmed(saved);
            } else if (!(problem instanceof ApiError && problem.status === 404)) throw problem;
          }
        }
        if (!saved.queue.length) {
          if (active.current) setRecord(saved);
          return;
        }
        setSyncing(true);
        setError('');
        while (active.current && navigator.onLine && saved.queue.length) {
          try {
            saved = await uploadAdult(server, key, saved);
          } catch (problem) {
            if (!isEditionWithdrawn(problem) || saved.withdrawn) throw problem;
            saved = await closeDownload(server, key, saved);
          }
          if (active.current) setRecord(saved);
        }
        if (!saved.queue.length && active.current) {
          setConfirmed(saved);
          if (saved.withdrawn) return;
          try {
            const [lesson, catalog, quotes, preferences] = await Promise.all([
              server.adultLesson(saved.lesson.nameCode, saved.lesson.revisionId), server.adultCatalog(),
              server.adultQuotes(), server.adultProfile(),
            ]);
            const revision = saved.lesson.revisionId;
            const current = await saveAdult(key, latest => {
              if (!latest) return saved!;
              return latest.queue.length || latest.lesson.revisionId !== revision ? latest :
                { ...latest, lesson, catalog, quotes: withDeviceCopies(quotes, latest.quotes), profile: preferences };
            });
            if (active.current) { setRecord(current); if (!current.queue.length) setConfirmed(current); }
          } catch (problem) {
            if (isEditionWithdrawn(problem)) {
              const closed = await closeDownload(server, key, saved);
              if (active.current) { setRecord(closed); setConfirmed(closed); }
            } else if (problem instanceof ApiError && problem.status === 401) onError(problem);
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
      if (temporary) timer.current = window.setTimeout(() => void synchronize(checkEdition), 5000);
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
    void read().then(saved => {
      if (!active.current) return;
      setRecord(saved);
      if (saved && navigator.onLine) void sync(true);
    });
    function updateNetwork() { setOnline(navigator.onLine); if (navigator.onLine) void sync(true); }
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
    const shortMedia = [lesson.pronunciation, lesson.definitionAudio].flatMap(track => track ? [track.url] : []);
    if (previous?.lesson.revisionId === lesson.revisionId) {
      if (!previous.shortAudioCached && shortMedia.length) {
        await cacheLessonFiles(shortMedia, 'adult');
        if (!currentView()) return;
        const saved = await saveAdult(key, latest => {
          if (!latest || latest.withdrawn || latest.lesson.revisionId !== lesson.revisionId) {
            throw new Error('Открыт другой урок.');
          }
          return { ...latest, shortAudioCached: true, lesson: {
            ...latest.lesson, pronunciation: lesson.pronunciation, definitionAudio: lesson.definitionAudio,
          } };
        });
        if (currentView()) setRecord(saved);
      } else if (currentView()) setRecord(previous);
      return;
    }
    const media = lesson.audio ? [lesson.audio.url, ...shortMedia] : shortMedia;
    await cacheLessonFiles(media, 'adult');
    if (!currentView()) return;
    const [downloaded, catalog, profile, quotes] = await Promise.all([
      server.adultLesson(lesson.nameCode, lesson.revisionId), server.adultCatalog(), server.adultProfile(), server.adultQuotes(),
    ]);
    if (!currentView()) return;
    const saved = await saveAdult(key, previous => {
      if (!currentView()) throw new Error('Открыт другой урок.');
      if (previous?.lesson.revisionId === downloaded.revisionId) return previous;
      if (previous?.queue.length) throw new Error('Сначала отправьте сохранённые изменения.');
      return { lesson: downloaded, catalog, profile, quotes: withDeviceCopies(quotes, previous?.quotes),
        queue: [], shortAudioCached: shortMedia.length > 0 };
    });
    if (currentView()) setRecord(saved);
  }

  return { api, read, record, confirmed, online, syncing, error, sync, download, supported };
}
