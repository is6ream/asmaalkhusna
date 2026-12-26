import { useCallback, useEffect, useRef, useState } from 'react';
import type { Api, Attempt, Completed, Entry, Lesson } from './api';
import { ExerciseStep, Bilingual, LessonMedia } from './ExerciseStep';
import { ChildServices } from './ChildServices';
import { ChildTabs } from './ChildTabs';
import { PlatformThemePicker } from './PlatformThemePicker';
import { platformArt, type PlatformTheme } from './platform-theme';
import { awaitingSync, localAnswersAvailable, wantsCompletion } from './offline/lesson';
import { AutoDownloadSetting } from './offline/automatic';
import { useOfflineLesson, usePrepareAttempt } from './offline/useOfflineLesson';
import { Header, Icon, Notice, useAction, useResource } from './ui';
import type { ServiceRun } from './family-types';
import type { ProfileSection, ProfileStyle } from './account-types';
import { LibraryChildHeader } from './LibraryChild';
import { libraryArt } from './LibraryShell';
import { readNamesAppearance } from './useNamesAppearance';
import './platform.css';

type Page = 'map' | 'study' | 'step' | 'finish' | 'waiting' | 'reward' | 'world' | 'view' | 'mail' | 'profile' | 'settings';
type Props = {
  api: Api; profile: string; device: string; entry: Entry; refresh: () => void; onError: (error: unknown) => void;
  initialAttempt?: Attempt;
  theme: PlatformTheme; onTheme: (theme: PlatformTheme) => void; openProfile: (style: ProfileStyle, section?: ProfileSection) => void;
};

