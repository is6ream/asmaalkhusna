import { useCallback, useState, type FormEvent } from 'react';
import type { Api, Child, Family } from './api';
import type { InboxItem, InboxSettings } from './family-types';
import { dateLabel } from './ParentReports';
import { Icon, Notice, useAction, useResource } from './ui';

type ErrorHandler = (error: unknown) => void;

export function ChildProfile({ api, child, onError, saved }: { api: Api; child: Child; onError: ErrorHandler; saved: () => void }) {
  const action = useAction(onError);
  const [open, setOpen] = useState(false);
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const displayName = String(form.get('name') ?? '').trim();
    if (!displayName) return;
    void action.run(async () => {
      await api.editChild(child.id, { displayName, ageBand: form.get('age') === '3-5' ? '3-5' : '6-8',
        avatarKey: String(form.get('avatar') ?? child.avatarKey) });
      setOpen(false);
      saved();
    });
  }
  return <section className="panel stack">
    <button className="secondary" aria-expanded={open} onClick={() => setOpen(value => !value)}>Редактировать профиль</button>
    {open && <form className="stack" onSubmit={submit}>
      <label className="field">Имя ребёнка<input name="name" required maxLength={60} defaultValue={child.displayName} /></label>
      <label className="field">Возраст<select aria-label="Возраст" name="age" defaultValue={child.ageBand}>
        <option value="3-5">3–5 лет</option><option value="6-8">6–8 лет</option>
      </select></label>
      <label className="field">Аватар<select aria-label="Аватар" name="avatar" defaultValue={child.avatarKey}>
        <option value="bird">Птичка</option><option value="flower">Цветок</option><option value="book">Книга</option>
        {!['bird', 'flower', 'book'].includes(child.avatarKey) && <option value={child.avatarKey}>Текущий аватар</option>}
      </select></label>
      <button className="primary" disabled={action.busy}>Сохранить изменения</button>
    </form>}
    {action.error && <Notice message={action.error} />}
  </section>;
}

export function Devices({ api, child, onError }: { api: Api; child: Child; onError: ErrorHandler }) {
  const load = useCallback((signal: AbortSignal) => api.devices(child.id, signal), [api, child.id]);
  const devices = useResource(load, onError);
  const action = useAction(onError);
  const [selected, setSelected] = useState('');
  return <details className="panel">
    <summary>Подключённые устройства</summary>
    <div className="stack report-service-history">
      <button className="plain" onClick={devices.refresh}>Обновить список устройств</button>
      {devices.error && <Notice message={devices.error} retry={devices.refresh} />}
      {!devices.result && !devices.error && <p role="status">Загружаем устройства…</p>}
      {devices.result?.length === 0 && <p>Пока нет активных устройств.</p>}
      {devices.result?.map((device, index) => <div key={device.deviceId} className="panel stack">
        <p>Устройство {index + 1} · доступ до {dateLabel(device.expiresAt)}</p>
        {selected === device.deviceId ? <div className="pair">
          <button className="secondary" disabled={action.busy} onClick={() => setSelected('')}>Оставить</button>
          <button className="primary" disabled={action.busy} onClick={() => void action.run(async () => {
            await api.revokeDevice(child.id, device.deviceId); setSelected(''); devices.refresh();
          })}>Отключить устройство</button>
        </div> : <button className="plain" onClick={() => setSelected(device.deviceId)}>Отозвать доступ</button>}
      </div>)}
      {action.error && <Notice message={action.error} />}
    </div>
  </details>;
}

export function Inbox({ api, family, children, onError, onChild, library }: {
  api: Api; family: Family; children: Child[]; onError: ErrorHandler; onChild: (id: string, item: InboxItem) => void; library?: boolean;
}) {
  const load = useCallback(async (signal: AbortSignal) => {
    const [items, settings] = await Promise.all([api.inbox(family.id, signal), api.inboxSettings(family.id, signal)]);
    return { items, settings };
  }, [api, family.id]);
  const data = useResource(load, onError);
  const action = useAction(onError);
  const [unread, setUnread] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [optimistic, setOptimistic] = useState<InboxSettings>();
  const settings = optimistic ?? data.result?.settings;
  function preference(key: keyof InboxSettings, value: boolean) {
    if (!settings || action.busy) return;
    const updated = { ...settings, [key]: value };
    setOptimistic(updated);
    void action.run(async () => {
      try { setOptimistic(await api.updateInbox(family.id, updated)); }
      catch (error) { setOptimistic(settings); throw error; }
    });
  }
  return <section className={'stack' + (library ? ' library-inbox' : '')}>
    {library ? <h1>Уведомления</h1> : <div className="section-heading"><h2>Уведомления</h2><button className="plain" onClick={() => {
      setOptimistic(undefined); data.refresh();
    }}>Обновить</button></div>}
    {data.error && <Notice message={data.error} retry={data.refresh} />}
    {!data.result && !data.error && <p role="status">Загружаем уведомления…</p>}
    {data.result && <>
      {library && <div className="library-inbox-controls">
        <div className="library-catalog-filters" role="group" aria-label="Какие уведомления показать">
          <button type="button" aria-pressed={!unread} onClick={() => setUnread(false)}>Все</button>
          <button type="button" aria-pressed={unread} onClick={() => setUnread(true)}>Непрочитанные</button>
        </div>
        <button type="button" className="plain" aria-expanded={showSettings} onClick={() => setShowSettings(value => !value)}>Настроить</button>
      </div>}
      {(!library || showSettings) && <div className="panel stack">
        <label className="switch"><span>Завершённые уроки</span><input type="checkbox" checked={settings?.lessons}
          disabled={action.busy} onChange={event => preference('lessons', event.currentTarget.checked)} /></label>
        <label className="switch"><span>Завершённые сервисы</span><input type="checkbox" checked={settings?.services}
          disabled={action.busy} onChange={event => preference('services', event.currentTarget.checked)} /></label>
      </div>}
      {!library && <label className="switch panel"><span>Только непрочитанные</span><input type="checkbox" checked={unread}
        onChange={event => setUnread(event.currentTarget.checked)} /></label>}
      {!data.result.items.some(item => !unread || !item.read) && <p>Новых событий пока нет.</p>}
      {data.result.items.filter(item => !unread || !item.read).map(item => {
        const childName = children.find(child => child.id === item.learnerId)?.displayName;
        const caption = library ? item.category === 'lesson' ? 'Урок' : 'Сервис' : childName;
        return <button key={item.category + '/' + item.id} className="panel report-link" data-unread={library && !item.read || undefined}
          disabled={action.busy} onClick={() => void action.run(async () => {
            if (!item.read) await api.readNotice(family.id, item);
            onChild(item.learnerId, item);
          })}>
          {library && <i><Icon name={item.category === 'lesson' ? 'check' : 'book'} /></i>}
          <span>
            <strong>{library && childName ? childName + ' · «' + item.title + '»' : item.title}</strong>
            <small>{caption} · {dateLabel(item.recordedAt)}
              {!item.read && <span className={library ? 'library-inbox-new' : undefined}> · Новое</span>}</small>
          </span>
          {library && <Icon name="next" />}
        </button>;
      })}
    </>}
    {action.error && <Notice message={action.error} />}
  </section>;
}
