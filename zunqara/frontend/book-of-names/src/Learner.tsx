import { useCallback, useEffect, useRef, useState } from 'react';
import type { Api, Attempt, Completed, Entry, Lesson } from './api';
import { asset, gameScene, gifts, playHints, scenes, themeGuides, themeNames, type Gift, type Theme, type ThemePreference } from './lesson-scenes';
import { Audio, Header, Icon, Notice, useAction, useResource } from './ui';
import { awaitingSync, localAnswersAvailable, wantsCompletion } from './offline/lesson';
import { GiftBoard } from './GiftBoard';
import { SunnyTrail } from './SunnyTrail';
import { BookmarkedMap, bookmarksArtwork } from './BookmarkedMap';
import { AutoDownloadSetting } from './offline/automatic';
import { useOfflineLesson, usePrepareAttempt } from './offline/useOfflineLesson';
import { ChildServices } from './ChildServices';
import { LibraryChildHeader, LibraryLessonCard, LibraryPronunciation, LibraryResume, LibraryShelf } from './LibraryChild';
import { libraryArt } from './LibraryShell';
import { ChildTabs } from './ChildTabs';
import type { PlatformTheme } from './platform-theme';
import type { OpenChildAccount } from './account-types';
import { useNamesAppearance } from './useNamesAppearance';
import './collection.css';
import './compact-viewport.css';

type Screen = 'map' | 'task' | 'lesson' | 'pronunciation' | 'story' | 'gift' | 'found' | 'findings' | 'thanks' |
  'review' | 'pending' | 'reward' | 'collection' | 'locked' | 'home';
type Props = { api: Api; profile: string; device: string; onError: (error: unknown) => void; logout: () => void;
  openProfile: OpenChildAccount;
  initialAppearance?: ThemePreference; platformTheme?: PlatformTheme; initialAttempt?: Attempt };
const title = 'Ар-Рахман';
const arabic = 'الرَّحْمَٰنُ';
const sproutImage = '/art/rewards/first-sprout.webp';
const thanksArtwork: Record<string, string | undefined> = {
  toy: '/art/play/thanks-spinning-top.webp',
  food: '/art/play/apple.webp',
  sun: '/art/play/thanks-sun.webp',
};

function stepScreen(attempt: Attempt): Screen {
  if (attempt.state === 'ready') return 'review';
  return attempt.currentStep?.id === 'thanks' ? 'findings' : 'gift';
}

