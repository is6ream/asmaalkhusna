import { useEffect, useRef, useState } from 'react';
import type { Api, Attempt, Completed, Entry, Lesson } from './api';
import { asset, gameScene, gifts, playHints, scenes, themeNames, type Gift, type Theme, type ThemePreference } from './lesson-scenes';
import { Audio, Header, Icon, Notice, useAction, useResource } from './ui';
import { awaitingSync, localAnswersAvailable, wantsCompletion } from './offline/lesson';
import { GiftBoard } from './GiftBoard';
import { SunnyTrail } from './SunnyTrail';
import { AutoDownloadSetting } from './offline/automatic';
import { useOfflineLesson, usePrepareAttempt } from './offline/useOfflineLesson';
import { ChildServices } from './ChildServices';
import { surroundings, type PlatformTheme } from './platform-theme';
import type { ProfileStyle } from './account-types';
import './collection.css';

type Screen = 'map' | 'task' | 'lesson' | 'story' | 'gift' | 'found' | 'findings' | 'thanks' |
  'review' | 'pending' | 'reward' | 'collection' | 'locked' | 'home' | 'services' | 'companion';
type Props = { api: Api; profile: string; device: string; onError: (error: unknown) => void; logout: () => void;
  openProfile: (style: ProfileStyle) => void;
  platformTheme?: PlatformTheme; onPlatformTheme?: (theme: PlatformTheme) => void };
const title = 'Ар-Рахман';
const arabic = 'الرَّحْمَٰنُ';
const sproutImage = '/art/rewards/first-sprout.webp';

function readPreference(profile: string): ThemePreference {
  try {
    const stored = JSON.parse(localStorage.getItem('zungara.book.appearance.' + profile) ?? 'null');
    if (stored && ['paper', 'garden'].includes(stored.theme) && typeof stored.people === 'boolean') return stored;
  } catch {
    // Default appearance works without browser storage.
  }
  return { theme: 'paper', people: true };
}

function stepScreen(attempt: Attempt): Screen {
  if (attempt.state === 'ready') return 'review';
  return attempt.currentStep?.id === 'thanks' ? 'findings' : 'gift';
}

const companions = { adam: 'Адам', aliya: 'Алия', bird: 'Птичка' } as const;
type Companion = keyof typeof companions;

