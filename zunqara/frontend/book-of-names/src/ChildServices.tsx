import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { ApiError, type Api, type Attempt, type Entry, type Lesson } from './api';
import { ExerciseStep } from './ExerciseStep';
import { unsavedPlayback } from './AdultAudio';
import { playbackTime } from './LibraryAudio';
import { ChildTabs } from './ChildTabs';
import { asset } from './lesson-scenes';
import { serviceNames, type ServiceKind, type ServiceRun } from './family-types';
import { Icon, Notice, useAction, useResource } from './ui';
import { ChildFamilyHub, type FamilyView } from './ChildFamilyHub';
import { platformArt } from './platform-theme';

type Props = { api: Api; entry: Entry; onError: (error: unknown) => void; familyView: FamilyView };
type OpenSession = { run: ServiceRun; lesson: Lesson };
function reviewKey(run: ServiceRun) { return 'zungara.review.' + run.id; }
function rememberedAttempt(run: ServiceRun) {
  try { return sessionStorage.getItem(reviewKey(run)); } catch { return null; }
}
function rememberAttempt(run: ServiceRun, id: string | null) {
  try {
    if (id) sessionStorage.setItem(reviewKey(run), id);
    else sessionStorage.removeItem(reviewKey(run));
  } catch { /* The current session can finish its repetition. */ }
}

