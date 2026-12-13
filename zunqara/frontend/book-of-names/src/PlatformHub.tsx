import { useCallback, useRef, useState } from 'react';
import { ApiError, type Api, type Course } from './api';
import { Header, Icon, Notice, useAction, useResource } from './ui';
import { platformArt, surroundings, type PlatformTheme } from './platform-theme';
import { NatureDemo } from './NatureDemo';
import { PlatformThemePicker } from './PlatformThemePicker';
import type { AdultEntry } from './adult-types';
import './platform.css';

import { PlatformTabs, type PlatformTab } from './PlatformTabs';

type Destination = 'home' | 'courses' | 'services' | 'course' | 'nature';
type Props = {
  api: Api; theme: PlatformTheme; onTheme: (theme: PlatformTheme) => void; onError: (error: unknown) => void;
  initialTab?: Exclude<PlatformTab, 'family'>;
  openAdult: (section?: AdultEntry) => void; openFamily: () => void; openProfile: () => void;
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
  const select = (screen: Destination) => { setScreen(screen); setSettings(false); window.scrollTo(0, 0); };
  function courseTile(item: Course) {
    const details = descriptions[item.code];
    return <button key={item.courseId} type="button" className="platform-tile" onClick={() => { setCourse(item); select('course'); }}>
      <img src={platformArt((theme === 'library' ? 'spines-' : '') + (details?.image ?? 'letters') + '.jpg')} alt="" />
      <span><strong>{item.title}</strong><small>{item.unitCount} {lessonUnits[plurals.select(item.unitCount)] ?? 'уроков'}</small></span><Icon name="next" />
    </button>;
  }
  return <main className={'phone platform platform-hub' + (!settings && screen === 'services' && theme === 'library' ? ' library-services' : '')}>
    <Header title={settings ? 'Настройки' : 'Zungara'} back={settings ? () => select(screen) : ['course', 'nature'].includes(screen) ? () => select('courses') : undefined}
      end={!settings && <div className="account-header-actions">
        <button className="icon-button" aria-label="Мой профиль" onClick={openProfile}><Icon name="person" /></button>
        <button className="icon-button" aria-label="Настройки платформы" onClick={() => setSettings(value => !value)}><Icon name="settings" /></button>
      </div>} />
    <div className="platform-content stack">
      {settings ? <>
        <h1>Оформление платформы</h1>
        <PlatformThemePicker theme={theme} choose={onTheme} />
        <button className="primary" onClick={() => select(screen)}>Готово</button>
      </> : screen === 'home' ? <>
        <div className="platform-hero">
          <img src={platformArt(theme + '.webp')} alt="" />
          <div className="platform-hero-copy"><h1>{surroundings[theme]}</h1>
            <button className="primary" onClick={() => select('courses')}>Выбрать курс <Icon name="next" /></button></div>
        </div>
        <h2>Курсы</h2>
        <div className="platform-grid">{data.result?.map(courseTile)}</div>
        <h2>Быстрый доступ</h2><ServiceLinks openAdult={openAdult} />
      </> : screen === 'courses' ? <>
        <button type="button" className="plain catalog-back" onClick={() => select('home')}><Icon name="back" />
          {theme === 'library' ? 'К библиотеке' : 'На главную'}</button>
        <h1>Каталог курсов</h1>
        <div className="catalog-search" role="search" aria-label="Каталог курсов">
          <Icon name="search" />
          <input ref={searchInput} type="search" aria-label="Поиск по курсам" placeholder="Найти курс"
            value={search} onChange={event => setSearch(event.currentTarget.value)} />
          {search && <button type="button" className="plain" aria-label="Очистить поиск" onClick={() => {
            setSearch(''); searchInput.current?.focus();
          }}><Icon name="close" /></button>}
        </div>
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
        openAdult={openAdult} openFamily={openFamily} /> : <>
        <header className="page-title"><h1>Сервисы</h1>{theme !== 'library' && <p>Аудиозаписи, сохранённые цитаты и план повторений.</p>}</header>
        <ServiceLinks openAdult={openAdult} illustrated={theme === 'library'} />
      </>}
      {data.error && <Notice message={data.error} retry={data.refresh} />}
    </div>
    {!settings && <PlatformTabs theme={theme} current={screen === 'course' || screen === 'nature' ? 'courses' : screen}
      select={tab => tab === 'family' ? openFamily() : select(tab)} />}
  </main>;
}

const libraryServices = [
  { entry: 'audio', title: 'Аудиотека', detail: 'Произношение и уроки', image: '/art/platform/library-service-audio.jpg', icon: 'headphones' },
  { entry: 'home', title: 'Мои занятия', detail: 'Продолжить изучение', image: '/art/adult-folio.jpg', icon: 'book' },
  { entry: 'calendar', title: 'Календарь', detail: 'План повторений', image: '/art/adult-calendar.jpg', icon: 'calendar' },
  { entry: 'quotes', title: 'Цитатник', detail: 'Сохранённые отрывки', image: '/art/adult-quotes.jpg', icon: 'bookmark' },
] as const;

function ServiceLinks({ openAdult, illustrated }: Pick<Props, 'openAdult'> & { illustrated?: boolean }) {
  if (illustrated) return <div className="platform-grid library-service-grid">
    {libraryServices.map(item => <button key={item.entry} type="button" className="library-service-tile"
      aria-label={item.title} aria-describedby={'service-description-' + item.entry} onClick={() => openAdult(item.entry)}>
      <span className="library-service-art"><img alt="" src={item.image} /><i><Icon name={item.icon} /></i></span>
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

function CourseDetail({ api, course, onError, openAdult, openFamily }: Pick<Props, 'api' | 'onError' | 'openAdult' | 'openFamily'> & { course: Course }) {
  const load = useCallback(async (signal: AbortSignal) => {
    const [lessons, families] = await Promise.all([api.lessons(course.releaseId, signal), api.families(signal)]);
    const children = (await Promise.all(families.map(item => api.children(item.id, signal)))).flat();
    return { lessons, children };
  }, [api, course.releaseId]);
  const data = useResource(load, onError);
  const action = useAction(onError);
  const [selectedChild, setChild] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const meta = descriptions[course.code];
  const children = data.result?.children ?? [];
  const child = children.find(item => item.id === selectedChild) ?? (children.length === 1 ? children[0] : undefined);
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
        <button className="primary" disabled={!child || action.busy} onClick={() => void action.run(async () => {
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
        })}>Открывать этот курс при входе</button>
      </> : <p>Сначала добавьте ребёнка в семейном кабинете.</p>}
      <button className="secondary" onClick={openFamily}>{children.length ? 'Перейти в семейный кабинет' : 'Добавить ребёнка в семейном кабинете'}</button>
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