export function Learner({ api, profile, device, onError, logout, openProfile, platformTheme, onPlatformTheme }: Props) {
  const entry = useResource(api.entry, onError);
  const offline = useOfflineLesson(api, profile, device, onError);
  const action = useAction(onError);
  const [screen, setScreen] = useState<Screen>('map');
  const [onlineAttempt, setAttempt] = useState<Attempt>();
  const [receipt, setReceipt] = useState<Completed>();
  const [choice, setChoice] = useState('');
  const [found, setFound] = useState<Gift>();
  const [feedback, setFeedback] = useState('');
  const [settings, setSettings] = useState(false);
  const [preference, setPreference] = useState(() => readPreference(profile));
  const [companion, setCompanion] = useState<Companion | ''>(() => {
    try {
      const saved = localStorage.getItem('zungara.companion.' + profile);
      return saved && Object.hasOwn(companions, saved) ? saved as Companion : '';
    } catch { return ''; }
  });
  const record = offline.record?.entry.plan.activeCourse?.code === 'names' ? offline.record : undefined;
  const downloaded = record && (!onlineAttempt || (onlineAttempt.id === record.attempt.id && onlineAttempt.version <= record.attempt.version)) ? record : undefined;
  const attempt = downloaded?.attempt ?? onlineAttempt;
  // The download contains the assignment and next action from before this attempt was completed.
  const cachedEntry = entry.result ?? (record?.receipt
    ? { ...record.entry, nextAction: null, assignments: [] }
    : record?.entry);
  const localAnswers = localAnswersAvailable(downloaded, offline.online);
  const offlineReceipt = downloaded?.receipt;
  const pendingCompletion = !!downloaded && wantsCompletion(downloaded);
  const ack = useRef<string | undefined>(undefined);
  const picture = (id: string) => asset(preference, id);
  const progress = cachedEntry?.progress;
  const firstLesson = progress?.units.find(unit => unit.lesson.code === 'ar-rahman');
  const learned = firstLesson?.status === 'completed' || Boolean(receipt?.firstCredit || offlineReceipt?.firstCredit);
  const next = cachedEntry?.nextAction;
  const assigned = cachedEntry?.assignments.some(task => task.activityId === firstLesson?.lesson.activityId &&
    task.status !== 'fulfilled' && task.status !== 'cancelled');
  const rightCourse = cachedEntry?.plan.activeCourse?.code === 'names';
  const active = attempt && attempt.state !== 'completed' ? attempt : undefined;
  usePrepareAttempt(offline, rightCourse ? active : undefined, cachedEntry, action.busy);
  const step = attempt?.currentStep;
  const unlocked = new Set(step?.id === 'gifts' ? step.selectedChoiceIds :
    step?.id === 'thanks' || attempt?.state === 'ready' || attempt?.state === 'completed' ? gifts : []);
  const currentGift = step?.id === 'gifts'
    ? gifts.find(gift => step.choices.some(choice => choice.id === gift) && !unlocked.has(gift))
    : undefined;

  const gameHint = currentGift && attempt?.shownHint
    ? playHints[gameScene(currentGift, preference).kind] : '';

  useEffect(() => {
    if (!offlineReceipt || !downloaded || ack.current === downloaded.attempt.id) return;
    ack.current = downloaded.attempt.id;
    setReceipt(offlineReceipt);
    setScreen(current => current === 'pending' || current === 'review'
      ? offlineReceipt.firstCredit && offlineReceipt.awardKey ? 'reward' : 'collection'
      : current);
    if (navigator.onLine) entry.refresh();
  }, [downloaded, offlineReceipt, entry.refresh]);

  function show(next: Screen) {
    action.clear();
    setFeedback('');
    setScreen(next);
    window.scrollTo(0, 0);
  }
  function appearance(value: ThemePreference) {
    setPreference(value);
    try { localStorage.setItem('zungara.book.appearance.' + profile, JSON.stringify(value)); }
    catch { /* Appearance still changes for this visit. */ }
  }
  function begin(lesson: Lesson, assignmentId: string | null) {
    return action.run(async () => {
      setAttempt(await api.start(lesson, assignmentId));
      setChoice('');
      setFound(undefined);
      show('lesson');
    });
  }
  function openNext(data: Entry) {
    if (pendingCompletion) { show('pending'); return; }
    if (!offline.online && learned && !active) { show('collection'); return; }
    if (active) { show(active.version === 1 ? 'lesson' : stepScreen(active)); return; }
    const next = data.nextAction;
    if (next?.lesson.code !== 'ar-rahman') {
      if (firstLesson && learned) void begin(firstLesson.lesson, null);
      return;
    }
    if (next.kind === 'resume') {
      void action.run(async () => {
        const saved = await api.attempt(next.attemptId);
        setAttempt(saved);
        show(saved.version === 1 ? 'lesson' : stepScreen(saved));
      });
    } else if (next.kind === 'assignment') show('task');
    else void begin(next.lesson, null);
  }
  function answerGift(gift: Gift) {
    if (!active || step?.id !== 'gifts') return;
    return action.run(async () => {
      if (localAnswers) {
        await offline.answer(active, step.id, gift);
        setFound(gift); show('found');
        return;
      }
      const result = await api.action(active, step.id, gift);
      setAttempt(result.attempt);
      if (result.outcome === 'retry') setFeedback(result.message || 'Попробуй ещё раз.');
      else { setFound(gift); show('found'); }
    });
  }
  function submitThanks() {
    if (!active || step?.id !== 'thanks' || !step.choices.some(item => item.id === choice)) return;
    return action.run(async () => {
      if (localAnswers) {
        await offline.answer(active, step.id, choice);
        show('review');
        return;
      }
      const reply = await api.action(active, step.id, choice);
      setAttempt(reply.attempt);
      if (reply.attempt.state === 'ready') show('review');
      else setFeedback(reply.message);
    });
  }
  function complete() {
    if (!attempt || attempt.state !== 'ready') return;
    return action.run(async () => {
      if (localAnswers) {
        await offline.finish(attempt);
        show('pending');
        return;
      }
      const completed = await api.complete(attempt);
      setAttempt({ ...attempt, state: 'completed' });
      setReceipt(completed);
      show(completed.firstCredit && completed.awardKey ? 'reward' : 'collection');
      entry.refresh();
    });
  }

  const collection = screen === 'collection' && !settings;
  const sunny = screen === 'map' && !settings && preference.theme === 'garden' && rightCourse && firstLesson;
  const trailStep = pendingCompletion ? 'pending' : active || next?.kind === 'resume' ? 'resume' :
    next?.kind === 'assignment' ? 'assigned' : learned ? 'reward' : 'start';
  const companionButton = preference.people && <button className="secondary" onClick={() => show('companion')}>
    {companion ? 'Спутник · ' + companions[companion] : 'Выбрать спутника'}
  </button>;
  const familyButton = <button className="plain" onClick={() => show('services')}>Занятия и задания семьи</button>;
  const back = screen === 'map' || collection ? undefined : () => {
    if (screen === 'story') show('lesson');
    else if (screen === 'home') show('reward');
    else show('map');
  };
  const header = settings ? <Header title="Настройки" back={() => setSettings(false)} /> :
    <Header title={screen === 'map' || collection ? 'Книга имён' : screen === 'task' ? 'Для тебя' : title}
      back={back} end={<div className="account-header-actions">
        <button className="icon-button" aria-label="Мой профиль" onClick={() => openProfile(platformTheme ? 'platform' : preference.theme)}><Icon name="person" /></button>
        {!collection && <button className="icon-button" aria-label="Настройки" onClick={() => setSettings(true)}><Icon name="settings" /></button>}
      </div>} />;
  const error = action.error && <Notice message={action.error} retry={undefined} />;
  const offlineStatus = downloaded && (
    <div className="offline-status" role="status">
      {(offline.online && offline.syncError) || (offline.online && offline.syncing ? 'Отправляем сохранённые ответы…' :
        awaitingSync(downloaded) ? 'Ответы сохранены на устройстве.' : offline.online ? 'Урок скачан.' : 'Урок доступен без интернета.')}
      {offline.online && offline.syncError && !offline.syncing &&
        <button className="plain" onClick={() => void offline.syncNow()}>Повторить отправку</button>}
    </div>
  );
  const lessonCard = attempt?.cards[0];
  const story = attempt?.cards[1];
  const narration = story?.media.find(media => media.mimeType.startsWith('audio/') && media.url.startsWith('/media/lessons/'));
  const foundText = found && scenes[found].discovered;

  return <main className={`phone learner ${preference.theme}${platformTheme ? ' platform' : ''}`} data-collection={collection || undefined}
    data-sunny-trail={sunny ? true : undefined}>
    {sunny && cachedEntry ? <SunnyTrail title={firstLesson.lesson.title} arabic={arabic} artwork={picture('map')} sprout={sproutImage}
      learned={learned} step={trailStep} busy={action.busy || (!next && !active && !learned && !pendingCompletion)}
      hasAssignment={!!assigned}
      onLesson={() => openNext(cachedEntry)} onCollection={() => show('collection')} onLocked={() => show('locked')}
      onProfile={() => openProfile(platformTheme ? 'platform' : preference.theme)}
      menu={<>
        <button className="plain" onClick={() => setSettings(true)}>Настройки</button>
        {companionButton}{familyButton}
        {learned && offline.online && <button className="plain" onClick={() => openNext(cachedEntry)}>
          {trailStep === 'reward' ? 'Повторить урок' : 'Вернуться к уроку'}
        </button>}
      </>}>
      {(!offline.online || offline.syncError || offline.syncing || pendingCompletion) && offlineStatus}
      {error}
    </SunnyTrail> : header}
    {settings ? <div className="screen stack">
      <h1>Оформление</h1>
      <fieldset className="theme-picker"><legend>Тема</legend>
        {Object.entries(themeNames).map(([theme, name]) =>
          <button key={theme} aria-pressed={preference.theme === theme} onClick={() => appearance({ ...preference, theme: theme as Theme })}>
            <img src={asset({ ...preference, theme: theme as Theme }, 'map')} alt="" />
            <strong>{name}</strong>
          </button>)}
      </fieldset>
      <label className="switch panel">
        <span><strong>Показывать людей и животных</strong><small>Можно заменить их предметами и окружением.</small></span>
        <input type="checkbox" checked={preference.people} onChange={event => appearance({ ...preference, people: event.currentTarget.checked })} />
      </label>
      <AutoDownloadSetting />
      {platformTheme && onPlatformTheme && <fieldset className="theme-picker"><legend>Тема платформы</legend>
        {(Object.keys(surroundings) as PlatformTheme[]).map(theme => <button key={theme} aria-pressed={theme === platformTheme}
          onClick={() => onPlatformTheme(theme)}>{surroundings[theme]}</button>)}
      </fieldset>}
      <button className="primary bottom" onClick={() => setSettings(false)}>Вернуться</button>
      <button className="plain" onClick={logout}>Выйти из детского режима</button>
    </div> : <>
      {screen === 'map' && !sunny && <div className="screen stack">
        <div className="kid-heading">
          <h1>{preference.theme === 'paper' ? 'Книга приключений' : 'Мой сад'}</h1>
          <p>Карта имён</p>
        </div>
        {entry.error && !cachedEntry && <Notice message={offline.online ? entry.error :
          'Для первого открытия урока нужен интернет.'} retry={entry.refresh} />}
        {!cachedEntry && !entry.error && <p role="status">Открываем карту…</p>}
        {cachedEntry && !rightCourse && <div className="panel stack">
          <h2>Открыт другой курс</h2><p>Попроси родителя выбрать курс «Имена Аллаха» для твоего профиля.</p>
          <button className="secondary" onClick={entry.refresh}>Обновить карту</button>
        </div>}
        {cachedEntry && rightCourse && <>
          <div className="map-illustration">
            <img src={picture('map')} alt="" />
            <button type="button" className="pin current" aria-label={learned ? 'Открыть награду' : 'Открыть Ар-Рахман'}
              onClick={() => learned ? show('collection') : openNext(cachedEntry)} disabled={action.busy}>
              {learned ? <img src={sproutImage} alt="" /> : <Icon name="flower" />}</button>
            <button className="pin future" aria-label="Почему Ар-Рахим закрыт" onClick={() => show('locked')}><Icon name="lock" /></button>
          </div>
          {firstLesson && <section className="panel map-lesson">
            <div className="mini-icon"><Icon name="flower" /></div>
            <div><h2>{firstLesson.lesson.title}</h2><small>{assigned ? 'Задание от родителя' : learned ? 'Имя изучено' : 'Первое имя'}</small></div>
            <button className="primary" disabled={action.busy || (!next && !active && !learned)}
              onClick={() => openNext(cachedEntry)}>
              {pendingCompletion ? 'К результату' : active || next?.kind === 'resume' ? 'Продолжить' :
                next?.kind === 'assignment' ? 'К заданию' : learned ? offline.online ? 'Повторить' : 'К коллекции' : 'Начать'}
            </button>
          </section>}
          {offlineStatus}
          {error}
          {companionButton}
          <nav className="kid-tabs panel" aria-label="Детские разделы">
            <span className="secondary" aria-current="page"><Icon name="map" />Карта</span>
            <button className="plain" onClick={() => show('collection')}><Icon name="bookmark" />Коллекция</button>
          </nav>
          {familyButton}
        </>}
      </div>}
      {screen === 'task' && next?.kind === 'assignment' && <div className="screen stack">
        <img className="illustration task-art" src={picture('lesson')} alt="" />
        <div><h1>{next.lesson.title}</h1><p>Задание от родителя</p></div>
        <div className="panel"><h2>Пройди две игры</h2><p>Когда удобно</p></div>{error}
        <button className="primary bottom" disabled={action.busy} onClick={() => begin(next.lesson, next.assignmentId)}>Начать урок</button>
      </div>}
      {screen === 'lesson' && lessonCard && <div className="screen stack">
        <div className="name-cover"><img src={picture('lesson')} alt="" />
          <div><span className="arabic" lang="ar" dir="rtl">{arabic}</span><h1>{title}</h1><strong>Милостивый</strong></div>
        </div>
        <Audio text={arabic} lang="ar" />
        <p>{lessonCard.text}</p>
        <div className="panel games stack"><h2>Две игры</h2>
          <span><Icon name="flower" />Помоги — прояви милость</span>
          <span><Icon name="lock" />Спасибо, Ар-Рахман!</span>
        </div>
        {offlineStatus}
        {error}
        <button className="primary bottom" disabled={action.busy} onClick={() => show('story')}>Открыть историю</button>
      </div>}
      {screen === 'story' && story && <div className="screen stack">
        <h1>{story.title}</h1><img className="illustration story" src={picture('story')} alt="" />
        <p>{story.text}</p><Audio text={story.text} src={narration?.url} />
        <button className="primary bottom" onClick={() => show('gift')}>К игре</button>
      </div>}
      {screen === 'gift' && currentGift && <GiftScene key={currentGift} gift={currentGift} preference={preference}
        count={unlocked.size} hint={gameHint && companion && preference.people
          ? companions[companion] + ' подсказывает: ' + gameHint : gameHint} feedback={feedback} busy={action.busy}
        error={action.error} onFind={() => answerGift(currentGift)}
        onSelect={() => setFeedback('')} onMiss={() => setFeedback('Попробуй ещё раз. Можно выбрать предмет, а затем коснуться цели.')}
        onPause={() => show('map')} onHint={() => action.run(async () => {
          if (!active || !step?.hintAvailable) return;
          if (localAnswers) { await offline.answer(active, step.id); setFeedback(''); return; }
          const reply = await api.action(active, step.id);
          setAttempt(reply.attempt); setFeedback('');
        })} canHint={!!step?.hintAvailable} />}
      {screen === 'gift' && !currentGift && <div className="screen stack">
        <Notice message="Упражнение недоступно в этой версии приложения." />
        <button className="secondary" onClick={() => show('map')}>На карту</button>
      </div>}
      {screen === 'found' && found && <div className="screen stack">
        <div className="section-heading"><h1>Найди пять благ</h1><span className="count">{unlocked.size} из 5</span></div>
        <GiftBoard gift={found} preference={preference} complete />
        <div className="panel"><h2>{foundText}</h2></div>
        <button className="primary bottom" onClick={() => show(step?.id === 'thanks' ? 'findings' : 'gift')}>
          {step?.id === 'thanks' ? 'Мои находки' : 'Следующая находка'}</button>
      </div>}
      {screen === 'findings' && <div className="screen stack">
        <h1>Мои находки</h1><p>Пять благ, которые ты заметил.</p>
        {gifts.map(gift => <div className="panel found-row" key={gift}><Icon name="check" />{scenes[gift].discovered}</div>)}
        <button className="primary bottom" onClick={() => show('thanks')}>Перелистнуть</button>
      </div>}
      {screen === 'thanks' && step?.id === 'thanks' && <div className="screen stack">
        <h1>Спасибо, Ар-Рахман!</h1><p>{step.prompt}</p>
        <div className="choice-grid">{step.choices.map(item =>
          <button key={item.id} className="panel" aria-pressed={choice === item.id} disabled={action.busy} onClick={() => setChoice(item.id)}>
            {['mother', 'food'].includes(item.id) && <img alt="" src={picture(item.id === 'mother' ? 'hug' : 'apple')} />}
            {!['mother', 'food'].includes(item.id) && <span className="mini-icon"><Icon name={item.id === 'sun' ? 'sun' : 'toy'} /></span>}
            <strong>{item.id === 'mother' && !preference.people ? 'Забота мамы' : item.label}</strong>
          </button>)}</div>
        {choice && <p>Можно сказать вслух: «Спасибо, Ар-Рахман!»</p>}{error}
        <button className="primary bottom" disabled={!choice || action.busy} onClick={submitThanks}>Далее</button>
      </div>}
      {screen === 'review' && <div className="screen stack">
        <div className="name-cover"><img src={picture('lesson')} alt="" /><div>
          <span className="arabic" lang="ar" dir="rtl">{arabic}</span><h1>{title}</h1><strong>Милостивый</strong>
        </div></div>
        <div className="section-heading"><h2>Две игры</h2><span className="count">2 из 2</span></div>
        <div className="panel found-row"><Icon name="check" />Помоги — прояви милость</div>
        <div className="panel found-row"><Icon name="check" />Спасибо, Ар-Рахман!</div>
        {error}<button className="primary bottom" aria-label="Завершить урок" disabled={action.busy} onClick={complete}>Далее</button>
      </div>}
      {screen === 'pending' && <div className="screen stack">
        <h1>Урок пройден</h1>
        <img className="illustration" src={picture('lesson')} alt="" />
        <p>Когда появится интернет, приложение отправит результат родителю.</p>
        {offlineStatus}
        <button className="primary bottom" onClick={() => show('map')}>На карту</button>
      </div>}
      {screen === 'reward' && <div className="screen reward-screen stack">
        <h1>Первая награда</h1>
        <SproutCard />
        <p>Значок «Первый росток» в твоей коллекции.</p>
        {receipt?.assignmentFulfilled && <p className="positive">Задание выполнено. Родитель увидит результат в отчёте.</p>}
        <button className="primary bottom" onClick={() => show('collection')}>Открыть в коллекции</button>
        <button className="secondary" onClick={() => show('home')}>Вместе дома</button>
      </div>}
      {collection && <div className="collection-screen">
        <div className="collection-content">
          <h1>Моя коллекция</h1>
          {learned ? <>
            <p className="collection-progress"><span><Icon name="check" /></span>Открыто 1 из 99 имён</p>
            <SproutCard />
            <Audio text={arabic} lang="ar" label="Послушать имя" />
          </> : <div className="panel collection-empty">
            <Icon name="bookmark" />
            <p>Первый значок появится после урока «Ар-Рахман».</p>
          </div>}
        </div>
        <nav className="collection-tabs" aria-label="Детские разделы">
          <button className="plain" aria-label="На карту" onClick={() => show('map')}><Icon name="map" />Карта</button>
          <span aria-current="page"><Icon name="bookmark" />Коллекция</span>
        </nav>
      </div>}
      {screen === 'locked' && <div className="screen stack">
        <img className="illustration" src={picture('map')} alt="" /><h1>Ар-Рахим</h1><p>Урок пока готовится.</p>
        <button className="primary bottom" onClick={() => show('map')}>На карту</button>
      </div>}
      {screen === 'home' && <div className="screen stack">
        <img className="illustration" src={picture('hug')} alt="" /><h1>Вместе дома</h1>
        <p>Вечером вспомни одно или два блага сегодняшнего дня. Можно вместе с мамой или папой.</p>
        <button className="primary bottom" onClick={() => show('map')}>На карту</button>
      </div>}
      {screen === 'services' && cachedEntry && <div className="screen stack">
        <ChildServices api={api} entry={cachedEntry} onError={onError} onBack={() => show('map')} />
      </div>}
      {screen === 'companion' && preference.people && <div className="screen stack">
        <h1>Кто пойдёт с тобой?</h1>
        <div className="choice-grid">
          {(Object.keys(companions) as Companion[]).map(key => <button key={key} className="panel" aria-pressed={companion === key}
            onClick={() => {
              setCompanion(key);
              try { localStorage.setItem('zungara.companion.' + profile, key); } catch { /* The current visit keeps the choice. */ }
            }}><span className="mini-icon"><Icon name={key === 'bird' ? 'flower' : 'person'} /></span><strong>{companions[key]}</strong></button>)}
        </div>
        {companion && <p role="status">{companions[companion]} отправится вместе с тобой.</p>}
        <button className="primary bottom" onClick={() => show('map')}>На карту</button>
      </div>}
      {!action.busy && !action.error && feedback && screen === 'thanks' && <p role="status" className="note">{feedback}</p>}
    </>}
  </main>;
}