export function Learner({ api, profile, device, onError, logout, openProfile, initialAppearance, platformTheme, initialAttempt }: Props) {
  const library = platformTheme === 'library';
  const [shelfPicked, setShelfPicked] = useState(false);
  const entry = useResource(api.entry, onError);
  const offline = useOfflineLesson(api, profile, device, onError);
  const loadAccount = useCallback((signal: AbortSignal) => library && offline.online
    ? api.account(signal) : Promise.resolve(undefined), [api, library, offline.online]);
  const account = useResource(loadAccount, onError);
  const action = useAction(onError);
  const [screen, setScreen] = useState<Screen>(initialAttempt ? 'lesson' : 'map');
  const [onlineAttempt, setAttempt] = useState(initialAttempt);
  const [receipt, setReceipt] = useState<Completed>();
  const [choice, setChoice] = useState('');
  const [found, setFound] = useState<Gift>();
  const [feedback, setFeedback] = useState('');
  const [familyPage, setFamilyPage] = useState<'profile' | 'tasks'>();
  const [settings, setSettings] = useState(false);
  const [sound, setSound] = useState(true);
  const [preference, appearance, peopleAllowed, appearanceReady] = useNamesAppearance(api, profile, onError, initialAppearance);
  const guide = preference.people ? themeGuides[preference.theme] : undefined;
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
    setFamilyPage(undefined);
    action.clear();
    setFeedback('');
    setScreen(next);
    if (next !== 'map') setShelfPicked(false);
    window.scrollTo(0, 0);
  }
  function begin(lesson: Lesson, assignmentId: string | null) {
    return action.run(async () => {
      setAttempt(await api.start(lesson, assignmentId));
      setChoice('');
      setFound(undefined);
      show('lesson');
    });
  }
  function resume(saved: Attempt) {
    setChoice('');
    setFound(undefined);
    setAttempt(saved);
    show(saved.version === 1 ? 'lesson' : stepScreen(saved));
  }
  function showShelf() {
    setShelfPicked(true);
    show('map');
  }
  function openNext(data: Entry) {
    if (pendingCompletion) { show('pending'); return; }
    if (active) { show(active.version === 1 ? 'lesson' : stepScreen(active)); return; }
    const next = data.nextAction;
    if (next?.lesson.code !== 'ar-rahman') {
      if (firstLesson && learned) void begin(firstLesson.lesson, null);
      return;
    }
    if (next.kind === 'resume') {
      void action.run(async () => {
        resume(await api.attempt(next.attemptId));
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
  const mapReady = screen === 'map' && !settings && rightCourse && firstLesson;
  const sunny = !library && mapReady && preference.theme === 'garden';
  const bookmarks = !library && mapReady && preference.theme === 'paper';
  const Map = sunny ? SunnyTrail : BookmarkedMap;
  const trailStep = pendingCompletion ? 'pending' : active || next?.kind === 'resume' ? 'resume' :
    next?.kind === 'assignment' ? 'assigned' : learned ? 'reward' : 'start';
  const continueView = library && !!mapReady && trailStep === 'resume' && !shelfPicked;
  const resumeId = continueView && !active && offline.online && next?.kind === 'resume' ? next.attemptId : undefined;
  const loadResume = useCallback((signal: AbortSignal) => resumeId
    ? api.attempt(resumeId, signal) : Promise.resolve(undefined), [api, resumeId]);
  const savedResume = useResource(loadResume, onError);
  const resumeAttempt = active ?? (savedResume.result?.id === resumeId ? savedResume.result : undefined);
  const openFamily = (page: 'profile' | 'tasks') => {
    if (library && page === 'profile') {
      openProfile(preference.theme, undefined, { map: showShelf, mail: () => openFamily('tasks'), collection: () => show('collection') });
      return;
    }
    window.scrollTo(0, 0);
    setFamilyPage(page);
  };
  const back = screen === 'map' || collection ? undefined : () => {
    if (screen === 'story' || screen === 'pronunciation') show('lesson');
    else if (screen === 'home') show('reward');
    else show('map');
  };
  const header = settings ? <Header title="Настройки" back={() => setSettings(false)} /> :
    <Header title={screen === 'map' || collection ? 'Книга имён' : screen === 'task' ? 'Задание от родителя' : title}
      back={back} end={<div className="account-header-actions">
        <button className="icon-button" aria-label="Мой профиль" onClick={() => openFamily('profile')}><Icon name="person" /></button>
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
  const meaningAudio = lessonCard?.media.find(media => media.mimeType.startsWith('audio/'))?.url;
  const story = attempt?.cards[1];
  const narration = story?.media.find(media => media.mimeType.startsWith('audio/') && media.url.startsWith('/media/lessons/'));
  const foundText = found && scenes[found].discovered;

  const libraryHeader = <LibraryChildHeader name={account.result?.displayName}
    profile={() => openFamily('profile')} settings={() => setSettings(true)} />;
  if (!appearanceReady && offline.online) return <main className="phone learner">
    <div className="screen"><p role="status">Открываем твой курс…</p></div>
  </main>;
  if (familyPage) return <main className={`phone learner ${preference.theme}${library && familyPage === 'tasks' ? ' platform library-child' : ''}`}>
    {library && familyPage === 'tasks' ? <LibraryChildHeader name={account.result?.displayName}
      profile={() => openFamily('profile')} /> :
      <Header title={familyPage === 'profile' ? 'Мой профиль' : 'Мои письма'} back={() => setFamilyPage(undefined)} />}
    <div className="screen stack">{error}
      <ChildServices api={api} entry={cachedEntry ?? { plan: { activeCourse: null, version: 0, selection: 'none' }, assignments: [], progress: null, nextAction: null }}
        onError={onError} familyView={{ page: familyPage, appearance: preference, onPage: openFamily,
          library, online: offline.online,
          offlineAssignmentId: localAnswers ? downloaded?.attempt.assignmentId : undefined,
          account: section => openProfile(preference.theme, section), map: library ? showShelf : () => show('map'),
          collection: () => show('collection'),
          lesson: (lesson, assignment) => {
            if (active?.assignmentId === assignment.id) {
              show(pendingCompletion ? 'pending' : active.version === 1 ? 'lesson' : stepScreen(active));
              return;
            }
            if (assignment.status === 'in_progress') {
              void action.run(async () => {
                if (!assignment.resumeAttemptId) throw Error('Обнови письма и попробуй снова.');
                const saved = await api.attempt(assignment.resumeAttemptId);
                if (saved.assignmentId !== assignment.id) throw Error('Не удалось открыть это задание.');
                resume(saved);
              });
            } else void begin(lesson, assignment.id);
          } }} />
    </div>
  </main>;

  const mapNotice = <>
    {(!offline.online || offline.syncError || offline.syncing || pendingCompletion) && offlineStatus}
    {error}
  </>;
  const libraryLesson = library && (screen !== 'map' || settings || !!mapReady);
  return <main className={`phone learner ${preference.theme}${platformTheme ? ' platform' : ''}${libraryLesson ? ' library-child' : ''}`}
    data-collection={collection || undefined} data-sunny-trail={sunny || undefined} data-bookmarked-map={bookmarks || undefined}>
    {mapReady && cachedEntry && library ? <>{libraryHeader}
      {continueView ? <LibraryResume attempt={resumeAttempt} title={firstLesson.lesson.title} arabic={arabic}
        preference={preference} disabled={action.busy} onResume={() => { if (resumeAttempt) resume(resumeAttempt); }} onShelf={showShelf}>
        {resumeId && !resumeAttempt && !savedResume.error && <p role="status">Открываем прошлый урок…</p>}
        {resumeId && savedResume.error && <Notice message={savedResume.error} retry={savedResume.refresh} />}
        {!offline.online && !resumeAttempt && <p>Подключись к интернету, чтобы продолжить урок.</p>}
        {mapNotice}
      </LibraryResume> : <LibraryShelf title={firstLesson.lesson.title} arabic={arabic} artwork={picture('map')} sprout={sproutImage}
        learned={learned} step={trailStep} busy={action.busy || (!next && !active && !learned && !pendingCompletion)}
        hasAssignment={!!assigned} onLesson={() => {
          if (trailStep === 'resume') setShelfPicked(false);
          else if (trailStep === 'assigned') openFamily('tasks');
          else openNext(cachedEntry);
        }} onCollection={() => show('collection')} onLocked={() => show('locked')}
        onRepeat={trailStep === 'reward' && offline.online ? () => void begin(firstLesson.lesson, null) : undefined}>
        {mapNotice}
      </LibraryShelf>}
    </> : mapReady && cachedEntry ? <Map title={firstLesson.lesson.title} arabic={arabic} artwork={picture('map')} sprout={sproutImage}
      learned={learned} step={trailStep} busy={action.busy || (!next && !active && !learned && !pendingCompletion)}
      hasAssignment={!!assigned}
      onLesson={() => openNext(cachedEntry)} onCollection={() => show('collection')} onLocked={() => show('locked')}
      onRepeat={trailStep === 'reward' && offline.online ? () => void begin(firstLesson.lesson, null) : undefined}
      onProfile={() => openFamily('profile')}
      menu={<>
        <button className="plain" onClick={() => setSettings(true)}>Настройки</button>
      </>}>
      {mapNotice}
    </Map> : libraryLesson ? libraryHeader : header}
    {settings ? <div className="screen stack">
      {library && <button className="plain library-child-link" type="button" onClick={() => setSettings(false)}><Icon name="back" />К курсу</button>}
      <h1>{platformTheme ? 'Настройки курса' : 'Оформление'}</h1>
      <fieldset className="theme-picker"><legend>{platformTheme ? 'Тема курса «Имена Аллаха»' : 'Тема'}</legend>
        {Object.entries(themeNames).map(([theme, name]) =>
          <button key={theme} aria-pressed={preference.theme === theme} onClick={() => appearance({ theme: theme as Theme })}>
            <img src={theme === 'paper' ? bookmarksArtwork : asset({ ...preference, theme: 'garden' }, 'map')} alt="" />
            <strong>{name}</strong>
          </button>)}
      </fieldset>
      <label className="switch panel">
        <span><strong>Показывать людей и животных</strong><small>{peopleAllowed ? 'Можно заменить их предметами и окружением.' :
          'Семья отключила эти изображения для твоего профиля.'}</small></span>
        <input type="checkbox" aria-label="Показывать людей и животных" checked={preference.people} disabled={!peopleAllowed}
          onChange={event => appearance({ people: event.currentTarget.checked })} />
      </label>
      {guide && <p className="muted">С тобой в этой теме — {guide}.</p>}
      <AutoDownloadSetting />
      <button className="primary bottom" onClick={() => setSettings(false)}>Вернуться</button>
      <button className="plain" onClick={logout}>Выйти из детского режима</button>
    </div> : <>
      {screen === 'map' && !mapReady && <div className="screen stack">
        <div className="kid-heading">
          <h1>{preference.theme === 'paper' ? 'Книга приключений' : 'Мой сад'}</h1>
          <p>Карта имён</p>
        </div>
        {entry.error && !cachedEntry && <Notice message={offline.online ? entry.error :
          'Для первого открытия урока нужен интернет.'} retry={entry.refresh} />}
        {!cachedEntry && !entry.error && <p role="status">Открываем карту…</p>}
        {cachedEntry && !rightCourse && <div className="panel stack">
          {!__PLATFORM__ && cachedEntry.plan.selection === 'parent' ? <>
            <h2>Нужно разрешение родителя</h2>
            <p>Попроси родителя разрешить занятия в «Книге имён» в семейных настройках.</p>
          </> : <>
            <h2>Курс пока недоступен</h2>
            <p>Обнови карту, чтобы проверить доступ к уроку.</p>
          </>}
          <button className="secondary" onClick={entry.refresh}>Обновить карту</button>
        </div>}
        {cachedEntry && rightCourse && !firstLesson && <p>Урок пока готовится.</p>}
        {error}
      </div>}
      {screen === 'task' && next?.kind === 'assignment' && <div className="screen stack">
        <img className="illustration task-art" src={picture('lesson')} alt="" />
        <h1>{next.lesson.title}</h1>
        <div className="panel"><h2>Пройди две игры</h2><p>Когда удобно</p></div>{error}
        <button className="primary bottom" disabled={action.busy} onClick={() => begin(next.lesson, next.assignmentId)}>Начать урок</button>
      </div>}
      {library && (screen === 'lesson' || screen === 'review') && lessonCard && <LibraryLessonCard title={title} arabic={arabic}
        text={lessonCard.text} artwork={preference.theme === 'paper' ? libraryArt('child-mode.jpg') : picture('lesson')}
        giftCount={unlocked.size} ready={screen === 'review' || attempt?.state === 'ready'} busy={action.busy}
        openName={() => show('pronunciation')} openStory={() => show('story')} beginGifts={() => show('gift')}
        openThanks={() => show('thanks')} complete={complete} onShelf={showShelf}>
        {offlineStatus}{error}
      </LibraryLessonCard>}
      {library && screen === 'pronunciation' && lessonCard && <LibraryPronunciation title={title} arabic={arabic}
        text={lessonCard.text} source={meaningAudio} sound={sound} toggle={() => setSound(value => !value)} back={() => show('lesson')} />}
      {!library && screen === 'lesson' && lessonCard && <div className="screen stack">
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
      {screen === 'story' && story && <div className="screen stack child-story">
        {library && <button className="plain library-child-link" type="button" onClick={() => show('lesson')}><Icon name="back" />К уроку</button>}
        <h1>{story.title}</h1><img className="illustration story" src={picture('story')} alt="" />
        <p>{story.text}</p><Audio text={story.text} src={narration?.url} />
        <button className="primary bottom" onClick={() => show(library && !currentGift ? step?.id === 'thanks' ? 'thanks' : 'review' : 'gift')}>
          {library && !currentGift ? 'Продолжить урок' : 'Играть в «Найди пять благ»'}
        </button>
      </div>}
      {screen === 'gift' && currentGift && <GiftScene key={`${currentGift}/${preference.theme}/${preference.people}`} gift={currentGift} preference={preference} library={library} onLesson={() => show('lesson')}
        count={unlocked.size} hint={gameHint && guide
          ? guide + ' подсказывает: ' + gameHint : gameHint} feedback={feedback} busy={action.busy}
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
          {step?.id === 'thanks' ? 'Посмотреть все находки' : 'Следующая находка'}</button>
      </div>}
      {screen === 'findings' && <div className="screen stack">
        <h1>Мои находки</h1><p>Пять благ, которые ты заметил.</p>
        {gifts.map(gift => <div className="panel found-row" key={gift}><Icon name="check" />{scenes[gift].discovered}</div>)}
        <button className="primary bottom" onClick={() => show('thanks')}>Играть в «Спасибо, Ар-Рахман!»</button>
      </div>}
      {screen === 'thanks' && step?.id === 'thanks' && <div className="screen thanks-screen">
        <h1>Спасибо, Ар-Рахман!</h1>
        <p id="thanks-prompt">{step.prompt}</p>
        <div className="thanks-options" role="group" aria-labelledby="thanks-prompt">
          {step.choices.map(item => {
            const artwork = item.id === 'mother' ? picture('hug') : thanksArtwork[item.id];
            const label = item.id === 'mother' && !preference.people ? 'Забота мамы' : item.label;
            return <button key={item.id} type="button" className="panel thanks-option"
              data-choice={item.id} aria-pressed={choice === item.id} disabled={action.busy} onClick={() => setChoice(item.id)}>
              {artwork && <span className="thanks-art"><img alt="" src={artwork} /></span>}
              <strong>{label}</strong>
              {choice === item.id && <span className="thanks-selected" aria-hidden="true"><Icon name="check" /></span>}
            </button>;
          })}
        </div>
        {choice && <p className="thanks-phrase">Можно сказать вслух: «Спасибо, Ар-Рахман!»</p>}
        {error}
        <button className="primary" disabled={!choice || action.busy} onClick={submitThanks}>Сохранить ответ</button>
        {!action.busy && !action.error && feedback && <p role="status" className="note">{feedback}</p>}
      </div>}
      {!library && screen === 'review' && <div className="screen stack">
        <div className="name-cover"><img src={picture('lesson')} alt="" /><div>
          <span className="arabic" lang="ar" dir="rtl">{arabic}</span><h1>{title}</h1><strong>Милостивый</strong>
        </div></div>
        <div className="section-heading"><h2>Две игры</h2><span className="count">2 из 2</span></div>
        <div className="panel found-row"><Icon name="check" />Помоги — прояви милость</div>
        <div className="panel found-row"><Icon name="check" />Спасибо, Ар-Рахман!</div>
        {error}<button className="primary bottom" disabled={action.busy} onClick={complete}>Завершить урок</button>
      </div>}
      {screen === 'pending' && <div className="screen stack">
        <h1>Урок пройден</h1>
        <img className="illustration" src={picture('lesson')} alt="" />
        <p>Когда появится интернет, приложение отправит ответы и обновит прогресс.</p>
        {offlineStatus}
        <button className="primary bottom" onClick={() => show('map')}>На карту</button>
      </div>}
      {screen === 'reward' && <div className="screen reward-screen stack">
        <h1>Первая награда</h1>
        <SproutCard />
        <p>Значок «Первый росток» в твоей коллекции.</p>
        {receipt?.assignmentFulfilled && <p className="positive">Задание выполнено. Родитель увидит результат в отчёте.</p>}
        <button className="primary bottom" onClick={() => show('collection')}>Открыть коллекцию</button>
        <button className="secondary" onClick={() => show('home')}>Открыть вопрос для семьи</button>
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
      </div>}
      {screen === 'locked' && <div className="screen stack">
        <img className="illustration" src={picture('map')} alt="" /><h1>Ар-Рахим</h1><p>Урок пока готовится.</p>
        <button className="primary bottom" onClick={() => show('map')}>На карту</button>
      </div>}
      {screen === 'home' && <div className="screen stack">
        <h1>Вопрос для семьи</h1><img className="illustration" src={picture('hug')} alt="" />
        <h2>Какие блага ты заметил сегодня?</h2>
        <p>Вечером расскажи маме или папе об одном или двух благах дня.</p>
        <button className="primary bottom" onClick={() => show('map')}>На карту имён</button>
      </div>}
    </>}
    {!settings && (mapReady || collection || libraryLesson) && <ChildTabs current={collection ? 'collection' : 'map'} shelf={library}
      onMap={library ? showShelf : () => show('map')} onMail={() => openFamily('tasks')} onCollection={() => show('collection')} />}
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

const objectLabels: Partial<Record<Gift, string>> = { hug: 'Тёплый плед', cat: 'Чистая вода' };
const giftLabels: Record<Gift, string> = { rain: 'Дождь', apple: 'Яблоко', hug: 'Объятия', cat: 'Кошка', bed: 'Уютный сон' };

function GiftScene({
  gift, preference, library, onLesson, count, hint, feedback, busy, error, canHint, onFind, onMiss, onSelect, onPause, onHint,
}: {
  gift: Gift; preference: ThemePreference; library?: boolean; onLesson: () => void; count: number; hint: string; feedback: string; busy: boolean;
  error: string; canHint: boolean; onFind: () => void | Promise<void>; onMiss: () => void; onSelect: () => void; onPause: () => void; onHint: () => void;
}) {
  return <div className="screen gift-screen stack">
    {library && <>
      <button className="plain library-child-link" type="button" aria-label="Назад" onClick={onLesson}><Icon name="back" />К уроку</button>
      <p className="library-child-kicker">Ар-Рахман · Игра 1 из 2</p><h1>Найди пять благ</h1>
    </>}
    <div className="section-heading">
      {library ? <h2>{preference.people ? giftLabels[gift] : objectLabels[gift] ?? giftLabels[gift]}</h2> : <h1>Найди пять благ</h1>}
      <span className="count">{count} из 5</span>
    </div>
    <GiftBoard gift={gift} preference={preference} busy={busy} onFind={onFind} onMiss={onMiss} onSelect={onSelect} />
    {(feedback || hint) && <p role="status">{feedback || hint}</p>}
    {error && <Notice message={error} />}
    <div className="pair">
      <button className="secondary" disabled={busy || !canHint} onClick={onHint}>Подсказка</button>
      <button className="secondary" disabled={busy} onClick={onPause}>{library ? 'На полку' : 'На карту'}</button>
    </div>
  </div>;
}
