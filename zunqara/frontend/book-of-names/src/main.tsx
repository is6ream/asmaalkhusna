import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { openTelegramMiniApp } from './telegram';
import { ApiError, apiFor, forgetGuest, readGuest, readSession, saveGuest, saveSession, signIn, startGuest,
  type Mode, type Session } from './api';
import { Learner } from './Learner';
import { Parent, type FamilyJump } from './Parent';
import { Adult } from './Adult';
import { AdultHeader, AdultTitle } from './AdultLayout';
import { Header, Icon, Notice, useAction } from './ui';
import type { PlatformTab } from './PlatformTabs';
import { PlatformHub } from './PlatformHub';
import { PlatformChild } from './PlatformChild';
import { PlatformThemePicker } from './PlatformThemePicker';
import { LibraryHeader, libraryArt } from './LibraryShell';
import { platformArt, surroundings, usePlatformTheme } from './platform-theme';
import type { AdultEntry } from './adult-types';
import type { ChildAccountTabs, ProfileSection, ProfileStyle } from './account-types';
import { Account, CredentialsFields, readCredentials } from './Account';
import { ChildThemePicker } from './ChildThemePicker';
import type { ThemePreference } from './lesson-scenes';
import { readNamesAppearance, rememberNamesAppearance } from './useNamesAppearance';
import './styles.css';
import './child-typography.css';
import './raised-actions.css';

const search = new URLSearchParams(location.search);
const requested = search.get('mode');
const requestedSection = search.get('section');
const requestedAccess = search.get('access');
type Destination = Mode | 'parent' | 'platform';
const initialMode = requested === 'adult' || requested === 'child' || requested === 'parent' || (__PLATFORM__ && requested === 'platform') ? requested : null;
const authMode = (mode: Destination): Mode => mode === 'child' ? 'child' : 'adult';
type AccessForm = 'login' | 'pair' | null;

const Islands = __ISLANDS__ ? lazy(() => import('./isles/Islands')) : () => null;