function SproutCard() {
  return <section className="sprout-card" aria-label="Значок «Первый росток»">
    <div className="sprout-meta"><span>Значок</span><span>№ 01</span></div>
    <div className="sprout-stage"><img src={sproutImage} alt="" width="672" height="672" /></div>
    <div className="sprout-caption">
      <p>Первый росток</p>
      <h2>{title}</h2>
      <p>Милостивый</p>
    </div>
  </section>;
}

function GiftScene({
  gift, preference, count, hint, feedback, busy, error, canHint, onFind, onMiss, onSelect, onPause, onHint,
}: {
  gift: Gift; preference: ThemePreference; count: number; hint: string; feedback: string; busy: boolean;
  error: string; canHint: boolean; onFind: () => void | Promise<void>; onMiss: () => void; onSelect: () => void; onPause: () => void; onHint: () => void;
}) {
  return <div className="screen gift-screen stack">
    <div className="section-heading"><h1>Найди пять благ</h1><span className="count">{count} из 5</span></div>
    <GiftBoard gift={gift} preference={preference} busy={busy} onFind={onFind} onMiss={onMiss} onSelect={onSelect} />
    {(feedback || hint) && <p role="status">{feedback || hint}</p>}
    {error && <Notice message={error} />}
    <div className="pair">
      <button className="secondary" disabled={busy || !canHint} onClick={onHint}>Подсказка</button>
      <button className="secondary" disabled={busy} onClick={onPause}>Пауза</button>
    </div>
  </div>;
}
