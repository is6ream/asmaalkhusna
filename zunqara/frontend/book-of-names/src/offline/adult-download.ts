import { ApiError, type Api } from '../api';
import type { AdultLesson, AdultProfile, AudioProgress, Catalog, ReadingPosition, SavedPassage, SectionId } from '../adult-types';
import { readDownload, writeDownload } from './store';

type AudioInput = Parameters<Api['saveAudio']>[1];
type Intent =
  | { kind: 'read'; section: SectionId }
  | { kind: 'position'; position: ReadingPosition }
  | { kind: 'practice'; at: string }
  | { kind: 'saveQuote'; quote: SavedPassage }
  | { kind: 'removeQuote'; quote: SavedPassage }
  | { kind: 'audio'; body: AudioInput; expectedVersion?: number }
  | { kind: 'finish' };
type Operation = Intent & { id: string };
export type AdultDownload = {
  lesson: AdultLesson; catalog: Catalog; profile: AdultProfile; quotes: SavedPassage[]; queue: Operation[];
  shortAudioCached?: boolean;
  withdrawn?: boolean;
  discardedChanges?: boolean;
};

export const loadAdult = (key: string) => readDownload<AdultDownload>(key);
export function saveAdult(key: string, change: (saved: AdultDownload | undefined) => AdultDownload) {
  return writeDownload(key, change);
}

const withdrawnError = () => new ApiError(410, 'adult_edition_withdrawn', 'Эта редакция урока снята с публикации.');
const samePassage = (left: SavedPassage, right: SavedPassage) => left.revisionId === right.revisionId && left.anchor === right.anchor;
export const withDeviceCopies = (remote: SavedPassage[], local: SavedPassage[] = []) =>
  [...remote, ...local.filter(quote => quote.deviceOnly && !remote.some(entry => samePassage(entry, quote)))];
const sameLesson = (saved: AdultDownload | undefined, target: AdultLesson) => saved?.lesson.revisionId === target.revisionId;
const isNetwork = (error: unknown) => error instanceof ApiError && (error.status === 0 || error.status >= 500);
export const pendingFinish = (saved: AdultDownload | undefined) => !!saved?.queue.some(operation => operation.kind === 'finish');

function withCatalog(saved: AdultDownload, lesson: AdultLesson): Catalog {
  const prior = saved.catalog.items.find(item => item.nameCode === lesson.nameCode);
  if (!prior || (prior.status === 'completed' && !lesson.completion)) return saved.catalog;
  const started = lesson.readCount > 0 || !!lesson.audioProgress?.coveredMs || !!lesson.readingPosition;
  const status = lesson.completion ? 'completed' : started ? 'started' : prior.status;
  return { ...saved.catalog, completedCount: saved.catalog.completedCount + Number(status === 'completed' && prior.status !== 'completed'),
    items: saved.catalog.items.map(item => item === prior ? { ...item, status, resumeRevisionId: started ? lesson.revisionId : item.resumeRevisionId } : item),
  };
}

function withLesson(saved: AdultDownload, lesson: AdultLesson): AdultDownload {
  const readyToComplete = lesson.readCount === lesson.sectionCount || !!lesson.audioProgress?.complete;
  return { ...saved, lesson: { ...lesson, readyToComplete }, catalog: withCatalog(saved, lesson) };
}

function playback(lesson: AdultLesson, body: AudioInput): AudioProgress {
  const old = lesson.audioProgress;
  const durationMs = lesson.audio!.durationMs;
  const ordered = [...(old?.ranges ?? [])];
  if (body.played) ordered.push([body.played.startMs, body.played.endMs]);
  const ranges: AudioProgress['ranges'] = [];
  for (const [start, end] of ordered.sort((a, b) => a[0] - b[0])) {
    const last = ranges.at(-1);
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else ranges.push([start, end]);
  }
  const coveredMs = ranges.reduce((total, [start, end]) => total + end - start, 0);
  return { durationMs, positionMs: body.positionMs, coveredMs, ranges, complete: coveredMs === durationMs, version: (old?.version ?? 0) + 1 };
}

