import { useEffect, useState } from 'react';
import type { Api, Entry } from './api';
import type { ProfileStyle } from './account-types';
import { Learner } from './Learner';
import { Letters } from './Letters';
import { canDownload } from './offline/files';
import { savedLesson } from './offline/store';
import type { PlatformTheme } from './platform-theme';
import { Header, Notice, useResource } from './ui';

type Props = {
  api: Api; profile: string; device: string; onError: (error: unknown) => void; logout: () => void;
  theme: PlatformTheme; onTheme: (theme: PlatformTheme) => void; openProfile: (style: ProfileStyle, section?: import('./account-types').ProfileSection) => void;
};

export function PlatformChild(props: Props) {
  const { api, profile, device, onError } = props;
  const entry = useResource(api.entry, onError);
  const [last, setLast] = useState<Entry>();
  const [cached, setCached] = useState<Entry>();

  useEffect(() => { if (entry.result) setLast(entry.result); }, [entry.result]);
  useEffect(() => {
    let current = true;
    if (canDownload) void savedLesson(profile + '/' + device).then(record => {
      if (current) setCached(record?.entry);
    }).catch(() => undefined);
    function refresh() { if (navigator.onLine && document.visibilityState === 'visible') entry.refresh(); }
    window.addEventListener('online', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      current = false;
      window.removeEventListener('online', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [profile, device, entry.refresh]);

  const selected = entry.result ?? last ?? cached;
  const course = selected?.plan.activeCourse?.code;
  if (course === 'letters' && selected) return <Letters {...props} entry={selected} refresh={entry.refresh} />;
  if (course === 'names') return <Learner {...props} platformTheme={props.theme} />;
  return <main className="phone platform">
    <Header title="Zungara" />
    <div className="screen stack">
      <h1>Мой курс</h1>
      {selected ? <p>Попроси родителя выбрать курс для твоего профиля.</p> :
        entry.error ? <Notice message={navigator.onLine ? entry.error : 'Для первого открытия курса подключись к интернету.'} retry={entry.refresh} />
          : <p role="status">Открываем твой курс…</p>}
      {selected && <button className="primary" onClick={() => props.openProfile('platform', 'family')}>Моя семья и QR-код</button>}
      {selected && <button className="secondary" onClick={() => props.openProfile('platform', 'account')}>Для взрослых</button>}
      <button className="plain" onClick={props.logout}>Выйти из детского режима</button>
    </div>
  </main>;
}
