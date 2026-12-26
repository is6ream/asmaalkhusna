import { lazy,Suspense,useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { isEditionWithdrawn, type Api } from './api';
import { AdultAudio } from './AdultAudio';
import { AdultCalendar } from './AdultCalendar';
import { AdultHeader, AdultNav, AdultPlate, AdultRow, AdultTitle, Ring, SectionRows, Speak,
  type AdultTab } from './AdultLayout';
import { AdultReader, PassageBox } from './AdultReader';
import { LibraryAudioShelf } from './LibraryAudio';
import { LibraryAdultContext, LibraryAdultResult, LibraryQuoteBanner, LibraryQuoteSource,
  LibraryStudyProgress, LibraryAdultSettings } from './LibraryAdult';
import { PlatformTabs, type PlatformTab } from './PlatformTabs';
import { LibraryHeader, libraryArt } from './LibraryShell';
import type { AdultEntry, AdultLesson, AdultProfile, Catalog, Favorite, NameItem, Quiz, QuizFeedback, QuizHistory,
  ReadingPosition, SavedPassage, SectionId } from './adult-types';
import { Icon, Notice, useAction } from './ui';
import { AutoDownloadSetting, useAutomaticDownload } from './offline/automatic';
import { pendingFinish } from './offline/adult-download';
import { useAdultDownload } from './offline/useAdultDownload';
import './adult.css';

type Page = AdultTab | 'setup' | 'profile' | 'edit-profile' | 'settings' | 'favorites' | 'progress' |
  'card' | 'read' | 'audio' | 'audio-library' | 'pronunciation' | 'pending' | 'result' | 'locked' | 'quiz' | 'quote-source';
type Reader = { id: SectionId; index: number; anchor?: string; backTo?: 'quotes' };
const noteKey = (quote: SavedPassage) => quote.revisionId + '/' + quote.anchor;
const part = (count: number, total: number) => total ? Math.round(count / total * 100) : 0;
const isReading = (page: Page) => page === 'read';
const isAccessible = (item: NameItem) => !!(item.revisionId || item.resumeRevisionId);
function studyName(catalog: Catalog) {
  return catalog.items.find(item => item.status === 'started' && isAccessible(item)) ??
    catalog.items.find(item => item.status === 'available') ??
    catalog.items.find(item => item.status === 'completed' && isAccessible(item));
}

const AdultIsland = __ISLANDS__ ? lazy(() => import('./isles/AdultIsland')) : () => null;
export function Adult({ api: server, learnerId, initialSection, guest, logout, onError, openAccount, toParent, switchMode, chooseRole, library, openPlatformTab, openNotifications }: {
  api: Api; learnerId: string; logout: () => void; onError: (error: unknown) => void; toParent: () => void; switchMode: () => void;
  guest: boolean; openAccount: (view?: 'register' | 'login') => void; chooseRole?: () => void;
  initialSection?: AdultEntry; library?: boolean; openPlatformTab?: (tab: Exclude<PlatformTab, 'family'>) => void;
  openNotifications?: () => void;
}) {
  const offline = useAdultDownload(server, learnerId, onError);
  const landing = initialSection === 'audio' ? 'audio-library' : initialSection === 'first' ? 'card' : initialSection;
  const api = offline.api;
  const [island, setIsland] = useState<'home'|'diary'>();
  const [page, setPage] = useState<Page>('map');
  const [missingName, setMissingName] = useState(false);
  const [lockNotice, notifyLocked] = useState<NameItem>();
  useEffect(() => {
    if (!lockNotice) return;
    const timeout = window.setTimeout(() => notifyLocked(undefined), 4000);
    return () => window.clearTimeout(timeout);
  }, [lockNotice]);
  const [catalog, setCatalog] = useState<Catalog>();
  const [profile, setProfile] = useState<AdultProfile>();
  const [lesson, setLesson] = useState<AdultLesson>();
  const [locked, setLocked] = useState<NameItem>();
  const [reader, setReader] = useState<Reader>();
  const [audioReturn, setAudioReturn] = useState<'card' | 'audio-library' | 'pronunciation'>('card');
  const audioFromLibrary = audioReturn === 'audio-library';
  const [quotes, setQuotes] = useState<SavedPassage[]>([]);
  const [savedCopy, setSavedCopy] = useState<SavedPassage>();
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [quiz, setQuiz] = useState<Quiz>();
  const [feedback, setFeedback] = useState<QuizFeedback>();
  const [history, setHistory] = useState<QuizHistory[]>([]);
  const [reviewDay, setReviewDay] = useState<string>();
  const [reviewName, setReviewName] = useState<string>();
  const [calendarReturn, setCalendarReturn] = useState<'home' | 'card'>('home');
  const [selectedAnswer, setSelectedAnswer] = useState('');
  const [entryPoint, setEntryPoint] = useState<AdultTab>('map');
  const position = useRef<ReadingPosition | undefined>(undefined);
  const flushAudio = useRef<(() => Promise<boolean>) | null>(null);
  const action = useAction(onError);
  const downloaded = offline.record?.lesson.revisionId === lesson?.revisionId ? offline.record : undefined;
  const pending = pendingFinish(downloaded);
  const needsShortAudio = !downloaded?.shortAudioCached && !!(lesson?.pronunciation || lesson?.definitionAudio);
  const preparing = lesson?.nameCode === 'ar-rahman' && offline.supported && offline.online &&
    !action.busy && (!downloaded || needsShortAudio) && ['card', 'read', 'audio'].includes(page);
  useAutomaticDownload(preparing ? learnerId + '/' + lesson.revisionId : undefined, current => offline.download(lesson!, current));

  useEffect(() => {
    void action.run(async () => {
      const [catalog, profile, quotes] = await Promise.all([api.adultCatalog(), api.adultProfile(), api.adultQuotes()]);
      const current = initialSection === 'first' ? catalog.items.find(isAccessible) : studyName(catalog);
      if (initialSection === 'first') setEntryPoint('map');
      const cached = await offline.read();
      let available = catalog;
      if (current) {
        try {
          setLesson(await api.adultLesson(current.nameCode, current.resumeRevisionId ?? undefined));
        } catch (error) {
          if (!isEditionWithdrawn(error)) throw error;
          available = await server.adultCatalog();
        }
      }
      setCatalog(available);
      setProfile(profile);
      setQuotes(quotes);
      if (profile.displayName === 'Взрослый' && (!guest || __ISLANDS__)) setPage('setup');
      else if (pendingFinish(cached)) setPage('pending');
      else if (landing) setPage(landing === 'card' && !current ? 'map' : landing);
      else if (current && current.status !== 'available') {
        setPage('home');
      }
    });
  }, [api]);

  useEffect(() => {
    const confirmed = offline.confirmed;
    if (!confirmed) return;
    setCatalog(confirmed.catalog);
    if (confirmed.withdrawn && lesson?.revisionId === confirmed.lesson.revisionId) {
      setLesson(undefined);
      setPage(current => ['card', 'read', 'audio', 'pronunciation', 'quiz', 'pending', 'result'].includes(current) ? 'map' : current);
    } else {
      setLesson(current => current?.revisionId === confirmed.lesson.revisionId ? confirmed.lesson : current);
    }
    setQuotes(confirmed.quotes);
  }, [offline.confirmed]);

  useEffect(() => {
    if (page === 'pending' && lesson?.completion) setPage('result');
  }, [page, lesson?.completion]);

  function show(next: Page) {
    notifyLocked(undefined);
    setPage(next);
    window.scrollTo(0, 0);
  }
  async function leavePage() {
    if (page === 'audio' && flushAudio.current && !await flushAudio.current()) return false;
    if (isReading(page) && lesson && position.current) {
      try {
        const readingPosition = await api.savePosition(lesson, position.current);
        setLesson(current => current?.revisionId === lesson.revisionId ? { ...current, readingPosition } : current);
      } catch (error) {
        if (!isEditionWithdrawn(error)) throw error;
        setLesson(undefined);
        setCatalog(await server.adultCatalog());
      }
    }
    return true;
  }
  function navigate(next: Page, planReview?: string) {
    if (next === page) return;
    void action.run(async () => {
      if (!await leavePage()) return;
      if (!offline.online && ['calendar', 'favorites', 'edit-profile', 'settings'].includes(next)) {
        throw new Error('Для этого раздела подключитесь к интернету.');
      }
      if (next === 'map' && offline.online) setCatalog(await api.adultCatalog());
      if (next === 'quotes') setQuotes(await api.adultQuotes());
      if (next === 'favorites') setFavorites(await api.adultFavorites());
      if (next === 'progress' && offline.online) {
        const [attempts, progress] = await Promise.all([api.quizHistory(), api.adultCatalog()]);
        setHistory(attempts);
        setCatalog(progress);
      }
      if (next === 'calendar') {
        setReviewName(planReview);
        if (page !== 'quiz') setCalendarReturn(page === 'card' ? 'card' : 'home');
      }
      show(next);
    });
  }

  function openName(item: NameItem, from: AdultTab = 'map') {
    if (__ISLANDS__ && page === 'map' && !item.withdrawn && !isAccessible(item)) {
      notifyLocked({ ...item });
      return;
    }
    void action.run(async () => {
      if (!await leavePage()) return;
      setEntryPoint(from);
      if (!isAccessible(item)) { setLocked(item); show('locked'); return; }
      try {
        setLesson(await api.adultLesson(item.nameCode, item.resumeRevisionId ?? undefined));
        show('card');
      } catch (error) {
        if (!isEditionWithdrawn(error)) throw error;
        const fresh = await server.adultCatalog();
        setCatalog(fresh);
        setLocked({ ...item, withdrawn: true });
        show('locked');
      }
    });
  }
  function openByCode(code: string, from: AdultTab = 'map') {
    const item = catalog?.items.find(entry => entry.nameCode === code);
    if (item) openName(item, from);
  }
  function openReader(id: SectionId, index = 0) {
    void action.run(async () => {
      if (!await leavePage()) return;
      if (lesson) await api.savePosition(lesson, { sectionId: id, paragraphIndex: index });
      position.current = { sectionId: id, paragraphIndex: index };
      setReader({ id, index }); show('read');
    });
  }
  function openQuote(quote: SavedPassage, location: ReadingPosition & { revisionId: string } = quote) {
    void action.run(async () => {
      try {
        if (quote.sourceAvailable === false && location.revisionId === quote.revisionId) {
          setSavedCopy(quote);
          show('quote-source');
          return;
        }
        const exact = await api.adultLesson(quote.nameCode, location.revisionId);
        setLesson(exact);
        setReader({ id: location.sectionId, index: location.paragraphIndex, anchor: quote.anchor, backTo: 'quotes' });
        setEntryPoint('quotes');
        show('read');
      } catch (error) {
        if (!isEditionWithdrawn(error)) throw error;
        const updated = await server.adultQuotes();
        setQuotes(updated);
        if (location.revisionId !== quote.revisionId) throw error;
        setSavedCopy(updated.find(entry => noteKey(entry) === noteKey(quote)) ?? quote);
        show('quote-source');
      }
    });
  }
  function startQuiz(code: string, day?: string) {
    void action.run(async () => {
      if (!offline.online) throw new Error('Для самопроверки подключитесь к интернету.');
      const item = catalog?.items.find(entry => entry.nameCode === code);
      if (!item || !await leavePage()) return;
      if (!isAccessible(item)) {
        setLocked(item); setEntryPoint(day ? 'calendar' : 'map'); show('locked');
        return;
      }
      const selected = await api.adultLesson(code, item.resumeRevisionId ?? undefined);
      setQuiz(await api.quiz(selected));
      setLesson(selected);
      setReviewDay(day);
      setSelectedAnswer('');
      setFeedback(undefined);
      show('quiz');
    });
  }
  function finish() {
    void action.run(async () => {
      if (!lesson || !await leavePage()) return;
      const completion = await api.finishAdult(lesson);
      setLesson(current => current ? { ...current, completion: completion ?? current.completion, readyToComplete: true } : current);
      setCatalog(await api.adultCatalog());
      show(completion ? 'result' : 'pending');
    });
  }
  function back() {
    if (library && page === 'profile' && landing === 'profile') { openPlatform('home'); return; }
    if (library && page === 'audio-library' && landing === 'audio-library') {
      openPlatform('services');
      return;
    }
    const destinations: Partial<Record<Page, Page>> = {
      card: entryPoint, locked: entryPoint, read: reader?.backTo ?? 'card',
      audio: audioReturn, pronunciation: 'card', pending: 'map',
      result: library ? 'card' : 'map', calendar: library && reviewName ? 'result' : calendarReturn,
      favorites: 'profile', progress: 'profile', 'edit-profile': 'profile', settings: 'profile', 'audio-library': 'profile', 'quote-source': 'quotes',
      quiz: reviewDay ? 'calendar' : 'progress',
    };
    navigate(destinations[page] ?? 'home');
  }
  function openPlatform(tab: PlatformTab) {
    void action.run(async () => {
      if (!await leavePage()) return;
      if (tab === 'family') toParent();
      else openPlatformTab?.(tab);
    });
  }
  function markRead() {
    void action.run(async () => {
      if (!lesson || !reader || !await leavePage()) return;
      const read = await api.markSection(lesson, reader.id);
      setLesson(read); setCatalog(await api.adultCatalog()); show('card');
    });
  }
  function markPractice() {
    if (!lesson) return;
    void action.run(async () => {
      const response = await api.markPractice(lesson);
      setLesson({ ...lesson, practiceCompletedAt: response.completedAt });
    });
  }
  function checkAnswer(choice: string) {
    if (!lesson || !choice) return;
    void action.run(async () => setFeedback(await api.answerAdult(lesson, choice, reviewDay ?? null)));
  }
  function resumeReading() {
    const next = lesson?.sections.find(item => item.id === lesson.readingPosition?.sectionId && !item.read) ??
      lesson?.sections.find(item => !item.read);
    if (!next) return;
    const saved = lesson?.readingPosition;
    openReader(next.id, saved?.sectionId === next.id ? saved.paragraphIndex : 0);
  }
  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile) return;
    const data = new FormData(event.currentTarget);
    const displayName = String(data.get('name') ?? '').trim();
    if (!displayName) {
      setMissingName(true);
      event.currentTarget.querySelector('input')?.focus();
      return;
    }
    setMissingName(false);
    const timeZone = page === 'setup'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || profile.timeZone
      : String(data.get('timeZone') ?? profile.timeZone).trim();
    const textScale = (data.get('textScale') ?? profile.textScale) as AdultProfile['textScale'];
    void action.run(async () => {
      setProfile(await api.saveAdultProfile({ ...profile, displayName, timeZone, textScale,
        soundEnabled: page === 'setup' || library ? profile.soundEnabled : data.get('sound') === 'on' }));
      show(page === 'setup' ? landing === 'card' && !lesson ? 'map' : landing ?? 'map' : 'profile');
    });
  }

  const readingStarted = Boolean(lesson?.readingPosition || lesson?.readCount);
  const audioStarted = (lesson?.audioProgress?.coveredMs ?? 0) > 0;
  const lessonInProgress = library && lesson && !pending && !lesson.readyToComplete && !lesson.completion &&
    (readingStarted || audioStarted);
  const total = catalog?.totalCount ?? 99;
  const count = catalog?.completedCount ?? 0;
  const current = catalog && studyName(catalog);
  const completed = catalog?.items.filter(item => item.status === 'completed') ?? [];
  const active: AdultTab = page === 'home' ? 'home' : page === 'calendar' || (page === 'quiz' && reviewDay) ? 'calendar' :
    page === 'quotes' || page === 'quote-source' || (page === 'read' && reader?.backTo === 'quotes') ? 'quotes' : 'map';
  const showBack = ['setup', 'card', 'read', 'audio', 'audio-library', 'pronunciation', 'locked', 'pending', 'result', 'progress',
    'edit-profile', 'favorites', 'quiz', 'quote-source'].includes(page);
  const syncStatus = offline.record?.withdrawn ? (offline.record.discardedChanges && <p className="offline-status azure-offline-status" role="status">
    Редакция снята. Ответы, которые оставались на устройстве, не засчитаны.</p>) :
    offline.record && (offline.record.queue.length > 0 || !offline.online) &&
    <div className="offline-status azure-offline-status" role="status">
      {offline.error || (offline.syncing ? 'Синхронизируем занятия…' : offline.record.queue.length ?
        'Изменения сохранены на устройстве.' : 'Скачанный урок доступен без интернета.')}
      {offline.online && offline.error && <button className="plain" onClick={() => void offline.sync()}>Повторить отправку</button>}
    </div>;
  let body: ReactNode;
  let dock: ReactNode;

  if (!catalog || !profile) {
    body = action.error
      ? <Notice message={action.error} retry={() => location.reload()} />
      : <p role="status">Загружаем ваши занятия…</p>;
  } else if (page === 'settings' && library) {
    body = <LibraryAdultSettings api={server} onError={onError} profile={profile} busy={action.busy} change={changes => void action.run(async () => {
      setProfile(await api.saveAdultProfile({ ...profile, ...changes }));
    })} />;
  } else if (page === 'setup' || page === 'edit-profile') {
    body = <>
      <AdultTitle eyebrow="Взрослый режим">{page === 'setup' ? 'Как к вам обращаться?' : 'Настройки профиля'}</AdultTitle>
      {page === 'setup' && <img className="azure-setup-art" src={library ? libraryArt('names-banner.jpg') : '/art/adult-folio.jpg'} alt="" />}
      <form className="azure-profile-form" id="adult-profile" onSubmit={saveProfile}>
        <label className="field">Имя или псевдоним<input name="name" required maxLength={60}
          placeholder="Введите имя" aria-invalid={missingName} onInvalid={() => setMissingName(true)}
          onInput={() => setMissingName(false)}
          defaultValue={page === 'setup' ? '' : profile.displayName} autoComplete="nickname" /></label>
        {missingName && <p role="alert">Введите имя или псевдоним.</p>}
        {page === 'edit-profile' && <>{!library && <label className="field">Размер текста<select name="textScale" defaultValue={profile.textScale}>
          <option value="standard">Стандартный</option><option value="large">Крупный</option><option value="extra-large">Очень крупный</option>
        </select></label>}
          {!library && <AutoDownloadSetting />}
          <label className="field">Часовой пояс<input name="timeZone" required maxLength={64} defaultValue={profile.timeZone} /></label>
          {!library && <label className="switch"><span>Кнопки озвучки на карточке имени</span>
            <input name="sound" type="checkbox" defaultChecked={profile.soundEnabled} /></label>}</>}
      </form>
    </>;
    dock = <button className="primary azure-full" form="adult-profile" disabled={action.busy}>{page === 'setup' ? 'Далее' : 'Сохранить'}</button>;
  } else if (page === 'home') {
    body = <>
      <AdultTitle eyebrow="Личный маршрут">Мои занятия</AdultTitle>
      {lesson && current && lesson.nameCode === current.nameCode ?
        <AdultPlate variant="cover" lesson={lesson} library={library} action={<button className="primary azure-cover-cta"
          onClick={() => {
            if (library && !lesson.readyToComplete && lesson.readingPosition) resumeReading();
            else if (!library && lesson.readingPosition && !lesson.completion) {
              openReader(lesson.readingPosition.sectionId, lesson.readingPosition.paragraphIndex);
            } else openName(current, 'home');
          }}>
          {lesson.completion ? library ? 'Открыть изученное имя' : 'Повторить' :
            library ? lesson.readingPosition && !lesson.readyToComplete ? 'Продолжить чтение' : 'Открыть урок' : 'Продолжить'}
          <Icon name="next" /></button>} /> :
        current && <AdultRow icon="book" label={current.title} detail="Открыть доступное имя" onClick={() => openName(current, 'home')} />}
      <div className="azure-quick">
        <button type="button" onClick={() => navigate('calendar')}><img src="/art/adult-calendar.jpg" alt="" />
          <strong>Мой календарь</strong><span><Icon name="next" /></span></button>
        <button type="button" onClick={() => navigate('quotes')}><img src={library ? libraryArt('quotes-cover.jpg') : '/art/adult-quotes.jpg'} alt="" />
          <strong>Цитатник</strong><span><Icon name="next" /></span></button>
      </div>
      <div className="azure-line"><h2>Имена в работе</h2><small>{count} из {total} изучено</small></div>
      <div className="azure-rows">{catalog.items.filter(item => ['started', 'completed'].includes(item.status)).map(item =>
        <NameRow key={item.nameCode} item={item} progress={lesson?.nameCode === item.nameCode ? part(lesson.readCount, lesson.sectionCount) : undefined}
          onClick={() => openName(item, 'home')} />)}</div>
      <button className="azure-inline" onClick={() => navigate('map')}>Все {total} имён <Icon name="next" /></button>
      {library && <AdultRow icon="check" label="Мой прогресс" detail="История занятий" onClick={() => navigate('progress')} />}
    </>;
  } else if (page === 'map') {
    body = <>
      <AdultTitle eyebrow="Книга имён">Карта имён</AdultTitle>
      {library ? <div className="library-adult-map">
        <div><small>Изучено имён</small><strong>{count} <small>из {total}</small></strong>
          <progress className="azure-progress-bar" value={count} max={total} aria-label="Изучено имён" /></div>
        <img src={libraryArt('names-cover.jpg')} alt="" />
      </div> : <div className="azure-sheet azure-map-summary"><Ring count={count} total={total} /><div>
        <strong>Ваш путь</strong><p>Изучайте имена по порядку.<br />К пройденным можно вернуться.</p></div></div>}
      <div className="azure-line"><h2>Имена по порядку</h2><small>{total}</small></div>
      <div className="azure-rows">{catalog.items.map(item => <NameRow item={item} key={item.nameCode}
        progress={lesson?.nameCode === item.nameCode ? part(lesson.readCount, lesson.sectionCount) : undefined}
        onClick={() => openName(item)} />)}</div>
    </>;
  } else if (page === 'locked') {
    body = <><AdultTitle eyebrow={'Карта имён · ' + locked?.ordinal + ' из ' + total}>{locked?.title}</AdultTitle>
      <div className="azure-sheet"><Icon name="lock" />
        <p>{locked?.withdrawn ? 'Редакция урока снята с публикации.' : 'Этот урок пока недоступен.'}</p></div></>;
    dock = <button className="primary azure-full" onClick={back}>{entryPoint === 'quotes' ? 'К цитатнику' : entryPoint === 'map' ? 'К карте имён' : 'Вернуться'}</button>;
  } else if (page === 'card' && lesson) {
    const audio = !!lesson.audioProgress?.complete;
    const displayRead = audio && !library ? lesson.sectionCount : lesson.readCount;
    const openSection = (id: SectionId | 'audio') => {
      if (id === 'audio') {
        setAudioReturn('card');
        navigate('audio');
      } else openReader(id, lesson.readingPosition?.sectionId === id ? lesson.readingPosition.paragraphIndex : 0);
    };
    const favorite = !offline.online ? undefined : () => void action.run(async () => {
      await api.favorite(lesson, !lesson.isFavorite);
      setLesson({ ...lesson, isFavorite: !lesson.isFavorite });
    });
    if (lessonInProgress) {
      body = <div className="library-adult-in-progress">
        <h1>{lesson.title}</h1>
        <AdultPlate variant="progress" lesson={lesson} library favorite={favorite} sound={profile.soundEnabled}
          openPronunciation={() => navigate('pronunciation')} />
        <div className="azure-line"><h2>Разделы имени</h2><small>{lesson.readCount} из {lesson.sectionCount} прочитано</small></div>
        <div className="library-reading-meter" role="progressbar" aria-label="Разделы имени"
          aria-valuemin={0} aria-valuemax={lesson.sectionCount} aria-valuenow={lesson.readCount}>
          {lesson.sections.map(section => <span key={section.id} data-read={section.read} />)}
        </div>
        <SectionRows lesson={lesson} library inProgress open={openSection} />
        <button className="primary azure-full" disabled={action.busy}
          onClick={readingStarted ? resumeReading : () => openSection('audio')}>
          {readingStarted ? 'Продолжить чтение' : 'Продолжить аудиоурок'}<Icon name="next" />
        </button>
        <button className="azure-inline library-progress-calendar" disabled={!offline.online || action.busy}
          onClick={() => navigate('calendar')}><Icon name="calendar" />Календарь повторений</button>
      </div>;
    } else {
      body = <>
        {!library && <p className="azure-eyebrow">Карта имён · {lesson.ordinal} из {total}</p>}
        <AdultPlate lesson={lesson} library={library} sound={profile.soundEnabled} favorite={favorite}
          openPronunciation={library ? () => navigate('pronunciation') : undefined} />
        <p className="azure-meaning">{lesson.definition}</p>
        {profile.soundEnabled && (library ? <button className="azure-inline" type="button" onClick={() => navigate('pronunciation')}>
          <Icon name="sound" />Слушать значение</button> :
          <Speak text={lesson.definition} src={lesson.definitionAudio?.url} label="Слушать значение" />)}
        <div className="azure-name-progress">
          <Ring count={displayRead} total={lesson.sectionCount} />
          <div><h2>Разделы имени</h2><p>{audio ? 'Аудиоурок прослушан' : library ?
            (lesson.readCount ? `Прочитано ${lesson.readCount} из ${lesson.sectionCount}` : 'Выберите раздел или полный аудиоурок') : 'Чтение или полная аудиозапись'}</p></div>
        </div>
        <SectionRows lesson={lesson} library={library} open={openSection} />
        {downloaded && offline.online && <small className="muted">Доступно без интернета</small>}
      </>;
      dock = <>
        <button className="primary azure-full azure-continue" disabled={action.busy || (!pending && !lesson.readyToComplete && !lesson.completion)}
          onClick={lesson.completion ? () => navigate('result') : pending ? () => navigate('pending') : finish}>
          {library && lesson.completion ? 'Открыть итог' : 'Далее'}
          <Icon name="next" /><span className="azure-segments" aria-hidden="true">
            {lesson.sections.map((entry, index) => <i key={entry.id} className={(library ? entry.read : index < displayRead) ? 'filled' : ''} />)}
          </span>
        </button>
        <small>{lesson.completion ? 'Имя изучено' : audio ? 'Аудиоурок прослушан' : lesson.readyToComplete ?
          'Все три раздела прочитаны' : 'Прочитайте три раздела или прослушайте весь урок'}</small>
      </>;
    }
  } else if (page === 'read' && lesson && reader) {
    body = <AdultReader lesson={lesson} library={library} sectionId={reader.id} initialIndex={reader.index} highlight={reader.anchor}
      quotes={quotes} busy={action.busy} onPosition={value => { position.current = value; }}
      onTopic={library ? value => void action.run(async () => {
        const readingPosition = await api.savePosition(lesson, value);
        setLesson(current => current?.revisionId === lesson.revisionId ? { ...current, readingPosition } : current);
      }) : undefined}
      onSave={(passage, paragraphIndex) => void action.run(async () => {
        await api.savePosition(lesson, { sectionId: reader.id, paragraphIndex });
        const saved = await api.saveQuote(lesson, passage.anchor);
        setQuotes(entries => [saved, ...entries.filter(entry => noteKey(entry) !== noteKey(saved))]);
      })}
      onRead={markRead} onPractice={markPractice} />;
    if (library) {
      const read = lesson.sections.some(section => section.id === reader.id && section.read);
      dock = <>
        {reader.id === 'practice' && <button className="secondary azure-full" disabled={action.busy || !!lesson.practiceCompletedAt}
          onClick={markPractice}><Icon name="check" />{lesson.practiceCompletedAt ? 'Действие отмечено' : 'Отметить действие в жизни'}</button>}
        <button className="primary azure-full" disabled={action.busy} onClick={read ? back : markRead}>
          <Icon name={read ? 'back' : 'check'} />{read ? reader.backTo === 'quotes' ? 'К цитатнику' : 'К карточке имени' : 'Отметить раздел прочитанным'}
        </button>
      </>;
    }
  } else if (page === 'pronunciation' && lesson) {
    body = <div className="library-adult-pronunciation">
      <AdultTitle eyebrow={lesson.title + ' · Короткая озвучка'}>Имя и значение</AdultTitle>
      <AdultPlate variant="compact" lesson={lesson} library />
      <p className="azure-meaning">{lesson.definition}</p>
      <div className="library-pronunciation-controls">
        <Speak text={lesson.arabic} src={lesson.pronunciation?.url} arabic label="Послушать имя" className="primary azure-full" />
        <Speak text={lesson.definition} src={lesson.definitionAudio?.url} label="Послушать значение" className="secondary azure-full" />
      </div>
      <p className="azure-subtitle">Короткие записи доступны отдельно от полного урока.</p>
    </div>;
    dock = <button className="secondary azure-full" onClick={() => {
      setAudioReturn('pronunciation');
      navigate('audio');
    }}>К полному аудиоуроку</button>;
  } else if (page === 'audio-library') {
    body = library ? <LibraryAudioShelf lesson={lesson} online={offline.online} audioAvailable={offline.online || (!!downloaded && !downloaded.withdrawn)}
      openFull={() => { setAudioReturn('audio-library'); navigate('audio'); }} /> : <><AdultTitle eyebrow="Мои занятия">Аудиотека</AdultTitle>
      {lesson?.audio ? <AdultRow icon="headphones" label={lesson.title} detail="Полная запись урока" onClick={() => navigate('audio')} />
        : <p className="azure-sheet">Пока нет доступных записей.</p>}
    </>;
  } else if (page === 'audio' && lesson) {
    body = <AdultAudio lesson={lesson} library={library} api={api} onError={onError} flushBeforeExit={flushAudio}
      onProgress={audioProgress => setLesson(current => current ? {
        ...current, audioProgress, readyToComplete: current.readCount === current.sectionCount || audioProgress.complete,
      } : current)} finish={finish} openText={() => openReader('lesson')} />;
    dock = __ISLANDS__ && lesson.audioProgress?.complete ? <>
      <button className="primary azure-full azure-continue" disabled={action.busy}
        onClick={lesson.completion ? () => navigate('result') : pending ? () => navigate('pending') : finish}>
        Далее <Icon name="next" />
        <span className="azure-segments" aria-hidden="true">
          {lesson.sections.map(section => <i key={section.id} className="filled" />)}
        </span>
      </button>
      <small role="status">Аудиоурок прослушан целиком</small>
    </> : <button className="primary azure-full" onClick={back}>{audioFromLibrary ? 'К аудиотеке' : audioReturn === 'pronunciation' ? 'К имени и значению' : 'К карточке имени'}</button>;
  } else if (page === 'pending' && lesson) {
    body = <>
      <AdultTitle eyebrow="Итог урока">Урок пройден</AdultTitle><AdultPlate lesson={lesson} variant="compact" />
      <div className="azure-sheet"><p>Зачёт появится в профиле после синхронизации.</p></div>
    </>;
    dock = <button className="primary azure-full" onClick={() => navigate('map')}>На карту имён <Icon name="next" /></button>;
  } else if (page === 'result' && lesson) {
    body = library ? <LibraryAdultResult lesson={lesson} catalog={catalog} plan={() => navigate('calendar', lesson.nameCode)} /> : <>
      <AdultTitle eyebrow="Итог урока">Имя изучено</AdultTitle><AdultPlate lesson={lesson} variant="compact" />
      <div className="azure-sheet"><h2>{count} из {total} имён изучено</h2><p>Результат сохранён в вашем профиле.</p></div>
      <h2>Что дальше</h2>
      <AdultRow icon="calendar" label="Запланировать повторение" detail="Выбрать день в личном календаре" onClick={() => navigate('calendar')} />
    </>;
    dock = <button className={(library ? 'secondary' : 'primary') + ' azure-full'} onClick={() => navigate('map')}>
      На карту имён <Icon name={library ? 'map' : 'next'} />
    </button>;
  } else if (page === 'quotes') {
    body = <>
      {library ? <><h1>Мой цитатник</h1><LibraryQuoteBanner count={quotes.length} /></> :
        <><AdultTitle eyebrow="Личная коллекция">Цитатник</AdultTitle>
          <p className="azure-subtitle">Отрывки, которые вы сохранили во время чтения.</p></>}
      {!quotes.length && <div className="azure-sheet"><h2>Пока пусто</h2><p>В уроке нажмите «В цитатник» под выделенным абзацем.</p></div>}
      {Array.from(new Set(quotes.map(quote => quote.title))).map(title => <section key={title} className="azure-quote-group">
        {!library && <h2>{title}</h2>}
        {quotes.filter(quote => quote.title === title).map(quote => <PassageBox key={noteKey(quote)} passage={quote}
          heading={library ? quote.title : undefined}>
          {quote.sourceAvailable === false ? <p>Редакция недоступна · отрывок сохранён</p> :
            !quote.isCurrent && <p>Сохранено из предыдущей редакции.</p>}
          {quote.replacement && <>
            {library ? <div className="library-edition-update"><strong>Источник обновился</strong>
              <p>Отрывок остался в той редакции, в которой вы его сохранили.</p></div> :
              <p>Обновлённый источник · {quote.replacement.sourceTitle}</p>}
            {offline.online && <button type="button" className="azure-inline" disabled={action.busy}
              onClick={() => openQuote(quote, quote.replacement!)}>Открыть обновлённый источник<Icon name="next" /></button>}
          </>}
          <button type="button" className="azure-inline" disabled={action.busy} onClick={() => openQuote(quote)}>
            {quote.sourceAvailable === false ? 'Открыть сохранённую копию' :
              library ? 'К абзацу в уроке' : quote.isCurrent ? 'Открыть в уроке' : 'Открыть исходный абзац'}<Icon name="next" /></button>
          {library && quote.sourceAvailable !== false && <button type="button" className="azure-inline"
            onClick={() => { setSavedCopy(quote); show('quote-source'); }}>Источник отрывка</button>}
          <button type="button" className="azure-inline azure-remove-quote" disabled={action.busy} onClick={() => void action.run(async () => {
            await api.removeQuote(quote); setQuotes(entries => entries.filter(item => noteKey(item) !== noteKey(quote)));
          })}>Убрать из цитатника</button>
        </PassageBox>)}
      </section>)}
    </>;
  } else if (page === 'quote-source' && savedCopy) {
    body = library && savedCopy.sourceAvailable !== false ? <>
      <AdultTitle eyebrow={savedCopy.title}>Источник отрывка</AdultTitle>
      <LibraryQuoteSource quote={savedCopy} />
      {savedCopy.editorialStatus === 'editorial_review' && <p className="library-source-note">Атрибуция на редакционной сверке.</p>}
      <PassageBox passage={savedCopy} heading="Сохранённый отрывок" />
      <button type="button" className="primary azure-full" onClick={() => openQuote(savedCopy)}>Открыть абзац в уроке <Icon name="next" /></button>
    </> : <>
      <AdultTitle eyebrow={savedCopy.title}>Источник отрывка</AdultTitle>
      <section className="azure-edition-notice">
        <h2>Редакция недоступна</h2>
        <p>Редакция урока снята с публикации. Этот отрывок остался в вашем цитатнике.</p>
      </section>
      <div className="azure-edition-copy">
        <h2><Icon name="bookmark" />Сохранённая копия</h2>
        {savedCopy.deviceOnly && <small className="azure-edition-device-note">Сохранено только на этом устройстве</small>}
        <blockquote>{savedCopy.text}</blockquote>
      </div>
      <button type="button" className="primary azure-full" onClick={() => openByCode(savedCopy.nameCode, 'quotes')}>
        <Icon name="book" />К карточке имени</button>
      <button type="button" className="plain azure-full" onClick={() => navigate('quotes')}>
        <Icon name="back" />Вернуться в цитатник</button>
    </>;
  } else if (page === 'calendar') {
    body = <AdultCalendar api={api} onError={onError} profile={profile} catalog={catalog} startQuiz={startQuiz}
      initialDate={reviewDay} library={library} reviewName={reviewName} openName={code => openByCode(code, 'calendar')} />;
  } else if (page === 'favorites') {
    if (__ISLANDS__ && !favorites.length) dock = <button className="primary azure-full" onClick={() => navigate('map')}>К карте имён</button>;
    body = <><AdultTitle eyebrow="Личная коллекция">Избранные имена</AdultTitle>
      <p className="azure-subtitle">Имена, к которым вы хотите вернуться.</p>
      {!favorites.length && <div className="azure-sheet"><h2>Пока пусто</h2><p>Нажмите звезду на карточке имени.</p></div>}
      {favorites.map(item => <AdultRow key={item.nameCode} icon="star" label={item.title} detail="Открыть карточку"
        onClick={() => openByCode(item.nameCode)} />)}</>;
  } else if (page === 'progress' && library) {
    body = <LibraryStudyProgress catalog={catalog} lesson={lesson} history={history} profile={profile}
      review={() => navigate('calendar')} />;
  } else if (page === 'profile' && library) {
    body = <div className="library-adult-profile">
      <h1>Мой профиль</h1>
      <section className="library-visitor-card">
        <i><Icon name="person" /></i><div><h2>{guest ? 'Гостевой профиль' : profile.displayName}</h2><p>Взрослый режим</p></div>
      </section>
      <AdultRow icon="book" label="Мой прогресс" detail="Изученные имена и повторения" onClick={() => navigate('progress')} />
      {guest ? <section className="azure-sheet">
        <p>С аккаунтом можно открыть свои занятия и цитаты на другом устройстве.</p>
        <button className="primary azure-full" onClick={() => openAccount('register')}>Создать аккаунт</button>
        <button className="azure-inline" onClick={() => openAccount('login')}>Войти в аккаунт</button>
      </section> : <AdultRow icon="person" label="Аккаунт" detail="Личные данные" onClick={() => openAccount()} />}
      <button className="azure-inline" onClick={chooseRole ?? switchMode}>Сменить режим</button>
      <AdultRow icon="settings" label="Настройки занятий" onClick={() => navigate('settings')} />
      <AdultRow icon="person" label="Настройки профиля" detail="Имя и часовой пояс" onClick={() => navigate('edit-profile')} />
      <AdultRow icon="star" label="Избранные имена" onClick={() => navigate('favorites')} />
    </div>;
  } else if (page === 'profile' || page === 'progress') {
    body = <>
      <AdultTitle eyebrow="Взрослый режим">{page === 'profile' ? profile.displayName : 'Мой прогресс'}</AdultTitle>
      <div className="azure-line"><h2>Изучено имён</h2><small>{count} из {total}</small></div>
      <progress className="azure-progress-bar" value={count} max={total} aria-label="Изучено имён" />
      {page === 'profile' && __ISLANDS__ ? <>
        <AdultRow icon="home" label="Сменить режим" detail="Детский или взрослый" onClick={() => void action.run(async () => { switchMode(); })} />
        <AdultRow icon="book" label="История" detail="Пройденные уроки и повторение" onClick={() => navigate('progress')} />
        <AdultRow icon="star" label="Избранные имена" onClick={() => navigate('favorites')} />
        <AdultRow icon="person" label="Моя семья" detail="Задания и отчёты детей" onClick={() => setIsland('diary')} />
        <AdultRow icon="home" label="Мой остров" detail="Заниматься вместе с ребёнком" onClick={() => setIsland('home')} />
        <details><summary style={{cursor:'pointer',paddingBlock:12}}>Аккаунт и настройки</summary>
          <AdultRow icon="person" label="Аккаунт" detail="Вход и регистрация" onClick={() => openAccount()} />
          <AdultRow icon="settings" label="Настройки профиля" detail="Имя и размер текста" onClick={() => navigate('edit-profile')} />
          <AdultRow icon="headphones" label="Аудиотека" onClick={() => navigate('audio-library')} />
          <button className="azure-inline" onClick={logout}>Выйти</button>
        </details>
      </> : page === 'profile' ? <>
        <AdultRow icon="person" label="Аккаунт" detail="Вход и регистрация" onClick={() => openAccount()} />
        <AdultRow icon="settings" label="Настройки профиля" detail="Имя и размер текста" onClick={() => navigate('edit-profile')} />
        <AdultRow icon="book" label="История" detail="Пройденные уроки и повторение" onClick={() => navigate('progress')} />
        <AdultRow icon="star" label="Избранные имена" onClick={() => navigate('favorites')} />
        <AdultRow icon="headphones" label="Аудиотека" onClick={() => navigate('audio-library')} />
        <AdultRow icon="person" label="Моя семья" detail="Задания и отчёты детей" onClick={() => void action.run(toParentAsync)} />
        <AdultRow icon="home" label={__PLATFORM__ ? 'На главную платформы' : 'Сменить режим'} onClick={() => void action.run(async () => { switchMode(); })} />
        <button className="azure-inline" onClick={logout}>Выйти</button>
      </> : <>
        {completed.map(item => <AdultRow key={item.nameCode} icon="check" label={item.title} detail="Изучено · можно повторить"
          onClick={() => openName(item)} />)}
        {current && <AdultRow icon="book" label="Самопроверка" detail={current.title} onClick={() => startQuiz(current.nameCode)} />}
        {!!history.length && <div className="azure-sheet stack"><h2>История самопроверки</h2>{history.map(item => <p key={item.id}>
          {catalog.items.find(name => name.nameCode === item.nameCode)?.title ?? item.nameCode}
          {' · '}{item.correct ? 'Верный ответ' : 'Была ошибка'}{' · '}{new Date(item.answeredAt).toLocaleDateString('ru-RU')}
        </p>)}</div>}
        {!completed.length && <p className="azure-subtitle">Здесь появятся пройденные имена.</p>}
      </>}
    </>;
  } else if (page === 'quiz' && lesson && quiz) {
    body = <>
      {library ? <><h1>Самопроверка</h1><div className="library-quiz-prompt">
        <span lang="ar" dir="rtl">{lesson.arabic}</span><h2>{quiz.prompt}</h2></div></> :
        <><AdultTitle eyebrow="Самопроверка">{lesson.title}</AdultTitle><h2>{quiz.prompt}</h2></>}
      <div className="azure-rows">{quiz.choices.map(choice => <button key={choice.id} type="button"
        className="azure-sheet azure-choice" disabled={action.busy || feedback?.correct}
        aria-pressed={(library ? selectedAnswer : feedback?.choiceId) === choice.id}
        data-answer={feedback?.choiceId === choice.id ? feedback.correct ? 'correct' : 'retry' : undefined}
        onClick={() => {
          if (library) {
            setSelectedAnswer(choice.id);
            if (feedback) setFeedback(undefined);
          } else checkAnswer(choice.id);
        }}>
        {library && <i aria-hidden="true">{feedback?.correct && feedback.choiceId === choice.id && <Icon name="check" />}</i>}
        {choice.label}</button>)}</div>
      {feedback && <p role="status" className="azure-sheet azure-feedback" data-correct={feedback.correct}>{feedback.correct
        ? library ? 'Верно. ' + feedback.explanation : 'Верно. ' + lesson.title + ' — ' + lesson.translation + '.'
        : 'Попробуйте снова. Вспомните значение имени.'}</p>}
    </>;
    dock = library && !feedback?.correct ? <button className="primary azure-full"
      disabled={!selectedAnswer || action.busy} onClick={() => checkAnswer(selectedAnswer)}>Проверить ответ</button> :
      <button className="primary azure-full" onClick={back}>{reviewDay ? 'К календарю' : 'К прогрессу'}</button>;
  }
  async function toParentAsync() { if (await leavePage()) toParent(); }
  const contextLabels: Partial<Record<Page, string>> = {
    home: 'К библиотеке', map: 'К моим занятиям', setup: 'К выбору режима', card: entryPoint === 'home' ? 'К моим занятиям' :
      entryPoint === 'quotes' ? 'К цитатнику' : entryPoint === 'calendar' ? 'К календарю' : 'К карте имён',
    locked: 'Назад', read: reader?.backTo === 'quotes' ? 'К цитатнику' : 'К имени', audio: audioFromLibrary ? 'К аудиотеке' : audioReturn === 'pronunciation' ? 'К имени и значению' : 'К имени', pronunciation: 'К имени',
    'audio-library': landing === 'audio-library' ? 'К сервисам' : 'К профилю', result: 'К имени', pending: 'К карте имён', quotes: 'К моим занятиям',
    'quote-source': 'К цитатнику', calendar: reviewName ? 'К итогу урока' : calendarReturn === 'card' ? 'К имени' : 'К моим занятиям',
    quiz: reviewDay ? 'К календарю' : 'К прогрессу', profile: landing === 'profile' ? 'К библиотеке' : 'К моим занятиям',
    'edit-profile': 'К профилю', settings: 'К профилю', progress: 'К профилю', favorites: 'К профилю',
  };
  const contexts: Partial<Record<Page, string>> = {
    card: lesson && !lessonInProgress ? `Имена Аллаха · Имя ${lesson.ordinal} из ${total}` : undefined,
    read: lesson ? lesson.title + ' · ' + (reader?.id === 'root' ? 'Раздел 2 из 3' : reader?.id === 'practice' ? 'Раздел 3 из 3' : 'Урок') : undefined,
    audio: lesson ? lesson.title + ' · Полная запись' : undefined,
    result: 'Имена Аллаха · Итог урока', calendar: 'Личный календарь', quiz: 'Повторение имени', quotes: 'Личный профиль',
  };
  if (__ISLANDS__ && island) return <Suspense fallback={<p>Открываем остров…</p>}><AdultIsland api={server} entry={island} parentName={profile?.displayName || 'Родитель'}
    firstLesson={catalog?.items[0] && isAccessible(catalog.items[0]) && catalog.items[0].status !== 'completed'
      ? () => { setIsland(undefined); openName(catalog.items[0]); } : undefined}
    back={() => setIsland(undefined)} manage={() => void action.run(toParentAsync)} /></Suspense>;
  return <main className={'phone azure-app text-' + (profile?.textScale ?? 'standard') +
    (__PLATFORM__ ? ' platform platform-adult' : '') + (library ? ' library-adult' : '')}
    data-adult-page={page} data-islands={__ISLANDS__ || undefined} aria-busy={action.busy}>
    {library ? <LibraryHeader name={profile?.displayName} profileLabel="Личный профиль"
      notifications={openNotifications && page !== 'setup' ? () => void action.run(async () => {
        if (await leavePage()) openNotifications();
      }) : undefined}
      profile={profile && page !== 'setup' && page !== 'profile' ? () => navigate('profile') : undefined} /> :
      <AdultHeader back={showBack ? (page === 'setup' ? switchMode : back) : undefined}
        profile={profile && page !== 'setup' ? () => navigate('profile') : undefined} />}
    <div className="azure-content">
      {library && catalog && profile && <LibraryAdultContext label={contextLabels[page]} detail={contexts[page]} onBack={
        page === 'home' ? () => openPlatform('home') : page === 'setup' ? switchMode : back
      } />}
      {body}{syncStatus}{action.error && catalog && <Notice message={action.error} />}
    </div>
    <footer className="azure-footer">
      {lockNotice && <div className="azure-lock-notice" role="status">Этот урок пока недоступен.</div>}
      {dock && <div className="azure-dock">{dock}</div>}
      {profile && page !== 'setup' && (!library || !['profile', 'settings', 'edit-profile'].includes(page)) && (library ? <PlatformTabs theme="library"
        current={active === 'quotes' || active === 'calendar' || page === 'audio-library' ||
          (page === 'audio' && audioFromLibrary) ? 'services' : 'courses'} select={openPlatform} /> :
        <AdultNav active={active} navigate={navigate} />)}
    </footer>
  </main>;
}

