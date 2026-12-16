import { useCallback, useRef, useState } from 'react';
import { ApiError, type Api, type Course } from './api';
import { Header, Icon, Notice, useAction, useResource } from './ui';
import { platformArt, surroundings, type PlatformTheme } from './platform-theme';
import { NatureDemo } from './NatureDemo';
import { PlatformThemePicker } from './PlatformThemePicker';
import type { AdultEntry } from './adult-types';
import './platform.css';

import { PlatformTabs, type PlatformTab } from './PlatformTabs';
import { LibraryCatalogList, LibraryHome, libraryBooks } from './LibraryCatalog';
import { LibraryHeader, libraryArt } from './LibraryShell';
import type { FamilyJump } from './Parent';
import type { Lesson } from './api';

type Destination = 'home' | 'courses' | 'services' | 'course' | 'nature';
type Props = {
  api: Api; theme: PlatformTheme; onTheme: (theme: PlatformTheme) => void; onError: (error: unknown) => void;
  initialTab?: Exclude<PlatformTab, 'family'>;
  openAdult: (section?: AdultEntry) => void; openFamily: (jump?: FamilyJump) => void; openProfile: () => void;
};
const descriptions: Record<string, { image: string; intro: string }> = {
  names: { image: 'names', intro: 'Изучайте имена Аллаха через объяснения, истории и задания.' },
  letters: { image: 'letters', intro: 'Узнавайте арабские буквы по звучанию, написанию и месту в слове.' },
};
const natureTitle = 'Мир вокруг нас';
const searchText = (value: string) => value.normalize('NFKC').toLocaleLowerCase('ru').replace(/ё/g, 'е')
  .replace(/[\p{Pd}\s]+/gu, ' ').trim();
const plurals = new Intl.PluralRules('ru');
const lessonUnits: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'урок', few: 'урока' };

