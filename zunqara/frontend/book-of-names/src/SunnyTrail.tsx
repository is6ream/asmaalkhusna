import { useId, type ReactNode } from 'react';
import { Icon } from './ui';
import './sunny-trail.css';

export const mapSteps = {
  start: { label: 'Начать урок', status: 'Можно начать' },
  assigned: { label: 'Открыть задание', status: 'От родителя' },
  resume: { label: 'Продолжить урок', status: 'В процессе' },
  pending: { label: 'Посмотреть статус урока', status: 'Ответы сохранены' },
  reward: { label: 'Посмотреть значок', status: 'Пройдено' },
};

export type NamesMapProps = {
  title: string; arabic: string; artwork: string; sprout: string; learned: boolean;
  step: keyof typeof mapSteps; busy: boolean; hasAssignment: boolean; menu: ReactNode; family: ReactNode; children: ReactNode;
  onLesson: () => void; onCollection: () => void; onLocked: () => void; onProfile: () => void; onRepeat?: () => void;
};

export function SunnyTrail({ title, arabic, artwork, sprout, learned, step, busy, hasAssignment,
  menu, family, children, onLesson, onCollection, onLocked, onProfile, onRepeat }: NamesMapProps) {
  const menuId = useId();
  const { label, status } = mapSteps[step];
  const open = step === 'reward' ? onCollection : onLesson;
  return <>
    <header className="top trail-header">
      <button className="trail-menu-button" popoverTarget={menuId} aria-label="Меню сада">
        <span className="brand-icon"><Icon name="book" /></span>Книга имён<Icon name="next" />
      </button>
      <div id={menuId} popover="auto" className="trail-menu">{menu}</div>
      <button className="icon-button" aria-label="Мой профиль" onClick={onProfile}><Icon name="person" /></button>
    </header>
    <div className="trail-content">
      <div className="trail-heading">
        <h1>Мой сад</h1>
        <span className="trail-count"><Icon name={learned ? 'check' : 'map'} />Пройдено {learned ? 1 : 0} из 9</span>
      </div>
      <p className="trail-subtitle">Абрикосовый сад · Уровни 1–9</p>
      <div className="sunny-scene" role="group" aria-label="Тропинка по саду">
        <img className="trail-background" src={artwork} alt="" />
        <button className="trail-stop first" data-complete={learned} disabled={busy}
          aria-label={title + ' — ' + status} onClick={open}>
          <span className="trail-disc">
            {learned ? <><img src={sprout} alt="" /><i><Icon name="check" /></i></> : <Icon name="play" />}
          </span>
          <span className="trail-label"><strong>1 · {title}</strong><small>{status}</small></span>
        </button>
        <button className="trail-stop second" aria-label="Почему Ар-Рахим закрыт" onClick={onLocked}>
          <span className="trail-disc">2<i><Icon name="lock" /></i></span>
          <span className="trail-label"><strong>Ар-Рахим</strong><small>Пока закрыто</small></span>
        </button>
        <button className="trail-stop third" disabled aria-label="Уровень 3 пока закрыт">
          <span className="trail-disc">3<i><Icon name="lock" /></i></span>
        </button>
      </div>
      <section className="trail-lesson">
        <div className="trail-lesson-intro">
          <div><small>{hasAssignment ? 'Урок 1 · Задание от родителя' : 'Урок 1'}</small><h2>{title}</h2><p>Милостивый</p></div>
          <span className="arabic" dir="rtl" lang="ar">{arabic}</span>
        </div>
        <button className="primary" data-reward={step === 'reward'} disabled={busy} onClick={open}>
          <Icon name={step === 'reward' ? 'bookmark' : 'play'} />{label}<Icon name="next" />
        </button>
        {onRepeat && <button className="plain map-repeat" disabled={busy} onClick={onRepeat}>Повторить урок</button>}
      </section>
      {children}
    </div>
    <nav className="collection-tabs" aria-label="Детские разделы">
      <span aria-current="page"><Icon name="map" />Карта</span>
      {family}
      <button className="plain" onClick={onCollection}><Icon name="bookmark" />Коллекция</button>
    </nav>
  </>;
}
