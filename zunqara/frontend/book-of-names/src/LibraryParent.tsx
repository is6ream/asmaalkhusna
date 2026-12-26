import { useState, type ReactNode } from 'react';
import type { Child, Course, Lesson, Progress, Report } from './api';
import { Icon } from './ui';
import { serviceNames } from './family-types';
import { dateLabel, dayIn } from './ParentReports';
import { platformArt } from './platform-theme';
import { libraryArt } from './LibraryShell';
import './library-parent.css';

export type LibrarySection = 'diary' | 'course' | 'assignments' | 'report' | 'profile' | 'devices' | 'inbox';
export type LibraryNavigation = { section: LibrarySection; open: (section: LibrarySection) => void };
type Status = 'Назначено' | 'В работе' | 'Выполнено' | 'Снято';
export type LibraryTask = {
  id: string; title: string; description: string; status: Status; due: string | null;
  sortDate?: string | null; children?: ReactNode; onResult?: () => void;
};

const courseCover = (course: Course) => course.code === 'letters' || course.code === 'names'
  ? libraryArt(course.code + '-cover.jpg') : platformArt('book.webp');

export function LibraryBack({ onClick }: { onClick: () => void }) {
  return <button type="button" className="plain library-parent-back" onClick={onClick}><Icon name="back" />К дневнику семьи</button>;
}

export function LibraryChildren({ items, child, choose }: { items: Child[]; child: Child; choose: (id: string) => void }) {
  return <div className="library-parent-children" role="group" aria-label="Выбор ребёнка">
    {items.map(item => <button key={item.id} type="button" aria-pressed={item.id === child.id} onClick={() => choose(item.id)}>
      <span className="library-parent-initial" aria-hidden="true">{Array.from(item.displayName)[0]?.toLocaleUpperCase('ru')}</span>
      <strong>{item.displayName}</strong>{item.id === child.id && <Icon name="check" />}
    </button>)}
  </div>;
}

export function LibraryDiary({ progress, active, selectedByParent, tasks, latest, zone, nav, compose, children }: {
  progress?: Progress; active?: Course | null; selectedByParent: boolean; tasks: LibraryTask[];
  latest?: Report['items'][number]; zone: string; nav: LibraryNavigation; compose: () => void;
  children?: ReactNode;
}) {
  const activeTask = tasks.find(task => task.status === 'Назначено' || task.status === 'В работе');
  return <>
    <button type="button" className="library-parent-course library-parent-current" onClick={() => nav.open('course')}>
      <img src={active ? courseCover(active) : platformArt('book.webp')} alt="" />
      <span><small>Курс при входе</small><strong>{active?.title ?? 'Выбрать курс'}</strong>
        <small>{!selectedByParent ? active ? 'Выбран ребёнком · можно изменить' : 'Ребёнок может выбрать курс сам.' :
          `Пройдено ${progress?.completedCount ?? 0} из ${progress?.availableCount ?? 0}`}</small></span><Icon name="next" />
    </button>
    <section className="library-parent-block">
      <h2>Открытое задание</h2>
      <button type="button" className="library-parent-row" onClick={() => nav.open('assignments')}
        aria-label={activeTask ? activeTask.title + ' · ' + activeTask.status + ' · Задания и история' : 'Задания и история'}>
        <i><Icon name="mail" /></i><span><strong>{activeTask?.title ?? 'Сейчас нет открытых заданий'}</strong>
          <small>{activeTask ? activeTask.status + (activeTask.due ? ' · до ' + dateLabel(activeTask.due) : '') : 'Задания и история'}</small></span><Icon name="next" />
      </button>
    </section>
    <section className="library-parent-block">
      <h2>Последнее занятие</h2>
      <button type="button" className="library-parent-row" data-done={!!latest} onClick={() => nav.open('report')}>
        <i><Icon name={latest ? 'check' : 'calendar'} /></i><span><strong>{latest?.serviceTitle || latest?.title || 'За неделю занятий пока нет'}</strong>
          <small>{latest ? (latest.serviceKind ? serviceNames[latest.serviceKind] + ' · ' : '') +
            'Выполнено · ' + dateLabel(dayIn(zone, new Date(latest.recordedAt))) : 'Открыть отчёт'}</small></span><Icon name="next" />
      </button>
    </section>
    <button type="button" className="primary" onClick={compose}>Дать задание <Icon name="next" /></button>
    {children}
  </>;
}

