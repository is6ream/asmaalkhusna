import { useId } from 'react';
import { Icon } from './ui';
import { mapSteps, type NamesMapProps } from './SunnyTrail';
import './bookmarked-map.css';

export const bookmarksArtwork = '/art/paper-bookmarks.webp';

export function BookmarkedMap({ title, arabic, sprout, learned, step, busy, hasAssignment, menu, family,
  children, onLesson, onCollection, onLocked, onProfile, onRepeat }: Omit<NamesMapProps, 'artwork'>) {
  const menuId = useId();
  const { label, status } = mapSteps[step];
  const open = step === 'reward' ? onCollection : onLesson;
  return <>
    <header className="top bookmarking-header">
      <button className="trail-menu-button" popoverTarget={menuId} aria-label="Меню книги">
        <span className="brand-icon"><Icon name="book" /></span>Книга имён
      </button>
      <div id={menuId} popover="auto" className="trail-menu">{menu}</div>
      <button className="icon-button" aria-label="Мой профиль" onClick={onProfile}><Icon name="person" /></button>
    </header>
    <div className="bookmark-map-content">
      <div className="bookmark-map-heading">
        <small>Глава 1 · Абрикосовый сад</small>
        <div>
          <h1>Карта имён</h1>
          <span className="bookmark-map-progress">
            Пройдено {learned ? 1 : 0} из 9
            <span className="bookmark-map-segments" aria-hidden="true">
              {Array.from({ length: 9 }, (_, index) => <i key={index} data-done={learned && index === 0} />)}
            </span>
          </span>
        </div>
      </div>
      <div className="bookmark-map-art" role="group" aria-label="Уроки «Абрикосового сада»">
        <img className="bookmark-map-background" src={bookmarksArtwork} alt="" width="900" height="1000" />
        <button className="bookmark-map-stop" data-stop="first" data-done={learned} aria-label={title + ' — ' + status}
          disabled={busy} onClick={open}>
          <span className="bookmark-map-seal">
            {learned ? <><img src={sprout} alt="" /><span className="bookmark-map-check"><Icon name="check" /></span></> : <Icon name="play" />}
          </span>
          <StopLabel title={title} status={status} />
        </button>
        <button className="bookmark-map-stop" data-stop="second" aria-label="Почему Ар-Рахим закрыт" onClick={onLocked}>
          <span className="bookmark-map-seal"><Icon name="lock" /></span>
          <StopLabel title="Ар-Рахим" status="Пока закрыто" />
        </button>
        <button className="bookmark-map-stop" data-stop="third" disabled aria-label="Уровень 3 пока закрыт">
          <span className="bookmark-map-seal"><Icon name="lock" /></span>
          <StopLabel title="Уровень 3" status="Пока закрыто" />
        </button>
      </div>
      <section className="bookmark-map-lesson">
        <div className="bookmark-map-lesson-title">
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

function StopLabel({ title, status }: { title: string; status: string }) {
  return <span className="bookmark-map-stop-label"><strong>{title}</strong><small>{status}</small></span>;
}
