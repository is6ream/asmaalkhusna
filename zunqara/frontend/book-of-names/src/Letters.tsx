import { useEffect, useRef, useState } from 'react';
import type { Api, Attempt, Completed, Entry, Lesson } from './api';
import { ExerciseStep, Bilingual, LessonMedia } from './ExerciseStep';
import { ChildServices } from './ChildServices';
import { platformArt, surroundings, type PlatformTheme } from './platform-theme';
import { awaitingSync, localAnswersAvailable, wantsCompletion } from './offline/lesson';
import { AutoDownloadSetting } from './offline/automatic';
import { useOfflineLesson, usePrepareAttempt } from './offline/useOfflineLesson';
import { Header, Icon, Notice, useAction } from './ui';
import type { ServiceRun } from './family-types';
import type { ProfileStyle } from './account-types';
import './platform.css';

type Page = 'map' | 'task' | 'study' | 'step' | 'finish' | 'waiting' | 'reward' | 'world' | 'view' | 'services' | 'settings';
type Props = {
  api: Api; profile: string; device: string; entry: Entry; refresh: () => void; onError: (error: unknown) => void;
  logout: () => void; theme: PlatformTheme; onTheme: (theme: PlatformTheme) => void; openProfile: (style: ProfileStyle) => void;
};

export function Letters({ api, profile, device, entry, refresh, onError, logout, theme, onTheme, openProfile }: Props) {
  const offline = useOfflineLesson(api, profile, device, onError);
  const action = useAction(onError);
  const [page, setPage] = useState<Page>('map');
  const [remote, setRemote] = useState<Attempt>();
  const [picked, setPicked] = useState('');
  const [feedback, setFeedback] = useState('');
  const [task, setTask] = useState<{ lesson: Lesson; id: string }>();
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
  const title = currentLesson?.title ?? task?.lesson.title;
  const campus = theme === 'campus';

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
      setRemote(current); resume(current, true);
    });
  }
  function pickLesson(lesson: Lesson) {
    if (attempt?.revisionId === lesson.revisionId && pending) { show('waiting'); return; }
    if (attempt?.revisionId === lesson.revisionId && attempt.state !== 'completed') { resume(attempt); return; }
    if (!offline.online) { setFeedback('Чтобы открыть этот урок, подключись к интернету.'); return; }
    if (next?.kind === 'resume' && next.lesson.revisionId === lesson.revisionId) {
      void action.run(async () => { const opened = await api.attempt(next.attemptId); setRemote(opened); resume(opened); });
      return;
    }
    const assignment = entry.assignments.find(item => item.activityId === lesson.activityId && item.revisionId === lesson.revisionId &&
      ['pending', 'in_progress'].includes(item.status));
    if (assignment) { setTask({ lesson, id: assignment.id }); show('task'); }
    else begin(lesson, null);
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
        const selected = receipt?.firstCredit ? currentLesson : completed.find(item => item.lesson.ordinal === 1)?.lesson;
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

  return <main className="phone platform letters">
    <Header title="Арабские буквы" back={page === 'map' ? undefined : () => show('map')}
      end={<div className="account-header-actions">
        <button className="icon-button" aria-label="Мой профиль" onClick={() => openProfile('platform')}><Icon name="person" /></button>
        <button className="icon-button" aria-label="Настройки" onClick={() => show('settings')}><Icon name="settings" /></button>
      </div>} />
    <div className="screen stack">
      {page === 'map' && <>
        <header className="page-title"><h1>{campus ? 'Путь по буквам' : 'Полка арабских букв'}</h1>
          <p>Арабские буквы · {progress} из {units.length} изучено</p></header>
        {worldArt}
        {pending && <button className="primary" onClick={() => show('waiting')}>К результату</button>}
        {!pending && next && <button className="primary" disabled={action.busy} onClick={() => pickLesson(next.lesson)}>
          {next.kind === 'resume' || attempt?.state === 'active' ? 'Продолжить' : next.kind === 'assignment' ? 'К заданию' : 'Следующая пара'} · {next.lesson.title}
        </button>}
        {award && <button className="secondary" onClick={() => show('world')}>{campus ? 'Открытый сад на карте' : 'Моя закладка на полке'}</button>}
        <div className="stack letters-units">{units.map((unit, index) => {
          const assigned = entry.assignments.some(item => item.activityId === unit.lesson.activityId && ['pending', 'in_progress'].includes(item.status));
          const active = unit.lesson.revisionId === attempt?.revisionId && attempt.state !== 'completed';
          const available = active || assigned || unit.status === 'completed' || unit.lesson.activityId === next?.lesson.activityId ||
            (index === 0 || units[index - 1]?.status === 'completed');
          return <button className="panel letter-item" key={unit.lesson.activityId} disabled={!available || action.busy}
            onClick={() => pickLesson(unit.lesson)}>
            <span><strong>{String(unit.lesson.ordinal).padStart(2, '0')} · {unit.lesson.title}</strong>
              <small>{unit.status === 'completed' ? 'Изучено' : assigned ? 'Задание от родителя' :
                active ? 'Продолжить' : available ? 'Доступно' : 'Откроется после предыдущей пары'}</small></span>
            <Icon name={unit.status === 'completed' ? 'check' : available ? 'next' : 'lock'} />
          </button>;
        })}</div>
        {offlineStatus}
        <button className="secondary" onClick={() => show('services')}>Занятия и задания семьи</button>
      </>}
      {page === 'task' && task && <>
        <img className="platform-cover" src={platformArt('letters.jpg')} alt="" /><h1>{task.lesson.title}</h1>
        <div className="panel"><h2>Задание от родителя</h2><p>Послушай буквы и пройди упражнения.</p></div>
        <button className="primary bottom" disabled={action.busy} onClick={() => begin(task.lesson, task.id)}>Начать урок</button>
      </>}
      {page === 'study' && attempt && <>
        <div className="page-title"><h1>{title}</h1><p>Послушай и рассмотри буквы.</p></div>
        {attempt.cards.map((card, index) => <section key={index} className="panel stack">
          <h2><Bilingual text={card.title} /></h2><p><Bilingual text={card.text} /></p>
          {card.media.map(media => <LessonMedia key={media.url} media={media} />)}
        </section>)}
        {offlineStatus}
        <button className="primary bottom" onClick={() => show(attempt.state === 'ready' ? 'finish' : 'step')}>К заданиям урока</button>
      </>}
      {page === 'step' && attempt && <><h1>{title}</h1><ExerciseStep attempt={attempt} letter picked={picked} choose={setPicked}
        send={() => record(picked)} reveal={() => record()} busy={action.busy} feedback={feedback} error={action.error} /></>}
      {page === 'finish' && <>
        <h1>Задания выполнены</h1><p>{title}</p>
        <button className="primary bottom" disabled={action.busy} onClick={finish}>Завершить урок</button>
      </>}
      {page === 'waiting' && <><h1>Урок пройден</h1><p>Когда появится интернет, приложение отправит результат.</p>{offlineStatus}
        <button className="primary bottom" onClick={() => show('map')}>На карту</button></>}
      {page === 'reward' && <>
        <h1>Получилось!</h1><p>{title}</p>
        <div className="letter-card">{isFirstReward ? <img src={platformArt(campus ? 'key.webp' : 'bookmark.webp')} alt="" /> :
          <strong>{String(currentLesson?.ordinal ?? 0).padStart(2, '0')} · {title}</strong>}</div>
        <h2>{isFirstReward ? campus ? 'Ключ от сада' : 'Новая закладка' : 'Новая пара в коллекции'}</h2>
        {receipt?.assignmentFulfilled && <p className="positive">Задание выполнено. Родитель увидит результат в отчёте.</p>}
        <button className="primary bottom" onClick={() => show('world')}>{campus ? 'Посмотреть сад на карте' : 'Посмотреть на полке'}</button>
        <button className="secondary" onClick={continueMap}>{receipt?.nextLesson ? 'Следующая пара · ' + receipt.nextLesson.title : 'На карту'}</button>
      </>}
      {page === 'world' && <>
        <h1>{campus && award ? 'Открытый сад' : 'Моя полка'}</h1>
        {worldArt}
        {completed.length > 0 && <ul className="panel letter-collection">{completed.map(item =>
          <li key={item.lesson.activityId}><Icon name={campus ? 'check' : 'bookmark'} />{item.lesson.title}</li>)}</ul>}
        <button className="primary bottom" disabled={action.busy} onClick={openWorld}>{campus && award ? 'Войти в сад' : 'Открыть страницу'}</button>
      </>}
      {page === 'view' && <>
        <h1>{campus ? 'Прогулка по саду' : 'Страница на закладке'}</h1>
        <img className="platform-cover" src={platformArt(campus ? 'garden.webp' : 'book.webp')} alt="" />
        {progress > 0 && <p>Уже изучено {progress} из {units.length} пар.</p>}
        <button className="primary bottom" disabled={action.busy} onClick={() => void leaveWorld()}>
          {(receipt ? receipt.nextLesson : next) ? 'К следующему уроку' : 'На карту'}
        </button>
      </>}
      {page === 'services' && <ChildServices api={api} entry={entry} onError={onError} onBack={() => show('map')} />}
      {page === 'settings' && <><h1>Тема платформы</h1>
        <fieldset className="panel stack"><legend>Оформление</legend>{(Object.keys(surroundings) as PlatformTheme[]).map(item =>
          <button key={item} className="secondary" aria-pressed={theme === item} onClick={() => onTheme(item)}>{surroundings[item]}</button>)}
        </fieldset><AutoDownloadSetting /><button className="primary bottom" onClick={() => show('map')}>Вернуться</button>
        <button className="plain" onClick={logout}>Выйти из детского режима</button></>}
      {feedback && page === 'map' && <p role="status">{feedback}</p>}
      {action.error && page !== 'step' && <Notice message={action.error} />}
    </div>
  </main>;
}