function App() {
  const [session, setSession] = useState<Session | null>(() => {
    const active = readSession();
    if (!initialMode || active?.mode === authMode(initialMode)) return active;
    return requestedAccess ? null : readGuest(authMode(initialMode));
  });
  const [mode, setMode] = useState<Destination | null>(() =>
    initialMode ?? (session?.mode === 'child' ? 'child' : session ? __PLATFORM__ ? 'platform' : 'adult' : null));
  const [access, setAccess] = useState<AccessForm>(requestedAccess === 'login' || requestedAccess === 'pair' ? requestedAccess : null);
  const [adultEntry, setAdultEntry] = useState<AdultEntry | undefined>(
    requestedSection === 'audio' || requestedSection === 'quotes' || requestedSection === 'calendar' ||
    (__PLATFORM__ && (requestedSection === 'home' || requestedSection === 'map' || requestedSection === 'first' || requestedSection === 'profile')) ? requestedSection : undefined);
  const [platformTab, setPlatformTab] = useState<Exclude<PlatformTab, 'family'>>('home');
  const [theme, chooseTheme] = usePlatformTheme();
  const [familyJump, setFamilyJump] = useState<FamilyJump>();
  const [expired, setExpired] = useState(false);
  const [showModePicker, setShowModePicker] = useState(false);
  const [startingAppearance, setStartingAppearance] = useState<{ profile: string; value: ThemePreference }>();
  const [accountOpen, setAccountOpen] = useState<{ style?: ProfileStyle; section?: ProfileSection;
    view?: 'register' | 'login'; tabs?: ChildAccountTabs }>();
  const focusBeforeAccount = useRef<{ node: HTMLElement | null; scroll: number }>(null);
  const api = useMemo(() => session ? apiFor(session) : null, [session]);
  const guest = session && readGuest(session.mode)?.accessToken === session.accessToken;
  useEffect(() => {
    if (__PLATFORM__) {
      document.title = 'Zungara';
      document.documentElement.dataset.platformTheme = theme;
    }
  }, [theme]);

  const clearSession = useCallback(() => {
    saveSession(null);
    setStartingAppearance(undefined);
    setAccountOpen(undefined);
    setSession(null);
  }, []);
  const checkSession = useCallback((error: unknown) => {
    if (!(error instanceof ApiError) || error.status !== 401) return;
    if (session) forgetGuest(session);
    clearSession();
    setExpired(true);
  }, [clearSession, session]);

  function chooseMode(mode: Destination | null, section?: AdultEntry, form: AccessForm = null) {
    const url = new URL(location.href);
    if (mode) url.searchParams.set('mode', mode);
    else url.searchParams.delete('mode');
    if (section) url.searchParams.set('section', section);
    else url.searchParams.delete('section');
    if (form) url.searchParams.set('access', form);
    else url.searchParams.delete('access');
    history.replaceState(null, '', url);
    setAdultEntry(section);
    setMode(mode);
    setAccess(form);
  }

  function useSession(next: Session, remember = false) {
    if (remember) saveGuest(next);
    saveSession(next); setSession(next); setExpired(false);
  }
  async function enter(next: Destination, appearance?: ThemePreference) {
    const role = authMode(next);
    const current = session?.mode === role ? session : readGuest(role);
    const active = current ?? await startGuest(role);
    if (appearance) {
      rememberNamesAppearance(active.learnerId, appearance);
      setStartingAppearance({ profile: active.learnerId, value: appearance });
    }
    useSession(active, !current);
    setShowModePicker(false);
    chooseMode(next);
  }
  function showAccount(style?: ProfileStyle, section?: ProfileSection, view?: 'register' | 'login', tabs?: ChildAccountTabs) {
    focusBeforeAccount.current = { node: document.activeElement as HTMLElement | null, scroll: window.scrollY };
    document.querySelectorAll('audio').forEach(audio => { if (!audio.paused) audio.pause(); });
    window.speechSynthesis?.cancel();
    setAccountOpen({ style, section, view, tabs });
  }
  function closeAccount(restoreFocus = true) {
    setAccountOpen(undefined);
    window.dispatchEvent(new Event('family-account-closed'));
    requestAnimationFrame(() => {
      const previous = focusBeforeAccount.current;
      if (!previous || !restoreFocus) return;
      window.scrollTo(0, previous.scroll);
      previous.node?.focus({ preventScroll: true });
    });
  }
  function leave() {
    clearSession();
    chooseMode(null);
  }

  if (!mode || !session || !api || session.mode !== authMode(mode)) {
    return <Access mode={mode} form={access} expired={expired} onMode={(mode, form) => chooseMode(mode, undefined, form)}
      theme={theme} onTheme={chooseTheme} onEnter={enter} showModePicker={showModePicker} onSignedIn={signedIn => {
        useSession(signedIn);
        chooseMode(mode, adultEntry);
      }} />;
  }
  function logout() {
    if (session) forgetGuest(session);
    leave();
    void api?.logout().catch(() => undefined);
  }
  const exit = guest ? leave : logout;
  const profileButton = () => showAccount();
  const openFamily = (jump?: FamilyJump) => { setFamilyJump(jump); chooseMode('parent'); };
  const ChildApp = __PLATFORM__ ? PlatformChild : Learner;
  const screen = mode === 'platform' ? <PlatformHub api={api} theme={theme} onTheme={chooseTheme} initialTab={platformTab}
    onError={checkSession} openProfile={theme === 'library' ? () => chooseMode('adult', 'profile') : profileButton}
    openAdult={section => chooseMode('adult', section)} openFamily={openFamily} /> :
    mode === 'adult' ? <Adult key={session.learnerId} api={api} learnerId={session.learnerId} onError={checkSession}
      initialSection={adultEntry} guest={Boolean(guest)} logout={exit} openAccount={view => showAccount(undefined, undefined, view)} toParent={openFamily}
      chooseRole={() => { setShowModePicker(true); leave(); }}
      library={__PLATFORM__ && theme === 'library'} openNotifications={() => openFamily({ section: 'inbox' })}
      openPlatformTab={tab => {
        setPlatformTab(tab); chooseMode('platform'); window.scrollTo(0, 0);
      }}
      switchMode={() => chooseMode(__PLATFORM__ ? 'platform' : null)} /> :
    mode === 'parent' ? <Parent key={session.learnerId} initialJump={familyJump} api={api} onError={checkSession} logout={exit}
      openProfile={__PLATFORM__ && theme === 'library' ? () => chooseMode('adult', 'profile') : profileButton}
      library={__PLATFORM__ && theme === 'library'} openPlatformTab={tab => { setPlatformTab(tab); chooseMode('platform'); window.scrollTo(0, 0); }}
      back={__PLATFORM__ ? () => chooseMode('platform') : () => chooseMode('adult')} /> :
    __ISLANDS__ ? <Suspense fallback={<div role="status">Открываем карту…</div>}><Islands key={session.learnerId} api={api} session={session} onError={checkSession}
      openAccount={section => showAccount(undefined, section)} accountOpen={Boolean(accountOpen)} leave={() => {setShowModePicker(true);leave();}} /></Suspense> :
    <ChildApp key={session.learnerId + '/' + session.deviceId} api={api} profile={session.learnerId} device={session.deviceId}
      initialAppearance={startingAppearance?.profile === session.learnerId ? startingAppearance.value : undefined}
      onError={checkSession} logout={exit} theme={theme} onTheme={chooseTheme}
      openProfile={(style, section, tabs) => showAccount(style, section, undefined, tabs)}
      backToMode={() => { setShowModePicker(true); leave(); }} />;
  return <>
    <div hidden={Boolean(accountOpen)}>{screen}</div>
    {accountOpen && <Account api={api} mode={session.mode} appearance={accountOpen.style} section={accountOpen.section} initialView={accountOpen.view} onError={checkSession}
      library={__PLATFORM__ && theme === 'library'} tabs={accountOpen.tabs}
      signedIn={signedIn => { useSession(signedIn); closeAccount(); }} close={() => closeAccount()} logout={logout} switchMode={leave}
      selectTab={tab => { closeAccount(false); accountOpen.tabs?.[tab](); }} />}
  </>;
}

