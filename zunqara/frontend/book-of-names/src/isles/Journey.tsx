import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Icon } from '../ui';
import { art, Hearts, Sheet, Top, useWorld, type Energy } from './core';
import './voyage.css';
import { localAction, localLesson, resumeLesson, pendingTrip, provision, seal, upload } from './travelStore';
import { ApiError } from '../api';
import { Recap, Practice, Source } from './Recap';
import { Coin } from './Land';

type Lang = 'translation' | 'arabic' | 'transcription';
export type Book = {
  tracks: { lesson: string[]; practice: string[] };
  scenes: { id: string; prompt: string; quiz: boolean; options: Voyage['options'] }[];
  name: { title: string; arabic: string; meaning: string; explanation: string };
  dua: Record<Lang, string> & { source: string; audio: Record<Lang, string> };
  recordings: Record<string, { url: string }>;
};
export type Voyage = {
  id: string;
  kind: string;
  version: number;
  scene: string;
  peopleVisible: boolean;
  question: number | null;
  prompt: string;
  hint: string | null;
  checkpoint: number;
  status: string;
  options: { id: string; text: string }[];
};
export type Prize = { coins: number; firstCredit: boolean };
type Result = { voyage: Voyage; energy: Energy; outcome: string };
const backgrounds: Record<string, string | number> = {
  intro: 6,
  boat: 7,
  rain: 9,
  shells: 8,
  path: 9,
  apple: 10,
  bridge: 14,
  arches: 15,
  care: 18,
  recall: 19,
  gratitude: 20,
  dua: 21,
  sound: 'a4.webp',
  meaning: 'a5.webp',
  mercy: 'a6.webp',
};
const headings: Record<string, string> = {
  boat: 'Кому светит фонарик?',
  path: 'Куда поплывём?',
  apple: 'Яблоко на борту!',
  care: 'Адам замёрз',
  gratitude: 'Огонёк вернулся домой',
  bridge: 'Тише, котята спят',
  recall: 'Мамины объятия',
};
type Speak = (text: string, clip?: string, slow?: boolean) => void;

