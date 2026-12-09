import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ApiError, signIn, type Api, type Mode, type Session } from './api';
import type { AccountProfile, Credentials, ProfileStyle } from './account-types';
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
  api: Api; mode: Mode; appearance?: ProfileStyle; section?: import('./account-types').ProfileSection; signedIn: (session: Session) => void;
  onError: (error: unknown) => void; close: () => void; logout: () => void; switchMode: () => void;
};

export function Account({ api, mode, appearance, section, onError, signedIn, close, logout, switchMode }: Props) {
  const child = mode === 'child';
  const load = useCallback(async (signal: AbortSignal) => {
    const [profile, requests] = await Promise.all([api.account(signal), child ? api.receivedLinks(signal) : []]);
    return { profile, requests };
  }, [api, child]);
  const { result, error, refresh } = useResource(load, onError);
  const action = useAction();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const [view, setView] = useState<'profile' | 'register' | 'login'>('profile');
  const [saved, setSaved] = useState<AccountProfile>();
  const [edit, setEdit] = useState(false);
  const [notice, setNotice] = useState('');
  const profile = saved ?? result?.profile;
  useEffect(() => { if (result) setSaved(undefined); }, [result]);

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [view]);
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
      setSaved(await api.editOwnChild({ displayName, ageBand: values.get('age') === '3-5' ? '3-5' : '6-8',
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
  const guardian = !__PLATFORM__ && child && section === 'account' && view === 'profile';
  return <main className={`phone account-screen ${appearance ?? (__PLATFORM__ ? 'platform' : '')}${guardian ? ' account-guardian' : ''}`}>
    <Header title={__PLATFORM__ ? 'Zungara' : 'Книга имён'} back={view === 'profile' ? close : () => show('profile')} />
    <div className="screen stack">
      {!guardian && <div className="mini-icon"><Icon name="person" /></div>}
      <h1 ref={titleRef} tabIndex={-1}>{view === 'register' ? 'Создать аккаунт' : view === 'login' ? 'Вход в аккаунт' : section === 'family' ? 'Моя семья' : section === 'account' ? 'Для взрослых' : 'Мой профиль'}</h1>
      {view !== 'profile' ? <>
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
                <p className="muted">{guardian && profile.ageBand ? (profile.ageBand === '3-5' ? '3–5 лет · ' : '6–8 лет · ') : ''}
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
                <option value="3-5">3–5 лет</option><option value="6-8">6–8 лет</option>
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
  </main>;
}