function Access({ mode, form, expired, onMode, onSignedIn, onEnter, theme, onTheme, showModePicker }: {
  mode: Destination | null; form: AccessForm; expired: boolean; showModePicker: boolean; onMode: (mode: Destination | null, form?: AccessForm) => void;
  onSignedIn: (session: Session) => void; onEnter: (mode: Destination, preference?: ThemePreference) => Promise<void>;
  theme: ReturnType<typeof usePlatformTheme>[0]; onTheme: ReturnType<typeof usePlatformTheme>[1];
}) {
  const action = useAction();
  const [choosingMode, setChoosingMode] = useState(showModePicker);
  const [childAppearance, setChildAppearance] = useState<ThemePreference>();
  const modeTitle = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (choosingMode && !childAppearance) modeTitle.current?.focus();
  }, [choosingMode, childAppearance]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mode) return;
    const credentials = form === 'pair' && mode === 'child'
      ? { code: String(new FormData(event.currentTarget).get('code') ?? '').trim() }
      : readCredentials(event.currentTarget);
    void action.run(async () => { onSignedIn(await signIn(authMode(mode), credentials)); });
  }

  function choose(mode: Destination | null, form?: AccessForm) { action.clear(); onMode(mode, form); }
  const enter = (mode: Destination) => void action.run(() => onEnter(mode));
  if (!mode && childAppearance && !__PLATFORM__) return <ChildThemePicker value={childAppearance} onChange={setChildAppearance}
    busy={action.busy} error={action.error} onBack={() => { action.clear(); setChildAppearance(undefined); }}
    onContinue={() => void action.run(() => onEnter('child', childAppearance))} />;
  if (!mode && __PLATFORM__ && theme === 'library') return <main className="phone platform library-entry-shell">
    <LibraryHeader />
    {choosingMode ? <div className="library-entry-content">
      <button className="plain catalog-back" type="button" disabled={action.busy} onClick={() => {
        action.clear(); setChoosingMode(false);
      }}><Icon name="back" />К началу</button>
      <h1 ref={modeTitle} tabIndex={-1}>Выберите режим</h1>
      <div className="library-mode-options">
        <button className="library-mode-choice" type="button" aria-label="Детский режим" disabled={action.busy} onClick={() => enter('child')}>
          <img alt="" src={libraryArt('child-mode.jpg')} />
          <span><strong>Детский режим</strong><small>Мои курсы, игры и награды</small></span><Icon name="next" />
        </button>
        <button className="library-mode-choice" type="button" aria-label="Взрослый режим" disabled={action.busy} onClick={() => enter('platform')}>
          <img alt="" src={libraryArt('names-cover.jpg')} />
          <span><strong>Взрослый режим</strong><small>Учиться самому и назначать задания детям</small></span><Icon name="next" />
        </button>
      </div>
      {action.error && <Notice message={action.error} />}
    </div> : <>
      <div className="library-entry-content">
        <h1>Учимся всей семьёй</h1>
        <p>Курсы для детей и взрослых, задания от семьи и прогресс каждого ребёнка.</p>
        <img className="library-welcome-art" alt="" src={libraryArt('welcome.jpg')} />
      </div>
      <footer className="library-entry-footer">
        <button className="primary" onClick={() => setChoosingMode(true)}>Продолжить без аккаунта <Icon name="next" /></button>
        <small>Аккаунт можно создать позже в профиле.</small>
      </footer>
    </>}
  </main>;
  if (!mode && choosingMode && !__ISLANDS__) return <main className={`phone ${__PLATFORM__ ? 'platform' : ''}`}>
    <Header title={__PLATFORM__ ? 'Zungara' : 'Книга имён'} back={action.busy ? undefined : () => {
      action.clear(); setChoosingMode(false);
    }} />
    <div className="screen stack mode-picker">
      <header className="page-title">
        <h1 ref={modeTitle} tabIndex={-1}>Выберите режим</h1>
      </header>
      <button className="panel mode-option" aria-labelledby="guest-child-mode" aria-describedby="guest-child-details"
        disabled={action.busy} onClick={() => {
          if (__PLATFORM__ || __ISLANDS__) enter('child');
          else setChildAppearance(readNamesAppearance(readGuest('child')?.learnerId));
        }}>
        <span className="mini-icon"><Icon name="map" /></span>
        <span><strong id="guest-child-mode">Детский режим</strong><small id="guest-child-details">Игры, уроки и награды</small></span>
        <Icon name="next" />
      </button>
      <button className="panel mode-option" aria-labelledby="guest-adult-mode" aria-describedby="guest-adult-details"
        disabled={action.busy} onClick={() => enter(__PLATFORM__ ? 'platform' : 'adult')}>
        <span className="mini-icon"><Icon name="book" /></span>
        <span><strong id="guest-adult-mode">Взрослый режим</strong>
          <small id="guest-adult-details">{__PLATFORM__ ? 'Курсы и личные занятия' : 'Изучение имён в своём темпе'}</small></span>
        <Icon name="next" />
      </button>
      {action.error && <Notice message={action.error} />}
    </div>
  </main>;
  if (!mode && __PLATFORM__) return <main className="phone platform platform-entry">
    <Header title="Zungara" />
    <div className="screen stack">
      <div className="platform-hero"><img src={platformArt(theme + '.webp')} alt="" />
        <div className="platform-hero-copy"><h1>{surroundings[theme]}</h1></div></div>
      <PlatformThemePicker theme={theme} choose={onTheme} />
      <button className="primary bottom" onClick={() => setChoosingMode(true)}>Продолжить без аккаунта</button>
    </div>
  </main>;
  if (!mode) return <main className="phone azure-app azure-welcome">
    <AdultHeader />
    <div className="azure-content">
      <AdultTitle eyebrow="99 имён Аллаха">Книга имён</AdultTitle>
      <blockquote className="azure-hadith">
        «У Аллаха — девяносто девять имён, сто без одного. Кто постигнет их — войдёт в Рай».
        <cite>{__ISLANDS__ ? 'Аль-Бухари, 6410 · фрагмент в редакции проекта' : 'Сахих аль-Бухари, 6410 · фрагмент'}</cite>
      </blockquote>
      <img className="azure-setup-art" src="/art/adult-folio.jpg" alt="" />
    </div>
    <footer className="azure-footer azure-access-options">
      {__ISLANDS__ ? <>
        {action.error && <Notice message={action.error} />}
        <button className="secondary" disabled={action.busy} onClick={() => enter('child')}>Детский режим <Icon name="next" /></button>
        <button className="primary" disabled={action.busy} onClick={() => enter('adult')}>Взрослый режим <Icon name="next" /></button>
      </> : <button className="primary" onClick={() => setChoosingMode(true)}>Продолжить без аккаунта <Icon name="next" /></button>}
    </footer>
  </main>;

  return <main className={`phone ${__PLATFORM__ ? 'platform' : mode === 'child' ? 'learner paper' : 'parent'}`}>
    <Header title={__PLATFORM__ ? 'Zungara' : 'Книга имён'} back={action.busy ? undefined : () => form ? choose(mode) : choose(null)} />
    <div className="screen auth stack">
      <div className="mini-icon"><Icon name={mode === 'child' ? 'lock' : 'book'} /></div>
      <h1>{mode === 'child' ? 'Вход для ребёнка' : mode === 'parent' ? 'Кабинет родителя' : 'Вход во взрослый режим'}</h1>
      {expired && <p className="notice" role="status">Срок сессии закончился. Можно войти в сохранённый аккаунт или начать заново.</p>}
      {form ? <form className="panel stack" onSubmit={submit}>
        {form === 'pair' && mode === 'child' ?
          <label className="field">Код от родителя<input name="code" autoComplete="off" spellCheck={false} required minLength={32} maxLength={256} /></label> :
          <CredentialsFields registering={false} />}
        <button className="primary" disabled={action.busy}>{action.busy ? 'Входим…' : 'Войти'}</button>
      </form> : <div className="panel stack">
        <button className="primary" disabled={action.busy} onClick={() => enter(mode)}>
          {mode === 'child' ? 'Открыть детский режим' : mode === 'parent' ? 'Открыть кабинет родителя' : 'Открыть взрослый режим'}
        </button>
        <button className="secondary" disabled={action.busy} onClick={() => choose(mode, 'login')}>Войти в свой аккаунт</button>
        {mode === 'child' && <button className="plain" disabled={action.busy} onClick={() => choose(mode, 'pair')}>У меня есть код от родителя</button>}
      </div>}
      {action.error && <Notice message={action.error} />}
    </div>
  </main>;
}

createRoot(document.getElementById('root')!).render(<App />);
requestAnimationFrame(openTelegramMiniApp);