export function PlatformHub({ api, theme, onTheme, onError, openAdult, openFamily, openProfile, initialTab = 'home' }: Props) {
  const data = useResource(api.courses, onError);
  const [screen, setScreen] = useState<Destination>(initialTab);
  const [course, setCourse] = useState<Course>();
  const [settings, setSettings] = useState(false);
  const [search, setSearch] = useState('');
  const searchInput = useRef<HTMLInputElement>(null);
  const words = searchText(search).split(' ').filter(Boolean);
  const matches = (title: string) => words.every(word => searchText(title).includes(word));
  const results = data.result?.filter(item => matches([item.title, item.firstLessonTitle].filter(Boolean).join(' ')));
  const showNature = matches(natureTitle);
  const library = theme === 'library';
  const letters = data.result?.find(item => item.code === 'letters');
  const loadOverview = useCallback(async (signal: AbortSignal) => {
    if (!library) return;
    const [account, families] = await Promise.all([api.account(signal), api.families(signal)]);
    if (!letters || !families.length) return { account };
    const children = await api.children(families[0].id, signal);
    const plans = await Promise.all(children.map(child => api.learningPlan(child.id, signal)));
    const featured = children.find((_, index) => plans[index].activeCourse?.courseId === letters.courseId);
    return { account, featured, progress: featured && await api.progress(featured.id, letters.courseId, signal) };
  }, [api, library, letters?.courseId]);
  const overview = useResource(loadOverview, onError);
  const select = (screen: Destination) => { setScreen(screen); setSettings(false); window.scrollTo(0, 0); };
  const openCourse = (item: Course) => { setCourse(item); select('course'); };
  const books = libraryBooks(data.result ?? [], openCourse, () => select('nature'), overview.result?.progress);
  const clearSearch = () => { setSearch(''); searchInput.current?.focus(); };
  const searchBox = <div className="catalog-search" role="search" aria-label="Каталог курсов">
    <Icon name="search" />
    <input ref={searchInput} type="search" aria-label="Поиск по курсам" placeholder={library ? 'Найти курс или урок' : 'Найти курс'}
      value={search} onChange={event => setSearch(event.currentTarget.value)} />
    {search && <button type="button" className="plain" aria-label="Очистить поиск" onClick={clearSearch}><Icon name="close" /></button>}
  </div>;
  function courseTile(item: Course) {
    const details = descriptions[item.code];
    return <button key={item.courseId} type="button" className="platform-tile" onClick={() => { setCourse(item); select('course'); }}>
      <img src={platformArt((theme === 'library' ? 'spines-' : '') + (details?.image ?? 'letters') + '.jpg')} alt="" />
      <span><strong>{item.title}</strong><small>{item.unitCount} {lessonUnits[plurals.select(item.unitCount)] ?? 'уроков'}</small></span><Icon name="next" />
    </button>;
  }
  return <main className={'phone platform platform-hub' + (library && !settings ? ' library-catalog-shell' : '')}>
    {library && !settings ? <LibraryHeader name={overview.result?.account.displayName} profile={openProfile}
      notifications={() => openFamily({ section: 'inbox' })} /> : <Header title={settings ? 'Настройки' : 'Zungara'} back={settings ? () => select(screen) : ['course', 'nature'].includes(screen) ? () => select('courses') : undefined}
      end={!settings && <div className="account-header-actions">
        <button className="icon-button" aria-label="Мой профиль" onClick={openProfile}><Icon name="person" /></button>
        <button className="icon-button" aria-label="Настройки платформы" onClick={() => setSettings(value => !value)}><Icon name="settings" /></button>
      </div>} />}
    <div className="platform-content stack">
      {settings ? <>
        <h1>Оформление платформы</h1>
        <PlatformThemePicker theme={theme} choose={onTheme} />
        <button className="primary" onClick={() => select(screen)}>Готово</button>
      </> : screen === 'home' && library ? <LibraryHome books={books} childName={overview.result?.featured?.displayName}
        openAdult={openAdult} openCatalog={() => select('courses')} openServices={() => select('services')} /> :
        screen === 'home' ? <>
        <div className="platform-hero">
          <img src={platformArt(theme + '.webp')} alt="" />
          <div className="platform-hero-copy"><h1>{surroundings[theme]}</h1>
            <button className="primary" onClick={() => select('courses')}>Выбрать курс <Icon name="next" /></button></div>
        </div>
        <h2>Курсы</h2>
        <div className="platform-grid">{data.result?.map(courseTile)}</div>
        <h2>Быстрый доступ</h2><ServiceLinks openAdult={openAdult} />
      </> : screen === 'courses' && library ? <LibraryCatalogList books={books} loaded={Boolean(data.result)}
        error={data.error} retry={data.refresh} searchBox={searchBox} match={matches} clear={clearSearch} /> :
        screen === 'courses' ? <>
        <button type="button" className="plain catalog-back" onClick={() => select('home')}><Icon name="back" />
          {theme === 'library' ? 'К библиотеке' : 'На главную'}</button>
        <h1>Каталог курсов</h1>
        {searchBox}
        {!results && !data.error && <p role="status">Загружаем курсы…</p>}
        {!!results?.length && <div className="platform-grid">{results.map(courseTile)}</div>}
        {showNature && <article className="platform-card platform-planned">
          <img src={platformArt('nature.jpg')} alt="" />
          <div className="stack"><h2>{natureTitle}</h2><p>Наблюдения за природой и семейные опыты.</p>
            <button className="secondary" onClick={() => select('nature')}>Открыть пробное занятие</button></div>
        </article>}
        {results?.length === 0 && !showNature && <div className="panel stack catalog-empty">
          <span className="mini-icon"><Icon name="search" /></span>
          <div role="status"><h2>Курсы не найдены</h2>
            <p>Попробуйте другое название или посмотрите весь каталог.</p></div>
          <button type="button" className="primary" onClick={() => {
            setSearch(''); searchInput.current?.focus();
          }}><Icon name="book" />Показать все курсы</button>
        </div>}
      </> : screen === 'nature' ? <NatureDemo onBack={() => select('courses')} /> :
        screen === 'course' && course ? <CourseDetail key={course.courseId} api={api} course={course} onError={onError}
        openAdult={openAdult} openFamily={openFamily} library={library} back={() => select('courses')} /> : <>
        <header className="page-title"><h1>Сервисы</h1>{theme !== 'library' && <p>Аудиозаписи, сохранённые цитаты и план повторений.</p>}</header>
        <ServiceLinks openAdult={openAdult} illustrated={theme === 'library'} />
      </>}
      {data.error && !(library && screen === 'courses') && <Notice message={data.error} retry={data.refresh} />}
    </div>
    {!settings && <PlatformTabs theme={theme} current={screen === 'course' || screen === 'nature' ? 'courses' : screen}
      select={tab => tab === 'family' ? openFamily() : select(tab)} />}
  </main>;
}

