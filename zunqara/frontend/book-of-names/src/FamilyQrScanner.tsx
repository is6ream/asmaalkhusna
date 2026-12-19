import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react';
import type QrScanner from 'qr-scanner';

export function FamilyQrScanner({ onRead, onClose }: {
  onRead: (value: string) => void; onClose: () => void;
}) {
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const photo = useRef<HTMLInputElement>(null);
  const readingPhoto = useRef(false);
  const active = useRef(false);
  const [camera, setCamera] = useState<'starting' | 'ready' | 'unavailable'>('starting');
  const [photoError, setPhotoError] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);

  useEffect(() => {
    const popup = dialog.current;
    const preview = video.current;
    if (!popup || !preview) return;
    popup.showModal();
    active.current = true;
    let disposed = false;
    let scanner: QrScanner | undefined;

    async function start() {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          setCamera('unavailable');
          return;
        }
        const { default: Scanner } = await import('qr-scanner');
        if (disposed || !preview) return;
        scanner = new Scanner(preview, result => {
          if (!disposed && !readingPhoto.current) onRead(result.data);
        }, { preferredCamera: 'environment', returnDetailedScanResult: true });
        await scanner.start();
        if (!disposed) setCamera('ready');
      } catch {
        if (!disposed) setCamera('unavailable');
      }
    }

    void start();
    return () => {
      disposed = true;
      active.current = false;
      scanner?.destroy();
      popup.close();
    };
  }, [onRead]);

  async function readPhoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || readingPhoto.current) return;
    readingPhoto.current = true;
    setPhotoBusy(true);
    setPhotoError('');
    try {
      const { default: Scanner } = await import('qr-scanner');
      const result = await Scanner.scanImage(file, { returnDetailedScanResult: true });
      if (active.current) onRead(result.data);
    } catch {
      if (active.current) setPhotoError('QR-код не распознан. Выберите более чёткое фото.');
    } finally {
      readingPhoto.current = false;
      if (active.current) setPhotoBusy(false);
    }
  }

  return <dialog ref={dialog} className="family-scan-dialog" aria-labelledby={title}
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <div className="stack">
      <h2 id={title}>Сканирование QR-кода</h2>
      <p>Наведите камеру на QR-код ребёнка.</p>
      <div className="family-scan-preview" hidden={camera === 'unavailable'}>
        <video ref={video} muted playsInline aria-hidden="true" />
      </div>
      {camera === 'starting' && <p className="muted" role="status">Открываем камеру…</p>}
      {camera === 'unavailable' && <p className="muted" role="status">Камера недоступна. Выберите фото QR-кода или введите ID вручную.</p>}
      {photoError && <p className="notice" role="alert">{photoError}</p>}
      <input ref={photo} type="file" accept="image/*" hidden onChange={event => void readPhoto(event)} />
      <button type="button" className="secondary" disabled={photoBusy} onClick={() => photo.current?.click()}>
        {photoBusy ? 'Распознаём QR-код…' : 'Выбрать фото QR-кода'}
      </button>
      <button type="button" className="plain" onClick={onClose}>Закрыть сканер</button>
    </div>
  </dialog>;
}
