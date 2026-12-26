import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, type Api, type Attempt, type Entry } from '../api';
import { canDownload, downloadFiles } from './files';
import { awaitingSync, beginBatch, checkCurrent, recordAnswer, wantsCompletion } from './lesson';
import { useAutomaticDownload } from './automatic';
import { savedLesson, updateLesson } from './store';
import type { Download } from './types';

export function useOfflineLesson(api: Api, profile: string, device: string, onError: (error: unknown) => void) {
  const key = profile + '/' + device;
  const [record, setRecord] = useState<Download>();
  const [online, setOnline] = useState(navigator.onLine);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState('');
  const running = useRef(false);
  const resync = useRef(false);
  const live = useRef(true);
  const retryAt = useRef<number | undefined>(undefined);
  const refresh = useCallback(() => {
    if (canDownload) void savedLesson(key).then(setRecord).catch(() => undefined);
  }, [key]);
  const syncNow = useCallback(async function synchronize() {
    if (!canDownload || !live.current || !navigator.onLine) return;
    if (running.current) { resync.current = true; return; }
    window.clearTimeout(retryAt.current);
    running.current = true;
    setSyncing(true);
    setSyncError('');
    try {
      while (live.current && navigator.onLine) {
        const current = await savedLesson(key);
        if (!current || !awaitingSync(current)) return;
        const saved = await updateLesson(key, current => {
          if (!current) throw new Error('Скачанный урок недоступен.');
          return beginBatch(current);
        });
        const batch = saved.pending;
        if (!batch) { if (live.current) setRecord(saved); return; }
        const id = saved.attempt.id;
        let result;
        try {
          result = await api.syncAttempt(id, batch.body, batch.key);
        } catch (error) {
          if (!(error instanceof ApiError) || error.code !== 'offline_lease_expired') throw error;
          const renewed = await api.downloadAttempt(id);
          if (renewed.attempt.version !== (batch.body.actions[0]?.expectedVersion ?? batch.body.completeVersion)) {
            throw new Error('На сервере уже другая версия урока. Скачанные ответы пока сохранены на устройстве.');
          }
          await updateLesson(key, current => {
            if (!current || current.attempt.id !== id) throw new Error('Скачанный урок изменился.');
            if (current.pending?.key !== batch.key) return current;
            return { ...current, packet: renewed, pending: {
              key: crypto.randomUUID(), body: { ...batch.body, lease: renewed.lease },
            } };
          });
          continue;
        }
        const updated = await updateLesson(key, current => {
          if (!current || current.attempt.id !== id) throw new Error('Скачанный урок изменился.');
          if (current.pending?.key !== batch.key) return current;
          const more = current.actions.length || current.completeVersion !== null;
          return { ...current, pending: null, attempt: more ? current.attempt : result.attempt,
            receipt: result.completion ?? current.receipt };
        });
        if (live.current) setRecord(updated);
        if (!awaitingSync(updated)) return;
      }
    } catch (error) {
      if (!live.current) return;
      onError(error);
      const temporary = error instanceof ApiError && (error.status === 0 || error.status >= 500 || error.status === 429);
      setSyncError(temporary ? 'Ответы сохранены на устройстве. Повторим отправку, когда появится связь с сервером.' :
        error instanceof ApiError && (error.status === 409 || error.status === 404)
          ? 'Задание изменилось на сервере. Ответы сохранены на устройстве.'
          : 'Пока не удалось отправить ответы. Они сохранены на устройстве.');
      if (temporary) retryAt.current = window.setTimeout(() => void synchronize(), 5000);
    } finally {
      running.current = false;
      if (live.current) setSyncing(false);
      if (resync.current) {
        resync.current = false;
        if (live.current && navigator.onLine) void synchronize();
      }
    }
  }, [api, key, onError]);

  useEffect(() => {
    live.current = true;
    refresh();
    function onNetwork() { setOnline(navigator.onLine); }
    function onVisible() {
      if (document.visibilityState !== 'visible') return;
      refresh();
      onNetwork();
      if (navigator.onLine && !running.current) void syncNow();
    }
    window.addEventListener('online', onNetwork);
    window.addEventListener('offline', onNetwork);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      live.current = false;
      window.clearTimeout(retryAt.current);
      window.removeEventListener('online', onNetwork);
      window.removeEventListener('offline', onNetwork);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [refresh, syncNow]);

  const hasWork = !!record && awaitingSync(record);
  useEffect(() => { if (hasWork && online) void syncNow(); }, [hasWork, online, syncNow]);

  async function download(attempt: Attempt, entry: Entry, currentView: () => boolean) {
    const current = await savedLesson(key);
    if (current && awaitingSync(current)) throw new Error('Сначала отправь сохранённые ответы.');
    if (current?.attempt.id === attempt.id && current.attempt.version >= attempt.version &&
        Date.parse(current.packet.expiresAt) > Date.now()) {
      if (currentView()) setRecord(current);
      return;
    }
    const packet = await api.downloadAttempt(attempt.id);
    if (!currentView()) return;
    await downloadFiles(packet, entry.plan.activeCourse?.code === 'letters' ? 'letters' : 'names');
    if (!currentView()) return;
    const snapshot: Entry = { ...entry,
      assignments: entry.assignments.filter(item => item.id === attempt.assignmentId),
    };
    const installed = await updateLesson(key, latest => {
      if (!currentView()) throw new Error('Открыт другой урок.');
      if (latest && (awaitingSync(latest) || (latest.attempt.id === attempt.id && latest.attempt.version > packet.attempt.version) ||
          (latest.attempt.id !== attempt.id && latest.attempt.id !== current?.attempt.id))) {
        throw new Error('Сохранённая попытка изменилась.');
      }
      return { packet, attempt: packet.attempt, entry: snapshot, actions: [], completeVersion: null, pending: null, receipt: null };
    });
    if (currentView()) setRecord(installed);
  }

  async function answer(attempt: Attempt, stepId: string, choiceId?: string) {
    const next = await updateLesson(key, current => {
      const saved = checkCurrent(current, attempt);
      return recordAnswer(saved, { stepId, expectedVersion: attempt.version,
        ...(choiceId ? { kind: 'answer', choiceId } : { kind: 'reveal_hint' }) });
    });
    setRecord(next);
    return next.attempt;
  }

  async function finish(attempt: Attempt) {
    const next = await updateLesson(key, current => {
      const saved = checkCurrent(current, attempt);
      if (saved.attempt.state !== 'ready' || wantsCompletion(saved)) return saved;
      return { ...saved, completeVersion: attempt.version };
    });
    setRecord(next);
  }

  return { record, online, syncing, syncError, syncNow, refresh, download, answer, finish, canDownload };
}

export function usePrepareAttempt(offline: ReturnType<typeof useOfflineLesson>, attempt: Attempt | undefined,
  entry: Entry | undefined, busy: boolean) {
  const saved = offline.record;
  const valid = saved?.attempt.id === attempt?.id && saved && attempt &&
    saved.attempt.version >= attempt.version && Date.parse(saved.packet.expiresAt) > Date.now();
  const prepare = attempt && entry && attempt.state !== 'completed' && !busy && !valid && offline.online &&
    !(saved && awaitingSync(saved));
  useAutomaticDownload(prepare ? attempt.id + '/' + attempt.version : undefined,
    current => offline.download(attempt!, entry!, current));
}
