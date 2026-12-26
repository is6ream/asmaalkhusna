import { useState, type ReactNode } from 'react';
import type { Api, Child, Course, Lesson, Report } from './api';
import { serviceNames, type ServiceKind, type ServicePage } from './family-types';
import { Icon, Notice, useAction } from './ui';

export const dateLabel = (iso: string) => new Date(iso.slice(0, 10) + 'T12:00:00Z')
  .toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' });
export const dayIn = (zone: string, value: Date) => new Intl.DateTimeFormat('sv-SE', {
  timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
}).format(value);

function dateOffset(date: string, days: number) {
  const result = new Date(date + 'T12:00:00Z');
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

function projectReport(first: Report, items: Report['items']): Report {
  return { ...first, items, nextCursor: null,
    newLessonCount: items.filter(item => item.category === 'lesson' && !item.repeat).length,
    lessonAttemptCount: items.filter(item => item.category === 'lesson' || item.serviceKind === 'review').length,
    serviceSessionCount: items.filter(item => item.category === 'service').length,
    homePracticeCount: items.filter(item => item.category === 'home').length,
  };
}

function reportScope(lessons: Lesson[]) {
  const activities = new Set(lessons.map(lesson => lesson.activityId));
  const titles = new Set(lessons.map(lesson => lesson.title));
  return (item: Report['items'][number]) => item.activityId ? activities.has(item.activityId) : titles.has(item.title);
}

export async function familyReport(api: Api, childId: string, scopedLessons: Lesson[],
  signal?: AbortSignal, through?: string): Promise<Report> {
  const first = await api.report(childId, signal, through);
  if (__PLATFORM__) return first;
  const inScope = reportScope(scopedLessons);
  const items = first.items.filter(inScope);
  let cursor = first.nextCursor;
  while (cursor) {
    const page = await api.report(childId, signal, first.throughDate, cursor);
    items.push(...page.items.filter(inScope));
    cursor = page.nextCursor;
  }
  return projectReport(first, items);
}

async function reportPeriod(api: Api, child: string, lessons: Lesson[], from: string, through: string) {
  if (!from || !through || from > through || dateOffset(through, -92) > from) {
    throw new Error('Укажите период до 93 дней. Дата начала должна быть раньше даты окончания или совпадать с ней.');
  }
  const first = await familyReport(api, child, lessons, undefined, through);
  const items: Report['items'] = [];
  let window = first;
  for (;;) {
    items.push(...window.items);
    let cursor = window.nextCursor;
    while (cursor) {
      const page = await api.report(child, undefined, window.throughDate, cursor);
      items.push(...page.items);
      cursor = page.nextCursor;
    }
    if (window.fromDate <= from) break;
    window = await familyReport(api, child, lessons, undefined, dateOffset(window.fromDate, -1));
  }
  return projectReport({ ...first, fromDate: from },
    items.filter(item => dayIn(first.timeZone, new Date(item.recordedAt)) >= from));
}

export function Reports({ api, child, report, courseLessons, courses, refresh, services, onError, library, childPicker, initialItem, initialReport }: {
  api: Api; child: Child; report: Report; courses: Course[]; courseLessons: Record<string, Lesson[]>;
  services: ServicePage; refresh: () => void; onError: (error: unknown) => void;
  library?: boolean; childPicker?: ReactNode; initialItem?: string; initialReport?: Report;
}) {
  const [picked, setPicked] = useState(initialReport);
  const [activity, setActivity] = useState<'all' | 'lesson' | 'service' | 'home'>('all');
  const [course, setCourse] = useState('all');
  const [period, setPeriod] = useState<'week' | 'today' | 'date'>('week');
  const [from, setFrom] = useState('');
  const [through, setThrough] = useState('');
  const [servicePage, setServicePage] = useState<ServicePage>();
  const action = useAction(onError);
  const showing = picked ?? report;
  const fullServices = servicePage ?? services;
  const inCourse = reportScope(courseLessons[course] ?? []);
  const items = showing.items.filter(item => (activity === 'all' || item.category === activity) &&
    (course === 'all' || inCourse(item)) &&
    (period !== 'today' || dayIn(showing.timeZone, new Date(item.recordedAt)) === showing.throughDate));
  const filtered = activity !== 'all' || course !== 'all' || period === 'today';
  const totals = filtered ? projectReport(showing, items) : showing;
  const heading = period === 'today' ? 'Отчёт за сегодня' :
    period === 'date' && picked ? 'Отчёт за выбранный период' : 'Отчёт за неделю';
  const dateRange = period === 'today' ? dateLabel(showing.throughDate) :
    dateLabel(showing.fromDate) + ' — ' + dateLabel(showing.throughDate);
  const periodControl = <label className="field">{!library && 'Период'}
    <select aria-label="Период" value={period} disabled={action.busy} onChange={event => {
      setPeriod(event.currentTarget.value as typeof period); setPicked(undefined); action.clear();
    }}><option value="week">Неделя</option><option value="today">Сегодня</option><option value="date">Свой период</option></select>
  </label>;
  const refreshReport = () => {
    setServicePage(undefined);
    if (!library) { setPicked(undefined); setPeriod('week'); refresh(); return; }
    void action.run(async () => {
      if (period === 'date' && picked) {
        setPicked(await reportPeriod(api, child.id, Object.values(courseLessons).flat(), picked.fromDate, picked.throughDate));
      } else {
        const pastWeek = period === 'week' && picked && picked.throughDate < report.throughDate ? picked.throughDate : undefined;
        setPicked(await familyReport(api, child.id, Object.values(courseLessons).flat(), undefined, pastWeek));
      }
    });
  };
  return <section className={library ? 'stack library-parent-report' : 'stack'}>
    {library ? <><h1>{heading}</h1>{childPicker}
      <div className="library-report-period"><p className="muted">{dateRange}</p>{periodControl}</div></> :
      <><div className="section-heading"><h2>{heading}</h2>
        <button className="plain" onClick={refreshReport}>Обновить отчёт</button></div>
        <div className="field-pair">{periodControl}</div></>}
    {period === 'date' && <form className="stack" onSubmit={event => {
      event.preventDefault();
      void action.run(async () => setPicked(await reportPeriod(api, child.id,
        Object.values(courseLessons).flat(), from || report.fromDate, through || report.throughDate)));
    }}>
      <div className="field-pair">
        <label className="field">Начало периода<input type="date" required min="2000-01-07" max={through || report.throughDate}
          value={from || report.fromDate} onChange={event => setFrom(event.currentTarget.value)} /></label>
        <label className="field">Конец периода<input type="date" required min={from || '2000-01-07'} max={report.throughDate}
          value={through || report.throughDate} onChange={event => setThrough(event.currentTarget.value)} /></label>
      </div>
      <button className="secondary" disabled={action.busy}>Показать период</button>
    </form>}
    {!library && <p className="muted">{dateRange}</p>}
    <div className="stats">
      <div className="panel"><strong>{totals.newLessonCount}</strong><span>Новых уроков</span></div>
      <div className="panel"><strong>{totals.serviceSessionCount}</strong>
        <span>Занятий в сервисах</span></div>
      {library && <div className="panel"><strong>{totals.homePracticeCount}</strong><span>Практика дома</span></div>}
    </div>
    {filtered && showing.nextCursor && <small className="muted">Показатели по загруженным занятиям</small>}
    <div className="field-pair">
      <label className="field">Курс<select aria-label="Курс" value={course} onChange={event => setCourse(event.currentTarget.value)}>
        <option value="all">Все курсы</option>{courses.map(item => <option key={item.courseId} value={item.courseId}>{item.title}</option>)}
      </select></label>
      <label className="field">Вид занятия<select aria-label="Вид занятия" value={activity} onChange={event => setActivity(event.currentTarget.value as typeof activity)}>
        <option value="all">Все занятия</option><option value="lesson">Уроки</option><option value="service">Сервисы</option>
        <option value="home">Практика дома</option></select></label>
    </div>
    <ReportList items={items} filtered={filtered || period === 'date'} more={Boolean(showing.nextCursor)}
      library={library} zone={showing.timeZone} initialItem={initialItem} />
    {showing.nextCursor && <button className="secondary" disabled={action.busy} onClick={() => void action.run(async () => {
      const more = await api.report(child.id, undefined, showing.throughDate, showing.nextCursor!);
      setPicked({ ...more, items: [...showing.items, ...more.items] });
    })}>Показать ещё занятия</button>}
    <details className="panel stack">
      <summary>История сервисов</summary>
      <div className="report-service-history">
        {(Object.keys(serviceNames) as ServiceKind[]).map(kind => <p key={kind}>{serviceNames[kind]} · {fullServices.completedCounts[kind]}</p>)}
        {fullServices.items.filter(item => item.status === 'complete').map(item =>
          <p key={item.id}>{serviceNames[item.kind]} · {item.audio?.alt || item.title}{item.completedAt && ' · ' + dateLabel(item.completedAt)}</p>)}
        {fullServices.nextOffset !== null && <button className="secondary" disabled={action.busy} onClick={() => void action.run(async () => {
          const next = await api.serviceReport(child.id, undefined, {
            offset: fullServices.nextOffset!, courseId: __PLATFORM__ ? undefined : courses[0]?.courseId,
          });
          setServicePage({ ...next, items: [...fullServices.items, ...next.items] });
        })}>Показать ещё сервисы</button>}
      </div>
    </details>
    {library && <button className="plain library-parent-link" disabled={action.busy} onClick={refreshReport}>Обновить отчёт</button>}
    <small className="muted">Обновлено {new Date(showing.asOf).toLocaleTimeString('ru-RU', {
      hour: '2-digit', minute: '2-digit', timeZone: showing.timeZone,
    })}</small>
    {action.error && <Notice message={action.error} />}
  </section>;
}

function ReportList({ items, filtered, more, library, zone, initialItem }: {
  items: Report['items']; filtered: boolean; more: boolean; library?: boolean; zone: string; initialItem?: string;
}) {
  if (!items.length) return <p className="panel">{more ? 'На этой странице подходящих занятий нет.' : filtered
    ? 'По выбранным условиям занятий нет.' : library ? 'За эту неделю занятий пока нет.' :
      'За эту неделю завершённых уроков пока нет.'}</p>;
  return <>{items.map(item => <details className="panel report-item" data-category={item.category}
    key={item.category + '/' + item.id} open={item.id === initialItem || undefined}>
    {library ? <summary className="library-parent-row" data-done={item.category === 'lesson'}>
      <i><Icon name={item.category === 'lesson' ? 'check' : item.serviceKind === 'audio' ? 'headphones' : 'book'} /></i>
      <span><strong>{item.serviceTitle || item.title}</strong><small>{item.serviceKind ? serviceNames[item.serviceKind] :
        item.repeat ? 'Повторение' : 'Первое прохождение'} · {dateLabel(dayIn(zone, new Date(item.recordedAt)))}</small></span><Icon name="next" />
    </summary> : <summary><strong>{item.title}</strong><span>{item.serviceKind ? serviceNames[item.serviceKind] :
      item.source === 'parent_assignment' ? 'Задание родителя' : 'Самостоятельно'}</span></summary>}
    {library && <small className="library-report-source">{item.source === 'guardian_mark' ? 'Подтверждено родителем' :
      item.source === 'parent_assignment' ? 'Задание родителя' : 'Самостоятельно'}</small>}
    {!library && <p>{item.category === 'lesson' ? item.repeat ? 'Повторение' : 'Первое прохождение' :
      item.source === 'guardian_mark' ? 'Подтверждено родителем' : 'Занятие завершено'} · {dateLabel(item.recordedAt)}</p>}
    {item.answers.length > 0 && <ul>
      {item.answers.map((answer, index) => <li key={index}>
        {answer.stepId === 'thanks' ? 'Выбор благодарности — ' : ''}{answer.choiceLabel}
        {answer.assisted && <small> · с подсказкой</small>}
      </li>)}
    </ul>}
  </details>)}</>;
}
