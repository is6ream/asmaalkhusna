import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { Api } from './api';
import type { OutgoingLink } from './account-types';
import { isChildPublicId, readChildQr } from './family-qr';
import { FamilyQrScanner } from './FamilyQrScanner';
import { dateLabel } from './ParentReports';
import { openTelegramQrScanner } from './telegram';
import { Icon, Notice, useAction, useResource } from './ui';

const labels: Record<OutgoingLink['status'], string> = {
  pending: 'Ожидает подтверждения', accepted: 'Принята', declined: 'Отклонена', cancelled: 'Отозвана', expired: 'Срок истёк',
};

export function FamilyLinks({ api, familyId, onError, reloadChildren }: {
  api: Api; familyId: string; onError: (error: unknown) => void; reloadChildren: () => void;
}) {
  const load = useCallback((signal: AbortSignal) => api.familyLinks(familyId, signal), [api, familyId]);
  const { result, error, refresh } = useResource(load, onError);
  const action = useAction(onError);
  const [publicId, setPublicId] = useState('');
  const [notice, setNotice] = useState('');
  const [formatError, setFormatError] = useState('');
  const [scanStatus, setScanStatus] = useState('');
  const [scanning, setScanning] = useState(false);
  const closeNative = useRef<() => void>(undefined);
  useEffect(() => () => closeNative.current?.(), []);

  const applyScan = useCallback((value: string) => {
    setScanning(false);
    const id = readChildQr(value);
    if (!id) {
      setFormatError('Это не QR-код ребёнка. Откройте QR-код в разделе «Моя семья» у ребёнка.');
      return;
    }
    setFormatError('');
    setPublicId(id);
    setScanStatus('ID считан. Укажите, как ребёнок вас знает, и отправьте заявку.');
  }, []);

  function scan() {
    closeNative.current?.();
    action.clear();
    setScanStatus('');
    setFormatError('');
    closeNative.current = openTelegramQrScanner(applyScan);
    if (!closeNative.current) setScanning(true);
  }

  function reload() { refresh(); reloadChildren(); }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const id = publicId.trim();
    const sender = String(values.get('sender') ?? '').trim();
    if (!isChildPublicId(id)) {
      setFormatError('Проверьте ID или попросите ребёнка скопировать его целиком.');
      return;
    }
    if (!sender) {
      setFormatError('Укажите, как ребёнок вас знает.');
      return;
    }
    setFormatError(''); setNotice(''); setScanStatus('');
    void action.run(async () => {
      await api.requestLink(familyId, id, sender);
      form.reset();
      setPublicId('');
      refresh();
      setNotice('Если профиль доступен для подключения, ребёнок увидит заявку в своём профиле.');
    });
  }

  return <section className="panel stack">
    <h2>Подключить ребёнка</h2>
    <p>Попросите ребёнка открыть «Моя семья» в профиле. Отсканируйте его QR-код или введите ID. Доступ к дневнику появится после согласия ребёнка.</p>
    <form className="stack" onSubmit={submit}>
      <button type="button" className="secondary" disabled={action.busy} onClick={scan}>
        <Icon name="scan" />Сканировать QR-код
      </button>
      <label className="field">ID ребёнка<input className="family-link-id" name="public-id" required maxLength={70} autoCorrect="off"
        autoComplete="off" spellCheck={false} aria-invalid={Boolean(formatError)} value={publicId}
        onChange={event => { setPublicId(event.currentTarget.value); setFormatError(''); setScanStatus(''); }} /></label>
      {scanStatus && <p className="positive" role="status">{scanStatus}</p>}
      <label className="field">Как вас знает ребёнок<input name="sender" required maxLength={60}
        placeholder="Например, Мама" onChange={() => setFormatError('')} /></label>
      <button className="primary" disabled={action.busy}>Отправить заявку</button>
    </form>
    {scanning && <FamilyQrScanner onRead={applyScan} onClose={() => setScanning(false)} />}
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
