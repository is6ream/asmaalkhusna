import { useCallback, useEffect, useState } from 'react';
import type { Api, Assignment, Entry, Lesson } from './api';
import type { ProfileSection } from './account-types';
import { serviceNames, type ServiceRun } from './family-types';
import { asset, type ThemePreference } from './lesson-scenes';
import { Audio, Icon, Notice, useResource } from './ui';
import { familyActivity, type FamilyKind } from './FamilyActivity';
import { ChildTabs } from './ChildTabs';
import { platformArt, type PlatformTheme } from './platform-theme';
import './child-family.css';

export type FamilyView = {
  page: 'profile' | 'tasks'; onPage: (page: 'profile' | 'tasks') => void;
  account: (section: ProfileSection) => void; collection: () => void; map: () => void;
  lesson: (lesson: Lesson, assignment: Assignment) => void;
  library?: boolean; online?: boolean; offlineAssignmentId?: string | null;
} & ({ appearance: ThemePreference; lettersTheme?: never } | { appearance?: never; lettersTheme: PlatformTheme });
const letterActivities = {
  lesson: { verb: 'Изучи буквы', prompt: 'Давай познакомимся с буквами', detail: 'Послушай буквы и пройди упражнения.', start: 'Начать урок' },
  review: { verb: 'Повтори буквы', prompt: 'Давай вспомним буквы', detail: 'Ответь на вопросы о буквах.', start: 'Начать повторение' },
};
type Task = { id: string; kind: FamilyKind; title: string; due: string | null; started: boolean; start: () => void };
type ClosedLetter = { id: string; kind: FamilyKind; title: string; createdAt?: string | null; completed: boolean };
const resumeLabels = {
  lesson: 'Продолжить задание',
  review: 'Продолжить повторение',
  audio: 'Продолжить прослушивание',
  world: 'Продолжить прогулку',
  home: 'Открыть задание',
} satisfies Record<FamilyKind, string>;
const letterArtwork = '/art/platform/library-letter.jpg';
const kindLabel = (kind: FamilyKind) => kind === 'lesson' ? 'Урок' : serviceNames[kind];