export function Letters({ api, profile, device, entry, refresh, onError, theme, onTheme, openProfile, initialAttempt }: Props) {
  const offline = useOfflineLesson(api, profile, device, onError);
  const action = useAction(onError);
  const [page, setPage] = useState<Page>(initialAttempt ? 'study' : 'map');
  const [settingsFrom, setSettingsFrom] = useState<Page>('map');
  const [remote, setRemote] = useState(initialAttempt);
  const [picked, setPicked] = useState('');
  const [feedback, setFeedback] = useState('');
  const [lessonTitle, setLessonTitle] = useState('');
  const [receipt, setReceipt] = useState<Completed>();
  const [worldRun, setWorldRun] = useState<ServiceRun>();
  const confirmed = useRef<string | undefined>(undefined);
  const local = offline.record?.entry.plan.activeCourse?.code === 'letters' &&
    (!remote || (offline.record.attempt.id === remote.id && offline.record.attempt.version >= remote.version)) ? offline.record : undefined;
  const attempt = local?.attempt ?? remote;
  usePrepareAttempt(offline, attempt, entry, action.busy);
  const localAnswers = localAnswersAvailable(local, offline.online);
  const pending = !!local && wantsCompletion(local);
  const units = entry.progress?.units ?? local?.entry.progress?.units ?? [];
  const completed = units.filter(item => item.status === 'completed');
  const progress = completed.length;
  const next = entry.nextAction;
  const currentLesson = units.find(item => item.lesson.revisionId === attempt?.revisionId)?.lesson;
  const award = (receipt?.firstCredit && currentLesson?.ordinal === 1) || completed.some(item => item.lesson.ordinal === 1);
  const isFirstReward = currentLesson?.ordinal === 1;
  const title = currentLesson?.title ?? lessonTitle;
  const campus = theme === 'campus';
  const loadAccount = useCallback((signal: AbortSignal) => !campus && offline.online
    ? api.account(signal) : Promise.resolve(undefined), [campus, offline.online, api]);
  const account = useResource(loadAccount, onError);
  const allowAnimals = account.result?.namesPeopleAllowed === true && readNamesAppearance(profile).people;
  const shell = campus ? 'phone platform letters' : 'phone platform letters library-child';

  useEffect(() => {
    if (!local?.receipt || confirmed.current === local.attempt.id) return;
    confirmed.current = local.attempt.id;
    setReceipt(local.receipt);
    setPage(current => current === 'waiting' || current === 'finish' ? local.receipt!.firstCredit ? 'reward' : 'map' : current);
    if (navigator.onLine) refresh();
  }, [local, refresh]);

  function show(nextPage: Page) {
    setFeedback(''); setPicked(''); action.clear(); setPage(nextPage); window.scrollTo(0, 0);
  }
  function resume(saved: Attempt, fresh = false) {
    show(saved.state === 'ready' ? 'finish' : fresh || saved.version === 1 ? 'study' : 'step');
  }
  function begin(lesson: Lesson, assignmentId: string | null) {
    void action.run(async () => {
      const current = await api.start(lesson, assignmentId);
      setLessonTitle(lesson.title); setRemote(current); resume(current, true);
    });
  }
  function pickLesson(lesson: Lesson, letterId?: string) {
    const sameAttempt = attempt?.revisionId === lesson.revisionId && (!letterId || attempt.assignmentId === letterId);
    if (sameAttempt && pending) { show('waiting'); return; }
    if (sameAttempt && attempt.state !== 'completed') { resume(attempt); return; }
    if (!offline.online) { setFeedback('Чтобы открыть этот урок, подключись к интернету.'); return; }
    if (next?.kind === 'resume' && next.lesson.revisionId === lesson.revisionId) {
      void action.run(async () => {
        const opened = await api.attempt(next.attemptId);
        if (letterId && opened.assignmentId !== letterId) throw Error('Сначала заверши занятие, которое уже начато.');
        setLessonTitle(lesson.title); setRemote(opened); resume(opened);
      });
      return;
    }
    if (letterId) { begin(lesson, letterId); return; }
    const assignment = entry.assignments.find(item => item.activityId === lesson.activityId && item.revisionId === lesson.revisionId &&
      ['pending', 'in_progress'].includes(item.status));
    begin(lesson, assignment?.id ?? null);
  }
  function record(choice?: string) {
    if (!attempt?.currentStep) return;
    const step = attempt.currentStep;
    void action.run(async () => {
      if (localAnswers) {
        const updated = await offline.answer(attempt, step.id, choice);
        if (!choice) return;
        if (updated.state === 'ready') show('finish');
        else if (updated.stepIndex !== attempt.stepIndex) { setPicked(''); setFeedback('Верно!'); }
        else { setPicked(''); setFeedback('Попробуй ещё раз.'); }
      } else {
        const result = await api.action(attempt, step.id, choice);
        setRemote(result.attempt);
        if (result.attempt.state === 'ready') show('finish');
        else { setPicked(''); setFeedback(result.outcome === 'hint' ? '' : result.message); }
      }
    });
  }
  function finish() {
    if (attempt?.state !== 'ready') return;
    void action.run(async () => {
      if (localAnswers) { await offline.finish(attempt); show('waiting'); return; }
      const result = await api.complete(attempt);
      setRemote({ ...attempt, state: 'completed' }); setReceipt(result); refresh();
      show(result.firstCredit ? 'reward' : 'map');
    });
  }
  function continueMap() {
    const upcoming = receipt ? receipt.nextLesson : next?.lesson;
    if (upcoming) pickLesson(upcoming); else show('map');
  }
  function openWorld() {
    void action.run(async () => {
      if (offline.online) {
        const selected = completed.find(item => item.lesson.ordinal === 1)?.lesson ?? (isFirstReward ? currentLesson : undefined);
        if (selected) {
          const assigned = (await api.childServices()).find(item => item.kind === 'world' && item.activityId === selected.activityId);
          setWorldRun(await api.startService(assigned ?? selected, 'world', assigned?.assigned ? assigned.id : null));
        }
      }
      show('view');
    });
  }
  async function leaveWorld() {
    if (!worldRun || !offline.online) { continueMap(); return; }
    let completed = false;
    await action.run(async () => {
      await api.finishService(worldRun, null);
      setWorldRun(undefined);
      completed = true;
    });
    if (completed) continueMap();
  }
  const offlineStatus = local && <div className="offline-status" role="status">
    {(offline.online && offline.syncError) || (offline.online && offline.syncing ? 'Отправляем сохранённые ответы…' : awaitingSync(local) ?
      'Ответы сохранены на устройстве.' : offline.online ? 'Урок скачан.' : 'Урок доступен без интернета.')}
    {offline.syncError && offline.online && <button className="plain" onClick={() => void offline.syncNow()}>Повторить отправку</button>}
  </div>;
  const worldArt = <img className="letter-map"
    src={platformArt(campus ? award ? 'map.webp' : 'campus.webp' : award ? 'shelf.webp' : 'library.webp')}
    alt={award ? campus ? 'Открытые ворота сада' : 'Новая закладка на полке' : ''} />;
  const docked = page === 'map' || page === 'world';
  const familyPage = page === 'mail' || page === 'profile';
  const settingsScroll = useRef(0);
  const openSettings = () => { settingsScroll.current = window.scrollY; setSettingsFrom(page); setPage('settings'); window.scrollTo(0, 0); };
  const closeSettings = () => { setPage(settingsFrom); requestAnimationFrame(() => window.scrollTo(0, settingsScroll.current)); };
  const back = page === 'settings' ? closeSettings : docked || familyPage ? undefined : () => show(page === 'view' ? 'world' : 'map');

  if (familyPage) return <main className={shell}>
    {campus ? <Header title={page === 'mail' ? 'Мои письма' : 'Мой профиль'} back={() => show('map')} /> :
      <LibraryChildHeader name={account.result?.displayName} profile={() => openProfile('platform')} />}
    <div className="screen stack">
      {feedback && <p role="status">{feedback}</p>}
      {action.error && <Notice message={action.error} />}
      <ChildServices api={api} entry={entry} onError={onError} familyView={{
        page: page === 'mail' ? 'tasks' : 'profile', lettersTheme: theme, library: !campus,
        online: offline.online, offlineAssignmentId: local?.attempt.assignmentId,
        onPage: target => show(target === 'tasks' ? 'mail' : 'profile'),
        account: section => openProfile('platform', section), map: () => show('map'), collection: () => show('world'),
        lesson: (lesson, assignment) => pickLesson(lesson, assignment.id),
      }} />
    </div>
  </main>;

  return <main className={shell}>
    {!campus ? <LibraryChildHeader name={account.result?.displayName} profile={() => show('profile')}
      settings={page === 'settings' ? undefined : openSettings} /> :
    <Header title={page === 'settings' ? 'Настройки' : 'Арабские буквы'} back={back}
      end={page !== 'settings' && <div className="account-header-actions">
        <button className="icon-button" aria-label="Мой профиль" onClick={() => show('profile')}><Icon name="person" /></button>
        <button className="icon-button" aria-label="Настройки" onClick={openSettings}><Icon name="settings" /></button>
      </div>} />}
    <div className={'screen stack letters-content' + (page === 'step' ? ' letters-exercise' : '')}>
      {!campus && back && <div className="library-course-context">
        <button type="button" className="plain library-child-link" onClick={back}><Icon name="back" />
          {page === 'settings' ? 'Назад' : page === 'view' ? 'К коллекции' : 'К буквам'}
        </button>
        <small>{currentLesson && page !== 'settings' ? 'Урок ' + currentLesson.ordinal + ' из ' + units.length : 'Арабские буквы'}</small>
      </div>}
      {page === 'map' && <>
        <header className="page-title"><h1>{campus ? 'Путь по буквам' : 'Полка арабских букв'}</h1>
          <p>Арабские буквы · {progress} из {units.length} изучено</p></header>
        <div className="letters-map-overview">{worldArt}
        {pending && <button className="primary" onClick={() => show('waiting')}>К результату</button>}
        {!pending && next && <button className="primary" disabled={action.busy} onClick={() => pickLesson(next.lesson)}>
          {next.kind === 'resume' || attempt?.state === 'active' ? 'Продолжить' : next.kind === 'assignment' ? 'Начать задание' : 'Начать урок'} · {next.lesson.title}
        </button>}
        </div>
        {feedback && <p role="status">{feedback}</p>}
        <details className="panel letters-program"><summary>Все пары букв</summary>
          <div className="stack letters-units">{units.map((unit, index) => {
          const assigned = entry.assignments.some(item => item.activityId === unit.lesson.activityId && ['pending', 'in_progress'].includes(item.status));
          const active = unit.lesson.revisionId === attempt?.revisionId && attempt.state !== 'completed';
          const available = active || assigned || unit.status === 'completed' || unit.lesson.activityId === next?.lesson.activityId ||
            (index === 0 || units[index - 1]?.status === 'completed');
          return <button className="panel letter-item" key={unit.lesson.activityId} disabled={!available || action.busy}
            data-status={unit.status === 'completed' ? 'completed' : assigned ? 'assignment' : undefined}
            onClick={() => pickLesson(unit.lesson)}>
            <span><strong>{String(unit.lesson.ordinal).padStart(2, '0')} · {unit.lesson.title}</strong>
              <small>{unit.status === 'completed' ? 'Изучено · повторить урок' : assigned ? 'Задание от родителя' :
                active ? 'Продолжить урок' : available ? 'Можно начать' : 'Пока закрыто'}</small></span>
            <Icon name={unit.status === 'completed' ? 'check' : available ? 'next' : 'lock'} />
          </button>;
          })}</div>
        </details>
        {(!offline.online || offline.syncing || offline.syncError) && offlineStatus}
      </>}
      {page === 'study' && attempt && <>
        <div className="page-title"><h1>{title}</h1><p>Послушай и рассмотри буквы.</p></div>
        {campus ? attempt.cards.map((card, index) => <section key={index} className="panel stack">
          <h2><Bilingual text={card.title} /></h2><p><Bilingual text={card.text} /></p>
          {card.media.map(media => <LessonMedia key={media.url} media={media} />)}
        </section>) : <LibraryLetterPages cards={attempt.cards} />}
        {offlineStatus}
        <button className="primary bottom" onClick={() => show(attempt.state === 'ready' ? 'finish' : 'step')}>К заданиям урока</button>
      </>}
      {page === 'step' && attempt && <><h1>{title}</h1><ExerciseStep attempt={attempt} letter libraryLetters={!campus} allowAnimals={allowAnimals} picked={picked} choose={setPicked}
        send={() => record(picked)} reveal={() => record()} busy={action.busy} feedback={feedback} error={action.error} /></>}
      {page === 'finish' && <>
        <h1>Задания выполнены</h1><p>{title}</p>
        <button className="primary bottom" disabled={action.busy} onClick={finish}>Завершить урок</button>
      </>}
      {page === 'waiting' && <><h1>Урок пройден</h1><p>Когда появится интернет, приложение отправит результат.</p>{offlineStatus}
        <button className="primary bottom" onClick={() => show('map')}>На карту</button></>}
      {page === 'reward' && <>
        <h1>Получилось!</h1><p>Пара «{title}» изучена.</p>
        <div className="letter-card">{!campus ? <>
          <img className="library-bookmark" src={libraryArt('bookmark.webp')} alt="" />
          <strong>Закладка за урок {currentLesson?.ordinal} · {title}</strong>
        </> : isFirstReward ? <img src={platformArt('key.webp')} alt="" /> :
          <strong>{String(currentLesson?.ordinal ?? 0).padStart(2, '0')} · {title}</strong>}</div>
        <h2>{isFirstReward ? campus ? 'Ключ от сада' : 'Новая закладка' : 'Новая пара в коллекции'}</h2>
        {receipt?.assignmentFulfilled && <p className="positive">Задание выполнено. Родитель увидит результат в отчёте.</p>}
        <button className="primary" onClick={() => show('world')}>{isFirstReward ? campus ? 'Посмотреть сад на карте' : 'Посмотреть на полке' : 'Открыть коллекцию'}</button>
        <button className="secondary" onClick={continueMap}>{receipt?.nextLesson ? 'Следующая пара · ' + receipt.nextLesson.title : 'На карту'}</button>
      </>}
      {page === 'world' && <>
        <h1>{award ? campus ? 'Открытый сад' : 'Моя полка' : 'Моя коллекция'}</h1>
        {award && worldArt}
        {!award && <div className="panel"><p>Первая награда появится после урока «Алиф и ба».</p></div>}
        {completed.length > 0 && <ul className="panel letter-collection">{completed.map(item =>
          <li key={item.lesson.activityId}><Icon name={campus ? 'check' : 'bookmark'} />{item.lesson.title}</li>)}</ul>}
        {award && <button className="primary" disabled={action.busy} onClick={openWorld}>{campus ? 'Войти в сад' : 'Открыть страницу'}</button>}
      </>}
      {page === 'view' && <>
        <h1>{campus ? 'Прогулка по саду' : 'Страница на закладке'}</h1>
        <img className="platform-cover" src={platformArt(campus ? 'garden.webp' : 'book.webp')} alt="" />
        {progress > 0 && <p>Уже изучено {progress} из {units.length} пар.</p>}
        <button className="primary bottom" disabled={action.busy} onClick={() => void leaveWorld()}>
          {(receipt ? receipt.nextLesson : next) ? 'К следующему уроку' : 'На карту'}
        </button>
      </>}
      {page === 'settings' && <><h1>Настройки курса</h1>
        <PlatformThemePicker theme={theme} choose={onTheme} legend="Оформление карты" />
        <AutoDownloadSetting /><button className="primary" onClick={closeSettings}>Готово</button></>}
      {action.error && page !== 'step' && <Notice message={action.error} />}
    </div>
    {(docked || (!campus && page !== 'settings')) && <ChildTabs shelf={!campus}
      current={page === 'world' || page === 'view' ? 'collection' : 'map'}
      onMap={() => show('map')} onMail={() => show('mail')} onCollection={() => show('world')} />}
  </main>;
}

function LibraryLetterPages({ cards }: { cards: Attempt['cards'] }) {
  return <div className="library-letter-pages">
    {cards.map(({ title, text, media }, index) => {
      const match = /^([\u0600-\u06ff]+) · (.+)$/u.exec(text);
      return <section key={index} className={match ? 'library-folio' : 'panel stack'}>
        {match && <bdi lang="ar" dir="rtl">{match[1]}</bdi>}
        <h2><Bilingual text={title} /></h2>
        <p><Bilingual text={match?.[2] ?? text} /></p>
        {media.map(item => <LessonMedia key={item.url} media={item} />)}
      </section>;
    })}
  </div>;
}
