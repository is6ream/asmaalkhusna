import type { ReactNode } from 'react';
import { Icon } from './ui';
import './library-shell.css';

export const libraryArt = (name: string) => '/art/platform/library/' + name;

export function LibraryHeader({ profile, notifications, name, child, extra, profileLabel = 'Мой профиль' }: {
  profile?: () => void; notifications?: () => void; name?: string; child?: boolean; profileLabel?: string; extra?: ReactNode;
}) {
  const hasName = name && !['Взрослый', 'Путешественник'].includes(name);
  return <header className="library-header">
    <strong><img alt="" src={libraryArt('brand.svg')} />Zungara</strong>
    {(notifications || profile || extra) && <div>
      {extra}
      {notifications && <button className="plain library-header-bell" type="button" onClick={notifications} aria-label="Уведомления">
        <img alt="" src={libraryArt('bell.svg')} />
      </button>}
      {profile && <button className="plain library-header-profile" data-child={child || undefined} type="button" onClick={profile} aria-label={profileLabel}>
        {child && hasName && <span>{name}</span>}
        <i aria-hidden="true">{hasName ? Array.from(name)[0].toLocaleUpperCase('ru') : <Icon name="person" />}</i>
      </button>}
    </div>}
  </header>;
}