export function Journey() {
  const { api, page, map, home, receipt, run, go, prefs, refresh, session, busy } = useWorld();
  const [book, setBook] = useState<Book>(),
    [v, update] = useState<Voyage>(),
    [energy, setEnergy] = useState(map.energy),
    [reward, setReward] = useState<Prize>();
  const [error, setError] = useState(''),
    [load, retry] = useState(0),
    [silent, mute] = useState(false);
  const [queued, queue] = useState(false),
    [quiz, prepare] = useState(false),
    [again, repeat] = useState(false);
  const [recap, remember] = useState('');
  const [practiceIntro, explain] = useState(page.place === 'practice');
  const [recharged, rest] = useState(false);
  const [lostHeart, lose] = useState(false);
  const player = useRef<HTMLAudioElement | null>(null),
    soundOn = useRef(prefs.sound);
  soundOn.current = prefs.sound;
  function stop() {
    player.current?.pause();
    player.current = null;
    window.speechSynthesis?.cancel();
  }
  function speak(text: string, clip?: string, slow = false) {
    stop();
    if (!soundOn.current) return;
    mute(false);
    const synth = () => {
      if (!text || !window.speechSynthesis) {
        mute(true);
        return;
      }
      const speech = new SpeechSynthesisUtterance(text);
      speech.lang = clip === 'rain-ar' ? 'ar-SA' : 'ru-RU';
      speech.rate = 0.9;
      speech.onerror = e => {
        if (!['interrupted', 'canceled'].includes(e.error)) mute(true);
      };
      window.speechSynthesis.speak(speech);
    };
    const url = clip && book?.recordings[clip]?.url;
    if (!url) {
      synth();
      return;
    }
    const audio = new Audio(url);
    player.current = audio;
    if (slow) audio.playbackRate = 0.76;
    audio.play().catch(() => {
      if (player.current === audio) synth();
    });
  }
  useEffect(() => {
    let alive = true;
    setError('');
    const end = page.place === 'review' ? '/me/letters/' + page.id + '/review' : '/me/voyages';
    const body = page.place === 'review' ? {} : { ordinal: 1, kind: page.place };
    async function begin() {
      const existing = page.place === 'lesson' ? await resumeLesson(session) : undefined;
      if (existing) return existing;
      if (page.place !== 'practice' && pendingTrip(session)) {
        await upload(api, session);
        if (pendingTrip(session)) throw new Error('pending');
      }
      // Resuming a voyage locks the profile. Read the resulting state after
      // that transaction commits so slow resumes cannot block both reads.
      const voyage = await api.game.write<Voyage>(end, body);
      const online = await Promise.all([
        api.game.get<Book>('/me/names/ar-rahman/package'),
        voyage,
        api.game.get<Energy>('/me/energy'),
      ]);
      if (!alive || !prefs.downloads || page.place !== 'lesson') return online;
      const offline = await provision(api, session, online[1], online[0]);
      if (!alive && offline) await upload(api, session);
      return offline || online;
    }
    begin().then(
      ([data, voyage, e]) => {
        if (alive) {
          setBook(data);
          update(voyage);
          setEnergy({ ...e, observedAt: Date.now() });
        }
      },
      e => {
        if (alive)
          setError(e instanceof ApiError ? e.message : 'Для запуска этого занятия нужно подключение.');
      }
    );
    return () => {
      alive = false;
      stop();
    };
  }, [api, page, load, session]);
  useEffect(() => {
    if (!v || v.kind !== 'lesson' || !v.question || energy.hearts >= 5 || !energy.nextRefillAt) return;
    const c = new AbortController();
    let timer: number;
    const check = async () => {
      try {
        const next = localLesson(session)?.[2] ?? (await api.game.get<Energy>('/me/energy', c.signal));
        if (c.signal.aborted) return;
        if (next.hearts && !energy.hearts) rest(true);
        setEnergy({ ...next, observedAt: Date.now() });
      } catch {
        if (!c.signal.aborted) timer = window.setTimeout(check, 15000);
      }
    };
    const delay = Date.parse(energy.nextRefillAt) - Date.parse(energy.serverTime);
    timer = window.setTimeout(
      check,
      Math.max(1000, delay - (Date.now() - (energy.observedAt ?? Date.now())) + 200)
    );
    return () => {
      c.abort();
      clearTimeout(timer);
    };
  }, [energy, session, v, api]);
  useEffect(() => {
    if (!queued) return;
    const sync = async () => {
      try {
        const r = await upload(api, session, true);
        if (r?.receipt) {
          queue(false);
          setReward(r.receipt);
          receipt(r.receipt.coins);
          await refresh();
        }
      } catch (e) {
        if (e instanceof ApiError && e.status !== 0) setError(e.message);
      }
    };
    void sync();
    const t = setInterval(sync, 20000);
    window.addEventListener('online', sync);
    return () => {
      clearInterval(t);
      window.removeEventListener('online', sync);
    };
  }, [queued, api, session, refresh]);
  useEffect(() => {
    if (
      !v ||
      !book ||
      !prefs.sound ||
      !v.scene ||
      quiz ||
      again ||
      practiceIntro ||
      recharged ||
      (!energy.hearts && v.kind === 'lesson' && v.question)
    )
      return;
    if (recap) {
      speak(
        recap === 'apple' ? book.name.title : book.name.explanation,
        recap === 'apple' ? 'rahman-name' : 'rahman-definition'
      );
      return stop;
    }
    if (v.scene === 'intro') speak(book.name.explanation, 'rahman-definition');
    else if (v.scene !== 'dua') speak(v.hint || v.prompt);
    return stop;
  }, [v?.version, prefs.sound, book, recap, quiz, again, practiceIntro, recharged]);
  useEffect(() => {
    if (!lostHeart) return;
    const timeout = setTimeout(() => lose(false), 2600);
    return () => clearTimeout(timeout);
  }, [lostHeart]);
  if (!v || !book || error)
    return (
      <div className="is-stage">
        <Top title="Остров 1" />
        {error ? (
          <>
            <p>{error}</p>
            <button onClick={() => retry(x => x + 1)}>Попробовать снова</button>
          </>
        ) : (
          <p>Открываем урок…</p>
        )}
      </div>
    );
  const finish = () =>
    run(async () => {
      if (v.kind === 'lesson' && (await seal(session))) {
        queue(true);
        return;
      }
      const prize = await api.game.write<Prize>('/me/voyages/' + v.id + '/complete', {
        expectedVersion: v.version,
      });
      setReward(prize);
      if (v.kind === 'lesson') receipt(prize.coins);
      await refresh();
    });
  if (practiceIntro && v.status !== 'ready')
    return (
      <Practice
        name={book.name}
        play={() => speak(book.name.title, 'rahman-name')}
        close={() => explain(false)}
      />
    );
  if (recharged)
    return (
      <div className="is-stage is-recharged" style={{ backgroundImage: 'url(' + art(15) + ')' }}>
        <Top title="" />
        <span className="bubble is-meter" aria-label={'Сердечек ' + energy.hearts + ' из 5'}>
          {[0, 1, 2, 3, 4].map(i => (
            <img key={i} width="27" alt="" src={art(i < energy.hearts ? 'ruby.webp' : 'lost.webp')} />
          ))}
        </span>
        <b className="is-count">Вопрос {v.question} из 3</b>
        <h2>Продолжим?</h2>
        <div className="is-foot">
          <h2>
            <img width={32} src={art('ruby.webp')} alt="" />
            Сердечко вернулось!
          </h2>
          <p>Мы сохранили твои ответы.</p>
          <button className="gold" onClick={() => rest(false)}>
            Ответить на вопрос
          </button>
          <button onClick={home}>На карту</button>
        </div>
      </div>
    );
  if (recap) return <Recap kind={recap} name={book.name} close={() => remember('')} />;
  if (quiz)
    return (
      <div className="is-stage" style={{ backgroundImage: 'url(' + art('a3.webp') + ')' }}>
        <Top title="Ар-Рахман" />
        <div className="is-foot">
          <b className="is-count">Три вопроса</b>
          <h2>Что запомнилось?</h2>
          <p>Послушай вопросы и выбери ответы. За каждую ошибку уходит одно сердечко.</p>
          <button className="gold" onClick={() => prepare(false)}>
            Ответить на вопросы
          </button>
          <button onClick={() => speak(book.name.explanation, 'rahman-definition')}>
            <Icon name="book" />
            Повторить значение
          </button>
        </div>
      </div>
    );
  if (again && v.scene === 'mercy' && energy.hearts > 0)
    return (
      <div
        className="is-stage"
        style={{ backgroundImage: 'url(' + art(v.peopleVisible ? 'a7.webp' : 9) + ')' }}
      >
        <Top title="Вопрос 3 из 3" />
        {lostHeart && <small className="is-loss">−1 ♥</small>}
        <h2>{v.peopleVisible ? 'Вспомни котят' : 'Вспомни яблоню'}</h2>
        <div className="is-foot">
          <h2>{v.peopleVisible ? 'Кошка согрела котят' : 'Дождик полил яблоню'}</h2>
          <p>Как думаешь, Аллах милостив только к людям?</p>
          <button className="gold" onClick={() => repeat(false)}>
            Попробовать ещё раз
          </button>
          <button onClick={() => speak(v.hint || '')}>Послушать подсказку</button>
        </div>
      </div>
    );
  if (v.status === 'ready' && !reward && !queued && v.kind === 'lesson')
    return (
      <div className="is-stage" style={{ backgroundImage: 'url(' + art('a6.webp') + ')' }}>
        <Top title="Проверка пройдена" back={home} />
        <h2>Верно, ко всем!</h2>
        <div className="is-foot">
          <h2>Ар-Рахман — Милостивый</h2>
          <p>{book.name.explanation}</p>
          <button className="gold" disabled={busy} onClick={finish}>
            {map.completed ? 'Завершить повторение' : 'Получить награду'}
          </button>
          <button onClick={() => speak(book.name.explanation, 'rahman-definition')}>
            <Icon name="sound" />
            Послушать ещё раз
          </button>
        </div>
      </div>
    );
  if (reward && v.kind === 'review')
    return (
      <div className="is-stage" style={{ backgroundImage: 'url(' + art('letter-win.webp') + ')' }}>
        <Top title="Письма" back={home} />
        <h2>Задание выполнено!</h2>
        <div className="is-foot">
          <h1 style={{ color: 'var(--gold)' }}>+{reward.coins} монет</h1>
          <p>Ты повторил имя Ар-Рахман и его значение. Родители увидят результат.</p>
          <button className="gold" onClick={() => go('island', 'daily')}>
            На мой остров
          </button>
          <button onClick={home}>На карту</button>
        </div>
      </div>
    );
  if (reward || v.status === 'ready')
    return (
      <div
        className="is-stage is-collection"
        style={{ backgroundImage: 'url(' + art(reward?.firstCredit ? 28 : 20) + ')' }}
      >
        <Top title={v.kind === 'review' ? 'Письма' : 'Остров 1'} back={home} />
        {reward?.firstCredit && <img className="is-sprout" alt="" src={art('sprout.webp')} />}
        <div className="is-foot">
          {reward ? (
            <>
              <h2>
                {v.kind === 'review'
                  ? 'Задание выполнено!'
                  : reward.firstCredit
                    ? 'Первый росток'
                    : 'Ты вспомнил имя!'}
              </h2>
              <p>Ар-Рахман · Милостивый</p>
              {reward.coins > 0 && (
                <h2 className="is-coins">
                  <Coin size={46} />+{reward.coins} монет
                </h2>
              )}
              {reward.firstCredit && (
                <button className="gold" onClick={() => go('collection')}>
                  Открыть коллекцию
                </button>
              )}
              <button className={reward.firstCredit ? 'is-link' : 'gold'} onClick={home}>
                На карту
              </button>
            </>
          ) : queued ? (
            <>
              <h2>Урок сохранён на устройстве</h2>
              <p>Как только появится связь, отправим ответы и проверим награду.</p>
              <button className="gold" onClick={home}>
                На карту
              </button>
            </>
          ) : (
            <>
              <h2>Все ответы сохранены</h2>
              <button className="gold" onClick={finish}>
                Завершить занятие
              </button>
            </>
          )}
        </div>
      </div>
    );
  const graded = v.question && v.kind === 'lesson';
  if (graded && !energy.hearts)
    return (
      <div className="is-stage" style={{ backgroundImage: 'url(' + art('a3.webp') + ')' }}>
        <Top title="Сердечки" />
        <div className="is-foot is-paused">
          <Hearts energy={energy} />
          <h2>Ответы сохранены</h2>
          <p>Продолжим с вопроса {v.question}.</p>
          <button className="gold" onClick={() => go('practice')}>
            Потренироваться
          </button>
          <button onClick={home}>На карту</button>
        </div>
      </div>
    );
  function send(choice?: string, hint = false) {
    if (!v) return;
    const body = {
      kind: hint ? 'hint' : choice ? 'confirm' : 'advance',
      scene: v.scene,
      choice,
      actionId: crypto.randomUUID(),
      expectedVersion: v.version,
    };
    run(async () => {
      try {
        const saved = v.kind === 'lesson' ? await localAction(session, body) : undefined;
        const r = saved ?? (await api.game.write<Result>('/me/voyages/' + v.id + '/actions', body));
        if (r.energy.hearts < energy.hearts) lose(true);
        if ((v.scene === 'apple' || v.scene === 'arches') && v.scene !== r.voyage.scene) remember(v.scene);
        if (v.scene === 'dua') prepare(true);
        if (v.scene === 'mercy' && r.voyage.hint) repeat(true);
        update(r.voyage);
        setEnergy({ ...r.energy, observedAt: Date.now() });
        if (!r.energy.hearts && energy.hearts) await refresh();
      } catch (e) {
        if (v.kind === 'lesson' && pendingTrip(session)) throw e;
        const current = await api.game.get<Voyage>('/me/voyages/' + v.id);
        update(current);
        setEnergy(await api.game.get<Energy>('/me/energy'));
        if (current.version === v.version) throw e;
      }
    });
  }
  return <Scene key={v.scene} {...{ v, book, send, energy, speak, silent, lostHeart }} />;
}

