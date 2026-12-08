import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { Api, Assignment, Entry, Lesson } from './api';
import type { ProfileSection } from './account-types';
import { serviceNames, type ServiceRun } from './family-types';
import { asset, type ThemePreference } from './lesson-scenes';
import { Audio, Icon, Notice, useResource } from './ui';
import { familyActivity, type FamilyKind } from './FamilyActivity';
import './child-family.css';

export type FamilyView = {
  page: 'profile' | 'tasks'; appearance: ThemePreference; onPage: (page: 'profile' | 'tasks') => void;
  account: (section: ProfileSection) => void; collection: () => void; map: () => void;
  lesson: (lesson: Lesson, assignment: Assignment) => void;
};
type Task = { id: string; kind: FamilyKind; title: string; due: string | null; start: () => void };

export function ChildFamilyHub({ api, view, entry, runs, open, own, busy, onError, loaded, reload }: {
  api: Api; view: FamilyView; entry: Entry; runs: ServiceRun[]; loaded: boolean; busy: boolean;
  onError: (error: unknown) => void; reload: () => void; open: (lesson: Lesson, run: ServiceRun) => void; own: ReactNode;
}) {
  const who = useCallback(async (signal: AbortSignal) => {
    const [account, links] = await Promise.all([api.account(signal), api.receivedLinks(signal)]);
    return { account, links };
  }, [api]);
  const person = useResource(who, onError);
  const latest = useResource(api.entry, onError);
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
  const [self, setSelf] = useState(false);
  const paper = view.appearance.theme === 'paper';
  const label = paper ? 'Письма' : 'Дела';
  const name = person.result?.account.displayName;
  const guide = paper ? 'Алия' : 'Адам';
  const data = latest.result ?? entry;
  const units = data.plan.activeCourse?.code === 'names' ? data.progress?.units ?? [] : [];
  const tasks: Task[] = [];
  for (const assignment of data.assignments) {
    const unit = units.find(x => x.lesson.activityId === assignment.activityId);
    if (!unit || !['pending','in_progress'].includes(assignment.status)) continue;
    tasks.push({ id: assignment.id, kind: 'lesson', title: unit.lesson.title, due: assignment.dueDate,
      start: () => view.lesson({ ...unit.lesson, revisionId: assignment.revisionId }, assignment) });
  }
  for (const run of runs.filter(r => r.assigned && ['pending','active'].includes(r.status))) {
    const unit = units.find(x => x.lesson.activityId === run.activityId);
    if (unit) tasks.push({ id: run.id, kind: run.kind, title: run.title, due: run.dueDate,
      start: () => open({ ...unit.lesson, revisionId: run.revisionId }, run) });
  }
  const task = tasks.find(t => t.id === selected) ?? tasks[0];
  const activity = task && familyActivity[task.kind];
  const row = (title: string, sub: string, icon: 'person'|'settings'|'book', click: () => void) =>
    <button className="fh-row" onClick={click}><i><Icon name={icon} /></i><span><b>{title}</b><small>{sub}</small></span><Icon name="next" /></button>;
  const button = (text: string, click: () => void, icon: 'play'|'mail'='play') =>
    <button className="primary fh-cta" disabled={busy} onClick={click}>{text}<Icon name={icon} /></button>;
  const mailbox = () => { setSelf(false); view.onPage('tasks'); };
  const error = person.error || latest.error;
  const due = task?.due && <small className="fh-due">До {new Date(task.due + 'T12:00:00').toLocaleDateString('ru-RU', { day:'numeric', month:'long' })}</small>;
  const read = task && activity && <Audio label={paper ? 'Послушать письмо' : 'Послушать задание'} text={[activity.prompt, task.title, activity.detail].join('. ')} />;
  return <div className={'fh ' + (paper ? 'fh-paper' : 'fh-garden')}>
    {view.page === 'profile' ? <>
      <small>{paper ? 'Живая книга' : 'Мой сад'}</small><h1>{name && name !== 'Путешественник' ? 'Привет, ' + name + '!' : 'Привет!'}</h1>
      <div className="fh-guide" style={{ backgroundImage: 'url(' + asset(view.appearance, 'lesson') + ')' }}>
        {view.appearance.people && <span>С тобой<b>{guide}</b></span>}
      </div>
      {task && activity ? <section className="fh-preview"><small>От семьи</small>
        {paper && <span className="fh-envelope"><Icon name="mail" /></span>}
        <h2>{paper ? 'Тебе письмо' : activity.verb + ' · ' + task.title}</h2>
        {paper && <p>Внутри задание для тебя.</p>}{button(paper ? 'Открыть письмо' : activity.start, paper ? mailbox : task.start, paper ? 'mail' : 'play')}
      </section> : loaded && !latest.error && latest.result ? <section className="fh-preview"><h2>{paper ? 'Писем пока нет' : 'Пока нет заданий'}</h2>
        <p>Можно выбрать занятие самому.</p>{button('Выбрать занятие', () => { setSelf(true); view.onPage('tasks'); })}</section> : null}
      {row('Моя семья', person.result?.links.length ? 'Есть заявка на подключение' : person.result?.account.linked ? 'Семья подключена' : 'Связь с родителем', 'person', () => view.account('family'))}
      {row('Для взрослых', 'Имя, ID и аккаунт', 'settings', () => view.account('account'))}
    </> : <>
      <h1>{paper ? self ? 'Мои занятия' : 'Письмо от семьи' : 'Мои дела'}</h1>
      {(!paper || self) && <div className="fh-switch">{[false,true].map(value =>
        <button key={String(value)} aria-pressed={self === value} onClick={() => setSelf(value)}>{value ? 'Хочу сам' : 'От семьи' + (tasks.length ? ' · ' + tasks.length : '')}</button>)}</div>}
      {self ? own : <>
        {tasks.length > 1 && <label className="field">{paper ? 'Выбери письмо' : 'Выбери задание'}<select value={task.id} onChange={e => select(e.target.value)}>
          {tasks.map(t => <option key={t.id} value={t.id}>{t.kind === 'lesson' ? 'Урок' : serviceNames[t.kind]} · {t.title}</option>)}</select></label>}
        {task && activity ? <>
          {paper ? <article className="fh-letter"><div className="fh-letter-head"><i>{name || 'Для тебя'}</i>{read}</div>
            <p>{activity.prompt}</p><h2>{task.title}</h2><p>{activity.detail}</p>{due}
            {view.appearance.people && <span className="fh-signature"><i style={{ backgroundImage: 'url(' + asset(view.appearance,'lesson') + ')' }} />Алия рядом</span>}
          </article> : <div className="fh-scene"><span dir="rtl" lang="ar">الرَّحْمَٰنُ</span>{read}</div>}
          {!paper && <div className="fh-details"><small>{task.kind === 'lesson' ? 'Урок' : serviceNames[task.kind]}</small>
            <h2>{activity.verb} · {task.title}</h2><p>{activity.detail}</p>{due}</div>}
          {button(activity.start, task.start)}
        </> : loaded && latest.result && <p>{paper ? 'Новых писем пока нет.' : 'Семья пока ничего не назначила.'}</p>}
        {paper && row('Заниматься самому', 'Выбрать занятие', 'book', () => setSelf(true))}
      </>}
    </>}
    {error && <Notice message={error} retry={() => { refreshProfile(); refreshEntry(); }} />}
    <nav className="fh-nav" aria-label="Детские разделы"><button onClick={view.map}><Icon name="map" />Карта</button>
      <button onClick={mailbox} aria-current={view.page === 'tasks' ? 'page' : undefined}><Icon name={paper ? 'mail' : 'flag'} />{label}</button>
      <button onClick={view.collection}><Icon name="bookmark" />Коллекция</button></nav>
  </div>;
}
