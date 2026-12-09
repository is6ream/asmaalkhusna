import { Icon } from './ui';
import './child-tabs.css';

type Section = 'map' | 'tasks' | 'collection';

export function ChildTabs({ current, onMap, onMail, onCollection }: {
  current?: Section; onMap: () => void; onMail: () => void; onCollection: () => void;
}) {
  return <nav className="child-tabs" aria-label="Детские разделы">
    <button className="plain" aria-current={current === 'map' ? 'page' : undefined}
      aria-label={current === 'collection' ? 'На карту' : undefined} onClick={onMap}>
      <Icon name="map" />Карта
    </button>
    <button className="plain" aria-current={current === 'tasks' ? 'page' : undefined} onClick={onMail}>
      <Icon name="mail" />Письма
    </button>
    <button className="plain" aria-current={current === 'collection' ? 'page' : undefined} onClick={onCollection}>
      <Icon name="bookmark" />Коллекция
    </button>
  </nav>;
}
