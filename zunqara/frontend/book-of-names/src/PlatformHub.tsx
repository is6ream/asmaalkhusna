import { useCallback, useState } from 'react';
import { ApiError, type Api, type Course } from './api';
import { Header, Icon, Notice, useAction, useResource } from './ui';
import { platformArt, surroundings, type PlatformTheme } from './platform-theme';
import { NatureDemo } from './NatureDemo';
import type { AdultEntry } from './adult-types';
import './platform.css';

type Destination = 'home' | 'courses' | 'services' | 'course' | 'nature';
type Props = {
  api: Api; theme: PlatformTheme; onTheme: (theme: PlatformTheme) => void; onError: (error: unknown) => void;
  openAdult: (section?: AdultEntry) => void; openFamily: () => void; logout: () => void; openProfile: () => void;
};
const descriptions: Record<string, { image: string; intro: string }> = {
  names: { image: 'names', intro: 'Изучайте имена Аллаха через объяснения, истории и задания.' },
  letters: { image: 'letters', intro: 'Узнавайте арабские буквы по звучанию, написанию и месту в слове.' },
};

export function PlatformHub({ api, theme, onTheme, onError, openAdult, openFamily, logout, openProfile }: Props) {
  const data = useResource(api.courses, onError);
  const [screen, setScreen] = useState<Destination>('home');
  const [course, setCourse] = useState<Course>();
  const [settings, setSettings] = useState(false);
  const select = (screen: Destination) => { setScreen(screen); setSettings(false); window.scrollTo(0, 0); };
  function courseTile(item: Course) {
    const details = descriptions[item.code];
    return <button key={item.courseId} type="button" className="platform-tile" onClick={() => { setCourse(item); select('course'); }}>
      <img src={platformArt((theme === 'library' ? 'spines-' : '') + (details?.image ?? 'letters') + '.jpg')} alt="" />
      <span><strong>{item.title}</strong><small>{item.unitCount} {item.unitCount === 1 ? 'урок' : 'уроков'}</small></span><Icon name="next" />
    </button>;
  }
  return <main className="phone platform platform-hub">
    <Header title="Zungara" back={settings ? () => setSettings(false) : ['course', 'nature'].includes(screen) ? () => select('courses') : undefined}
      end={<div className="account-header-actions">
        <button className="icon-button" aria-label="Мой профиль" onClick={openProfile}><Icon name="person" /></button>
        <button className="icon-button" aria-label="Настройки платформы" onClick={() => setSettings(value => !value)}><Icon name="settings" /></button>
      </div>} />
    <div className="platform-content stack">
      {settings ? <>
        <h1>Настройки</h1>
        <fieldset className="panel stack"><legend>Тема платформы</legend>
          {(Object.keys(surroundings) as PlatformTheme[]).map(item => <button key={item}
            className={theme === item ? 'primary' : 'secondary'} aria-pressed={theme === item} onClick={() => onTheme(item)}>
            {surroundings[item]}</button>)}
        </fieldset>
        <button className="secondary" onClick={logout}>Выйти</button>
      </> : screen === 'home' ? <>
        <div className="platform-hero">
          <img src={platformArt(theme + '.webp')} alt="" />
          <div className="platform-hero-copy"><h1>{surroundings[theme]}</h1>
            <button className="primary" onClick={() => select('courses')}>Выбрать курс <Icon name="next" /></button></div>
        </div>
        <div className="section-heading"><h2>Курсы платформы</h2><button className="plain" onClick={() => select('courses')}>Все курсы</button></div>
        <div className="platform-grid">{data.result?.map(courseTile)}</div>
        <h2>Сервисы</h2><ServiceLinks openAdult={openAdult} openFamily={openFamily} openServices={() => select('services')} />
      </> : screen === 'courses' ? <>
        <header className="page-title"><h1>Каталог курсов</h1><p>Выберите курс для себя или ребёнка.</p></header>
        <div className="platform-grid">{data.result?.map(courseTile)}</div>
        <article className="platform-card platform-planned">
          <img src={platformArt('nature.jpg')} alt="" />
          <div className="stack"><h2>Мир вокруг нас</h2><p>Наблюдения за природой и семейные опыты.</p>
            <button className="secondary" onClick={() => select('nature')}>Открыть пробное занятие</button></div>
        </article>
      </> : screen === 'nature' ? <NatureDemo onBack={() => select('courses')} /> :
        screen === 'course' && course ? <CourseDetail key={course.courseId} api={api} course={course} onError={onError}
        openAdult={openAdult} openFamily={openFamily} /> : <>
        <header className="page-title"><h1>Сервисы</h1><p>Аудиозаписи, личные сохранения и семейные занятия.</p></header>
        <ServiceLinks openAdult={openAdult} openFamily={openFamily} />
        <div className="platform-card"><h2>Повторение и мир наград</h2><p>Ребёнок открывает их внутри курса после урока. Назначить занятие можно в семейном кабинете.</p>
          <button className="secondary" onClick={openFamily}>Открыть семейный кабинет</button></div>
      </>}
      {data.error && <Notice message={data.error} retry={data.refresh} />}
    </div>
    <nav className="platform-nav" aria-label="Разделы платформы">
      <button aria-current={screen === 'home' && !settings ? 'page' : undefined} onClick={() => select('home')}><Icon name="home" />Главная</button>
      <button aria-current={['courses', 'course', 'nature'].includes(screen) && !settings ? 'page' : undefined} onClick={() => select('courses')}><Icon name="book" />Курсы</button>
      <button aria-current={screen === 'services' && !settings ? 'page' : undefined} onClick={() => select('services')}><Icon name="map" />Сервисы</button>
      <button onClick={openFamily}><Icon name="person" />Семья</button>
    </nav>
  </main>;
}

