import { libraryArt } from './LibraryShell';
import { useEffect, useRef, useState } from 'react';
import type { AdultLesson, LessonAudio } from './adult-types';
import { Icon, Notice } from './ui';
import './library-audio.css';

const kinds = [
  { id: 'meaning', label: 'Значение', caption: 'Значение для ребёнка', icon: 'sound' },
  { id: 'lesson', label: 'Уроки', caption: 'Полный аудиоурок', icon: 'headphones' },
  { id: 'story', label: 'Истории', caption: 'Детская аудиоистория', icon: 'book' },
] as const;
type Kind = typeof kinds[number];
type Recording = Kind & { title: string; track: LessonAudio };
type Filter = Kind['id'] | 'all';

export function playbackTime(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

export function LibraryAudioShelf({ lesson, online, audioAvailable, openFull }: {
  lesson?: AdultLesson; online: boolean; audioAvailable: boolean; openFull: () => void;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [selected, setSelected] = useState<Recording>();
  const recordings: Recording[] = [];
  if (lesson) {
    for (const kind of kinds) {
      const track = kind.id === 'lesson' ? audioAvailable && lesson.audio :
        online && (kind.id === 'meaning' ? lesson.childMeaningAudio : lesson.childStoryAudio);
      if (!track) continue;
      const title = kind.id === 'lesson' ? lesson.title :
        kind.id === 'meaning' ? 'Что значит ' + lesson.title : track.alt;
      recordings.push({ ...kind, title, track });
    }
  }
  const visible = recordings.filter(recording => filter === 'all' || recording.id === filter);
  const position = lesson?.audioProgress?.positionMs ?? 0;
  const canResume = !!lesson?.audio && !lesson.audioProgress?.complete && position > 0 && position < lesson.audio.durationMs;

  return <>
    <h1>Аудиотека</h1>
    {audioAvailable && lesson?.audio && <article className="library-audio-hero">
      <img src={libraryArt('audio-cover.jpg')} alt="" />
      <div>
        <small>Полный аудиоурок</small>
        <h2>{lesson.title}</h2>
        <button type="button" className="library-audio-continue" onClick={openFull}>
          <Icon name="play" />{canResume ? 'Продолжить' : 'Слушать урок'}
        </button>
        {canResume && <p>С {playbackTime(position)}</p>}
      </div>
    </article>}
    <section className="library-audio-list" aria-labelledby="library-recordings">
      <h2 id="library-recordings">Все записи</h2>
      <div className="library-audio-filters" role="group" aria-label="Вид записи">
        {[{ id: 'all', label: 'Все' } as const, ...kinds].map(kind =>
          <button type="button" key={kind.id} aria-pressed={kind.id === filter}
            onClick={() => setFilter(kind.id)}>{kind.label}</button>)}
      </div>
      {visible.length ? visible.map(recording => <button key={recording.track.id} type="button" className="library-audio-row"
        onClick={() => recording.id === 'lesson' ? openFull() : setSelected(recording)}>
        <span className="library-audio-icon" data-kind={recording.id}><Icon name={recording.icon} /></span>
        <span><strong>{recording.title}</strong><small>{recording.caption}</small></span>
        <time>{playbackTime(recording.track.durationMs)}</time><Icon name="next" />
      </button>) : <div className="azure-sheet" role="status">
        <p>{online ? 'В этой категории пока нет записей.' : 'Подключитесь к интернету, чтобы открыть эти записи.'}</p>
        {online && filter !== 'all' && <button className="azure-inline" onClick={() => setFilter('all')}>Показать все записи</button>}
      </div>}
    </section>
    {selected && <RecordingPreview key={selected.track.id} recording={selected} close={() => setSelected(undefined)} />}
  </>;
}

function RecordingPreview({ recording, close }: { recording: Recording; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const sheet = dialog.current;
    sheet?.showModal();
    return () => { sheet?.close(); };
  }, []);
  return <dialog ref={dialog} className="library-recording-preview" aria-labelledby="recording-title" onClose={close}>
    <div><h2 id="recording-title">{recording.title}</h2>
      <button type="button" aria-label="Закрыть запись" className="icon-button" onClick={() => dialog.current?.close()}><Icon name="close" /></button>
    </div>
    <p>{recording.caption}</p>
    <audio controls ref={audio} src={recording.track.url} preload="metadata" aria-label={recording.title}
      onLoadedData={() => setFailed(false)} onError={() => setFailed(true)} />
    {failed && <Notice message="Не удалось загрузить запись." retry={() => audio.current?.load()} />}
  </dialog>;
}