export function ChildServices({ api, entry, onError, familyView }: Props) {
  const { library, online, page } = familyView;
  const loadAvailable = useCallback((signal: AbortSignal) => library && online === false
    ? Promise.resolve([]) : api.childServices(signal), [api, library, online]);
  const loadHistory = useCallback((signal: AbortSignal) => library && online !== false && page === 'tasks'
    ? api.childServiceHistory(signal) : Promise.resolve([]), [api, library, online, page]);
  const available = useResource(loadAvailable, onError);
  const history = useResource(loadHistory, onError);
  const { refresh: refreshAvailable } = available;
  const { refresh: refreshHistory } = history;
  const reload = useCallback(() => { refreshAvailable(); refreshHistory(); }, [refreshAvailable, refreshHistory]);
  const action = useAction(onError);
  const [session, setSession] = useState<OpenSession>();
  const [attempt, setAttempt] = useState<Attempt>();
  const [picked, setPicked] = useState('');
  const [feedback, setFeedback] = useState('');
  const [result, setResult] = useState<ServiceKind>();
  const flushBeforeExit = useRef<(() => Promise<boolean>) | null>(null);
  const pending = available.result ?? [];

  function open(lesson: Lesson, kind: ServiceKind, proposed: ServiceRun) {
    void action.run(async () => {
      if (kind === 'home') { setSession({ run: proposed, lesson }); return; }
      const run = await api.startService(lesson, kind, proposed.id);
      if (kind === 'review') {
        const saved = rememberedAttempt(run);
        let current: Attempt | undefined;
        if (saved) {
          try { current = await api.attempt(saved); }
          catch (error) {
            if (!(error instanceof ApiError) || error.status !== 404) throw error;
          }
        }
        if (!current) current = await api.start(lesson, null);
        rememberAttempt(run, current.id);
        setAttempt(current);
      }
      setResult(undefined); setPicked(''); setFeedback('');
      setSession({ run, lesson });
    });
  }
  async function finish(run: ServiceRun, attemptId: string | null) {
    await api.finishService(run, attemptId);
    if (run.kind === 'review') rememberAttempt(run, null);
    setResult(run.kind); setSession(undefined); setAttempt(undefined); reload();
  }
  function finishReview() {
    if (!session || !attempt) return;
    void action.run(async () => {
      if (attempt.state === 'ready') {
        await api.complete(attempt);
        setAttempt({ ...attempt, state: 'completed' });
      }
      try { await finish(session.run, attempt.id); }
      catch (error) {
        if (!(error instanceof ApiError) || error.code !== 'review_evidence_required') throw error;
        rememberAttempt(session.run, null);
        const fresh = await api.start(session.lesson, null);
        rememberAttempt(session.run, fresh.id);
        setAttempt(fresh);
        setFeedback('Предыдущий урок сохранён. Чтобы зачесть это задание, пройди новое повторение.');
      }
    });
  }
  function reviewAnswer(choice?: string) {
    if (!attempt?.currentStep) return;
    void action.run(async () => {
      const reply = await api.action(attempt, attempt.currentStep!.id, choice);
      setAttempt(reply.attempt); setPicked(''); setFeedback(choice ? reply.message : '');
    });
  }

  if (session) {
    const run = session.run;
    const libraryStory = library && run.kind === 'audio';
    function leave(destination?: () => void) {
      void action.run(async () => {
        if (flushBeforeExit.current && !await flushBeforeExit.current()) return;
        setSession(undefined); reload();
        destination?.();
      });
    }
    return <>
      {libraryStory ? <>
        <button type="button" className="plain library-story-back" onClick={() => leave()} disabled={action.busy}>
          <Icon name="back" />К письмам
        </button>
        <h1 className="library-story-title">Послушай историю</h1>
      </> : <><h1>{serviceNames[run.kind]}</h1><p>{run.title}</p></>}
      {run.kind === 'home' && <div className="panel stack"><p>{run.homePrompt}</p>
        <p>Попроси родителя отметить, когда поговорите об этом.</p></div>}
      {run.kind === 'audio' && <ServiceAudio key={run.id} run={run} api={api} onError={onError} library={libraryStory}
        artwork={familyView.appearance && asset(familyView.appearance, 'cat')} finishing={action.busy}
        flushBeforeExit={flushBeforeExit} onComplete={updated => action.run(() => finish(updated, null))}
        onUpdate={updated => setSession(current => current?.run.id === updated.id ? { ...current, run: updated } : current)} />}
      {run.kind === 'world' && <>
        <img className="illustration" src={familyView.lettersTheme ? platformArt(familyView.lettersTheme === 'library' ? 'book.webp' : 'garden.webp') : '/art/garden-off-reward.jpg'} alt="" />
        <p>Вспомни, какое открытие ты сделал на этом уроке.</p>
        <button className="primary bottom" disabled={action.busy} onClick={() => void action.run(() => finish(run, null))}>
          Завершить прогулку
        </button>
      </>}
      {run.kind === 'review' && attempt && (attempt.state === 'active' ?
        <ExerciseStep attempt={attempt} picked={picked} choose={setPicked} send={() => reviewAnswer(picked)}
          reveal={() => reviewAnswer()} busy={action.busy} feedback={feedback} error={action.error} /> :
        <button className="primary bottom" disabled={action.busy} onClick={finishReview}>Завершить повторение</button>)}
      {action.error && (run.kind !== 'review' || attempt?.state !== 'active') && <Notice message={action.error} />}
      {libraryStory ? <>
        {run.assigned && <p className="library-story-hint">Когда дослушаешь, семья увидит отметку.</p>}
        <ChildTabs current="tasks" shelf onMap={() => leave(familyView.map)}
          onMail={() => leave()} onCollection={() => leave(familyView.collection)} />
      </> : <button className="secondary" disabled={action.busy} onClick={() => leave()}>Вернуться к письмам</button>}
    </>;
  }

  return <>
    {result && <p className="positive" role="status">{serviceNames[result]} · результат сохранён.</p>}
    {(available.error || history.error) && <Notice message={available.error || history.error} retry={reload} />}
    {!available.result && !available.error && !entry.assignments.some(item => item.status === 'pending' || item.status === 'in_progress') &&
      <p role="status">Загружаем письма…</p>}
    {action.error && <Notice message={action.error} />}
    <ChildFamilyHub api={api} view={familyView} entry={entry} runs={pending} closedRuns={history.result ?? []}
      loaded={Boolean(available.result)} reload={reload} onError={onError} busy={action.busy}
      open={(lesson, run) => open(lesson, run.kind, run)} />
  </>;
}