function Scene({
  v,
  book,
  send,
  energy,
  speak,
  silent,
  lostHeart,
}: {
  lostHeart: boolean;
  v: Voyage;
  book: Book;
  send: (id?: string, hint?: boolean) => void;
  energy: Energy;
  speak: Speak;
  silent: boolean;
}) {
  const { api, prefs, save, back, run, busy, session } = useWorld();
  const [selected, select] = useState(''),
    [info, tell] = useState(''),
    [lang, language] = useState<Lang>('translation');
  const [heard, listen] = useState<Record<string, string>>({});
  const [points, trace] = useState<string[]>([]);
  const { scene: s, options, question: q, prompt } = v;
  const living = v.peopleVisible && prefs.peopleVisible;
  const src =
    (s === 'mercy' ? 15 : s === 'meaning' && v.kind === 'review' ? 10 : null) ||
    (!living && ({ bridge: 10, care: 20, recall: 20 } as Record<string, number>)[s]) ||
    backgrounds[s];
  const title =
    (!living &&
      (
        { bridge: 'Дождик и яблоня', care: 'Перед сном', recall: 'Время отдохнуть' } as Record<string, string>
      )[s]) ||
    headings[s] ||
    prompt;
  const shells = s === 'shells' || s === 'sound',
    scored = v.kind === 'lesson',
    actions = s === 'mercy' || s === 'arches' || s === 'path' || s === 'care' || s === 'boat';
  const choice = options.find(o => o.id === selected);
  const abc = book.dua;
  const canHint = ['sound', 'meaning', 'mercy', 'apple', 'arches', 'care', 'shells'].includes(s);
  const confirm = () => send(selected);
  function pick(id: string) {
    if (busy) return;
    select(id);
    if (shells)
      run(async () => {
        const l = v.kind === 'lesson' ? pendingTrip(session) : null;
        const { cue } = l
          ? { cue: id === (s === 'sound' ? l.finalShell : l.shell) ? 'rahman-name' : 'rain-ar' }
          : await api.game.get<{ cue: string }>('/me/voyages/' + v.id + '/shells/' + id);
        listen(old => ({ ...old, [id]: cue }));
        speak(cue === 'rahman-name' ? 'Ар-Рахман' : 'المطر', cue);
      });
    else if (s !== 'boat' && s !== 'path') speak(options.find(o => o.id === id)!.text);
  }
  const dragging = useRef<{ x: number; y: number } | undefined>(undefined);
  function draw(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const x = (100 * (e.clientX - r.left)) / r.width,
      y = (100 * (e.clientY - r.top)) / r.height;
    if (e.type === 'pointerdown') {
      if ((!actions && s !== 'bridge') || busy || y < 30 || y > 79 || (e.target as Element).closest('button'))
        return;
      dragging.current = { x, y };
      e.currentTarget.setPointerCapture(e.pointerId);
      trace([x + ',' + y]);
    } else if (dragging.current) {
      if (e.type === 'pointermove') trace(arr => [...arr.slice(-80), x + ',' + y]);
      else {
        const from = dragging.current;
        dragging.current = undefined;
        trace([]);
        if (from.y - y > 7 && e.type === 'pointerup') {
          if (s === 'bridge') {
            send();
            return;
          }
          const opt = options[(s === 'boat' ? from.x : x) < 50 ? 0 : 1];
          select(opt.id);
          send(opt.id);
        }
      }
    }
  }
  if (info === 'source') return <Source dua={abc} close={() => tell('')} />;
  const useTitle = s === 'intro' || s === 'dua';
  return (
    <div
      className={
        'is-stage is-scene scene-' +
        s +
        (actions || s === 'bridge' ? ' is-draw' : '') +
        (s === 'care' && living ? ' has-objects' : '')
      }
      data-scene={s}
      style={{ backgroundImage: 'url(' + art(src) + ')' }}
      onPointerDown={draw}
      onPointerMove={draw}
      onPointerUp={draw}
      onPointerCancel={draw}
    >
      {useTitle ? (
        <Top title={s === 'intro' ? 'Остров 1' : 'Дуа'} />
      ) : (
        <header className="is-top">
          <button className="bubble" onClick={back} aria-label="Назад">
            <Icon name="back" />
          </button>
          {q ? (
            scored ? (
              <button className="bubble is-meter" aria-label="Сердечки" onClick={() => tell('hearts')}>
                {[0, 1, 2, 3, 4].map(i => (
                  <img key={i} width="28" alt="" src={art(i < energy.hearts ? 'ruby.webp' : 'lost.webp')} />
                ))}
              </button>
            ) : (
              <strong>{v.kind === 'practice' ? 'Тренировка' : 'Повторение'}</strong>
            )
          ) : (
            <div className="is-route">
              <span style={{ width: Math.max(3, (v.checkpoint - 1) * 11) + '%' }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M2 16h20l-4 5H6zM11 3 4 13h7zM14 4v9h6z" />
                </svg>
              </span>
              <Icon name="flag" />
            </div>
          )}
          <button
            className="bubble"
            aria-label="Звук"
            aria-pressed={prefs.sound}
            onClick={() => save({ sound: !prefs.sound })}
          >
            <Icon name="sound" />
          </button>
        </header>
      )}
      {lostHeart && (
        <small className="is-loss" role="status">
          −1 ♥
        </small>
      )}
      {q && (
        <b className="is-count">
          Вопрос {q} из {v.kind === 'review' ? 2 : 3}
        </b>
      )}
      {!useTitle && (
        <h2 className="is-scene-title" onClick={() => speak(prompt)}>
          {title}
        </h2>
      )}
      {s === 'boat' && <p>Отвези огонёк к домику у маяка</p>}
      {s === 'care' && <p>{prompt}</p>}
      {s === 'rain' && <div className="rainfall" />}
      {points.length > 0 && (
        <svg className="is-trace" viewBox="0 0 100 100" preserveAspectRatio="none">
          <polyline
            points={points.join(' ')}
            fill="none"
            stroke="white"
            strokeWidth="6"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
      {(actions || shells) && (
        <div className="is-targets">
          {options.map((o, i) => (
            <button
              key={o.id}
              aria-pressed={o.id === selected}
              aria-label={shells ? (i ? 'Правая ракушка' : 'Левая ракушка') : o.text}
              onClick={() => pick(o.id)}
            >
              {shells ? (
                <>
                  <Icon name="sound" />
                  {(!prefs.sound || silent) && heard[o.id] && (
                    <small>{heard[o.id] === 'rain-ar' ? 'Аль-матар' : 'Ар-Рахман'}</small>
                  )}
                </>
              ) : s === 'boat' || s === 'path' ? (
                <span>{i ? 'Справа' : 'Слева'}</span>
              ) : (
                <>
                  <Icon name="sound" />
                  {o.text}
                </>
              )}
            </button>
          ))}
        </div>
      )}
      <div className="is-foot">
        {s === 'intro' && (
          <>
            <div className="is-arabic" lang="ar" dir="rtl">
              {book.name.arabic}
            </div>
            <h2>{book.name.title}</h2>
            <strong>{book.name.meaning}</strong>
            <p>{book.name.explanation}</p>
            <div className="is-pair">
              <button className="bubble" onClick={() => speak(book.name.explanation, 'intro')}>
                <Icon name="sound" />
                Ещё раз
              </button>
              <button className="bubble" onClick={() => speak(book.name.title, 'rahman-name', true)}>
                ↺ Медленнее
              </button>
            </div>
            <button className="gold" onClick={() => send()}>
              Начать путешествие
            </button>
          </>
        )}
        {s === 'rain' && (
          <>
            <h3>Дождик напоил яблоню</h3>
            <button className="gold" onClick={() => send()}>
              Плыть к ракушкам
            </button>
          </>
        )}
        {actions && (
          <>
            <h3>
              {
                {
                  boat: 'Выбери кораблик',
                  path: prompt,
                  care: 'Подплыви к нужной вещи',
                  mercy: 'Выбери арку',
                  arches: 'Проведи лодку под аркой',
                }[s]
              }
            </h3>
            {!choice && !(s === 'care' && living) && (
              <p>
                {s === 'boat'
                  ? 'Проведи от него по воде'
                  : s === 'path'
                    ? 'Проведи пальцем или выбери сторону'
                    : 'Коснись таблички, чтобы послушать'}
              </p>
            )}
          </>
        )}
        {shells && (
          <>
            <h3>Послушай обе ракушки</h3>
            <p>Коснись любой, чтобы услышать её снова.</p>
          </>
        )}
        {['meaning', 'apple'].includes(s) && (
          <>
            {s === 'apple' ? <h3>{prompt}</h3> : <p>Нажми на слово, чтобы послушать.</p>}
            <div className="is-pair">
              {options.map(o => (
                <button
                  aria-pressed={o.id === selected}
                  key={o.id}
                  className="is-option"
                  onClick={() => pick(o.id)}
                >
                  <Icon name="sound" />
                  {o.text}
                </button>
              ))}
            </div>
          </>
        )}
        {s === 'bridge' && (
          <>
            <h3>Проплыви под мостом</h3>
            <p>{living ? 'Кошка согрела своих котят' : 'Яблоня дала нам плоды'}</p>
            <button className="gold" onClick={() => send()}>
              Плыть к аркам
            </button>
          </>
        )}
        {s === 'recall' && (
          <>
            <h3>{prompt}</h3>
            <button className="bubble" onClick={() => speak(book.name.title, 'rahman-name')}>
              Послушать ответ
            </button>
            <button className="gold" onClick={() => send()}>
              Вернуться домой
            </button>
          </>
        )}
        {s === 'gratitude' && (
          <>
            <h3>{prompt}</h3>
            <div className="is-blessings">
              {options
                .filter(o => o.id !== 'skip')
                .map(o => (
                  <button key={o.id} aria-pressed={selected === o.id} onClick={() => pick(o.id)}>
                    {o.id === 'mom' && !living ? (
                      <Icon name="flower" />
                    ) : (
                      <img
                        className={'bless-' + o.id}
                        alt=""
                        src={
                          (
                            {
                              mom: art(19),
                              food: '/art/play/apple.webp',
                              toy: '/art/play/thanks-spinning-top.webp',
                              sun: '/art/play/thanks-sun.webp',
                            } as Record<string, string>
                          )[o.id]
                        }
                      />
                    )}
                    {o.text}
                  </button>
                ))}
            </div>
            <button className="gold" onClick={() => send(selected || 'skip')}>
              {choice ? 'Поблагодарить за ' + choice.text.toLowerCase() : 'Пропустить'}
            </button>
          </>
        )}
        {s === 'dua' && (
          <>
            <h3>{prompt}</h3>
            <div className="is-tabs">
              {(['translation', 'arabic', 'transcription'] as const).map((k, i) => (
                <button key={k} aria-pressed={lang === k} onClick={() => language(k)}>
                  {['Перевод', 'Арабский', 'Транскрипция'][i]}
                </button>
              ))}
            </div>
            <p className="is-prayer" dir={lang === 'arabic' ? 'rtl' : 'ltr'}>
              {abc[lang]}
            </p>
            <button className="is-link" onClick={() => tell('source')}>
              <Icon name="book" />
              {abc.source}
              <Icon name="next" />
            </button>
            {(lang === 'translation' || book.recordings[abc.audio[lang]]) && (
              <button className="gold" onClick={() => speak(abc[lang], abc.audio[lang])}>
                <Icon name="sound" />
                {lang === 'translation' ? 'Послушать перевод' : 'Послушать дуа'}
              </button>
            )}
            <button onClick={() => send()}>
              <Icon name="next" />К вопросам
            </button>
          </>
        )}
        {silent && <small role="status">Звук недоступен на этом устройстве</small>}
        {v.hint && (
          <button className="is-clue" onClick={() => speak(v.hint!)}>
            {v.hint} <Icon name="sound" />
          </button>
        )}
        {s !== 'gratitude' && options.length > 0 && (choice || q) && (
          <button
            className="gold"
            disabled={!choice || busy || (shells && Object.keys(heard).length < 2)}
            onClick={confirm}
          >
            <Icon name="check" />
            {shells && choice
              ? 'Выбрать ' + (selected === 'left' ? 'левую' : 'правую') + ' ракушку'
              : actions && !q
                ? 'Плыть ' + (options[0].id === selected ? 'налево' : 'направо')
                : 'Проверить ответ'}
          </button>
        )}
        {canHint && !v.hint && (
          <button className={q ? 'is-link' : 'bubble'} onClick={() => send(undefined, true)}>
            <Icon name="sun" />
            Подсказка
          </button>
        )}
      </div>
      {info && (
        <Sheet close={() => tell('')}>
          <Hearts energy={energy} close={() => tell('')} />
        </Sheet>
      )}
    </div>
  );
}
