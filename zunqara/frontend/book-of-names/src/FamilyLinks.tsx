import { useCallback, useState, type FormEvent } from 'react';
import type { Api } from './api';
import type { OutgoingLink } from './account-types';
import { dateLabel } from './ParentReports';
import { Notice, useAction, useResource } from './ui';

const publicIdPattern = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const labels: Record<OutgoingLink['status'], string> = {
  pending: 'Ожидает подтверждения', accepted: 'Принята', declined: 'Отклонена', cancelled: 'Отозвана', expired: 'Срок истёк',
};

export function FamilyLinks({ api, familyId, onError, reloadChildren }: {
  api: Api; familyId: string; onError: (error: unknown) => void; reloadChildren: () => void;
}) {
  const load = useCallback((signal: AbortSignal) => api.familyLinks(familyId, signal), [api, familyId]);
  const { result, error, refresh } = useResource(load, onError);
  const action = useAction(onError);
  const [notice, setNotice] = useState('');
  const [formatError, setFormatError] = useState('');
  function reload() { refresh(); reloadChildren(); }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const publicId = String(values.get('public-id') ?? '').trim();
    const sender = String(values.get('sender') ?? '').trim();
    if (!publicIdPattern.test(publicId)) {
      setFormatError('Проверьте ID или попросите ребёнка скопировать его целиком.');
      return;
    }
    if (!sender) {
      setFormatError('Укажите, как ребёнок вас знает.');
      return;
    }
    setFormatError(''); setNotice('');
    void action.run(async () => {
      await api.requestLink(familyId, publicId, sender);
      form.reset();
      refresh();
      setNotice('Если профиль доступен для подключения, ребёнок увидит заявку в своём профиле.');
    });
  }

  return <section className="panel stack">
    <h2>Подключить ребёнка</h2>
    <p>Попросите ребёнка открыть «Мой профиль» и скопировать свой ID. Доступ к дневнику появится после его согласия.</p>
    <form className="stack" onSubmit={submit}>
      <label className="field">ID ребёнка<input name="public-id" required maxLength={70} autoCorrect="off"
        autoComplete="off" spellCheck={false} aria-invalid={Boolean(formatError)} onChange={() => setFormatError('')} /></label>
      <label className="field">Как вас знает ребёнок<input name="sender" required maxLength={60}
        placeholder="Например, Мама" onChange={() => setFormatError('')} /></label>
      <button className="primary" disabled={action.busy}>Отправить заявку</button>
    </form>
    {notice && <p className="positive" role="status">{notice}</p>}
    {(formatError || action.error) && <Notice message={formatError || action.error || ''} />}
    <div className="section-heading"><h2>Отправленные заявки</h2>
      <button className="plain" disabled={action.busy} onClick={reload}>Обновить заявки</button>
    </div>
    {error && <Notice message={error} retry={reload} />}
    {!result && !error && <p className="muted" role="status">Загружаем заявки…</p>}
    {result?.length === 0 && <p className="muted">Отправленных заявок пока нет.</p>}
    {result?.map(item => <article className="stack account-request" key={item.id}>
      <strong>{labels[item.status]}</strong>
      <p className="link-public-id">{item.publicId}</p>
      {item.status === 'pending' && <>
        <small>Доступна до {dateLabel(item.expiresAt)}</small>
        <button className="secondary" disabled={action.busy} onClick={() => void action.run(async () => {
          await api.cancelLink(familyId, item.id); setNotice('Заявка отозвана.'); reload();
        })}>Отозвать заявку</button>
      </>}
    </article>)}
  </section>;
}