function ServiceAudio({ run, api, onError, onUpdate, onComplete, flushBeforeExit, library, artwork, finishing }: {
  run: ServiceRun; api: Api; onError: Props['onError']; onUpdate: (run: ServiceRun) => void;
  onComplete: (run: ServiceRun) => Promise<void>;
  flushBeforeExit: RefObject<(() => Promise<boolean>) | null>;
  library?: boolean; artwork?: string; finishing: boolean;
}) {
  const track = run.audio;
  const clip = useRef<HTMLAudioElement>(null);
  const current = useRef(run);
  const action = useAction(onError);
  const [error, setError] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [position, setPosition] = useState(run.playback?.positionMs ?? 0);
  const last = useRef(0);
  const saving = useRef<Promise<ServiceRun> | null>(null);

  function save() {
    if (saving.current) return saving.current;
    const audio = clip.current;
    if (!audio || !track || !audio.readyState) return Promise.resolve(current.current);
    const positionMs = Math.min(track.durationMs, Math.round(audio.currentTime * 1000));
    const segments = unsavedPlayback(audio.played, current.current.playback?.ranges ?? [], track.durationMs, audio.duration);
    const send = async (played: { startMs: number; endMs: number } | null) => {
      current.current = await api.serviceAudio(current.current, {
        sha256: track.sha256, expectedVersion: current.current.version, positionMs, played,
      });
      onUpdate(current.current);
    };
    async function flush() {
      try {
        for (const [start, end] of segments)
          for (let offset = start; offset < end; offset += 15_000)
            await send({ startMs: offset, endMs: Math.min(end, offset + 15_000) });
        if (positionMs !== current.current.playback?.positionMs) await send(null);
        return current.current;
      } catch (problem) {
        if (problem instanceof ApiError && problem.code === 'version_conflict') {
          const updated = (await api.childServices()).find(item => item.id === run.id);
          if (updated) { current.current = updated; onUpdate(updated); }
        }
        throw problem;
      }
    }
    saving.current = flush().finally(() => { saving.current = null; });
    return saving.current;
  }
  useEffect(() => { if (run.version > current.current.version) current.current = run; }, [run]);
  useEffect(() => {
    flushBeforeExit.current = async () => {
      clip.current?.pause();
      try {
        if (saving.current) await saving.current;
        await save();
        return true;
      } catch (problem) {
        await action.run(async () => { throw problem; });
        return false;
      }
    };
    return () => { flushBeforeExit.current = null; };
  });
  if (!track) return <p>Запись пока недоступна.</p>;
  const player = <audio className="family-audio" controls={!library} src={track.url} ref={clip} preload="metadata"
      aria-label={track.alt}
      onPlay={() => setPlaying(true)}
      onLoadedMetadata={event => {
        const position = current.current.playback?.positionMs ?? 0;
        if (position < track.durationMs) event.currentTarget.currentTime = position / 1000;
        setError(false);
      }}
      onError={() => setError(true)}
      onTimeUpdate={event => {
        if (library) setPosition(Math.min(track.durationMs, Math.round(event.currentTarget.currentTime * 1000)));
        if (performance.now() - last.current > 8000) {
          last.current = performance.now(); void action.run(async () => { await save(); });
        }
      }}
      onPause={() => { setPlaying(false); void action.run(async () => { await save(); }); }}
      onEnded={() => {
        setPlaying(false);
        const inFlight = saving.current;
        void (async () => {
          if (inFlight) await inFlight.catch(() => undefined);
          await action.run(async () => { await save(); });
        })();
      }} />;
  const errors = <>
    {error && <Notice message="Не удалось загрузить запись." retry={() => clip.current?.load()} />}
    {action.error && <Notice message={action.error} retry={() => void action.run(async () => { await save(); })} />}
  </>;
  const complete = run.playback?.complete;
  const completeButton = <button className="primary" disabled={!complete || action.busy || finishing}
    onClick={() => void action.run(async () => { await onComplete(await save()); })}>Завершить прослушивание</button>;

  if (library) return <article className="library-story-task">
    {artwork && <img className="library-story-art" src={artwork} alt="" />}
    <div className="library-story-copy">
      {run.assigned && <small><Icon name="mail" />Задание от семьи</small>}
      <h2>{track.alt}</h2>
      <p>Послушай, что Алия увидела в саду после дождя.</p>
      {player}
      <progress value={position} max={track.durationMs} aria-label="Позиция в записи" />
      <div className="library-story-times"><time>{playbackTime(position)}</time><time>{playbackTime(track.durationMs)}</time></div>
      {errors}
      {complete ? <><p role="status">Запись прослушана</p>{completeButton}</> :
        <button type="button" className="primary" disabled={error || finishing} onClick={() => {
          const audio = clip.current;
          if (!audio) return;
          if (!audio.paused) audio.pause();
          else {
            if (audio.ended) audio.currentTime = 0;
            void audio.play().catch(() => setError(true));
          }
        }}><Icon name={playing ? 'pause' : 'play'} />{playing ? 'Пауза' : position > 0 && position < track.durationMs ?
          'Продолжить слушать' : 'Слушать историю'}</button>}
    </div>
  </article>;

  return <section className="panel stack">
    {player}{errors}
    <p>{complete ? 'Запись прослушана' : 'Дослушай историю, чтобы завершить занятие.'}</p>
    {completeButton}
  </section>;
}
