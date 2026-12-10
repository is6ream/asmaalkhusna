import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Api } from './api';
import { AdultAudio } from './AdultAudio';
import { AdultCalendar } from './AdultCalendar';
import { AdultHeader, AdultNav, AdultPlate, AdultRow, AdultTitle, Ring, SectionRows, Speak,
  type AdultTab } from './AdultLayout';
import { AdultReader, PassageBox } from './AdultReader';
import type { AdultEntry, AdultLesson, AdultProfile, Catalog, Favorite, NameItem, Quiz, QuizFeedback, QuizHistory,
  ReadingPosition, SavedPassage, SectionId } from './adult-types';
import { Icon, Notice, useAction } from './ui';
import { AutoDownloadSetting, useAutomaticDownload } from './offline/automatic';
import { pendingFinish } from './offline/adult-download';
import { useAdultDownload } from './offline/useAdultDownload';
import './adult.css';

type Page = AdultTab | 'setup' | 'profile' | 'edit-profile' | 'favorites' | 'progress' |
  'card' | 'read' | 'audio' | 'audio-library' | 'pending' | 'result' | 'locked' | 'quiz';
type Reader = { id: SectionId; index: number; anchor?: string; backTo?: 'quotes' };
const noteKey = (quote: SavedPassage) => quote.revisionId + '/' + quote.anchor;
const part = (count: number, total: number) => total ? Math.round(count / total * 100) : 0;
const isReading = (page: Page) => page === 'read';

