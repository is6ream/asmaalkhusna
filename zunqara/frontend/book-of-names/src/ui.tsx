import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

const paths = {
  search: 'M15.5 10a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0Zm-1.6 3.9L20 20',
  plus: 'M12 5v14M5 12h14',
  close: 'm6 6 12 12M18 6 6 18',
  scan: 'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M4 12h16',
  mail: 'M3 5h18v14H3z M3 6l9 7 9-7',
  flag: 'M5 21V4m1 1c4-5 8 4 14 0v9c-6 4-10-5-14 0',
  play: 'm7 4 12 8-12 8Z',
  pause: 'M9 5v14m6-14v14',
  book: 'M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1Zm0 0v15',
  map: 'm3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2Zm6-2v15m6-12v15',
  back: 'm14 5-7 7 7 7',
  next: 'm9 5 7 7-7 7',
  sound: 'M3 9h4l5-5v16l-5-5H3zm12-1q4 4 0 8m3-11q6 7 0 14',
  lock: 'M6 10h12v10H6zm2 0V7a4 4 0 0 1 8 0v3',
  check: 'm5 12 4 5L19 7',
  settings: 'M4 7h5m5 0h6M4 17h9m5 0h2M9 4v6m4 4v6',
  flower: 'M12 21v-8m0 5C8 18 5 15 5 12c4 0 7 2 7 6Zm0-3c0-4 3-7 7-7 0 4-3 7-7 7Zm0-3c-3-1-6-4-4-7 1-1 3 0 4 2 1-2 3-3 4-2 2 3-1 6-4 7Z',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',
  drop: 'M12 2.3c-3.1 5-7 8.3-7 12.2a7 7 0 0 0 14 0c0-3.9-3.9-7.2-7-12.2ZM8 14.5c0 1.5 1 2.8 2.5 3.3',
  toy: 'm12 4 2.2 4.5-2.2 3.8-2.2-3.8zM9.8 8.5c-3.7.7-6.3 2.4-6.3 4.6 0 2.5 3.8 4.9 8.5 4.9s8.5-2.4 8.5-4.9c0-2.2-2.6-3.9-6.3-4.6M12 18v2.5M4.6 14.8c4.2-1.6 10.6-1.6 14.8 0',
  image: 'M3 4h18v16H3z M9 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0ZM3 17l5-4 4 3 4-5 5 5',
  home: 'm3 11 9-8 9 8m-2-2v12h-5v-6h-4v6H5V9',
  calendar: 'M4 5h16v16H4zm0 5h16M8 3v4m8-4v4M8 14h2m4 0h2m-8 3h2m4 0h2',
  bookmark: 'M6 3h12v18l-6-4-6 4z',
  person: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM5 21v-2a7 7 0 0 1 14 0v2',
  star: 'm12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z',
  headphones: 'M3 15v-3a9 9 0 0 1 18 0v3M3 12h4v8H5a2 2 0 0 1-2-2zm14 0h4v6a2 2 0 0 1-2 2h-2z',
  sprout: 'M12 22v-9M4 4c5 0 8 3 8 8-5 0-8-3-8-8Zm16 1c-5 0-8 3-8 8 5 0 8-3 8-8Z',
} as const;

export function Icon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

export function Header({ title, back, end }: { title: string; back?: () => void; end?: ReactNode }) {
  return <header className="top">
    {back ? <button className="icon-button" aria-label="Назад" onClick={back}><Icon name="back" /></button> :
      <span className="brand-icon"><Icon name="book" /></span>}
    <strong>{title}</strong>
    <div className="top-end">{end}</div>
  </header>;
}

export function Notice({ message, retry }: { message: string; retry?: () => void }) {
  return <div role="alert" className="notice">
    {message}
    {retry && <button className="secondary" onClick={retry}>Повторить запрос</button>}
  </div>;
}

export function useAction(onError?: (error: unknown) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const active = useRef(false);
  const run = async (execute: () => Promise<void>) => {
    if (active.current) return;
    active.current = true;
    setBusy(true);
    setError('');
    try { await execute(); }
    catch (failure) {
      onError?.(failure);
      setError(failure instanceof Error ? failure.message : 'Не удалось выполнить действие.');
    } finally {
      active.current = false;
      setBusy(false);
    }
  };
  return { busy, error, run, clear: () => setError('') };
}

export function useResource<T>(load: (signal: AbortSignal) => Promise<T>, onError: (error: unknown) => void, keepResult = false) {
  const [result, setResult] = useState<T>();
  const [error, setError] = useState('');
  const [run, setRun] = useState(0);
  useEffect(() => {
    const request = new AbortController();
    if (!keepResult) setResult(undefined);
    setError('');
    load(request.signal).then(result => {
      if (!request.signal.aborted) setResult(result);
    }).catch(error => {
      if (request.signal.aborted) return;
      onError(error);
      setError(error instanceof Error ? error.message : 'Не удалось загрузить данные.');
    });
    return () => request.abort();
  }, [load, onError, run, keepResult]);
  const refresh = useCallback(() => setRun(value => value + 1), []);
  return { result, error, refresh };
}

export function Audio({ text, src, lang = 'ru-RU', label = 'Послушать', rate = 0.9 }: {
  text: string; src?: string; lang?: string; label?: string; rate?: number;
}) {
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState(false);
  const clip = useRef<HTMLAudioElement>(null);

  useEffect(() => () => { window.speechSynthesis?.cancel(); }, []);
  function toggle() {
    setError(false);
    if (clip.current && src && !error) {
      if (!clip.current.paused) clip.current.pause();
      else {
        clip.current.playbackRate = rate;
        void clip.current.play().catch(() => { setError(true); setPlaying(false); });
      }
      return;
    }
    if (!window.speechSynthesis) { setError(true); return; }
    if (playing) {
      window.speechSynthesis.cancel();
      setPlaying(false);
      return;
    }
    const voice = lang.startsWith('ar')
      ? window.speechSynthesis.getVoices().find(voice => voice.lang.toLowerCase().startsWith('ar'))
      : undefined;
    if (lang.startsWith('ar') && !voice) { setError(true); return; }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    if (voice) utterance.voice = voice;
    utterance.rate = rate;
    utterance.onend = () => setPlaying(false);
    utterance.onerror = () => { setPlaying(false); setError(true); };
    setPlaying(true);
    window.speechSynthesis.speak(utterance);
  }
  return <div className="sound">
    {src && <audio crossOrigin="anonymous" ref={clip} preload="none" src={src}
      onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />}
    <button className="secondary" onClick={toggle}><Icon name="sound" />{playing ? 'Остановить звук' : label}</button>
    {error && <span role="status">Звук недоступен. Текст можно прочитать на экране.</span>}
  </div>;
}
