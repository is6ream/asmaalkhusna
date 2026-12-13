import { Icon } from './ui';
import type { PlatformTheme } from './platform-theme';

export type PlatformTab = 'home' | 'courses' | 'services' | 'family';

export function PlatformTabs({ theme, current, select }: {
  theme: PlatformTheme; current: PlatformTab; select: (tab: PlatformTab) => void;
}) {
  return <nav className="platform-nav" aria-label="Разделы платформы">
    <button aria-current={current === 'home' ? 'page' : undefined} onClick={() => select('home')}>
      <Icon name="home" />{theme === 'library' ? 'Библиотека' : 'Главная'}
    </button>
    <button aria-current={current === 'courses' ? 'page' : undefined} onClick={() => select('courses')}><Icon name="book" />Курсы</button>
    <button aria-current={current === 'services' ? 'page' : undefined} onClick={() => select('services')}><Icon name="map" />Сервисы</button>
    <button aria-current={current === 'family' ? 'page' : undefined} onClick={() => select('family')}><Icon name="person" />Семья</button>
  </nav>;
}
