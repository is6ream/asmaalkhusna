import { Icon } from './ui';
import type { PlatformTheme } from './platform-theme';
import { libraryArt } from './LibraryShell';

export type PlatformTab = 'home' | 'courses' | 'services' | 'family';

export function PlatformTabs({ theme, current, select }: {
  theme: PlatformTheme; current: PlatformTab; select: (tab: PlatformTab) => void;
}) {
  if (theme === 'library') {
    const tabs = [
      ['home', 'Библиотека'], ['courses', 'Курсы'], ['services', 'Сервисы'], ['family', 'Семья'],
    ] as const;
    return <nav className="platform-nav library-platform-nav" aria-label="Разделы платформы">
      {tabs.map(([tab, title]) => <button key={tab} type="button" aria-current={current === tab ? 'page' : undefined}
        onClick={() => select(tab)}>
        <span><img alt="" src={libraryArt(tab + (current === tab && (tab === 'home' || tab === 'courses') ? '-active' : '') + '.svg')} /></span>
        {title}
      </button>)}
    </nav>;
  }
  return <nav className="platform-nav" aria-label="Разделы платформы">
    <button aria-current={current === 'home' ? 'page' : undefined} onClick={() => select('home')}>
      <Icon name="home" />Главная
    </button>
    <button aria-current={current === 'courses' ? 'page' : undefined} onClick={() => select('courses')}><Icon name="book" />Курсы</button>
    <button aria-current={current === 'services' ? 'page' : undefined} onClick={() => select('services')}><Icon name="map" />Сервисы</button>
    <button aria-current={current === 'family' ? 'page' : undefined} onClick={() => select('family')}><Icon name="person" />Семья</button>
  </nav>;
}