export function ChildFamilyHub({ api, view, entry, runs, closedRuns = [], open, busy, onError, loaded, reload }: {
  api: Api; view: FamilyView; entry: Entry; runs: ServiceRun[]; closedRuns?: ServiceRun[]; loaded: boolean; busy: boolean;
  onError: (error: unknown) => void; reload: () => void; open: (lesson: Lesson, run: ServiceRun) => void;
}) {
  const { library, online, page } = view;
  const who = useCallback(async (signal: AbortSignal) => {
    if (library && (page === 'tasks' || online === false)) return;
    const [account, links] = await Promise.all([api.account(signal), api.receivedLinks(signal)]);
    return { account, links };
  }, [api, library, page, online]);
  const loadEntry = useCallback((signal: AbortSignal) => library && online === false
    ? Promise.resolve(undefined) : api.entry(signal), [api, library, online]);
  const person = useResource(who, onError);
  const latest = useResource(loadEntry, onError);
  const { refresh: refreshProfile } = person;
  const { refresh: refreshEntry } = latest;
  useEffect(() => {
    function refresh() { if (navigator.onLine && !document.hidden) { refreshProfile(); refreshEntry(); reload(); } }
    window.addEventListener('family-account-closed', refresh);
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.removeEventListener('family-account-closed', refresh); window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh); };
  }, [refreshProfile, refreshEntry, reload]);
  const [selected, select] = useState('');
  const { appearance, lettersTheme } = view;
  const paper = appearance?.theme === 'paper';
  const name = person.result?.account.displayName;
  const guide = paper ? 'Алия' : 'Адам';
  const data = latest.result ?? entry;
  const units = data.plan.activeCourse?.code === (lettersTheme ? 'letters' : 'names') ? data.progress?.units ?? [] : [];
  const tasks: Task[] = [];
  for (const assignment of data.assignments) {
    const unit = units.find(x => x.lesson.activityId === assignment.activityId);
    if (!unit || !['pending','in_progress'].includes(assignment.status)) continue;
    tasks.push({ id: assignment.id, kind: 'lesson', title: unit.lesson.title, due: assignment.dueDate,
      started: assignment.status === 'in_progress' || view.offlineAssignmentId === assignment.id, start: () => view.lesson({ ...unit.lesson, revisionId: assignment.revisionId }, assignment) });
  }
  for (const run of runs.filter(r => r.assigned && ['pending','active'].includes(r.status))) {
    const unit = units.find(x => x.lesson.activityId === run.activityId);
    if (unit) tasks.push({ id: run.id, kind: run.kind, title: library ? run.audio?.alt || run.title : run.title, due: run.dueDate,
      started: run.status === 'active', start: () => open({ ...unit.lesson, revisionId: run.revisionId }, run) });
  }
  const history: ClosedLetter[] = library && page === 'tasks' ? [
    ...(data.assignmentHistory ?? []).map(assignment => ({
      id: assignment.id, kind: 'lesson' as const,
      title: units.find(unit => unit.lesson.activityId === assignment.activityId)?.lesson.title ?? 'Урок',
      createdAt: assignment.createdAt, completed: assignment.status === 'fulfilled',
    })),
    ...closedRuns.map(run => ({ id: run.id, kind: run.kind, title: run.audio?.alt || run.title,
      createdAt: run.createdAt, completed: run.status === 'complete' })),
  ].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')) : [];
  const task = tasks.find(t => t.id === selected) ?? tasks[0];
  const activity = task && (lettersTheme && (task.kind === 'lesson' || task.kind === 'review') ?
    letterActivities[task.kind] : familyActivity[task.kind]);
  const row = (title: string, sub: string, icon: 'person'|'settings', click: () => void) =>
    <button className="fh-row" onClick={click}><i><Icon name={icon} /></i><span><b>{title}</b><small>{sub}</small></span><Icon name="next" /></button>;
  const letterNeedsConnection = library && !!task && online === false &&
    (task.kind !== 'lesson' || view.offlineAssignmentId !== task.id);
  const button = (text: string, click: () => void, icon: 'play'|'mail'='play', disabled = false) =>
    <button className="primary fh-cta" disabled={busy || disabled} onClick={click}>{text}<Icon name={icon} /></button>;
  const mailbox = () => view.onPage('tasks');
  const error = person.error || latest.error;
  const due = task?.due && <small className="fh-due">До {new Date(task.due + 'T12:00:00').toLocaleDateString('ru-RU', { day:'numeric', month:'long' })}</small>;
  const read = task && activity && <Audio label="Послушать письмо" text={[activity.prompt, task.title, activity.detail].join('. ')} />;
  return <div className={'fh ' + (lettersTheme ? 'fh-platform' : paper ? 'fh-paper' : 'fh-garden')}>
    {view.page === 'profile' ? <>
      <small>{lettersTheme ? 'Арабские буквы' : paper ? 'Живая книга' : 'Мой сад'}</small><h1>{name && name !== 'Путешественник' ? 'Привет, ' + name + '!' : 'Привет!'}</h1>
      <div className="fh-guide" style={{ backgroundImage: 'url(' + (appearance ? asset(appearance, 'lesson') : platformArt('letters.jpg')) + ')' }}>
        {appearance?.people && <span>С тобой<b>{guide}</b></span>}
      </div>
      {task && activity ? <section className="fh-preview"><small>От семьи</small>
        <span className="fh-envelope"><Icon name="mail" /></span>
        <h2>{paper ? 'Тебе письмо' : activity.verb + ' · ' + task.title}</h2>
        {paper && <p>Внутри задание для тебя.</p>}{button('Открыть письмо', mailbox, 'mail')}
      </section> : loaded && !latest.error && latest.result ? <section className="fh-preview"><h2>Писем пока нет</h2>
        <p>Здесь появятся задания от семьи.</p></section> : null}
      {row('Моя семья', person.result?.links.length ? 'Есть заявка на подключение' : person.result?.account.linked ? 'Семья подключена' : 'Связь с родителем', 'person', () => view.account('family'))}
      {row('Для взрослых', 'Имя и аккаунт', 'settings', () => view.account('account'))}
    </> : <>
      <h1>{library ? 'Мои письма' : 'Письма от семьи'}</h1>
      {tasks.length > 1 && <label className="field">Выбери письмо
        <select value={task.id} onChange={e => select(e.target.value)}>
          {tasks.map(t => <option key={t.id} value={t.id}>{t.kind === 'lesson' ? 'Урок' : serviceNames[t.kind]} · {t.title}</option>)}
        </select>
      </label>}
      {library ? <>
        {online === false && <p role="status">Для обновления писем нужен интернет.</p>}
        {task && activity ? <article className="library-child-card library-mail-card" data-started={task.started}>
          <div className="library-mail-intro">
            <img src={letterArtwork} alt="" />
            <div className="library-mail-summary">
              <small>От семьи · {kindLabel(task.kind)}</small>
              <h2>{task.title}</h2>
              <span className="library-mail-status">{task.started ? 'В процессе' : 'Новое задание'}</span>
              {due}
            </div>
          </div>
          <div className="library-mail-actions">
            <p>{activity.detail}</p>
            {button(task.started ? resumeLabels[task.kind] : activity.start, task.start, 'play', letterNeedsConnection)}
            {letterNeedsConnection && <small>Подключись к интернету, чтобы открыть это письмо.</small>}
            <small>Семья увидит результат в своём отчёте.</small>
          </div>
        </article> : loaded && online !== false && !latest.error && data.plan.activeCourse &&
          <div className="library-child-card library-mail-empty"><Icon name="mail" />
            <p>Новых писем пока нет. Здесь появятся задания от семьи.</p></div>}
        {history.length > 0 && <section className="library-mail-history stack">
          <h2>История писем</h2>
          {history.map(letter => <article key={letter.id} className="library-mail-history-row">
            <span className="library-mail-history-icon"><Icon name={letter.completed ? 'check' : 'mail'} /></span>
            <div><small>{kindLabel(letter.kind)}</small><b>{letter.title}</b></div>
            <span>{letter.completed ? 'Выполнено' : 'Задание снято'}</span>
          </article>)}
        </section>}
      </> : task && activity ? <>
        {lettersTheme ? <article className="fh-details stack">
          <small>{task.kind === 'lesson' ? 'Урок' : serviceNames[task.kind]}</small>
          <h2>{task.title}</h2><p>{activity.detail}</p>{due}
        </article> : paper ? <article className="fh-letter"><div className="fh-letter-head"><i>{name || 'Для тебя'}</i>{read}</div>
          <p>{activity.prompt}</p><h2>{task.title}</h2><p>{activity.detail}</p>{due}
          {appearance?.people && <span className="fh-signature"><i style={{ backgroundImage: 'url(' + asset(appearance,'lesson') + ')' }} />Алия рядом</span>}
        </article> : <div className="fh-scene"><span dir="rtl" lang="ar">الرَّحْمَٰنُ</span>{read}</div>}
        {!lettersTheme && !paper && <div className="fh-details"><small>{task.kind === 'lesson' ? 'Урок' : serviceNames[task.kind]}</small>
          <h2>{activity.verb} · {task.title}</h2><p>{activity.detail}</p>{due}</div>}
        {button(activity.start, task.start)}
      </> : loaded && latest.result && <div className="fh-preview"><p>Новых писем пока нет. Здесь появятся задания от семьи.</p></div>}
    </>}
    {error && <Notice message={error} retry={() => { refreshProfile(); refreshEntry(); }} />}
    <ChildTabs current={view.page === 'tasks' ? 'tasks' : undefined} shelf={library}
      onMap={view.map} onMail={mailbox} onCollection={view.collection} />
  </div>;
}
