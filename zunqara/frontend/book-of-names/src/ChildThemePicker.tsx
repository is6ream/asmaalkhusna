import { useEffect, useRef } from 'react';
import { asset, themeGuides, themeNames, type Theme, type ThemePreference } from './lesson-scenes';
import { Header, Icon, Notice } from './ui';
import './child-theme-picker.css';

const themes: Theme[] = ['paper', 'garden'];

export function ChildThemePicker({ value, onChange, onBack, onContinue, busy, error }: {
  value: ThemePreference; onChange: (value: ThemePreference) => void; busy: boolean; error: string;
  onBack: () => void; onContinue: () => void;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => { title.current?.focus(); }, []);

  return <main className={`phone child-setup child-setup-${value.theme}`}>
    <Header title="Книга имён" back={busy ? undefined : onBack} />
    <div className="screen stack child-setup-content">
      <header className="page-title">
        <h1 ref={title} tabIndex={-1}>Выбери свой мир</h1>
        <p>Тему можно поменять в настройках.</p>
      </header>
      <fieldset className="child-setup-worlds" aria-label="Тема детского режима" disabled={busy}>
        {themes.map(theme => {
          const selected = value.theme === theme;
          return <label className={`child-world child-world-${theme}`} key={theme}>
            <input type="radio" name="child-world" checked={selected} aria-label={themeNames[theme]}
              onChange={() => onChange({ ...value, theme })} />
            <img className="child-world-art" data-portrait={value.people || undefined}
              src={value.people ? '/art/theme-' + theme + '.webp' : asset({ theme, people: false }, 'lesson')} alt="" />
            <span className="child-world-mark" aria-hidden="true">{selected && <Icon name="check" />}</span>
            <span className="child-world-copy">
              <strong>{themeNames[theme]}</strong>
              <small>{value.people ? 'С тобой — ' + themeGuides[theme] : 'Без персонажей'}</small>
            </span>
          </label>;
        })}
      </fieldset>
      <label className="child-setup-toggle panel">
        <span><strong>Люди и животные</strong><small>Показывать на иллюстрациях и в играх</small></span>
        <input type="checkbox" role="switch" checked={value.people} disabled={busy}
          aria-label="Показывать людей и животных" onChange={event => onChange({ ...value, people: event.currentTarget.checked })} />
      </label>
      {error && <Notice message={error} />}
      <button className="primary bottom child-setup-start" disabled={busy} onClick={onContinue}>
        {busy ? 'Открываем карту…' : 'Начать путешествие'} <Icon name="next" />
      </button>
    </div>
  </main>;
}