function ServiceLinks({ openAdult, openFamily, openServices }: Pick<Props, 'openAdult' | 'openFamily'> & { openServices?: () => void }) {
  return <div className="platform-grid platform-links">
    <button className="panel" onClick={() => openAdult('audio')}><Icon name="headphones" />Аудиотека</button>
    <button className="panel" onClick={() => openAdult()}><Icon name="book" />Мои занятия</button>
    <button className="panel" onClick={() => openAdult('calendar')}><Icon name="calendar" />Повторение</button>
    <button className="panel" onClick={() => openAdult('quotes')}><Icon name="bookmark" />Цитатник</button>
    <button className="panel" onClick={openFamily}><Icon name="person" />Задания семьи</button>
    {openServices && <button className="panel" onClick={openServices}><Icon name="map" />Все сервисы</button>}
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
  const [child, setChild] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const meta = descriptions[course.code];
  return <>
    <h1>{course.title}</h1>
    <img className="platform-cover" src={platformArt((meta?.image ?? 'letters') + '.jpg')} alt="" />
    <p>{meta?.intro}</p>
    {course.code === 'names' && <button className="primary" onClick={() => openAdult()}>Учиться самому</button>}
    {data.result && <div className="panel stack">
      <h2>Выбрать для ребёнка</h2>
      {data.result.children.length ? <>
        <label className="field">Ребёнок<select aria-label="Ребёнок" value={child} onChange={event => {
          setChild(event.currentTarget.value); setConfirmation('');
        }}><option value="" disabled>Выберите профиль</option>
          {data.result.children.map(item => <option key={item.id} value={item.id}>{item.displayName}</option>)}
        </select></label>
        <button className="primary" disabled={!child || action.busy} onClick={() => void action.run(async () => {
          const fresh = await api.learningPlan(child);
          if (fresh.activeCourse?.courseId !== course.courseId) {
            try { await api.selectCourse(child, course.courseId, fresh.version); }
            catch (error) {
              if (error instanceof ApiError && error.status === 409) {
                throw new Error('Курс уже изменился в другой сессии. Проверьте выбор в семейном кабинете.');
              }
              throw error;
            }
          }
          setConfirmation('При входе ребёнок откроет курс «' + course.title + '».');
        })}>Выбрать курс</button>
      </> : <p>Сначала добавьте ребёнка в семейном кабинете.</p>}
      <button className="secondary" onClick={openFamily}>К заданиям семьи</button>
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