const libraryServices = [
  { entry: 'audio', title: 'Аудиотека', detail: 'Произношение и уроки', image: libraryArt('audio-cover.jpg') },
  { entry: 'home', title: 'Мои занятия', detail: 'Продолжить изучение', image: libraryArt('names-banner.jpg') },
  { entry: 'calendar', title: 'Календарь', detail: 'План повторений', image: '/art/adult-calendar.jpg' },
  { entry: 'quotes', title: 'Цитатник', detail: 'Сохранённые отрывки', image: libraryArt('quotes-cover.jpg') },
] as const;

function ServiceLinks({ openAdult, illustrated }: Pick<Props, 'openAdult'> & { illustrated?: boolean }) {
  if (illustrated) return <div className="platform-grid library-service-grid">
    {libraryServices.map(item => <button key={item.entry} type="button" className="library-service-tile"
      aria-label={item.title} aria-describedby={'service-description-' + item.entry} onClick={() => openAdult(item.entry)}>
      <img className="library-service-art" alt="" src={item.image} />
      <span className="library-service-copy"><span><strong>{item.title}</strong><small id={'service-description-' + item.entry}>{item.detail}</small></span><Icon name="next" /></span>
    </button>)}
  </div>;
  return <div className="platform-grid platform-links">
    <button className="panel" onClick={() => openAdult('audio')}><Icon name="headphones" />Аудиотека</button>
    <button className="panel" onClick={() => openAdult('home')}><Icon name="book" />Мои занятия</button>
    <button className="panel" onClick={() => openAdult('calendar')}><Icon name="calendar" />Календарь повторений</button>
    <button className="panel" onClick={() => openAdult('quotes')}><Icon name="bookmark" />Цитатник</button>
  </div>;
}

