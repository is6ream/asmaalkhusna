import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ApiError, signIn, type Api, type Mode, type Session } from './api';
import type { AccountProfile, ChildAccountTabs, Credentials, ProfileStyle } from './account-types';
import { ChildTabs } from './ChildTabs';
import { LibraryHeader, libraryArt } from './LibraryShell';
import { childQrValue } from './family-qr';
import { dateLabel } from './ParentReports';
import { Header, Icon, Notice, useAction, useResource } from './ui';
import './account.css';

export function readCredentials(form: HTMLFormElement): Credentials {
  const values = new FormData(form);
  return { login: String(values.get('login') ?? '').trim(), password: String(values.get('password') ?? '') };
}

export function CredentialsFields({ registering }: { registering: boolean }) {
  const hint = useId();
  return <>
    <label className="field">Электронная почта
      <input type="email" name="login" autoComplete="username" required maxLength={254} />
    </label>
    <label className="field">Пароль
      <input type="password" name="password" aria-label="Пароль" aria-describedby={registering ? hint : undefined}
        autoComplete={registering ? 'new-password' : 'current-password'}
        required minLength={registering ? 12 : 1} maxLength={256} />
      {registering && <small id={hint}>От 12 символов</small>}
    </label>
  </>;
}

type Props = {
  initialView?: 'register' | 'login'; library?: boolean; tabs?: ChildAccountTabs; selectTab?: (tab: keyof ChildAccountTabs) => void;
  api: Api; mode: Mode; appearance?: ProfileStyle; section?: import('./account-types').ProfileSection; signedIn: (session: Session) => void;
  onError: (error: unknown) => void; close: () => void; logout: () => void; switchMode: () => void;
};

