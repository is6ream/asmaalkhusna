import { useEffect, useRef, useState, type RefObject } from 'react';
import { ApiError, isEditionWithdrawn, type Api } from './api';
import { AdultPlate, AdultRow, AdultTitle } from './AdultLayout';
import type { AdultLesson, AudioProgress } from './adult-types';
import { Notice } from './ui';

type Interval = [number, number];
type AudioCommand = Parameters<Api['saveAudio']>[1];

export function unsavedPlayback(played: TimeRanges, saved: Interval[], duration: number, mediaDuration: number): Interval[] {
  const ranges: Interval[] = [];
  for (let index = 0; index < played.length; index += 1) {
    let start = Math.round(played.start(index) * 1000);
    const mediaEnd = played.end(index);
    const end = Math.min(duration, Math.round(mediaEnd * 1000 + (mediaEnd >= mediaDuration - .002 ? duration - mediaDuration * 1000 : 0)));
    for (const [from, to] of saved) {
      if (to <= start || from >= end) continue;
      if (from > start) ranges.push([start, from]);
      start = Math.max(start, to);
    }
    if (start < end) ranges.push([start, end]);
  }
  return ranges;
}

export function AdultAudio({ api, lesson, flushBeforeExit, finish, openText, onError, onProgress, library }: {
  api: Api; lesson: AdultLesson; flushBeforeExit: RefObject<(() => Promise<boolean>) | null>;
  finish: () => void; openText: () => void; onError: (error: unknown) => void; onProgress: (progress: AudioProgress) => void; library?: boolean;
}) {
  const clip = useRef<HTMLAudioElement>(null);
  const state = useRef(lesson.audioProgress);
  const pending = useRef<AudioCommand | null>(null);
  const saving = useRef<Promise<boolean> | null>(null);
  const lastTick = useRef(0);
  const [sendError, setSendError] = useState('');
  const [fileError, setFileError] = useState(false);
  const withdrawn = useRef(false);
  const [done, setDone] = useState(!!lesson.audioProgress?.complete);
  const track = lesson.audio;

  function flush() {
    if (withdrawn.current) return Promise.resolve(true);
    if (saving.current) return saving.current;
    const audio = clip.current;
    if (!audio || !track || !audio.readyState) return Promise.resolve(true);
    const positionMs = Math.min(track.durationMs, Math.round(audio.currentTime * 1000));
    const segments = unsavedPlayback(audio.played, state.current?.ranges ?? [], track.durationMs, audio.duration);
    const commands: Array<NonNullable<AudioCommand['played']>> = [];
    for (const [start, end] of segments) {
      for (let offset = start; offset < end; offset += 15_000) {
        commands.push({ startMs: offset, endMs: Math.min(end, offset + 15_000) });
      }
    }
    async function send(command: AudioCommand) {
      pending.current = command;
      const progress = await api.saveAudio(lesson, command);
      pending.current = null;
      state.current = progress;
      setDone(progress.complete);
      onProgress(progress);
    }
    const task = async () => {
      try {
        if (pending.current) await send(pending.current);
        for (const played of commands) {
          if (state.current?.ranges.some(([from, to]) => from <= played.startMs && to >= played.endMs)) continue;
          await send({ sha256: track.sha256, expectedVersion: state.current?.version ?? 0, positionMs, played });
        }
        if (positionMs !== (state.current?.positionMs ?? 0)) {
          await send({ sha256: track.sha256, expectedVersion: state.current?.version ?? 0, positionMs, played: null });
        }
        setSendError('');
        return true;
      } catch (error) {
        onError(error);
        if (isEditionWithdrawn(error)) {
          withdrawn.current = true;
          pending.current = null;
          audio.pause();
          setFileError(true);
          return true;
        }
        if (error instanceof ApiError && error.status === 409) {
          pending.current = null;
          try {
            state.current = (await api.adultLesson(lesson.nameCode, lesson.revisionId)).audioProgress;
          } catch (reloadError) { onError(reloadError); }
        }
        setSendError('Не удалось сохранить позицию. Поставьте запись на паузу и повторите запрос.');
        return false;
      }
    };
    saving.current = task().finally(() => { saving.current = null; });
    return saving.current;
  }

  useEffect(() => {
    flushBeforeExit.current = async () => {
      const current = clip.current;
      current?.pause();
      if (saving.current) await saving.current;
      return flush();
    };
    return () => { flushBeforeExit.current = null; };
  });

  return <>
    <AdultTitle eyebrow={lesson.title}>Аудиоурок</AdultTitle>
    <AdultPlate lesson={lesson} variant="compact" library={library} />
    {track ? <section hidden={__ISLANDS__ && fileError} className="azure-player">
      <strong>{library ? 'Полная запись урока' : 'Полная запись'}</strong><p>Урок, корень и практика</p>
      <audio aria-label={'Полная запись · ' + lesson.title} controls crossOrigin="anonymous" ref={clip} preload="metadata" src={track.url}
        onLoadedMetadata={event => {
          setFileError(false);
          const position = state.current?.positionMs;
          if (position && position < track.durationMs) event.currentTarget.currentTime = position / 1000;
        }}
        onLoadedData={() => setFileError(false)}
        onError={() => setFileError(true)}
        onTimeUpdate={() => {
          if (!sendError && performance.now() - lastTick.current > 8000) {
            lastTick.current = performance.now(); void flush();
          }
        }}
        onPause={() => void flush()}
        onEnded={() => { void (async () => { if (saving.current) await saving.current; await flush(); })(); }} />
      {done && !__ISLANDS__ && <p role="status">Аудиоурок прослушан</p>}
    </section> : <p className="azure-sheet">Полная запись пока недоступна.</p>}
    {fileError && (__ISLANDS__ ? <section role="alert" className="azure-sheet"><h2>Запись не загрузилась</h2><p>Проверьте соединение и попробуйте ещё раз. Можно открыть текст урока.</p><button type="button" className="primary azure-full" onClick={() => clip.current?.load()}>Повторить загрузку</button></section> : <Notice message="Не удалось загрузить запись. Можно открыть текст урока." retry={() => clip.current?.load()} />)}
    {sendError && <Notice message={sendError} retry={() => void flush()} />}
    {library && <div className="library-audio-sections"><h2>В этой записи</h2>
      <p>Смысл имени · Корень · Практика</p></div>}
    {!fileError && <p className="azure-subtitle">{__ISLANDS__ && done ? 'Запись прослушана целиком.' : 'Вы можете поставить запись на паузу и вернуться к этому месту.'}</p>}
    <AdultRow icon="book" label={library ? 'Открыть текст урока' : 'Открыть текст'} detail="Читать урок" onClick={openText} />
    {done && !__ISLANDS__ && <button className="primary azure-full" onClick={finish}>Далее</button>}
  </>;
}
