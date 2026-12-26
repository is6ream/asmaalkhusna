import { platformArt, surroundings, type PlatformTheme } from './platform-theme';
import { Icon } from './ui';

const descriptions: Record<PlatformTheme, string> = {
  campus: 'Светлый мир с картой и садом',
  library: 'Тёмный мир с книгами и закладками',
};

export function PlatformThemePicker({ theme, choose, legend = 'Тема платформы' }: {
  theme: PlatformTheme; choose: (theme: PlatformTheme) => void; legend?: string;
}) {
  return <fieldset className="theme-picker platform-theme-picker">
    <legend>{legend}</legend>
    {(Object.keys(surroundings) as PlatformTheme[]).map(item =>
      <button key={item} type="button" className="panel" aria-pressed={theme === item}
        aria-label={surroundings[item]} onClick={() => choose(item)}>
        <img src={platformArt(item + '.webp')} alt="" />
        {theme === item && <span className="platform-theme-check"><Icon name="check" /></span>}
        <span><strong>{surroundings[item]}</strong><small>{descriptions[item]}</small></span>
      </button>)}
  </fieldset>;
}