function CourseDetail({ api, course, onError, openAdult, openFamily, library, back }: Pick<Props, 'api' | 'onError' | 'openAdult' | 'openFamily'> & {
  course: Course; library: boolean; back: () => void;
}) {
  const load = useCallback(async (signal: AbortSignal) => {
    const [lessons, families] = await Promise.all([api.lessons(course.releaseId, signal), api.families(signal)]);
    const children = (await Promise.all(families.map(item => api.children(item.id, signal)))).flat();
    return { lessons, children };
  }, [api, course.releaseId]);
  const data = useResource(load, onError);
  const action = useAction(onError);
  const [selectedChild, setChild] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [choosing, setChoosing] = useState(false);
  const [allLessons, setAllLessons] = useState(false);
  const meta = descriptions[course.code];
  const children = data.result?.children ?? [];
  const child = children.find(item => item.id === selectedChild) ?? (library || children.length === 1 ? children[0] : undefined);
  const letters = course.code === 'letters';
  const loadProgress = useCallback((signal: AbortSignal) => library && letters && child
    ? api.progress(child.id, course.courseId, signal) : Promise.resolve(undefined), [api, library, letters, child?.id, course.courseId]);
  const progress = useResource(loadProgress, onError);
  const units = progress.result?.units ?? [];
  const lessons = data.result?.lessons ?? [];
  const next = units.find(unit => unit.status !== 'completed')?.lesson;
  const chooseForChild = () => {
    if (!children.length) openFamily();
    else { setConfirmation(''); setChoosing(true); }
  };
  function assignLesson(lesson?: Lesson) {
    if (!child || !lesson) { openFamily(); return; }
    openFamily({ childId: child.id, courseId: course.courseId, lessonId: lesson.activityId });
  }
  function saveCourse() {
    void action.run(async () => {
      if (!child) return;
      const fresh = await api.learningPlan(child.id);
      if (fresh.activeCourse?.courseId !== course.courseId || fresh.selection !== 'parent') {
        try { await api.selectCourse(child.id, course.courseId, fresh.version); }
        catch (error) {
          if (error instanceof ApiError && error.status === 409) {
            throw new Error('Курс уже изменился в другой сессии. Проверьте выбор в семейном кабинете.');
          }
          throw error;
        }
      }
      setConfirmation('При входе ' + child.displayName + ' откроет курс «' + course.title + '».');
    });
  }
  if (library) return <>
    <button className="plain catalog-back" type="button" onClick={back}><Icon name="back" />К каталогу</button>
    {!letters && <h1>{course.title}</h1>}
    <article className={'library-course-cover' + (letters ? ' library-letters-cover' : '')}>
      <div>{letters ? <><small>Курс для детей</small><h1>{course.title}</h1><p>28 букв · {course.unitCount} уроков</p></> :
        <><strong>Для детей<br />и взрослых</strong><p>Изучайте имена через объяснения, истории и задания.</p></>}</div>
      <img alt="" src={libraryArt(letters ? 'letters-banner.jpg' : 'names-banner.jpg')} />
    </article>
    {letters && <>
      <p className="library-course-intro">В каждом уроке ребёнок слушает две буквы и находит их в словах.</p>
      {children.length > 1 && <label className="field">Ребёнок<select value={child?.id} onChange={event => setChild(event.currentTarget.value)}>
        {children.map(item => <option value={item.id} key={item.id}>{item.displayName}</option>)}
      </select></label>}
      {progress.result && child && <section className="library-course-progress">
        <div><h2>Прогресс · {child.displayName}</h2><small>{progress.result.completedCount} из {course.unitCount}</small></div>
        <progress value={progress.result.completedCount} max={course.unitCount} aria-label="Прогресс курса" />
      </section>}
    </>}
    <section className="library-program stack">
      <h2>{letters ? 'Уроки курса' : 'Программа курса'}</h2>
      {!data.result && !data.error && <p role="status">Загружаем программу…</p>}
      {(letters && !allLessons ? lessons.slice(0, 3) : lessons).map(lesson => {
        const unit = units.find(item => item.lesson.activityId === lesson.activityId);
        const done = unit?.status === 'completed';
        const upcoming = next?.activityId === lesson.activityId;
        const locked = letters && ((child && progress.result && !unit) || (!child && lesson.ordinal > 1));
        const subtitle = letters ? done ? 'Пройдено' : upcoming ? 'Следующий урок' : locked ? 'Пока закрыто' : 'Доступен' : 'Милостивый';
        return <button type="button" key={lesson.activityId} className="library-program-row" data-state={done ? 'done' : upcoming ? 'next' : undefined}
          disabled={Boolean(locked)} onClick={() => letters ? assignLesson(lesson) : openAdult('first')}>
          <span>{String(lesson.ordinal).padStart(2, '0')}</span><span><strong>{lesson.title}</strong><small>{subtitle}</small></span>
          <Icon name={done ? 'check' : locked ? 'lock' : 'next'} />
          {course.code === 'names' && <span className="library-formats">
            <span><Icon name="book" />Чтение</span>
            <span><Icon name="headphones" />Аудио</span>
            <span><Icon name="sun" />Практика</span>
          </span>}
        </button>;
      })}
      {letters && lessons.length > 3 && <button className="plain library-program-more" aria-expanded={allLessons}
        onClick={() => setAllLessons(value => !value)}>{allLessons ? 'Свернуть список' : 'Все ' + lessons.length + ' уроков'}</button>}
    </section>
    {letters ? <button className="primary" onClick={() => assignLesson(next ?? lessons[0])}>
      Назначить урок{next && ' ' + next.ordinal} <Icon name="next" /></button> : <>
      <button className="primary library-start" disabled={!lessons.length} onClick={() => openAdult('first')}>
        Начать урок <Icon name="next" />
      </button>
      <button className="secondary library-assign" disabled={!data.result} onClick={chooseForChild}>
        <img src={libraryArt('family.svg')} alt="" />Выбрать курс для ребёнка
      </button>
    </>}
    {choosing && <section className="panel stack">
      <h2>Курс для ребёнка</h2>
      <label className="field">Ребёнок<select value={child?.id} onChange={event => {
        setChild(event.currentTarget.value); setConfirmation('');
      }}>{children.map(item => <option key={item.id} value={item.id}>{item.displayName}</option>)}</select></label>
      {confirmation ? <><p className="positive" role="status">{confirmation}</p>
        <button className="primary" onClick={() => openFamily({ childId: child?.id })}>Открыть дневник семьи</button></> :
        <button className="primary" disabled={!child || action.busy} onClick={saveCourse}>Выбрать курс</button>}
      <button className="plain" onClick={() => setChoosing(false)} disabled={action.busy}>Закрыть</button>
      {action.error && <Notice message={action.error} />}
    </section>}
    {data.error && <Notice message={data.error} retry={data.refresh} />}
    {progress.error && <Notice message={progress.error} retry={progress.refresh} />}
  </>;
  return <>
    <h1>{course.title}</h1>
    <img className="platform-cover" src={platformArt((meta?.image ?? 'letters') + '.jpg')} alt="" />
    <p>{meta?.intro}</p>
    {course.code === 'names' && <button className="primary" onClick={() => openAdult('map')}>Открыть взрослый курс</button>}
    {data.result && <div className="panel stack">
      <h2>Выбрать для ребёнка</h2>
      {children.length ? <>
        <label className="field">Ребёнок<select aria-label="Ребёнок" value={child?.id ?? ''} onChange={event => {
          setChild(event.currentTarget.value); setConfirmation('');
        }}><option value="" disabled>Выберите профиль</option>
          {children.map(item => <option key={item.id} value={item.id}>{item.displayName}</option>)}
        </select></label>
        <button className="primary" disabled={!child || action.busy} onClick={saveCourse}>Открывать этот курс при входе</button>
      </> : <p>Сначала добавьте ребёнка в семейном кабинете.</p>}
      <button className="secondary" onClick={() => openFamily()}>{children.length ? 'Перейти в семейный кабинет' : 'Добавить ребёнка в семейном кабинете'}</button>
      {confirmation && <p className="positive" role="status">{confirmation}</p>}
      {action.error && <Notice message={action.error} />}
    </div>}
    <section className="panel stack"><h2>Программа</h2>
      {data.result?.lessons.map(lesson => <div className="course-program-row" key={lesson.activityId}>
        <small>{String(lesson.ordinal).padStart(2, '0')}</small><strong>{lesson.title}</strong>
      </div>)}
    </section>
    {course.code === 'letters' && <p className="platform-legal">
      <a href="/licenses/Arabic-audio-credits.txt" target="_blank" rel="noreferrer">Происхождение записей</a>
      {' · '}<a href="/licenses/Arabic-audio-GFDL.txt" target="_blank" rel="noreferrer">Лицензия GNU FDL</a>
    </p>}
    {data.error && <Notice message={data.error} retry={data.refresh} />}
  </>;
}
