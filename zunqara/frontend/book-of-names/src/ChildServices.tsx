import { useEffect, useRef, useState, type RefObject } from 'react';
import { ApiError, type Api, type Attempt, type Entry, type Lesson } from './api';
import { ExerciseStep } from './ExerciseStep';
import { unsavedPlayback } from './AdultAudio';
import { serviceNames, type ServiceKind, type ServiceRun } from './family-types';
import { Notice, Icon, useAction, useResource } from './ui';
import { ChildFamilyHub, type FamilyView } from './ChildFamilyHub';
import { platformArt } from './platform-theme';

type Props = { api: Api; entry: Entry; onError: (error: unknown) => void; onBack: () => void; familyView?: FamilyView };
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

export function ChildServices({ api, entry, onError, onBack, familyView }: Props) {
  const available = useResource(api.childServices, onError);
  const action = useAction(onError);
  const [session, setSession] = useState<OpenSession>();
  const [attempt, setAttempt] = useState<Attempt>();
  const [picked, setPicked] = useState('');
  const [feedback, setFeedback] = useState('');
  const [result, setResult] = useState<ServiceKind>();
  const [choice, setChoice] = useState('');
  const flushBeforeExit = useRef<(() => Promise<boolean>) | null>(null);
  const units = entry.progress?.units ?? [];
  const completed = units.filter(unit => unit.status === 'completed');
  const chosen = units.find(unit => unit.lesson.activityId === choice) ?? completed[0] ?? units[0];
  const pending = available.result ?? [];
  const kinds: ServiceKind[] = ['review', 'audio', 'world'];

  function open(lesson: Lesson, kind: ServiceKind, proposed?: ServiceRun) {
    void action.run(async () => {
      if (kind === 'home' && proposed) { setSession({ run: proposed, lesson }); return; }
      const run = await api.startService(lesson, kind, proposed?.assigned ? proposed.id : null);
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
    setResult(run.kind); setSession(undefined); setAttempt(undefined); available.refresh();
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
    return <>
      <h1>{serviceNames[run.kind]}</h1><p>{run.title}</p>
      {run.kind === 'home' && <div className="panel stack"><p>{run.homePrompt}</p>
        <p>Попроси родителя отметить, когда поговорите об этом.</p></div>}
      {run.kind === 'audio' && <ServiceAudio key={run.id} run={run} api={api} onError={onError}
        flushBeforeExit={flushBeforeExit} onComplete={updated => action.run(() => finish(updated, null))}
        onUpdate={updated => setSession(current => current?.run.id === updated.id ? { ...current, run: updated } : current)} />}
      {run.kind === 'world' && <>
        <img className="illustration" src={__PLATFORM__ ? platformArt('garden.webp') : '/art/garden-off-reward.jpg'} alt="" />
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
      <button className="secondary" disabled={action.busy} onClick={() => void action.run(async () => {
        if (flushBeforeExit.current && !await flushBeforeExit.current()) return;
        setSession(undefined); available.refresh();
      })}>{familyView ? 'Вернуться к письмам' : 'К занятиям'}</button>
    </>;
  }

  if (familyView) return <>
    {result && <p className="positive" role="status">{serviceNames[result]} · результат сохранён.</p>}
    {available.error && <Notice message={available.error} retry={available.refresh} />}
    {!available.result && !available.error && <p role="status">Загружаем письма…</p>}
    {action.error && <Notice message={action.error} />}
    <ChildFamilyHub api={api} view={familyView} entry={entry} runs={pending} loaded={Boolean(available.result)}
      reload={available.refresh} onError={onError} busy={action.busy}
      open={(lesson, run) => open(lesson, run.kind, run)} />
  </>;

  const own = <>
    {pending.filter(run => !run.assigned).map(run => {
      const unit = units.find(item => item.lesson.activityId === run.activityId);
      return unit && <button className="secondary" key={run.id} disabled={action.busy}
        onClick={() => open({ ...unit.lesson, revisionId: run.revisionId }, run.kind, run)}>Продолжить · {serviceNames[run.kind]} · {run.title}</button>;
    })}
    {chosen && available.result && <div className="panel stack">
      <h2>Заниматься самому</h2>
      <label className="field">Урок для занятия<select value={chosen.lesson.activityId} onChange={event => setChoice(event.currentTarget.value)}>
        {units.map(unit => <option value={unit.lesson.activityId} key={unit.lesson.activityId}>{unit.lesson.title}</option>)}
      </select></label>
      {kinds.filter(kind => kind === 'audio' ? chosen.lesson.code === 'ar-rahman' : chosen.status === 'completed')
        .filter(kind => !pending.some(run => run.activityId === chosen.lesson.activityId && run.kind === kind)).map(kind =>
          <button key={kind} className="secondary" disabled={action.busy} onClick={() => open(chosen.lesson, kind)}>{serviceNames[kind]}</button>)}
      {chosen.status !== 'completed' && <p>После урока откроются повторение и прогулка.</p>}
    </div>}
  </>;
  return <>
    <h1>Занятия и задания семьи</h1>
    {result && <p className="positive" role="status">{serviceNames[result]} · результат сохранён.</p>}
    {available.error && <Notice message={available.error} retry={available.refresh} />}
    {!available.result && !available.error && <p role="status">Загружаем занятия…</p>}
    {pending.filter(run => run.assigned).map(run => {
      const unit = units.find(item => item.lesson.activityId === run.activityId);
      return unit && <button className="panel letter-item" key={run.id} disabled={action.busy}
        onClick={() => open({ ...unit.lesson, revisionId: run.revisionId }, run.kind, run)}>
        <span><strong>{serviceNames[run.kind]} · {run.title}</strong><small>{run.assigned ? 'Задание от родителя' : 'Продолжить'}</small></span>
        <Icon name="next" /></button>;
    })}
    {own}
    {action.error && <Notice message={action.error} />}
    <button className="secondary bottom" onClick={onBack}>На карту курса</button>
  </>;
}

function ServiceAudio({ run, api, onError, onUpdate, onComplete, flushBeforeExit }: {
  run: ServiceRun; api: Api; onError: Props['onError']; onUpdate: (run: ServiceRun) => void;
  onComplete: (run: ServiceRun) => Promise<void>;
  flushBeforeExit: RefObject<(() => Promise<boolean>) | null>;
}) {
  const track = run.audio;
  const clip = useRef<HTMLAudioElement>(null);
  const current = useRef(run);
  const action = useAction(onError);
  const [error, setError] = useState(false);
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
  return <section className="panel stack">
    <audio className="family-audio" controls src={track.url} ref={clip} preload="metadata"
      onLoadedMetadata={event => {
        const position = current.current.playback?.positionMs ?? 0;
        if (position < track.durationMs) event.currentTarget.currentTime = position / 1000;
        setError(false);
      }}
      onError={() => setError(true)}
      onTimeUpdate={() => {
        if (performance.now() - last.current > 8000) {
          last.current = performance.now(); void action.run(async () => { await save(); });
        }
      }}
      onPause={() => void action.run(async () => { await save(); })}
      onEnded={() => void action.run(async () => { await save(); })} />
    {error && <Notice message="Не удалось загрузить запись." retry={() => clip.current?.load()} />}
    {action.error && <Notice message={action.error} retry={() => void action.run(async () => { await save(); })} />}
    <p>{run.playback?.complete ? 'Запись прослушана' : 'Дослушай историю, чтобы завершить занятие.'}</p>
    <button className="primary" disabled={!run.playback?.complete || action.busy} onClick={() => void action.run(async () => {
      await onComplete(await save());
    })}>Завершить прослушивание</button>
  </section>;
}
