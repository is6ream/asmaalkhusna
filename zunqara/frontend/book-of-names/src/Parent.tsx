import { familyActivity } from './FamilyActivity';
import './child-family.css';
import { useCallback, useEffect, useLayoutEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError, type Api, type Assignment, type Child, type Course, type Family, type Lesson } from './api';
import { ChildProfile, Devices, Inbox } from './FamilyAccess';
import { FamilyLinks } from './FamilyLinks';
import { dayIn, dateLabel, familyReport, Reports } from './ParentReports';
import { serviceNames, type ServiceKind, type ServiceRun } from './family-types';
import { LibraryAssignments, LibraryBack, LibraryChildren, LibraryCoursePicker, LibraryDiary,
  type LibraryNavigation, type LibrarySection, type LibraryTask } from './LibraryParent';
import { PlatformTabs, type PlatformTab } from './PlatformTabs';
import { Header, Icon, Notice, useAction, useResource } from './ui';
import { LibraryHeader, libraryArt } from './LibraryShell';
import type { InboxItem } from './family-types';

const assignmentStatus = {
  pending: 'Назначено', in_progress: 'В работе', fulfilled: 'Выполнено', cancelled: 'Снято',
} as const satisfies Record<Assignment['status'], LibraryTask['status']>;
const serviceStatus = { pending: 'Назначено', active: 'В работе', complete: 'Выполнено', cancelled: 'Снято' } as const;
const assignService: Record<ServiceKind, string> = {
  review: 'Назначить повторение', audio: 'Назначить аудиоисторию',
  world: 'Назначить прогулку', home: 'Назначить практику дома',
};

export type FamilyJump = { section?: 'inbox'; childId?: string; courseId?: string; lessonId?: string };
type EmptyAction = 'add' | 'link';
type Props = { api: Api; onError: (error: unknown) => void; logout: () => void; openProfile: () => void; back?: () => void;
  initialJump?: FamilyJump;
  library?: boolean; openPlatformTab?: (tab: Exclude<PlatformTab, 'family'>) => void };
type CourseLessons = Record<string, Lesson[]>;

export function Parent({ api, onError, logout, openProfile, back, library, openPlatformTab, initialJump }: Props) {
  const boot = useCallback(async (signal: AbortSignal) => {
    const [families, available] = await Promise.all([api.families(signal), api.courses(signal)]);
    const courses = __PLATFORM__ ? available : available.filter(item => item.code === 'names');
    const entries = await Promise.all(courses.map(async course => [course.courseId, await api.lessons(course.releaseId, signal)] as const));
    return { families, courses, lessons: Object.fromEntries(entries) as CourseLessons };
  }, [api]);
  const dashboard = useResource(boot, onError);
  const action = useAction(onError);
  const [picked, setPicked] = useState('');
  const family = dashboard.result?.families.find(item => item.id === picked) ?? dashboard.result?.families[0];
  const [writing, setWriting] = useState(Boolean(initialJump?.lessonId));
  const [section, setSection] = useState<LibrarySection>(initialJump?.section ?? 'diary');
  const [emptyAction, setEmptyAction] = useState<EmptyAction>();
  function createFamily(next?: EmptyAction) {
    void action.run(async () => {
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
      const nextFamily = await api.family(timeZone);
      setPicked(nextFamily.id);
      setEmptyAction(next);
      setSection('diary');
      dashboard.refresh();
    });
  }
  const nav: LibraryNavigation | undefined = library ? { section, open: next => {
    setSection(next); setWriting(false); window.scrollTo(0, 0);
  } } : undefined;
  const loadAccount = useCallback((signal: AbortSignal) => library
    ? api.account(signal) : Promise.resolve(undefined), [api, library]);
  const account = useResource(loadAccount, onError);
  return <main className={library ? 'phone platform parent library-parent' : __PLATFORM__ ? 'phone platform parent' : 'phone parent'}>
    {nav ? <LibraryHeader name={account.result?.displayName} profile={openProfile}
      notifications={() => nav.open(section === 'inbox' ? 'diary' : 'inbox')} /> : <Header title={writing ? 'Семья' : __PLATFORM__ ? 'Zungara' : 'Книга имён'} back={writing ? () => setWriting(false) : back}
      end={!writing && <div className="account-header-actions">
        <button className="icon-button" aria-label="Мой профиль" onClick={openProfile}><Icon name="person" /></button>
        {!__PLATFORM__ && <button className="plain" onClick={logout}>Выйти</button>}
      </div>} />}
    <div className="parent-content stack">
      {!nav && !writing && <header className="page-title"><h1>Моя семья</h1><p>{__PLATFORM__ ? 'Курсы, письма и прогресс каждого ребёнка' : 'Задания и прогресс детей'}</p></header>}
      {dashboard.error && <Notice message={dashboard.error} retry={dashboard.refresh} />}
      {action.error && <Notice message={action.error} />}
      {!dashboard.result && !dashboard.error && <p role="status">Загружаем семейный кабинет…</p>}
      {dashboard.result && !family && (nav ? section === 'inbox' ? <>
        <LibraryBack onClick={() => nav.open('diary')} /><h1>Уведомления</h1>
        <p>Уведомления о занятиях появятся после подключения детского профиля.</p>
      </> : <LibraryFamilyEmpty onConnect={() => createFamily('link')} onCreate={() => createFamily('add')} busy={action.busy} /> :
        <section className="panel stack">
          <h2>Семейный дневник</h2>
          <p>Создайте семью, чтобы добавить ребёнка и назначить ему урок.</p>
          <button className="primary" disabled={action.busy} onClick={() => createFamily()}>Создать семью</button>
        </section>)}
      {dashboard.result && family && <>
        {!writing && dashboard.result.families.length > 1 && <label className="field">Семья
          <select aria-label="Семья" value={family.id} onChange={event => { setPicked(event.currentTarget.value); nav?.open('diary'); }}>
            {dashboard.result.families.map((item, index) =>
              <option key={item.id} value={item.id}>Семья {index + 1}</option>)}
          </select>
        </label>}
        <FamilyDashboard key={family.id} writing={writing} setWriting={setWriting} family={family} courses={dashboard.result.courses} lessons={dashboard.result.lessons}
          api={api} onError={onError} nav={nav} initialJump={initialJump} emptyAction={emptyAction} />
      </>}
    </div>
    {nav && openPlatformTab && <PlatformTabs current="family" theme="library"
      select={tab => tab === 'family' ? nav.open('diary') : openPlatformTab(tab)} />}
  </main>;
}

