import { useEffect, useState } from 'react';
import { ApiError, type Api, type Attempt, type Course, type Entry } from './api';
import type { OpenChildAccount } from './account-types';
import { Learner } from './Learner';
import { LibraryHeader, libraryArt } from './LibraryShell';
import { Letters } from './Letters';
import { canDownload } from './offline/files';
import { savedLesson } from './offline/store';
import { platformArt, type PlatformTheme } from './platform-theme';
import { Header, Icon, Notice, useAction, useResource } from './ui';

type Props = {
  api: Api; profile: string; device: string; onError: (error: unknown) => void; logout: () => void;
  theme: PlatformTheme; onTheme: (theme: PlatformTheme) => void; backToMode: () => void; openProfile: OpenChildAccount;
};

export function PlatformChild(props: Props) {
  const { api, profile, device, onError } = props;
  const entry = useResource(api.entry, onError);
  const [last, setLast] = useState<Entry>();
  const [cached, setCached] = useState<Entry>();
  const [started, setStarted] = useState<{ planVersion: number; attempt: Attempt }>();

  useEffect(() => {
    const result = entry.result;
    if (result) setLast(previous => previous && previous.plan.version > result.plan.version ? previous : result);
  }, [entry.result]);
  useEffect(() => {
    let current = true;
    if (canDownload) void savedLesson(profile + '/' + device).then(record => {
      if (current) setCached(record?.entry);
    }).catch(() => undefined);
    function refresh() { if (navigator.onLine && document.visibilityState === 'visible') entry.refresh(); }
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      current = false;
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [profile, device, entry.refresh]);

  const live = entry.result;
  const selected = live && (!last || live.plan.version >= last.plan.version) ? live : last ?? cached;
  const course = selected?.plan.activeCourse;
  const initialAttempt = started && started.planVersion === selected?.plan.version ? started.attempt : undefined;
  const canChoose = (selected?.plan.selection === 'default' || selected?.plan.selection === 'none') &&
    selected.nextAction?.kind !== 'resume' && !selected.progress?.completedCount && !selected.assignments.length;
  if (selected && canChoose && (live || (!cached && navigator.onLine))) {
    return <CoursePicker {...props} version={selected.plan.version} refresh={entry.refresh}
      onStarted={(state, attempt) => {
        if (attempt) setStarted({ planVersion: state.plan.version, attempt });
        setLast(state);
        window.scrollTo(0, 0);
      }} />;
  }
  if (course?.code === 'letters' && selected) {
    return <Letters {...props} entry={selected} initialAttempt={initialAttempt} refresh={entry.refresh} />;
  }
  if (course?.code === 'names') {
    return <Learner {...props} platformTheme={props.theme} initialAttempt={initialAttempt} />;
  }
  return <main className="phone platform">
    <Header title="Zungara" back={props.backToMode} />
    <div className="screen stack">
      <h1>Мой курс</h1>
      {entry.error ? <Notice message={navigator.onLine ? entry.error : 'Для первого открытия курса подключись к интернету.'} retry={entry.refresh} />
        : <p role="status">Открываем твой курс…</p>}
    </div>
  </main>;
}

function CoursePicker({ api, onError, openProfile, backToMode, version, refresh, onStarted, theme }: Props & {
  version: number; refresh: () => void; onStarted: (entry: Entry, attempt?: Attempt) => void;
}) {
  const courses = useResource(api.courses, onError);
  const account = useResource(api.account, onError);
  const action = useAction(onError);
  const displayName = account.result?.displayName;
  const profileLabel = displayName && displayName !== 'Путешественник' ? displayName : 'Профиль';

  function choose(course: Course) {
    void action.run(async () => {
      try {
        await api.selectOwnCourse(course.courseId, version);
        const state = await api.entry();
        const next = state.nextAction;
        const attempt = state.plan.selection === 'child' && state.plan.activeCourse?.courseId === course.courseId &&
          next?.kind === 'lesson' ? await api.start(next.lesson, null) : undefined;
        onStarted(state, attempt);
      } catch (error) {
        if (error instanceof ApiError && ['parent_course_selected', 'version_conflict'].includes(error.code)) refresh();
        throw error;
      }
    });
  }

  const library = theme === 'library';
  return <main className={'phone platform child-course-picker' + (library ? ' library-catalog-shell' : '')}>
    {library ? <LibraryHeader name={displayName} child profile={() => openProfile('platform')} /> : <Header title="Zungara" end={<button type="button" className="plain child-course-profile" aria-label="Мой профиль"
      disabled={action.busy} onClick={() => openProfile('platform')}>
      <span>{profileLabel}</span><Icon name="person" />
    </button>} />}
    <div className="platform-content stack">
      <button type="button" className="plain child-course-back" disabled={action.busy} onClick={backToMode}>
        <Icon name="back" />К выбору режима</button>
      <h1>Выбери курс</h1>
      {!courses.result && !courses.error && <p role="status">Загружаем курсы…</p>}
      {courses.error && <Notice message={courses.error} retry={courses.refresh} />}
      {courses.result?.length === 0 && <p>Курсы пока недоступны.</p>}
      {!!courses.result?.length && <section className="child-course-list" aria-label="Доступные курсы">
        {courses.result.map(course => <article key={course.courseId} className="child-course-card" data-course={course.code}>
          <img src={library ? libraryArt(course.code === 'letters' ? 'letters-cover.jpg' : 'names-cover.jpg') :
            platformArt(course.code === 'letters' ? 'library-course-letters.jpg' : 'library-course-names.jpg')} alt="" />
          <div className="child-course-copy">
            <h2>{course.title}</h2>
            {course.firstLessonTitle && <p>Первый урок · {course.firstLessonTitle}</p>}
            <button type="button" className="primary" aria-label={'Начать урок · ' + course.title}
              disabled={action.busy} onClick={() => choose(course)}>Начать урок <Icon name="next" /></button>
          </div>
        </article>)}
      </section>}
      {action.error && <Notice message={action.error} />}
    </div>
  </main>;
}
