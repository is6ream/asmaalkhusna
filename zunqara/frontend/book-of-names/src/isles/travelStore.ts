import { ApiError, type Api, type Session } from '../api';
import { cacheLessonFiles, canDownload } from '../offline/files';
import type { Energy, Home } from './core';
import type { Book, Voyage, Prize } from './Journey';

// Only the current device may send this personal ticket. The server replays every answer.
type Gesture = { actionId: string; expectedVersion: number; scene: string; kind: string; choice?: string };
type Packet = {
  ticket: string;
  issuedAt: string;
  expiresAt: string;
  content: Book;
  voyage: Voyage;
  energy: Energy;
  rules: Record<string, string>;
  hints: Record<string, string>;
  shell: string;
  finalShell: string;
};
type Log = Packet & {
  actions: Array<Gesture & { elapsed: number }>;
  key: string;
  start: number;
  finish: boolean;
};
type Confirmed = { voyage: Voyage; energy: Energy; receipt?: Prize };
const key = (s: Session) => 'islands.1.' + s.learnerId + '.' + s.deviceId;
const exclusive = <T>(s: Session, task: () => Promise<T>) =>
  navigator.locks ? navigator.locks.request(key(s), task) : task();
const save = (s: Session, l: Log) => localStorage.setItem(key(s), JSON.stringify(l));
export function pendingTrip(s: Session): Log | null {
  try {
    return JSON.parse(localStorage.getItem(key(s)) || 'null');
  } catch {
    return null;
  }
}
export function stash(s: Session, h: Home) {
  try {
    if (!h.prefs.downloads) {
      sessionStorage.removeItem(key(s));
      return;
    }
    sessionStorage.setItem(
      key(s),
      JSON.stringify({
        ...h,
        map: { ...h.map, markers: [] },
        user: { ...h.user, email: null, publicId: null, displayName: 'Путешественник' },
      })
    );
  } catch {
    /* Blocked storage leaves the online lesson available. */
  }
}
export function restoredHome(s: Session): Home | undefined {
  try {
    return JSON.parse(sessionStorage.getItem(key(s)) || 'null') || undefined;
  } catch {
    return undefined;
  }
}
export function getTime(l: Log) {
  return Math.max(l.actions.at(-1)?.elapsed || 0, Math.floor((Date.now() - l.start) / 1000));
}
function restored(l: Log) {
  const now = Date.parse(l.issuedAt) + getTime(l) * 1000;
  const e = { ...l.energy, serverTime: new Date(now).toISOString() };
  if (e.nextRefillAt && now >= Date.parse(e.nextRefillAt)) {
    const next = Date.parse(e.nextRefillAt),
      hours = 1 + Math.floor((now - next) / 3600000);
    e.hearts = Math.min(5, e.hearts + hours);
    e.nextRefillAt = e.hearts === 5 ? null : new Date(next + hours * 3600000).toISOString();
  }
  return e;
}
// Opening a saved lesson must wait for any sync already started on the map.
export const resumeLesson = (s: Session) => exclusive(s, async () => localLesson(s));
export function localLesson(s: Session) {
  const l = pendingTrip(s);
  if (!l || l.finish || getTime(l) >= 604800) return;
  return [l.content, l.voyage, restored(l)] as const;
}
export async function provision(api: Api, s: Session, v: Voyage, b: Book) {
  if (!canDownload || v.kind !== 'lesson' || !navigator.onLine) return;
  // Don't hold the intro on a slow first download. The worker continues warming
  // its cache, but this run stays online unless all files are already available.
  let timer: number | undefined;
  try {
    localStorage.setItem(key(s) + '.check', '1');
    localStorage.removeItem(key(s) + '.check');
    const prepared = await Promise.race([
      cacheLessonFiles(
        Object.values(b.recordings).map(c => c.url),
        'names'
      ).then(() => true),
      new Promise<boolean>(resolve => {
        timer = window.setTimeout(() => resolve(false), 4000);
      }),
    ]);
    if (!prepared) return;
  } catch {
    return;
  } finally {
    window.clearTimeout(timer);
  }
  return exclusive(s, async () => {
    if (pendingTrip(s)) return localLesson(s);
    const path = '/me/voyages/' + v.id + '/offline';
    const packet = await api.game.write<Packet>(path, {});
    try {
      save(s, { ...packet, start: Date.now(), key: crypto.randomUUID(), actions: [], finish: false });
      return localLesson(s);
    } catch {
      await api.game.remove(path);
    }
  });
}
export function localAction(s: Session, a: Gesture) {
  return exclusive(s, async () => {
    const l = pendingTrip(s);
    if (!l) return;
    const v = l.voyage,
      elapsed = getTime(l);
    if (
      l.finish ||
      v.scene !== a.scene ||
      a.expectedVersion !== v.version ||
      elapsed >= 604800 ||
      l.actions.length >= 100
    )
      throw new ApiError(409, 'version_conflict', 'Обнови урок');
    const e = restored(l);
    const shell = ['sound', 'shells'].includes(a.scene);
    const yes = shell ? (v.scene === 'sound' ? l.finalShell : l.shell) : l.rules[a.scene];
    const bad = yes && a.kind === 'confirm' && a.choice !== yes;
    if (bad && v.question) {
      if (!e.hearts) throw new ApiError(409, 'no_energy', 'Нет сердечек');
      --e.hearts;
      e.nextRefillAt ??= new Date(Date.parse(e.serverTime) + 3600000).toISOString();
    }
    if (a.kind === 'hint' || bad) v.hint = l.hints[a.scene];
    else {
      ++v.checkpoint;
      const id = l.content.tracks.lesson[v.checkpoint];
      const scene = l.content.scenes.find(x => x.id === id);
      if (!scene) {
        v.status = 'ready';
        v.scene = '';
      } else
        Object.assign(v, {
          scene: id,
          options: scene.options,
          prompt: scene.prompt,
          hint: null,
          question: scene.quiz ? l.content.tracks.practice.indexOf(id) + 1 : null,
        });
    }
    ++v.version;
    l.energy = e;
    l.actions.push({ ...a, elapsed });
    l.key = crypto.randomUUID();
    save(s, l);
    return { voyage: v, energy: e };
  });
}
export function seal(s: Session) {
  return exclusive(s, async () => {
    const l = pendingTrip(s);
    if (!l || l.voyage.status !== 'ready') return false;
    if (!l.finish) {
      l.finish = true;
      l.key = crypto.randomUUID();
      save(s, l);
    }
    return true;
  });
}
export async function upload(api: Api, s: Session, finishedOnly = false) {
  return exclusive(s, async () => {
    const l = pendingTrip(s);
    if (!l || !navigator.onLine || (finishedOnly && !l.finish)) return;
    try {
      const result = await api.game.sync<Confirmed>(
        '/me/voyages/' + l.voyage.id + '/sync',
        { actions: l.actions, finish: l.finish, ticket: l.ticket },
        l.key
      );
      localStorage.removeItem(key(s));
      return result;
    } catch (e) {
      if (e instanceof ApiError && e.code === 'lease_invalid') {
        localStorage.removeItem(key(s));
        throw new ApiError(
          409,
          'lease_invalid',
          'Срок офлайн-урока истёк. Продолжи с места, сохранённого на сервере.'
        );
      }
      throw e;
    }
  });
}