function LibraryFamilyEmpty({ onConnect, onCreate, busy }: { onConnect: () => void; onCreate: () => void; busy?: boolean }) {
  return <>
    <h1>Моя семья</h1>
    <article className="library-family-empty">
      <img alt="" src={libraryArt('family-cover.jpg')} />
      <div><h2>Пока нет детских профилей</h2>
        <p>Подключите профиль ребёнка, чтобы отправлять задания и видеть результаты его занятий.</p></div>
    </article>
    <button className="primary" disabled={busy} onClick={onConnect}><Icon name="scan" />Подключить по QR-коду или ID</button>
    <button className="secondary library-empty-create" disabled={busy} onClick={onCreate}><Icon name="plus" />Создать детский профиль</button>
  </>;
}

function FamilyDashboard({ api, onError, family, courses, lessons, writing, setWriting, nav, initialJump, emptyAction }: Pick<Props, 'api' | 'onError'> & {
  initialJump?: FamilyJump; emptyAction?: EmptyAction;
  family: Family; courses: Course[]; lessons: CourseLessons; writing: boolean; setWriting: (open: boolean) => void; nav?: LibraryNavigation;
}) {
  const load = useCallback((signal: AbortSignal) => api.children(family.id, signal), [api, family.id]);
  const children = useResource(load, onError);
  const action = useAction(onError);
  const [selected, setSelected] = useState(initialJump?.childId ?? '');
  const [adding, setAdding] = useState(emptyAction === 'add');
  const [noticeResult, setNoticeResult] = useState<InboxItem>();
  const [classicInbox, setInbox] = useState(false);
  const inbox = nav ? nav.section === 'inbox' : classicInbox;
  const [linking, setLinking] = useState(emptyAction === 'link');
  const child = children.result?.find(child => child.id === selected) ?? children.result?.[0];

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const name = String(values.get('name') ?? '').trim();
    const age: Child['ageBand'] = values.get('age') === '3-5' ? '3-5' : values.get('age') === '9-11' ? '9-11' : '6-8';
    if (!name) return;
    void action.run(async () => {
      const newChild = await api.addChild(family.id, name, age, String(values.get('avatar') ?? 'bird'));
      setSelected(newChild.id);
      setAdding(false);
      children.refresh();
    });
  }

  const chooseChild = (id: string) => { setSelected(id); setAdding(false); setNoticeResult(undefined); };
  const showEmpty = nav?.section === 'diary' && Boolean(children.result) && !child && !adding && !linking;
  const childPicker = nav && child ? <LibraryChildren items={children.result ?? []} child={child} choose={chooseChild} /> : undefined;
  const settingsVisible = !nav || nav.section === 'profile' || (nav.section === 'diary' && (!child || linking));
  const childControls = children.result && !inbox && !writing && settingsVisible && !showEmpty && <section className="stack">
    <div className="section-heading"><h2>Дети</h2>
      <button className="plain" aria-expanded={linking} onClick={() => setLinking(open => !open)}>Подключить ребёнка</button>
    </div>
    {linking && <FamilyLinks api={api} familyId={family.id} onError={onError} reloadChildren={children.refresh} />}
    {!nav && children.result.length > 0 ? <div className="children-picker" aria-label="Выбор ребёнка">
      {children.result.map(item => <button key={item.id} className="child-chip"
        aria-pressed={child?.id === item.id} onClick={() => chooseChild(item.id)}>
        <span className="avatar">{Array.from(item.displayName)[0]?.toLocaleUpperCase('ru')}</span>
        <span>{item.displayName}<small>{item.ageBand.replace('-', '–')} лет</small></span>
      </button>)}
    </div> : !child && !adding && <p>Подключите профиль ребёнка, чтобы видеть его занятия.</p>}
    {(!nav || !child) && <button className="plain" aria-expanded={adding} onClick={() => setAdding(open => !open)}>
      {adding ? 'Закрыть' : 'Добавить ребёнка'}
    </button>}
    {action.error && <Notice message={action.error} />}
  </section>;
  const addForm = adding && !inbox && !writing && <form className="panel stack" onSubmit={add}>
    <label className="field">Имя ребёнка<input name="name" required maxLength={60} /></label>
    <label className="field">Возраст<select aria-label="Возраст" name="age" defaultValue="6-8"><option value="3-5">3–5 лет</option>
      <option value="6-8">6–8 лет</option>{__ISLANDS__ && <option value="9-11">9–11 лет</option>}</select></label>
    <label className="field">Аватар<select aria-label="Аватар" name="avatar"><option value="bird">Птичка</option>
      <option value="flower">Цветок</option><option value="book">Книга</option></select></label>
    <button className="primary" disabled={action.busy}>Сохранить профиль</button>
    {nav && action.error && <Notice message={action.error} />}
  </form>;
  const startWriting = () => { setWriting(true); window.scrollTo(0, 0); };
  return <>
    {nav && !writing && nav.section !== 'diary' && <LibraryBack onClick={() => nav.open('diary')} />}
    {nav && !writing && nav.section === 'diary' && child && <h1>Дневник семьи</h1>}
    {showEmpty && <LibraryFamilyEmpty onConnect={() => setLinking(true)} onCreate={() => setAdding(true)} />}
    {nav && !writing && nav.section === 'profile' && <><h1>Профиль ребёнка</h1>{childPicker}</>}
    {nav && !writing && nav.section === 'devices' && <><h1>Устройства ребёнка</h1>{childPicker}</>}
    {children.error && <Notice message={children.error} retry={children.refresh} />}
    {!children.result && !children.error && <p role="status">Загружаем профили…</p>}
    {!nav && children.result && !writing && <div className="pair family-tabs">
      <button className="secondary" aria-pressed={!inbox} onClick={() => setInbox(false)}>{__PLATFORM__ ? 'Дети и прогресс' : 'Дневник'}</button>
      <button className="secondary" aria-pressed={inbox} onClick={() => setInbox(true)}>Уведомления</button>
    </div>}
    {children.result && inbox && <Inbox api={api} family={family} children={children.result} onError={onError} library={!!nav}
      onChild={(id, item) => {
        chooseChild(id);
        if (nav) { setNoticeResult(item); nav.open('report'); }
        else setInbox(false);
      }} />}
    {childControls}
    {(!nav || !child || nav.section === 'profile') && addForm}
    {!nav && child && !inbox && !writing && <button className="primary" onClick={startWriting}>Дать задание</button>}
    {nav?.section === 'diary' && !writing && childPicker}
    {child && !inbox && <ChildDashboard key={child.id} api={api} onError={onError} child={child}
      courses={courses} lessons={lessons} family={family} refreshProfile={children.refresh}
      writing={writing} startWriting={startWriting} stopWriting={() => setWriting(false)} recipients={children.result ?? []}
      selectChild={chooseChild} nav={nav} childPicker={childPicker} noticeResult={noticeResult} initialJump={initialJump} />}
    {nav?.section === 'diary' && !writing && child && <>
      <button type="button" className="plain library-parent-link" aria-expanded={adding}
        onClick={() => setAdding(open => !open)}>{adding ? 'Закрыть форму' : 'Добавить ребёнка'}</button>
      {addForm}
      <div className="library-diary-actions">
        <button type="button" className="secondary" onClick={() => nav.open('profile')}>Профиль ребёнка</button>
        <button type="button" className="secondary" onClick={() => nav.open('devices')}>Устройства</button>
        <button type="button" className="secondary" onClick={() => nav.open('assignments')}>Все задания</button>
        <button type="button" className="secondary" onClick={() => nav.open('report')}>Отчёт за неделю</button>
      </div>
    </>}
  </>;
}

