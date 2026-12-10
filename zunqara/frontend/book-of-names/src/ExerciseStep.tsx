import { Fragment } from 'react';
import type { Attempt, Media } from './api';
import { Icon, Audio, Notice } from './ui';
import { platformArt } from './platform-theme';

export function Bilingual({ text }: { text: string }) {
  return <>{text.split(/([\u0600-\u06ff]+(?: +[\u0600-\u06ff]+)*)/g).map((part, index) => index % 2 ?
    <bdi key={index} lang="ar" dir="rtl">{part}</bdi> : <Fragment key={index}>{part}</Fragment>)}</>;
}

export function LessonMedia({ media, label }: { media: Media; label?: string }) {
  if (!media.url.startsWith('/media/lessons/') || !media.mimeType.startsWith('audio/')) return null;
  return <div className="stack lesson-media">
    <Audio text={media.alt} src={media.url} label={label ?? 'Послушать'} rate={1} />
    {media.credit && <small className="platform-legal">{media.credit}</small>}
  </div>;
}

export function ExerciseStep({ attempt, letter, picked, choose, send, reveal, busy, error, feedback }: {
  attempt: Attempt; letter?: boolean; picked: string; choose: (value: string) => void; send: () => void;
  reveal: () => void; busy: boolean; error: string; feedback: string;
}) {
  const step = attempt.currentStep;
  if (!step) return null;
  return <>
    <div className="section-heading"><span>Шаг {attempt.stepIndex + 1} из {attempt.stepCount}</span>
      <progress className="letters-progress" value={attempt.stepIndex} max={attempt.stepCount} aria-label="Шаги урока" /></div>
    {letter && step.id === 'first-letter' && <div className="letter-card letter-feature">
      <span><bdi lang="ar" dir="rtl">باب</bdi><small>Дверь</small></span><img src={platformArt('door.webp')} alt="" />
    </div>}
    <h2><Bilingual text={step.prompt} /></h2>
    {step.media?.map(media => <LessonMedia key={media.url} media={media} label="Послушать слово" />)}
    <div className="choice-grid">
      {step.choices.map(item => <button key={item.id} type="button" className="panel letter-option"
        disabled={busy || step.selectedChoiceIds.includes(item.id)} aria-pressed={picked === item.id}
        onClick={() => choose(item.id)}><Bilingual text={item.label} />
        {step.selectedChoiceIds.includes(item.id) && <Icon name="check" />}
      </button>)}
    </div>
    {(feedback || attempt.shownHint) && <div className="panel" role="status">{feedback || attempt.shownHint}</div>}
    {error && <Notice message={error} />}
    <button className={letter ? 'primary' : 'primary bottom'} disabled={busy || !picked} onClick={send}>Проверить</button>
    {step.hintAvailable && <button className="secondary" disabled={busy} onClick={reveal}>Подсказка</button>}
  </>;
}