export function LibraryCoursePicker({ courses, progress, active, selected, courseSaved, choose, save, busy, compose }: {
  courses: Course[]; progress: Progress[]; active?: Course | null; selected?: Course;
  courseSaved: boolean; choose: (course: Course) => void; save: () => void; busy: boolean;
  compose: (lesson: Lesson, courseId: string) => void;
}) {
  const activeProgress = progress.find(item => item.course.courseId === active?.courseId);
  const started = activeProgress?.units.find(item => item.status === 'started');
  const current = activeProgress?.units.find(item => item.status !== 'completed') ?? activeProgress?.units[0];
  return <>
    <div className="library-parent-course-list" role="group" aria-label="Курс при входе ребёнка">
      {courses.map(course => {
        const picked = selected?.courseId === course.courseId;
        const stats = progress.find(item => item.course.courseId === course.courseId);
        const running = stats?.units.find(item => item.status === 'started');
        const collection = running?.collection;
        const label = courseSaved && picked ? 'Открывается при входе' : collection && course.code === 'names'
          ? `${running?.lesson.title} · ${collection.found} из ${collection.total} благ`
          : running ? running.lesson.title + ' · в процессе'
          : stats?.completedCount ? `Пройдено ${stats.completedCount} из ${stats.availableCount}`
          : stats?.units[0] ? stats.units[0].lesson.title + ' · можно начать' : 'Уроки готовятся';
        return <button key={course.courseId} type="button" className="library-parent-course"
          aria-pressed={picked} data-saved={courseSaved && picked} disabled={busy} onClick={() => choose(course)}>
          <img src={courseCover(course)} alt="" />
          <span><strong>{course.title}</strong><small>{label}</small></span>
          <i className="library-course-check" aria-hidden="true">{picked && <Icon name="check" />}</i>
        </button>;
      })}
    </div>
    {!courseSaved && selected && <div className="library-course-message"><Icon name="book" /><div>
        <strong>При входе откроется курс «{selected.title}»</strong>
        {active && active.courseId !== selected.courseId && <p>{started?.collection && active.code === 'names'
          ? `В курсе «${active.title}» сохранится прогресс: ${started.collection.found} из ${started.collection.total} найденных благ.`
          : 'Прогресс в предыдущем курсе сохранится.'}</p>}
      </div></div>}
    {!courseSaved && <button type="button" className="primary" disabled={!selected || busy} onClick={save}>
      Выбрать курс <Icon name="next" />
    </button>}
    {courseSaved && active && current && <section className="panel stack library-parent-course-next">
      <h2>{current.lesson.ordinal === 1 && current.status === 'available' ? 'Первое задание' : 'Урок для задания'}</h2>
      <div><i><Icon name="book" /></i><span><strong>{current.lesson.title}</strong>
        <small>Урок {current.lesson.ordinal}{current.lesson.code === 'ar-rahman' ? ' · Милостивый' : ''}</small></span></div>
      <button type="button" className="primary" onClick={() => compose(current.lesson, active.courseId)}>Назначить урок <Icon name="next" /></button>
    </section>}
  </>;
}

export function LibraryAssignments({ tasks, compose, children }: {
  tasks: LibraryTask[]; compose: () => void; children?: ReactNode;
}) {
  const [filter, setFilter] = useState('Все');
  const filtered = tasks.filter(task => filter === 'Все' || (filter === 'Выполненные'
    ? task.status === 'Выполнено' : task.status === 'Назначено' || task.status === 'В работе'));
  return <>
    <div className="library-parent-filters" role="group" aria-label="Статус задания">
      {['Все', 'Активные', 'Выполненные'].map(label => <button key={label} type="button" aria-pressed={filter === label}
        onClick={() => setFilter(label)}>{label}</button>)}
    </div>
    {filtered.length === 0 && <p className="panel">{filter === 'Все' ? 'Писем и заданий пока нет.' : 'Заданий с таким статусом пока нет.'}</p>}
    {filtered.map(task => <details className="library-parent-task" key={task.id}>
      <summary className="library-parent-row" data-done={task.status === 'Выполнено'}>
        <i><Icon name={task.status === 'Выполнено' ? 'check' : 'mail'} /></i><span><strong>{task.title}</strong>
          <small>{task.description}{task.due ? ' · до ' + dateLabel(task.due) : ''}</small></span>
        <small className="library-task-status" data-status={task.status}>{task.status}</small><Icon name="next" />
      </summary>
      <div className="library-parent-task-body stack">
        {task.children}
        {task.onResult && <button type="button" className="secondary" onClick={task.onResult}>Посмотреть результат</button>}
        {!task.children && !task.onResult && <p>{task.status === 'Снято' ? 'Это задание больше не показывается ребёнку.' :
          'Завершённые занятия можно посмотреть в отчёте.'}</p>}
      </div>
    </details>)}
    {children}
    <button type="button" className="primary" onClick={compose}>Дать задание <Icon name="next" /></button>
  </>;
}