function apply(saved: AdultDownload, intent: Intent): AdultDownload {
  const lesson = saved.lesson;
  switch (intent.kind) {
    case 'read': {
      if (lesson.sections.some(section => section.id === intent.section && section.read)) return saved;
      const sections = lesson.sections.map(section => section.id === intent.section ? { ...section, read: true } : section);
      return withLesson(saved, { ...lesson, sections, readCount: sections.filter(section => section.read).length });
    }
    case 'practice':
      return lesson.practiceCompletedAt ? saved : withLesson(saved, { ...lesson, practiceCompletedAt: intent.at });
    case 'position':
      if (lesson.readingPosition?.sectionId === intent.position.sectionId &&
          lesson.readingPosition.paragraphIndex === intent.position.paragraphIndex) return saved;
      return withLesson(saved, { ...lesson, readingPosition: intent.position });
    case 'audio':
      if (lesson.audio?.sha256 !== intent.body.sha256) throw new Error('В скачанном уроке другая аудиозапись.');
      return withLesson(saved, { ...lesson, audioProgress: playback(lesson, intent.body) });
    case 'saveQuote':
      if (saved.quotes.some(quote => samePassage(quote, intent.quote))) return saved;
      return { ...saved, quotes: [intent.quote, ...saved.quotes] };
    case 'removeQuote':
      return { ...saved, quotes: saved.quotes.filter(quote => !samePassage(quote, intent.quote)) };
    case 'finish':
      if (lesson.completion || pendingFinish(saved)) return saved;
      if (!lesson.readyToComplete) throw new Error('Закончите чтение или прослушивание.');
      return { ...saved };
  }
}

export function adultClient(server: Api, key: string, updated: (record: AdultDownload) => void): Api {
  async function enqueue(lesson: AdultLesson, intent: Intent) {
    const record = await saveAdult(key, saved => {
      if (!saved || !sameLesson(saved, lesson)) throw new Error('Скачанная редакция изменилась. Откройте карточку имени заново.');
      if (saved.withdrawn && intent.kind !== 'removeQuote') throw withdrawnError();
      const next = apply(saved, intent);
      return next === saved ? saved : { ...next, queue: [...saved.queue, { ...intent, id: crypto.randomUUID() }] };
    });
    updated(record);
    return record;
  }
  async function available() { return await loadAdult(key).catch(() => undefined); }
  async function whenCached<T>(load: (saved?: AdultDownload) => Promise<T>, local: (saved: AdultDownload) => T) {
    const saved = await available();
    if (!saved) return load();
    if (!navigator.onLine || saved.queue.length) return local(saved);
    try { return await load(saved); }
    catch (error) { if (!isNetwork(error)) throw error; return local(saved); }
  }
  return {
    ...server,
    adultCatalog: signal => whenCached(() => server.adultCatalog(signal), saved => saved.catalog),
    adultProfile: signal => whenCached(() => server.adultProfile(signal), saved => saved.profile),
    adultLesson: async (name, revision) => {
      const saved = await available();
      const matches = saved?.lesson.nameCode === name && (!revision || saved.lesson.revisionId === revision);
      if (!saved || !matches) return server.adultLesson(name, revision);
      if (saved.withdrawn) {
        if (!navigator.onLine || revision) throw withdrawnError();
        return server.adultLesson(name);
      }
      if (!navigator.onLine || saved.queue.length) return saved.lesson;
      try {
        const remote = await server.adultLesson(name, revision);
        return remote;
      } catch (error) { if (!isNetwork(error)) throw error; return saved.lesson; }
    },
    adultQuotes: signal => whenCached(async saved => withDeviceCopies(await server.adultQuotes(signal), saved?.quotes),
      saved => saved.quotes),
    markSection: async (lesson, section) => sameLesson(await available(), lesson)
      ? (await enqueue(lesson, { kind: 'read', section })).lesson : server.markSection(lesson, section),
    savePosition: async (lesson, position) => {
      if (!sameLesson(await available(), lesson)) return server.savePosition(lesson, position);
      await enqueue(lesson, { kind: 'position', position });
      return position;
    },
    markPractice: async lesson => {
      if (!sameLesson(await available(), lesson)) return server.markPractice(lesson);
      const record = await enqueue(lesson, { kind: 'practice', at: new Date().toISOString() });
      return { completedAt: record.lesson.practiceCompletedAt! };
    },
    saveQuote: async (lesson, anchor) => {
      if (!sameLesson(await available(), lesson)) return server.saveQuote(lesson, anchor);
      const passage = lesson.passages.find(passage => passage.anchor === anchor);
      if (!passage) throw new Error('Этот фрагмент отсутствует в скачанной редакции.');
      const quote: SavedPassage = { ...passage, nameCode: lesson.nameCode, title: lesson.title, revisionId: lesson.revisionId,
        sourceEdition: lesson.sourceEdition, isCurrent: lesson.isCurrent, savedAt: new Date().toISOString() };
      const record = await enqueue(lesson, { kind: 'saveQuote', quote });
      return record.quotes.find(entry => samePassage(entry, quote)) ?? quote;
    },
    removeQuote: async quote => {
      if (quote.deviceOnly) {
        const record = await saveAdult(key, latest => {
          if (!latest) throw new Error('Сохранённая копия недоступна на этом устройстве.');
          return { ...latest, quotes: latest.quotes.filter(entry => !samePassage(entry, quote)) };
        });
        updated(record);
        return;
      }
      const saved = await available();
      if (!saved || saved.lesson.revisionId !== quote.revisionId) return server.removeQuote(quote);
      await enqueue(saved.lesson, { kind: 'removeQuote', quote });
    },
    saveAudio: async (lesson, body) => sameLesson(await available(), lesson)
      ? (await enqueue(lesson, { kind: 'audio', body })).lesson.audioProgress! : server.saveAudio(lesson, body),
    finishAdult: async lesson => {
      if (!sameLesson(await available(), lesson)) return server.finishAdult(lesson);
      return (await enqueue(lesson, { kind: 'finish' })).lesson.completion;
    },
  };
}