function NameRow({ item, progress, onClick }: { item: NameItem; progress?: number; onClick: () => void }) {
  const status = { locked: 'Закрыто', available: 'Доступно', started: 'В процессе', completed: 'Изучено' }[item.status];
  const closed = item.withdrawn && !isAccessible(item);
  const label = closed ? (item.status === 'completed' ? 'Изучено · редакция снята' : 'Редакция снята') : status;
  const visibleProgress = item.status === 'completed' || item.status === 'available' || (item.status === 'started' && progress !== undefined);
  const value = item.status === 'completed' ? 100 : progress ?? 0;
  return <button className="azure-name-row" data-status={item.status} type="button" onClick={onClick}>
    <span className="azure-name-number">{String(item.ordinal).padStart(2, '0')}</span>
    <span className="azure-name-label"><strong>{item.title}</strong><small>{item.nameCode === 'ar-rahman' ? 'Милостивый · ' :
      item.nameCode === 'ar-rahim' ? 'Милосердный · ' : ''}{label}</small>
      {visibleProgress && <progress className="azure-progress-bar" value={value} max={100} aria-label="Чтение" />}</span>
    <span className="azure-name-status">{item.status === 'locked' ? <Icon name="lock" /> :
      item.status === 'completed' ? <Icon name="check" /> : visibleProgress ? value + '%' : <Icon name="next" />}</span>
  </button>;
}