export function Account({ api, mode, appearance, section: initialSection, initialView, onError, signedIn, close, logout, switchMode,
  library, tabs, selectTab }: Props) {
  const child = mode === 'child';
  const load = useCallback(async (signal: AbortSignal) => {
    const [profile, requests] = await Promise.all([api.account(signal), child ? api.receivedLinks(signal) : []]);
    return { profile, requests };
  }, [api, child]);
  const { result, error, refresh } = useResource(load, onError, library);
  const action = useAction();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [view, setView] = useState<'profile' | 'register' | 'login'>(initialView ?? 'profile');
  const [section, setSection] = useState(initialSection);
  const [saved, setSaved] = useState<AccountProfile>();
  const [edit, setEdit] = useState(false);
  const [notice, setNotice] = useState('');
  const profile = saved ?? result?.profile;
  useEffect(() => { if (result) setSaved(undefined); }, [result]);

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [view, section]);
  useEffect(() => {
    const refreshVisible = () => {
      if (navigator.onLine && document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', refreshVisible);
    window.addEventListener('online', refreshVisible);
    return () => {
      document.removeEventListener('visibilitychange', refreshVisible);
      window.removeEventListener('online', refreshVisible);
    };
  }, [refresh]);

  function show(next: typeof view) {
    action.clear(); setNotice(''); setView(next);
  }
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const credentials = readCredentials(event.currentTarget);
    void action.run(async () => {
      if (view === 'login') {
        signedIn(await signIn(mode, credentials));
      } else {
        setSaved(await api.register(credentials));
        show('profile');
        setNotice(child ? 'Аккаунт создан. Твой прогресс сохранён.' : 'Аккаунт создан. Ваш прогресс сохранён.');
      }
    });
  }
  function updateChild(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const displayName = String(values.get('name') ?? '').trim();
    if (!profile || !displayName) return;
    void action.run(async () => {
      setSaved(await api.editOwnChild({ displayName, ageBand: values.get('age') === '9-11' ? '9-11' : values.get('age') === '3-5' ? '3-5' : '6-8',
        avatarKey: profile.avatarKey }));
      setEdit(false);
      setNotice('Профиль обновлён.');
    });
  }
  async function decide(id: string, accept: boolean) {
    try {
      await api.decideLink(id, accept);
    } catch (error) {
      if (error instanceof ApiError && ['link_closed', 'not_found'].includes(error.code)) refresh();
      throw error;
    }
    setSaved(undefined);
    refresh();
    setNotice(accept ? 'Семья подключена. Твои уроки и награды остались на месте.' : 'Заявка отклонена.');
  }

  async function copyChildId(publicId: string) {
    try {
      await navigator.clipboard.writeText(publicId);
      setNotice('ID скопирован.');
    } catch {
      document.getElementById('child-public-id')?.focus();
    }
  }

  const linkDisabled = action.busy || !result;
  const guardian = child && section === 'account' && view === 'profile';
  const familyCode = library && child && section === 'family' && view === 'profile';
  const requests = result?.requests ?? [];
  const childProfile = library && child && !section && view === 'profile';
  const back = () => {
    if (view !== 'profile') { show('profile'); return; }
    if (library && child && section && !initialSection) {
      show('profile'); setEdit(false); setSection(undefined);
    } else close();
  };
  const footer = tabs && selectTab && familyCode && <ChildTabs shelf onMap={() => selectTab('map')}
    onMail={() => selectTab('mail')} onCollection={() => selectTab('collection')} />;
  const heading = view === 'register' ? 'Создать аккаунт' : view === 'login' ? 'Вход в аккаунт' :
    section === 'family' ? 'Моя семья' : section === 'account' ? 'Для взрослых' : 'Мой профиль';
  return <main className={library ? 'phone platform account-screen library-account' + (child ? ' library-child' : '') +
    (guardian ? ' account-guardian' : '') : `phone account-screen ${__ISLANDS__ && child ? 'isles-account' : appearance ?? (__PLATFORM__ ? 'platform' : '')}${guardian ? ' account-guardian' : ''}`}>
    {library ? <LibraryHeader name={profile?.displayName} child={child} profile={familyCode && profile ? back : undefined} /> :
      <Header title={__PLATFORM__ ? 'Zungara' : 'Книга имён'} back={back} />}
    <div className="screen stack">
      {library ? <button className="plain library-account-back" type="button" onClick={back} aria-label="Назад">
        <Icon name="back" />{childProfile ? 'К курсам' : child ? 'Мой профиль' : 'К профилю'}
      </button> : !guardian && <div className="mini-icon"><Icon name="person" /></div>}
      <h1 ref={titleRef} tabIndex={-1}>{familyCode ? requests.length ? 'Заявка от семьи' : 'Мой семейный код' : heading}</h1>
      {childProfile ? <>
        {error && <Notice message={error} retry={refresh} />}
        {!profile && !error && <p role="status">Открываем профиль…</p>}
        {profile && <>
          <article className="library-child-profile-card">
            <i aria-hidden="true">{Array.from(profile.displayName)[0]?.toLocaleUpperCase('ru')}</i>
            <div><h2>{profile.displayName}</h2><p>{profile.registered ? 'Есть аккаунт' : 'Гостевой профиль'}
              {profile.ageBand && ' · ' + profile.ageBand.replace('-', '–') + ' лет'}</p></div>
          </article>
          <div className="library-child-profile-links">
            <button type="button" className="library-program-row" onClick={() => { setSection('account'); setEdit(true); }}>
              <span><Icon name="person" /></span><span><strong>Имя и возраст</strong><small>Изменить данные профиля</small></span><Icon name="next" />
            </button>
            <button type="button" className="library-program-row" onClick={() => setSection('family')}>
              <span><Icon name="person" /></span><span><strong>Моя семья</strong><small>{requests.length ? 'Есть заявка на подключение' : 'QR-код и заявки'}</small></span><Icon name="next" />
            </button>
            <button type="button" className="library-program-row" onClick={() => setSection('account')}>
              <span><Icon name="lock" /></span><span><strong>Аккаунт с помощью взрослого</strong>
                <small>{profile.registered ? 'Управлять аккаунтом' : 'Создать аккаунт или войти'}</small></span><Icon name="next" />
            </button>
          </div>
          <button type="button" className="plain library-account-refresh" onClick={profile.registered ? logout : switchMode}>
            Выйти из детского режима
          </button>
        </>}
      </> : familyCode ? <>
        {error && <Notice message={error} retry={refresh} />}
        {!profile && !error && <p role="status">Открываем профиль…</p>}
        {requests.length ? <>
          <p>Принимай заявку, только если знаешь, кто её отправил.</p>
          {requests.map(item => <section key={item.id} className="library-link-request stack">
            <article className="library-family-empty">
              <img src={libraryArt('family-cover.jpg')} alt="" />
              <div><small>Отправитель</small><h2>{item.senderName}</h2><p>Хочет подключиться к твоему профилю.</p></div>
            </article>
            <div className="library-link-explain">
              <strong>Если ты примешь заявку</strong>
              <p><Icon name="book" />Семья сможет присылать тебе уроки.</p>
              <p><Icon name="check" />Семье будут видны твои пройденные занятия.</p>
              <small>Доступна до {dateLabel(item.expiresAt)}</small>
            </div>
            <button className="primary" disabled={linkDisabled} onClick={() => void action.run(() => decide(item.id, true))}>
              <Icon name="check" />Принять заявку</button>
            <button className="secondary" disabled={linkDisabled} onClick={() => void action.run(() => decide(item.id, false))}>Отклонить заявку</button>
          </section>)}
        </> : profile?.publicId && <>
          <p>Покажи код родителю. Когда он отправит заявку, ты увидишь её в своём профиле.</p>
          <article className="library-qr-card">
            <h2>{profile.displayName === 'Путешественник' ? 'Карточка профиля' : profile.displayName}<Icon name="book" /></h2>
            <QRCodeSVG className="child-connection-qr" value={childQrValue(profile.publicId)} size={208}
              marginSize={4} level="M" role="img" aria-label="QR-код ребёнка" />
            <p><Icon name="person" />Для подключения к семье</p>
          </article>
          <article className="panel library-qr-id">
            <div><h2>Мой ID</h2><button className="plain" onClick={() => void copyChildId(profile.publicId!)}>
              Скопировать ID</button></div>
            <input id="child-public-id" aria-label="Твой ID" className="account-id" readOnly value={profile.publicId}
              onFocus={event => event.currentTarget.select()} />
            <small>Родитель может ввести этот ID вместо QR-кода.</small>
          </article>
          {profile.linked && !notice && <p className="positive">Семья подключена.</p>}
        </>}
        {profile && <button className="plain library-account-refresh" disabled={action.busy} onClick={() => {
          setSaved(undefined); refresh();
        }}>Обновить заявки</button>}
      </> : view !== 'profile' ? <>
        <p>{view === 'register' ? child ? 'Попроси взрослого помочь с почтой и паролем. Твои уроки сохранятся.'
          : 'Уроки и сохранения войдут в новый аккаунт.' : 'Откроется профиль выбранного аккаунта.'}</p>
        <form className="panel stack" onSubmit={submit}>
          <CredentialsFields registering={view === 'register'} />
          <button className="primary" disabled={action.busy}>{view === 'register' ? 'Создать аккаунт' : 'Войти'}</button>
        </form>
      </> : <>
        {error && <Notice message={error} retry={refresh} />}
        {!profile && !error && <p role="status">Открываем профиль…</p>}
        {profile && <>
          {section !== 'family' && <div className="panel stack account-person">
            <div className="account-person-summary">
              {guardian && <div className="mini-icon"><Icon name="person" /></div>}
              <div>
                <h2>{child ? profile.displayName : profile.registered ? 'Аккаунт' : 'Гостевой профиль'}</h2>
                <p className="muted">{guardian && profile.ageBand ? profile.ageBand.replace('-', '–') + ' лет · ' : ''}
                  {guardian ? profile.registered ? 'Есть аккаунт' : 'Гостевой профиль' :
                    profile.registered ? profile.email : child ? 'Гостевой профиль' :
                      'Создайте аккаунт, чтобы открыть свой прогресс на другом устройстве.'}</p>
              </div>
            </div>
            {child && <button className={guardian ? 'account-edit secondary' : 'plain'} aria-expanded={edit}
              onClick={() => setEdit(open => !open)}>Изменить имя и возраст</button>}
            {edit && <form className="stack" onSubmit={updateChild}>
              <label className="field">Имя ребёнка<input name="name" required maxLength={60} defaultValue={profile.displayName} /></label>
              <label className="field">Возраст<select aria-label="Возраст" name="age" defaultValue={profile.ageBand ?? '6-8'}>
                <option value="3-5">3–5 лет</option><option value="6-8">6–8 лет</option><option value="9-11">9–11 лет</option>
              </select></label>
              <button className="primary" disabled={action.busy}>Сохранить профиль</button>
            </form>}
          </div>}
          {child && <section className="stack" aria-label="Связь с семьёй">
            {profile.publicId && <div className="panel stack account-family-id">
              <div className="account-qr-row">
                <div>
                  <h2>{guardian ? 'Подключение семьи' : 'Твой ID'}</h2>
                  <p className="muted">{guardian ? 'Родитель может отсканировать QR-код или ввести ID.'
                    : 'Покажи QR-код родителю или отправь ему свой ID.'}</p>
                </div>
                <QRCodeSVG className="child-connection-qr" value={childQrValue(profile.publicId)} size={152}
                  marginSize={4} level="M" role="img" aria-label="QR-код ребёнка" />
              </div>
              <div className="account-copy">
                <input id="child-public-id" aria-label="Твой ID" className="account-id" readOnly value={profile.publicId}
                  onFocus={event => event.currentTarget.select()} />
                <button className="secondary" onClick={() => void copyChildId(profile.publicId!)}>Скопировать ID</button>
              </div>
            </div>}
            {section !== 'account' && <div className="panel stack">
              <div className="section-heading"><h2>Семья</h2>
                <button className="plain" disabled={action.busy} onClick={() => { setSaved(undefined); refresh(); }}>Обновить заявки</button>
              </div>
              {profile.linked ? <p className="positive">Семья подключена.</p> :
                <p>Заявка от родителя появится здесь.</p>}
              {result?.requests.map(item => <article className="account-request stack" key={item.id}>
                <strong>{item.senderName} хочет подключиться</strong>
                <p>После принятия семья сможет видеть твои занятия и назначать уроки. Принимай заявку только от знакомого взрослого.</p>
                <small>Доступна до {dateLabel(item.expiresAt)}</small>
                <button className="primary" disabled={linkDisabled} onClick={() => void action.run(() => decide(item.id, true))}>Принять заявку</button>
                <button className="secondary" disabled={linkDisabled} onClick={() => void action.run(() => decide(item.id, false))}>Отклонить заявку</button>
              </article>)}
            </div>}
          </section>}
          {guardian && <section className="panel stack account-signin">
            <div>
              <h2>Аккаунт ребёнка</h2>
              <p className="muted">{profile.registered ? profile.email : 'Чтобы продолжить уроки на другом устройстве.'}</p>
            </div>
            {!profile.registered && <>
              <button className="primary" onClick={() => show('register')}>Создать аккаунт</button>
              <button className="plain" onClick={() => show('login')}>Войти в свой аккаунт</button>
            </>}
          </section>}
          {section !== 'family' && !guardian && !profile.registered && <>
            <button className="primary" onClick={() => show('register')}>Создать аккаунт</button>
            <button className="secondary" onClick={() => show('login')}>Войти в свой аккаунт</button>
          </>}
          {section !== 'family' && <button className={guardian ? 'plain account-exit' : 'plain'} onClick={profile.registered ? logout : switchMode}>
            {profile.registered ? 'Выйти из аккаунта' : child ? 'Выйти из детского режима' : 'Сменить режим'}
          </button>}
        </>}
      </>}
      {notice && <p className="positive" role="status">{notice}</p>}
      {action.error && <Notice message={action.error} />}
    </div>
    {footer}
  </main>;
}