function ChildDashboard({ child, courses, lessons, family, api, onError, refreshProfile, writing, startWriting, stopWriting, recipients, selectChild, nav, childPicker, noticeResult, initialJump }: Pick<Props, 'api' | 'onError'> & {
  child: Child; courses: Course[]; lessons: CourseLessons; family: Family; refreshProfile: () => void;
  writing: boolean; startWriting: () => void; stopWriting: () => void; recipients: Child[];
  selectChild: (id: string) => void; nav?: LibraryNavigation; childPicker?: ReactNode;
  noticeResult?: InboxItem; initialJump?: FamilyJump;
}) {
  const load = useCallback(async (signal: AbortSignal) => {
    const [plan, assignments, report, services, byCourse, children] = await Promise.all([
      api.learningPlan(child.id, signal), api.assignments(child.id, signal), familyReport(api, child.id, Object.values(lessons).flat(), signal),
      __PLATFORM__ || courses[0] ? api.serviceReport(child.id, signal, __PLATFORM__ ? {} : { courseId: courses[0].courseId }) :
        Promise.resolve({ items: [], completedCounts: { review: 0, audio: 0, world: 0, home: 0 }, nextOffset: null }),
      Promise.all(courses.map(course => api.progress(child.id, course.courseId, signal))),
      api.children(family.id, signal),
    ]);
    const profile = children.find(item => item.id === child.id);
    return { plan, assignments, report, services, byCourse, theme: profile?.namesTheme, bookOfNamesAllowed: profile?.bookOfNamesAllowed };
  }, [api, child.id, courses, lessons, family.id]);
  const dashboard = useResource(load, onError, Boolean(nav));
  const action = useAction(onError);
  const [pairing, setPairing] = useState<{ code: string; expiresAt: string }>();
  const [copied, setCopied] = useState(false);
  const [actionKind, setActionKind] = useState<'lesson' | ServiceKind>('lesson');
  const [targetCourse, setTargetCourse] = useState(initialJump?.courseId ?? '');
  const [targetLesson, setTargetLesson] = useState(initialJump?.lessonId ?? '');
  const [due, setDue] = useState('');
  const [dueEnabled, setDueEnabled] = useState(false);
  const [preset, setPreset] = useState<{ lesson: Lesson; courseId: string }>();
  const [proposedCourse, setProposedCourse] = useState('');
  const [reportTarget, setReportTarget] = useState<{ id?: string; day?: string } | undefined>(() => noticeResult && ({
    id: noticeResult.id, day: dayIn(family.timeZone, new Date(noticeResult.recordedAt)),
  }));
  const [notice, setNotice] = useState('');
  const [extraServices, setExtraServices] = useState<ServiceRun[]>([]);
  const [serviceOffset, setServiceOffset] = useState<number | null>();
  const [extraAssignments, setExtraAssignments] = useState<Assignment[]>([]);
  const [cursorOverride, setCursorOverride] = useState<string | null | undefined>();
  const data = dashboard.result;
  const activeCourse = data?.plan.activeCourse;
  const defaultCourse = courses.find(course => course.courseId === activeCourse?.courseId) ?? courses[0];
  const course = courses.find(course => course.courseId === targetCourse) ?? defaultCourse;
  const familyNames = course?.code === 'names';
  const letter = familyNames && (data?.theme ?? child.namesTheme ?? 'paper') === 'paper';
  const candidates = course ? lessons[course.courseId] ?? [] : [];
  const completed = new Set(data?.byCourse.flatMap(item => item.units.filter(unit => unit.status === 'completed')
    .map(unit => unit.lesson.activityId)));
  const choices = actionKind === 'lesson' ? candidates : candidates.filter(item =>
    actionKind === 'audio' ? item.code === 'ar-rahman' : completed.has(item.activityId));
  const lesson = choices.find(item => item.activityId === targetLesson) ?? choices[0];
  const assignments = [...(data?.assignments.items ?? []), ...extraAssignments];
  const assigned = assignments.some(item => item.activityId === lesson?.activityId && ['pending', 'in_progress'].includes(item.status));
  const cursor = cursorOverride === undefined ? data?.assignments.nextCursor : cursorOverride;
  const showAssignment = (item: Assignment) => __PLATFORM__ || courses.some(c => lessons[c.courseId].some(l => l.activityId === item.activityId));
  const showService = (item: ServiceRun) => __PLATFORM__ || courses.some(c => lessons[c.courseId].some(l => l.activityId === item.activityId));
  const historicalDay = nav?.section === 'report' ? reportTarget?.day : undefined;
  const loadHistorical = useCallback((signal: AbortSignal) => historicalDay
    ? familyReport(api, child.id, Object.values(lessons).flat(), signal, historicalDay) : Promise.resolve(undefined),
  [api, child.id, historicalDay, lessons]);
  const historical = useResource(loadHistorical, onError);
  const libraryCourse = courses.find(item => item.courseId === proposedCourse) ?? activeCourse ?? undefined;
  const courseSaved = !!libraryCourse && libraryCourse.courseId === activeCourse?.courseId && data?.plan.selection === 'parent';
  const refresh = useCallback(() => {
    setExtraAssignments([]); setCursorOverride(undefined); setExtraServices([]); setServiceOffset(undefined); dashboard.refresh();
  }, [dashboard.refresh]);

  const bookAccess = data?.plan.selection === 'parent' && activeCourse?.code !== 'names' && (
    <label className="panel switch">
      <span><strong>Разрешить «Книгу имён»</strong>
        <small>Ребёнок сможет учить имена в отдельном приложении. На платформе при входе откроется «{activeCourse?.title}».</small>
      </span>
      <input type="checkbox" role="switch" aria-label="Разрешить «Книгу имён»"
        checked={data.bookOfNamesAllowed ?? false} disabled={action.busy}
        onChange={event => {
          const allowed = event.currentTarget.checked;
          void action.run(async () => {
            await api.setChildBookAccess(child.id, allowed);
            setNotice(allowed ? 'Доступ к «Книге имён» открыт.' : 'Доступ к «Книге имён» закрыт.');
            refresh();
          });
        }} />
    </label>
  );

  function compose(preset?: { lesson: Lesson; courseId: string }) {
    setPreset(preset);
    startWriting();
  }
  function selectCourse(id: string) {
    if (!data) return;
    void action.run(async () => {
      try { await api.selectCourse(child.id, id, data.plan.version); }
      catch (error) {
        if (error instanceof ApiError && error.status === 409) refresh();
        throw error;
      }
      setProposedCourse('');
      setNotice('Курс ребёнка изменён.');
      refresh();
    });
  }

  useEffect(() => {
    function refreshVisibleReport() {
      if (navigator.onLine && document.visibilityState === 'visible') refresh();
    }
    document.addEventListener('visibilitychange', refreshVisibleReport);
    window.addEventListener('online', refreshVisibleReport);
    return () => {
      document.removeEventListener('visibilitychange', refreshVisibleReport);
      window.removeEventListener('online', refreshVisibleReport);
    };
  }, [refresh]);

  useLayoutEffect(() => {
    if (!writing) return;
    setNotice('');
    setActionKind('lesson');
    setTargetCourse(preset?.courseId ?? '');
    setTargetLesson(preset?.lesson.activityId ?? '');
    setDue('');
    setDueEnabled(false);
  }, [writing, preset]);

  const librarySection = nav?.section;
  useEffect(() => {
    if (librarySection) setNotice('');
    if (librarySection === 'diary') setReportTarget(undefined);
  }, [librarySection]);
  useEffect(() => {
    if (writing || librarySection === 'diary' || librarySection === 'course' ||
        librarySection === 'assignments' || librarySection === 'report') refresh();
  }, [writing, librarySection, refresh]);

  function assign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!lesson || (nav && dueEnabled && !due)) return;
    void action.run(async () => {
      if (actionKind === 'lesson') await api.assign(child.id, lesson, due || null);
      else await api.assignService(child.id, lesson, actionKind, due || null);
      setNotice((__PLATFORM__ || letter ? 'Письмо отправлено' : 'Задание назначено') + ' · ' + child.displayName + '.');
      stopWriting();
      refresh();
    });
  }

  const requestPairing = () => action.run(async () => {
    setPairing(await api.pairing(child.id)); setCopied(false);
  });

  const activityChoice = (kind: 'lesson' | ServiceKind) => <label key={kind} className="family-choice">
    <input type="radio" name="family-kind" checked={actionKind === kind} onChange={() => setActionKind(kind)} />
    {kind === 'lesson' ? 'Урок' : serviceNames[kind]}
  </label>;

  if (writing) return <div className="stack family-detail">
    {dashboard.error && <Notice message={dashboard.error} retry={refresh} />}
    {!data && !dashboard.error && <p role="status">Открываем занятия…</p>}
    {nav && <LibraryBack onClick={() => nav.open('diary')} />}
    {data && <form className="panel family-lesson stack" onSubmit={assign}>
        <h1>{nav ? 'Назначить задание' : __PLATFORM__ || letter ? 'Новое письмо' : familyNames ? 'Задание для ребёнка' : 'Новое задание'}</h1>
        <fieldset className={nav ? 'library-form-fields' : 'stack'} disabled={action.busy} aria-label="Получатель и занятие">
        <label className="field">Кому<select value={child.id} onChange={event => selectChild(event.currentTarget.value)}>
          {recipients.map(item => <option value={item.id} key={item.id}>{item.displayName}</option>)}</select></label>
        {__PLATFORM__ && <label className="field library-form-course">{nav ? 'Курс' : 'Курс задания'}<select aria-label="Курс задания" value={course?.courseId ?? ''} onChange={event => {
          setTargetCourse(event.currentTarget.value); setTargetLesson('');
        }}>{courses.map(item => <option key={item.courseId} value={item.courseId}>{item.title}</option>)}</select></label>}
        {familyNames && !letter && !__PLATFORM__ ? <fieldset className="stack"><legend>Выберите занятие</legend>
          {(['lesson','review','audio'] as const).map(activityChoice)}
          <details open={actionKind === 'world' || actionKind === 'home' || undefined}>
            <summary>Другие занятия</summary>
            {(['world','home'] as const).map(activityChoice)}
          </details></fieldset> :
        <label className="field">Тип задания<select aria-label="Тип задания" value={actionKind} onChange={event => setActionKind(event.currentTarget.value as typeof actionKind)}>
          <option value="lesson">Урок</option>{Object.entries(serviceNames).map(([kind, label]) =>
            <option key={kind} value={kind}>{label}</option>)}
        </select></label>}
        {lesson && <label className="field">Урок<select aria-label="Урок" value={lesson.activityId} onChange={event => setTargetLesson(event.currentTarget.value)}>
          {choices.map(item => <option key={item.activityId} value={item.activityId}>{item.title}</option>)}</select></label>}
        </fieldset>
        {nav && lesson && <fieldset className="library-due stack">
          <legend>Когда выполнить</legend>
          <div className="library-parent-filters">
            <button type="button" aria-pressed={!dueEnabled} onClick={() => { setDueEnabled(false); setDue(''); }}>Когда удобно</button>
            <button type="button" aria-pressed={dueEnabled} onClick={() => setDueEnabled(true)}>К дате</button>
          </div>
          {dueEnabled && <input aria-label="Срок задания" type="date" required min={dayIn(family.timeZone, new Date())}
            value={due} onChange={event => setDue(event.currentTarget.value)} />}
        </fieldset>}
        {nav && lesson && <div className="library-parent-preview">
          {course?.code === 'letters' || course?.code === 'names' ?
            <img src={libraryArt(course.code + '-cover.jpg')} alt="" /> : <i><Icon name="mail" /></i>}
          <div><strong>Письмо · {child.displayName}</strong>
            <p>{actionKind === 'lesson' ? 'Пройти урок' : serviceNames[actionKind]} «{lesson.title}»{due && ' · до ' + dateLabel(due)}</p></div>
        </div>}
        {!nav && lesson && (__PLATFORM__ ? <div className="family-peek"><small>Письмо для {child.displayName}</small>
          <strong>{lesson.title}</strong><p>{actionKind === 'lesson' ? 'Пройти урок' : serviceNames[actionKind]}</p></div> :
          letter && <div className="family-peek"><small>Так увидит {child.displayName}</small>
            <p>{familyActivity[actionKind].prompt}</p><strong>{lesson.title}</strong></div>)}
        {!nav && lesson && <details><summary>Добавить срок{due ? ' · ' + due : ''}</summary><label className="field">Срок, если нужен<input type="date" min={dayIn(family.timeZone, new Date())} value={due}
          onChange={event => setDue(event.currentTarget.value)} /></label></details>}
        {!lesson && <p>Для выбранного занятия пока нет подходящего урока.</p>}
        {course?.courseId !== activeCourse?.courseId && <small className="muted">Задание появится у ребёнка после выбора этого курса.</small>}
        <button className="primary" disabled={!lesson || action.busy || (assigned && actionKind === 'lesson')}>
          {assigned && actionKind === 'lesson' ? 'Урок уже назначен' : nav ? 'Отправить задание' : __PLATFORM__ || letter ? 'Отправить письмо' : familyNames ? 'Назначить задание' :
            actionKind === 'lesson' ? 'Назначить ' + (lesson?.title ?? 'урок') : assignService[actionKind]}
        </button>
        {lesson && actionKind === 'home' && <button className="secondary" type="button" disabled={action.busy}
          onClick={() => void action.run(async () => {
            const assigned = data.services.items.find(run => run.activityId === lesson.activityId && run.kind === 'home' &&
              ['pending', 'active'].includes(run.status));
            await api.confirmHome(child.id, lesson, assigned?.id ?? null);
            setNotice('Семейная практика подтверждена.'); refresh();
          })}>Мы поговорили</button>}
      </form>}
    {notice && <p className="positive" role="status">{notice}</p>}
    {action.error && <Notice message={action.error} />}
    {!__PLATFORM__ && <button className="plain" onClick={stopWriting}>Вернуться в дневник</button>}
  </div>;

  const report = data && (!historicalDay || historical.result?.throughDate === historicalDay) && <Reports api={api} child={child} report={data.report}
    services={data.services} courseLessons={lessons} courses={courses} refresh={refresh} onError={onError}
    library={Boolean(nav)} childPicker={childPicker} initialItem={reportTarget?.id} initialReport={historical.result} />;
  const profile = <ChildProfile api={api} child={child} onError={onError} saved={refreshProfile} />;
  const devices = <Devices api={api} child={child} onError={onError} />;
  const pairingPanel = child.canPair && <section className="panel stack">
      <h2>Подключить устройство</h2>
      <p>Откройте детский режим на устройстве ребёнка и введите одноразовый код.</p>
      {pairing ? <div className="pairing stack">
        <label className="field">Одноразовый код<input readOnly value={pairing.code} onFocus={event => event.currentTarget.select()} /></label>
        <small>Действует до {new Date(pairing.expiresAt).toLocaleTimeString('ru', { hour: '2-digit', minute: '2-digit' })}</small>
        <button className="secondary" onClick={() => void action.run(async () => {
          await navigator.clipboard.writeText(pairing.code); setCopied(true);
        })}>{copied ? 'Код скопирован' : 'Скопировать код'}</button>
        <a className="secondary" href="?mode=child&access=pair" target="_blank" rel="noopener">Открыть детский вход</a>
        <div className="pair">
          <button className="plain" disabled={action.busy} onClick={requestPairing}>Новый код</button>
          <button className="plain" onClick={() => setPairing(undefined)}>Скрыть код</button>
        </div>
      </div> : <button className="secondary" disabled={action.busy} onClick={requestPairing}>Получить код для ребёнка</button>}
    </section>;
  if (nav) {
    const activityLabel = (activityId: string) => courses.find(item => lessons[item.courseId]?.some(lesson =>
      lesson.activityId === activityId))?.title;
    const showResult = (id?: string | null, completedAt?: string | null) => {
      const day = completedAt ? dayIn(family.timeZone, new Date(completedAt)) : undefined;
      setReportTarget({ id: id ?? undefined, day: day && data && day < data.report.fromDate ? day : undefined });
      nav.open('report');
    };
    const libraryTasks: LibraryTask[] = [
      ...assignments.map(item => ({
        id: item.id, title: item.title, description: [activityLabel(item.activityId), 'Урок'].filter(Boolean).join(' · '),
        status: assignmentStatus[item.status], due: item.dueDate, sortDate: item.createdAt,
        children: (item.status === 'pending' || item.status === 'in_progress') && <button className="secondary"
          disabled={action.busy} onClick={() => void action.run(async () => { await api.cancelAssignment(item); refresh(); })}>Снять задание</button>,
        onResult: item.status === 'fulfilled' ? () => showResult(item.fulfilledByAttemptId, item.fulfilledAt) : undefined,
      })),
      ...[...(data?.services.items ?? []), ...extraServices].filter(item => item.assigned).map(item => ({
        id: item.id, title: item.audio?.alt || item.title, description: [activityLabel(item.activityId), serviceNames[item.kind]].filter(Boolean).join(' · '),
        status: serviceStatus[item.status], due: item.dueDate, sortDate: item.createdAt,
        children: (item.status === 'pending' || item.status === 'active') && <>
          {item.kind === 'home' && <button className="primary" disabled={action.busy} onClick={() => void action.run(async () => {
            await api.confirmHome(child.id, item, item.id); refresh();
          })}>Подтвердить практику</button>}
          <button className="secondary" disabled={action.busy} onClick={() => void action.run(async () => {
            await api.cancelService(child.id, item); refresh();
          })}>Снять задание сервиса</button>
        </>,
        onResult: item.status === 'complete' ? () => showResult(item.id, item.completedAt) : undefined,
      })),
    ].sort((a, b) => (b.sortDate ?? '').localeCompare(a.sortDate ?? ''));
    const nextServiceOffset = serviceOffset === undefined ? data?.services.nextOffset : serviceOffset;
    return <div className="stack library-parent-view">
      {nav.section === 'course' && <><h1>Курс для ребёнка</h1>{childPicker}
        {!libraryCourse && <p className="muted">{child.displayName} увидит выбранный курс сразу при входе.</p>}</>}
      {nav.section === 'assignments' && <><h1>Задания ребёнка</h1>{childPicker}</>}
      {nav.section === 'report' && !report && <><h1>Отчёт</h1>{childPicker}
        {historical.error && <Notice message={historical.error} retry={historical.refresh} />}
        {data && historicalDay && !historical.error && <p role="status">Загружаем отчёт…</p>}
      </>}
      {dashboard.error && <Notice message={dashboard.error} retry={refresh} />}
      {!data && !dashboard.error && <p role="status">Загружаем занятия…</p>}
      {data && nav.section === 'diary' && <LibraryDiary nav={{
        ...nav, open: section => section === 'report' ? showResult(data.report.items[0]?.id) : nav.open(section),
      }} active={activeCourse} selectedByParent={data.plan.selection === 'parent'}
        progress={data.byCourse.find(item => item.course.courseId === activeCourse?.courseId)}
        tasks={libraryTasks} latest={data.report.items[0]} zone={family.timeZone} compose={() => compose()} />}
      {data && nav.section === 'course' && <><LibraryCoursePicker courses={courses} progress={data.byCourse}
        active={activeCourse} selected={libraryCourse} courseSaved={courseSaved} busy={action.busy}
        choose={course => { setProposedCourse(course.courseId); setNotice(''); action.clear(); }}
        save={() => { if (libraryCourse) selectCourse(libraryCourse.courseId); }}
        compose={(lesson, courseId) => compose({ lesson, courseId })} />{bookAccess}</>}
      {data && nav.section === 'assignments' && <LibraryAssignments tasks={libraryTasks} compose={() => compose()}>
        {cursor && <button className="secondary" disabled={action.busy} onClick={() => void action.run(async () => {
          const more = await api.assignments(child.id, undefined, cursor);
          setExtraAssignments(items => [...items, ...more.items]); setCursorOverride(more.nextCursor);
        })}>Показать ещё задания</button>}
        {nextServiceOffset != null && <button className="secondary" disabled={action.busy} onClick={() => void action.run(async () => {
          const more = await api.serviceReport(child.id, undefined, { offset: nextServiceOffset });
          setExtraServices(items => [...items, ...more.items]); setServiceOffset(more.nextOffset);
        })}>Показать ещё задания сервисов</button>}
      </LibraryAssignments>}
      {nav.section === 'report' && report}
      {nav.section === 'profile' && profile}
      {nav.section === 'devices' && <>{pairingPanel}{devices}</>}
      {notice && <p className="positive" role="status">{notice}</p>}
      {action.error && <Notice message={action.error} />}
    </div>;
  }

  return <div className="stack family-detail">
    {dashboard.error && <Notice message={dashboard.error} retry={refresh} />}
    {!data && !dashboard.error && <p role="status">Загружаем прогресс…</p>}
    {data && <>
      <section className="panel stack">
        <div className="section-heading"><h2>Курсы · {child.displayName}</h2><Icon name="map" /></div>
        {__PLATFORM__ && data.plan.selection === 'default' ? <p>Ребёнок может выбрать курс сам.</p> :
          <p>{__PLATFORM__ ? 'Активный курс' : 'Курс при входе на платформу'} · {activeCourse?.title ?? 'Пока не выбран'}</p>}
        {__PLATFORM__ && <label className="field">Курс при входе ребёнка
          <select aria-label="Курс при входе ребёнка"
            value={data.plan.selection === 'parent' ? activeCourse?.courseId ?? '' : ''}
            disabled={action.busy} onChange={event => selectCourse(event.currentTarget.value)}>
            <option value="" disabled>{data.plan.selection === 'child' ? 'Курс выбран ребёнком' : 'Выберите курс'}</option>
            {courses.map(item => <option value={item.courseId} key={item.courseId}>{item.title}</option>)}
          </select>
          <small>При входе ребёнок сразу попадёт в выбранный курс.</small>
        </label>}
        {bookAccess}
        {data.byCourse.map(item => {
          const ref = courses.find(course => course.courseId === item.course.courseId);
          return <details key={item.course.courseId} className="course-progress">
            <summary><strong>{ref?.title}</strong><small>{item.completedCount} из {item.availableCount}</small></summary>
            <progress aria-label={'Изучено · ' + ref?.title} value={item.completedCount} max={item.availableCount || 1} />
            <ul>{item.units.map(({ lesson, status }) => <li key={lesson.activityId}>{lesson.title} · {
              status === 'completed' ? 'Изучено' : status === 'started' ? 'В работе' : 'Доступно'}</li>)}</ul>
          </details>;
        })}
      </section>
      {notice && <p className="positive" role="status">{notice}</p>}
      <details className="panel">
        <summary>Задания и история</summary>
        <div className="stack report-service-history">
          {assignments.filter(showAssignment).map(item => <div key={item.id} className="stack">
            <p>{item.title} · {assignmentStatus[item.status]}{item.dueDate && ' · до ' + dateLabel(item.dueDate)}</p>
            {['pending', 'in_progress'].includes(item.status) && <button className="plain" disabled={action.busy}
              onClick={() => void action.run(async () => { await api.cancelAssignment(item); refresh(); })}>Снять задание</button>}
          </div>)}
          {cursor && <button className="secondary" disabled={action.busy} onClick={() => void action.run(async () => {
            const more = await api.assignments(child.id, undefined, cursor);
            setExtraAssignments(items => [...items, ...more.items]); setCursorOverride(more.nextCursor);
          })}>Показать ещё задания</button>}
          {data.services.items.filter(showService).filter(item => item.assigned).map(item => <div key={item.id} className="stack">
            <p>{serviceNames[item.kind]} · {item.title} · {serviceStatus[item.status]}</p>
            {['pending', 'active'].includes(item.status) && <>
              {item.kind === 'home' && <button className="secondary" disabled={action.busy} onClick={() => void action.run(async () => {
                await api.confirmHome(child.id, item, item.id); refresh();
              })}>Подтвердить практику</button>}
              <button className="plain" disabled={action.busy} onClick={() => void action.run(async () => {
                await api.cancelService(child.id, item); refresh();
              })}>Снять задание сервиса</button>
            </>}
          </div>)}
        </div>
      </details>
      <div className="assignment-overview">{assignments.filter(showAssignment).slice(0, 3).map(item => <div key={item.id} className="panel assignment-row">
        <strong>{item.title}</strong><span className={item.status === 'fulfilled' ? 'status finished' : 'status'}>{assignmentStatus[item.status]}</span>
      </div>)}</div>
    </>}
    {action.error && <Notice message={action.error} />}
    {__PLATFORM__ ? report : profile}
    {pairingPanel}
    {__PLATFORM__ ? <details className="panel parent-child-settings">
      <summary>Профиль и устройства ребёнка</summary><div className="stack">{profile}{devices}</div>
    </details> : <>{devices}{report}</>}
  </div>;
}