export async function uploadAdult(server: Api, key: string, saved: AdultDownload): Promise<AdultDownload> {
  const [operation] = saved.queue;
  const lesson = saved.lesson;
  let acknowledged: ((record: AdultDownload) => AdultDownload) | undefined;
  switch (operation.kind) {
    case 'position': await server.savePosition(lesson, operation.position); break;
    case 'read': await server.markSection(lesson, operation.section); break;
    case 'practice': {
      const result = await server.markPractice(lesson);
      acknowledged = state => withLesson(state, { ...state.lesson, practiceCompletedAt: result.completedAt });
      break;
    }
    case 'saveQuote': {
      const quote = await server.saveQuote(lesson, operation.quote.anchor);
      acknowledged = state => ({ ...state, quotes: state.quotes.map(entry =>
        samePassage(entry, quote) && entry.savedAt === operation.quote.savedAt ? quote : entry) });
      break;
    }
    case 'removeQuote': await server.removeQuote(operation.quote); break;
    case 'finish': {
      const completion = await server.finishAdult(lesson);
      acknowledged = state => withLesson(state, { ...state.lesson, completion });
      break;
    }
    case 'audio': {
      const body = operation.body;
      const local = operation.expectedVersion !== undefined ? operation.expectedVersion :
        (await server.adultLesson(lesson.nameCode, lesson.revisionId)).audioProgress?.version ?? 0;
      if (operation.expectedVersion === undefined) {
        await saveAdult(key, current => {
          if (!current) throw new Error('Скачанный урок недоступен.');
          if (current.queue[0]?.id !== operation.id) return current;
          return { ...current, queue: [{ ...operation, expectedVersion: local }, ...current.queue.slice(1)] };
        });
      }
      try {
        const audioProgress = await server.saveAudio(lesson, { ...body, expectedVersion: local }, operation.id);
        acknowledged = state => state.queue.some(item => item.kind === 'audio') ? state :
          withLesson(state, { ...state.lesson, audioProgress });
      } catch (error) {
        if (!(error instanceof ApiError) || error.code !== 'version_conflict') throw error;
        return await saveAdult(key, current => {
          if (!current) throw new Error('Скачанный урок недоступен.');
          if (current.queue[0]?.id !== operation.id) return current;
          return { ...current, queue: [{ ...operation, id: crypto.randomUUID(), expectedVersion: undefined }, ...current.queue.slice(1)] };
        });
      }
      break;
    }
  }
  return saveAdult(key, current => {
    if (!current) throw new Error('Скачанный урок недоступен.');
    if (current.queue[0]?.id !== operation.id) return current;
    const updated = { ...current, queue: current.queue.slice(1) };
    return acknowledged?.(updated) ?? updated;
  });
}