export function Adult({ api: server, learnerId, initialSection, guest, logout, onError, openAccount, toParent, switchMode }: {
  api: Api; learnerId: string; logout: () => void; onError: (error: unknown) => void; toParent: () => void; switchMode: () => void;
  guest: boolean; openAccount: () => void;
  initialSection?: AdultEntry;
}) {
  const offline = useAdultDownload(server, learnerId, onError);
  const landing = initialSection === 'audio' ? 'audio-library' : initialSection;
  const api = offline.api;
  const [page, setPage] = useState<Page>('map');
  const [catalog, setCatalog] = useState<Catalog>();
  const [profile, setProfile] = useState<AdultProfile>();
  const [lesson, setLesson] = useState<AdultLesson>();
  const [locked, setLocked] = useState<NameItem>();
  const [reader, setReader] = useState<Reader>();
  const [quotes, setQuotes] = useState<SavedPassage[]>([]);
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [quiz, setQuiz] = useState<Quiz>();
  const [feedback, setFeedback] = useState<QuizFeedback>();
  const [history, setHistory] = useState<QuizHistory[]>([]);
  const [reviewDay, setReviewDay] = useState<string>();
  const [entryPoint, setEntryPoint] = useState<AdultTab>('map');
  const position = useRef<ReadingPosition | undefined>(undefined);
  const flushAudio = useRef<(() => Promise<boolean>) | null>(null);
  const action = useAction(onError);
  const downloaded = offline.record?.lesson.revisionId === lesson?.revisionId ? offline.record : undefined;
  const pending = pendingFinish(downloaded);
  const preparing = lesson?.nameCode === 'ar-rahman' && offline.supported && offline.online &&
    !action.busy && !downloaded && ['card', 'read', 'audio'].includes(page);
  useAutomaticDownload(preparing ? learnerId + '/' + lesson.revisionId : undefined, current => offline.download(lesson!, current));

  useEffect(() => {
    void action.run(async () => {
      const [catalog, profile, quotes] = await Promise.all([api.adultCatalog(), api.adultProfile(), api.adultQuotes()]);
      const current = catalog.items.find(item => item.status === 'started') ??
        catalog.items.find(item => item.status === 'available') ?? catalog.items.find(item => item.status === 'completed');
      const cached = await offline.read();
      if (current) setLesson(await api.adultLesson(current.nameCode, current.resumeRevisionId ?? undefined));
      setCatalog(catalog);
      setProfile(profile);
      setQuotes(quotes);
      if (profile.displayName === 'Взрослый' && !guest) setPage('setup');
      else if (pendingFinish(cached)) setPage('pending');
      else if (landing) setPage(landing);
      else if (current && current.status !== 'available') {
        setPage('home');
      }
    });
  }, [api]);

  useEffect(() => {
    const confirmed = offline.confirmed;
    if (!confirmed) return;
    setCatalog(confirmed.catalog);
    setLesson(current => current?.revisionId === confirmed.lesson.revisionId ? confirmed.lesson : current);
    setQuotes(confirmed.quotes);
  }, [offline.confirmed]);

  useEffect(() => {
    if (page === 'pending' && lesson?.completion) setPage('result');
  }, [page, lesson?.completion]);

  function show(next: Page) {
    setPage(next);
    window.scrollTo(0, 0);
  }
  async function leavePage() {
    if (page === 'audio' && flushAudio.current && !await flushAudio.current()) return false;
    if (isReading(page) && lesson && position.current) {
      const readingPosition = await api.savePosition(lesson, position.current);
      setLesson(current => current?.revisionId === lesson.revisionId ? { ...current, readingPosition } : current);
    }
    return true;
  }
  function navigate(next: Page) {
    if (next === page) return;
    void action.run(async () => {
      if (!await leavePage()) return;
      if (!offline.online && ['calendar', 'favorites', 'edit-profile'].includes(next)) {
        throw new Error('Для этого раздела подключитесь к интернету.');
      }
      if (next === 'quotes') setQuotes(await api.adultQuotes());
      if (next === 'favorites') setFavorites(await api.adultFavorites());
      if (next === 'progress' && offline.online) setHistory(await api.quizHistory());
      show(next);
    });
  }

  function openName(item: NameItem, from: AdultTab = 'map') {
    void action.run(async () => {
      if (!await leavePage()) return;
      setEntryPoint(from);
      if (item.status === 'locked') { setLocked(item); show('locked'); return; }
      setLesson(await api.adultLesson(item.nameCode, item.resumeRevisionId ?? undefined));
      show('card');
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
  function openQuote(quote: SavedPassage) {
    void action.run(async () => {
      const exact = await api.adultLesson(quote.nameCode, quote.revisionId);
      setLesson(exact);
      setReader({ id: quote.sectionId, index: quote.paragraphIndex, anchor: quote.anchor, backTo: 'quotes' });
      setEntryPoint('quotes');
      show('read');
    });
  }
  function startQuiz(code: string, day?: string) {
    void action.run(async () => {
      if (!offline.online) throw new Error('Для самопроверки подключитесь к интернету.');
      const item = catalog?.items.find(entry => entry.nameCode === code);
      if (!item || !await leavePage()) return;
      const selected = await api.adultLesson(code, item.resumeRevisionId ?? undefined);
      setQuiz(await api.quiz(selected));
      setLesson(selected);
      setReviewDay(day);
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
    const destinations: Partial<Record<Page, Page>> = {
      card: entryPoint, locked: entryPoint, read: reader?.backTo ?? 'card', audio: 'card', pending: 'map', result: 'map',
      favorites: 'profile', progress: 'profile', 'edit-profile': 'profile', 'audio-library': 'profile',
      quiz: reviewDay ? 'calendar' : 'progress',
    };
    navigate(destinations[page] ?? 'home');
  }
  function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile) return;
    const data = new FormData(event.currentTarget);
    const displayName = String(data.get('name') ?? '').trim();
    if (!displayName) return;
    const timeZone = page === 'setup'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || profile.timeZone
      : String(data.get('timeZone') ?? profile.timeZone).trim();
    const textScale = (data.get('textScale') ?? profile.textScale) as AdultProfile['textScale'];
    void action.run(async () => {
      setProfile(await api.saveAdultProfile({ ...profile, displayName, timeZone, textScale,
        soundEnabled: page === 'setup' ? profile.soundEnabled : data.get('sound') === 'on' }));
      show(page === 'setup' ? landing ?? 'map' : 'profile');
    });
  }

  const total = catalog?.totalCount ?? 99;
  const count = catalog?.completedCount ?? 0;
  const current = catalog?.items.find(item => item.status === 'started') ??
    catalog?.items.find(item => item.status === 'available') ?? catalog?.items.find(item => item.status === 'completed');
  const completed = catalog?.items.filter(item => item.status === 'completed') ?? [];
  const active: AdultTab = page === 'home' ? 'home' : page === 'calendar' || (page === 'quiz' && reviewDay) ? 'calendar' :
    page === 'quotes' || (page === 'read' && reader?.backTo === 'quotes') ? 'quotes' : 'map';
  const showBack = ['setup', 'card', 'read', 'audio', 'audio-library', 'locked', 'pending', 'result', 'progress',
    'edit-profile', 'favorites', 'quiz'].includes(page);
  const syncStatus = offline.record && (offline.record.queue.length > 0 || !offline.online) &&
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
  } else if (page === 'setup' || page === 'edit-profile') {
    body = <>
      <AdultTitle eyebrow="Взрослый режим">{page === 'setup' ? 'Как к вам обращаться?' : 'Настройки профиля'}</AdultTitle>
      {page === 'setup' && <img className="azure-setup-art" src="/art/adult-folio.jpg" alt="" />}
      <form className="azure-profile-form" id="adult-profile" onSubmit={saveProfile}>
        <label className="field">Имя или псевдоним<input name="name" required maxLength={60}
          defaultValue={page === 'setup' ? '' : profile.displayName} autoComplete="nickname" /></label>
        {page === 'edit-profile' && <><label className="field">Размер текста<select name="textScale" defaultValue={profile.textScale}>
          <option value="standard">Стандартный</option><option value="large">Крупный</option><option value="extra-large">Очень крупный</option>
        </select></label>
          <AutoDownloadSetting />
          <label className="field">Часовой пояс<input name="timeZone" required maxLength={64} defaultValue={profile.timeZone} /></label>
          <label className="switch"><span>Кнопки озвучки на карточке имени</span>
            <input name="sound" type="checkbox" defaultChecked={profile.soundEnabled} /></label></>}
      </form>
    </>;
    dock = <button className="primary azure-full" form="adult-profile" disabled={action.busy}>{page === 'setup' ? 'Далее' : 'Сохранить'}</button>;
  } else if (page === 'home') {
    body = <>
      <AdultTitle eyebrow="Личный маршрут">Мои занятия</AdultTitle>
      {lesson && current && lesson.nameCode === current.nameCode ?
        <AdultPlate variant="cover" lesson={lesson} action={<button className="primary azure-cover-cta"
          onClick={() => lesson.readingPosition && !lesson.completion
            ? openReader(lesson.readingPosition.sectionId, lesson.readingPosition.paragraphIndex) : openName(current, 'home')}>
          {lesson.completion ? 'Повторить' : 'Продолжить'}<Icon name="next" /></button>} /> :
        current && <AdultRow icon="book" label={current.title} detail="Открыть доступное имя" onClick={() => openName(current, 'home')} />}
      <div className="azure-quick">
        <button type="button" onClick={() => navigate('calendar')}><img src="/art/adult-calendar.jpg" alt="" />
          <strong>Мой календарь</strong><span><Icon name="next" /></span></button>
        <button type="button" onClick={() => navigate('quotes')}><img src="/art/adult-quotes.jpg" alt="" />
          <strong>Цитатник</strong><span><Icon name="next" /></span></button>
      </div>
      <div className="azure-line"><h2>Имена в работе</h2><small>{count} из {total} изучено</small></div>
      <div className="azure-rows">{catalog.items.filter(item => ['started', 'completed'].includes(item.status)).map(item =>
        <NameRow key={item.nameCode} item={item} progress={lesson?.nameCode === item.nameCode ? part(lesson.readCount, lesson.sectionCount) : undefined}
          onClick={() => openName(item, 'home')} />)}</div>
      <button className="azure-inline" onClick={() => navigate('map')}>Все {total} имён <Icon name="next" /></button>
    </>;
  } else if (page === 'map') {
    body = <>
      <AdultTitle eyebrow="Книга имён">Карта имён</AdultTitle>
      <div className="azure-sheet azure-map-summary"><Ring count={count} total={total} /><div>
        <strong>Ваш путь</strong><p>Изучайте имена по порядку.<br />К пройденным можно вернуться.</p></div></div>
      <div className="azure-line"><h2>Имена по порядку</h2><small>{total}</small></div>
      <div className="azure-rows">{catalog.items.map(item => <NameRow item={item} key={item.nameCode}
        progress={lesson?.nameCode === item.nameCode ? part(lesson.readCount, lesson.sectionCount) : undefined}
        onClick={() => openName(item)} />)}</div>
    </>;
  } else if (page === 'locked') {
    body = <><AdultTitle eyebrow={'Карта имён · ' + locked?.ordinal + ' из ' + total}>{locked?.title}</AdultTitle>
      <div className="azure-sheet"><Icon name="lock" /><p>Этот урок пока недоступен.</p></div></>;
    dock = <button className="primary azure-full" onClick={back}>К карте имён</button>;
  } else if (page === 'card' && lesson) {
    const audio = !!lesson.audioProgress?.complete;
    const displayRead = audio ? lesson.sectionCount : lesson.readCount;
    body = <>
      <p className="azure-eyebrow">Карта имён · {lesson.ordinal} из {total}</p>
      <AdultPlate lesson={lesson} sound={profile.soundEnabled} favorite={!offline.online ? undefined : () => void action.run(async () => {
        await api.favorite(lesson, !lesson.isFavorite);
        setLesson({ ...lesson, isFavorite: !lesson.isFavorite });
      })} />
      <p className="azure-meaning">{lesson.definition}</p>
      {profile.soundEnabled && <Speak text={lesson.definition} label="Слушать значение" />}
      <div className="azure-name-progress">
        <Ring count={displayRead} total={lesson.sectionCount} />
        <div><h2>Разделы имени</h2><p>{audio ? 'Аудиоурок прослушан' : 'Чтение или полная аудиозапись'}</p></div>
      </div>
      <SectionRows lesson={lesson} open={id => id === 'audio' ? navigate('audio') : openReader(id,
        lesson.readingPosition?.sectionId === id ? lesson.readingPosition.paragraphIndex : 0)} />
      {downloaded && offline.online && <small className="muted">Доступно без интернета</small>}
    </>;
    dock = <>
      <button className="primary azure-full azure-continue" disabled={action.busy || (!lesson.readyToComplete && !lesson.completion)}
        onClick={lesson.completion ? () => navigate('result') : pending ? () => navigate('pending') : finish}>
        Далее <Icon name="next" /><span className="azure-segments" aria-hidden="true">
          {lesson.sections.map((entry, index) => <i key={entry.id} className={index < displayRead ? 'filled' : ''} />)}
        </span>
      </button>
      <small>{lesson.completion ? 'Имя изучено' : audio ? 'Аудиоурок прослушан' : lesson.readyToComplete ?
        'Все три раздела прочитаны' : 'Прочитайте три раздела или прослушайте весь урок'}</small>
    </>;
  } else if (page === 'read' && lesson && reader) {
    body = <AdultReader lesson={lesson} sectionId={reader.id} initialIndex={reader.index} highlight={reader.anchor}
      quotes={quotes} busy={action.busy} onPosition={value => { position.current = value; }}
      onSave={(passage, paragraphIndex) => void action.run(async () => {
        await api.savePosition(lesson, { sectionId: reader.id, paragraphIndex });
        const saved = await api.saveQuote(lesson, passage.anchor);
        setQuotes(entries => [saved, ...entries.filter(entry => noteKey(entry) !== noteKey(saved))]);
      })}
      onRead={() => void action.run(async () => {
        if (!await leavePage()) return;
        const read = await api.markSection(lesson, reader.id);
        setLesson(read); setCatalog(await api.adultCatalog()); show('card');
      })}
      onPractice={() => void action.run(async () => {
        const response = await api.markPractice(lesson);
        setLesson({ ...lesson, practiceCompletedAt: response.completedAt });
      })} />;
  } else if (page === 'audio-library') {
    body = <><AdultTitle eyebrow="Мои занятия">Аудиотека</AdultTitle>
      {lesson?.audio ? <AdultRow icon="headphones" label={lesson.title} detail="Полная запись урока" onClick={() => navigate('audio')} />
        : <p className="azure-sheet">Пока нет доступных записей.</p>}
    </>;
  } else if (page === 'audio' && lesson) {
    body = <AdultAudio lesson={lesson} api={api} onError={onError} flushBeforeExit={flushAudio}
      onProgress={audioProgress => setLesson(current => current ? {
        ...current, audioProgress, readyToComplete: current.readCount === current.sectionCount || audioProgress.complete,
      } : current)} finish={finish} openText={() => openReader('lesson')} />;
    dock = <button className="primary azure-full" onClick={() => navigate('card')}>К карточке имени</button>;
  } else if (page === 'pending' && lesson) {
    body = <>
      <AdultTitle eyebrow="Итог урока">Урок пройден</AdultTitle><AdultPlate lesson={lesson} variant="compact" />
      <div className="azure-sheet"><p>Зачёт появится в профиле после синхронизации.</p></div>
    </>;
    dock = <button className="primary azure-full" onClick={() => navigate('map')}>На карту имён <Icon name="next" /></button>;
  } else if (page === 'result' && lesson) {
    body = <>
      <AdultTitle eyebrow="Итог урока">Имя изучено</AdultTitle><AdultPlate lesson={lesson} variant="compact" />
      <div className="azure-sheet"><h2>{count} из {total} имён изучено</h2><p>Результат сохранён в вашем профиле.</p></div>
      <h2>Что дальше</h2>
      <AdultRow icon="calendar" label="Запланировать повторение" detail="Выбрать день в личном календаре" onClick={() => navigate('calendar')} />
    </>;
    dock = <button className="primary azure-full" onClick={() => navigate('map')}>На карту имён <Icon name="next" /></button>;
  } else if (page === 'quotes') {
    body = <>
      <AdultTitle eyebrow="Личная коллекция">Цитатник</AdultTitle><p className="azure-subtitle">Отрывки, которые вы сохранили во время чтения.</p>
      {!quotes.length && <div className="azure-sheet"><h2>Пока пусто</h2><p>В уроке нажмите «В цитатник» под выделенным абзацем.</p></div>}
      {Array.from(new Set(quotes.map(quote => quote.title))).map(title => <section key={title} className="azure-quote-group">
        <h2>{title}</h2>
        {quotes.filter(quote => quote.title === title).map(quote => <PassageBox key={noteKey(quote)} passage={quote}>
          {!quote.isCurrent && <p>Сохранено из предыдущей редакции. В уроке вышла обновлённая версия.</p>}
          <button type="button" className="azure-inline" disabled={action.busy} onClick={() => openQuote(quote)}>
            {quote.isCurrent ? 'Открыть в уроке' : 'Открыть исходный абзац'}<Icon name="next" /></button>
          <button type="button" className="azure-inline azure-remove-quote" disabled={action.busy} onClick={() => void action.run(async () => {
            await api.removeQuote(quote); setQuotes(entries => entries.filter(item => noteKey(item) !== noteKey(quote)));
          })}>Убрать из цитатника</button>
        </PassageBox>)}
      </section>)}
    </>;
  } else if (page === 'calendar') {
    body = <AdultCalendar api={api} onError={onError} profile={profile} catalog={catalog} startQuiz={startQuiz}
      initialDate={reviewDay} openName={code => openByCode(code, 'calendar')} />;
  } else if (page === 'favorites') {
    body = <><AdultTitle eyebrow="Личная коллекция">Избранные имена</AdultTitle>
      <p className="azure-subtitle">Имена, к которым вы хотите вернуться.</p>
      {!favorites.length && <div className="azure-sheet"><h2>Пока пусто</h2><p>Нажмите звезду на карточке имени.</p></div>}
      {favorites.map(item => <AdultRow key={item.nameCode} icon="star" label={item.title} detail="Открыть карточку"
        onClick={() => openByCode(item.nameCode)} />)}</>;
  } else if (page === 'profile' || page === 'progress') {
    body = <>
      <AdultTitle eyebrow="Взрослый режим">{page === 'profile' ? profile.displayName : 'Мой прогресс'}</AdultTitle>
      <div className="azure-line"><h2>Изучено имён</h2><small>{count} из {total}</small></div>
      <progress className="azure-progress-bar" value={count} max={total} aria-label="Изучено имён" />
      {page === 'profile' ? <>
        <AdultRow icon="person" label="Аккаунт" detail="Вход и регистрация" onClick={openAccount} />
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
      <AdultTitle eyebrow="Самопроверка">{lesson.title}</AdultTitle><h2>{quiz.prompt}</h2>
      <div className="azure-rows">{quiz.choices.map(choice => <button key={choice.id} type="button"
        className="azure-sheet azure-choice" disabled={action.busy || feedback?.correct} aria-pressed={feedback?.choiceId === choice.id}
        onClick={() => void action.run(async () => setFeedback(await api.answerAdult(lesson, choice.id, reviewDay ?? null)))}>
        {choice.label}</button>)}</div>
      {feedback && <p role="status" className="azure-sheet azure-feedback">{feedback.correct
        ? 'Верно. ' + lesson.title + ' — ' + lesson.translation + '.'
        : 'Попробуйте снова. Вспомните значение имени.'}</p>}
    </>;
    dock = <button className="primary azure-full" onClick={back}>{reviewDay ? 'К календарю' : 'К прогрессу'}</button>;
  }
  async function toParentAsync() { if (await leavePage()) toParent(); }
  return <main className={'phone azure-app text-' + (profile?.textScale ?? 'standard') +
    (__PLATFORM__ ? ' platform platform-adult' : '')} aria-busy={action.busy}>
    <AdultHeader back={showBack ? (page === 'setup' ? switchMode : back) : undefined}
      profile={profile && page !== 'setup' ? () => navigate('profile') : undefined} />
    <div className="azure-content">{body}{syncStatus}{action.error && catalog && <Notice message={action.error} />}</div>
    <footer className="azure-footer">
      {dock && <div className="azure-dock">{dock}</div>}
      {profile && page !== 'setup' && <AdultNav active={active} navigate={navigate} />}
    </footer>
  </main>;
}

function NameRow({ item, progress, onClick }: { item: NameItem; progress?: number; onClick: () => void }) {
  const label = { locked: 'Закрыто', available: 'Доступно', started: 'В процессе', completed: 'Изучено' }[item.status];
  const visibleProgress = item.status === 'completed' || item.status === 'available' || (item.status === 'started' && progress !== undefined);
  const value = item.status === 'completed' ? 100 : progress ?? 0;
  return <button className="azure-name-row" type="button" onClick={onClick}>
    <span className="azure-name-number">{String(item.ordinal).padStart(2, '0')}</span>
    <span className="azure-name-label"><strong>{item.title}</strong><small>{item.nameCode === 'ar-rahman' ? 'Милостивый · ' :
      item.nameCode === 'ar-rahim' ? 'Милосердный · ' : ''}{label}</small>
      {visibleProgress && <progress className="azure-progress-bar" value={value} max={100} aria-label="Чтение" />}</span>
    <span className="azure-name-status">{item.status === 'locked' ? <Icon name="lock" /> :
      item.status === 'completed' ? <Icon name="check" /> : visibleProgress ? value + '%' : <Icon name="next" />}</span>
  </button>;
}
