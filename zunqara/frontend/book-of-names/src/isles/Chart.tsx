import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Cup, avatarIndex } from './Social';
import { Icon } from '../ui';
import { type Peer, art, Hearts, Row, Sheet, Sprite, Top, useData, useWorld } from './core';

import { Coin } from './Land';
import './chart.css';
const step = 194,
  offset = 220;
const center = (n: number) => offset + (99 - n) * step;
const tile = (n: number) =>
  (({ 99: 15, 98: 5, 97: 7, 8: 4, 7: 12, 6: 6, 3: 3, 2: 5 }) as Record<number, number>)[n] ?? n % 16;
export function Chart() {
  const { map, go, prefs, earned, receipt, page, api } = useWorld();
  const [panel, show] = useState(page.id === 'repeat' ? 'repeat' : ''),
    [ordinal, focus] = useState(1);
  const chapter = Math.floor((ordinal - 1) / 9);
  const view = useRef<HTMLDivElement>(null);
  const [picked, position] = page.id?.split('@') || [];
  const [others, display] = useState<{ chapter: number; markers: Peer[] }>();
  useEffect(() => {
    if (!chapter || !prefs.avatars) return;
    const ctrl = new AbortController();
    const timer = setTimeout(
      () =>
        api.game
          .get<{ markers: Peer[] }>('/me/names/map?chapter=' + (chapter + 1), ctrl.signal)
          .then(res => {
            if (!ctrl.signal.aborted) display({ chapter, markers: res.markers });
          })
          .catch(() => {
            /* При потере связи доступен сам маршрут. */
          }),
      200
    );
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [chapter, prefs.avatars, api]);
  function pins(n: number) {
    const peers = n <= 9 ? map.markers : others?.chapter === chapter ? others.markers : [];
    if (!prefs.avatars) return null;
    return peers
      .filter(p => p.current === n)
      .sort((a, b) => Number(b.id === picked) - Number(a.id === picked))
      .slice(0, 3)
      .map((m, i) => {
        const x = n === 1 ? 47 : n === 2 ? 60 : n === 3 ? 46 : n === 99 ? 74 : n % 2 ? 54 : 31;
        return (
          <button
            key={m.id}
            className="is-pin is-avatar"
            style={{
              left: x + i * 10 + '%',
              top: n <= 3 ? ({ 1: '45%', 2: '31%', 3: '25%' } as Record<number, string>)[n] : center(n) + 88,
            }}
            aria-label={m.nickname}
            onClick={() => go('friend', m.id)}
          >
            <Sprite index={avatarIndex(m.avatar)} size={31} />
            {m.id === picked && <b className="is-friend-label">{m.nickname}</b>}
          </button>
        );
      });
  }
  const active = map.chapters[chapter] || map.chapters[0];
  const measuredHeight = useRef(0);
  useLayoutEffect(() => {
    const el = view.current!;
    measuredHeight.current = el.clientHeight;
    const pin = () => {
      measuredHeight.current = el.clientHeight;
      if (current.current === 1) el.scrollTop = el.scrollHeight;
    };
    if (Number(position) > 3) jump(Math.min(99, Number(position)));
    else pin();
    const observer = new ResizeObserver(pin);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const current = useRef(1);
  function jump(n: number) {
    const el = view.current!;
    el.scrollTop = n === 1 ? el.scrollHeight : Math.max(0, center(n) - el.clientHeight * 0.46);
    current.current = n;
    focus(n);
    show('');
  }
  const start = () => (map.completed ? show('repeat') : go('lesson'));
  return (
    <>
      <div
        className="is-scroll"
        ref={view}
        onScroll={e => {
          const el = e.currentTarget;
          // WebKit can deliver a scroll event for the previous viewport before
          // ResizeObserver runs. Don't mistake that for leaving the first island.
          if (el.clientHeight !== measuredHeight.current) return;
          const above = el.scrollHeight - el.scrollTop - el.clientHeight;
          const pos =
            el.scrollTop <= 8
              ? 99
              : above < el.clientHeight * 0.43
                ? 1
                : Math.min(
                    99,
                    Math.max(4, 99 - Math.round((el.scrollTop + el.clientHeight * 0.46 - offset) / step))
                  );
          current.current = pos;
          focus(pos);
        }}
      >
        <div className="is-high" style={{ height: center(4) + 120 }}>
          {Array.from({ length: 96 }, (_, i) => {
            const n = 99 - i;
            return (
              <button
                className="is-high-pin"
                key={n}
                style={{ top: center(n), left: n === 99 ? '50%' : n % 2 ? '29%' : '71%' }}
                onClick={() => show(String(n))}
              >
                <Sprite land size={n === 99 ? 214 : 155} index={tile(n)} />
                <span className="is-lock">
                  <Icon name="lock" />
                  {n}
                </span>
              </button>
            );
          })}
          {Array.from({ length: 9 }, (_, i) => chapter * 9 + i + 1)
            .filter(n => n > 3)
            .map(pins)}
        </div>
        <div className="is-first">
          <div className="is-map-art">
            <img className="is-painting" src={art(1)} alt="" fetchPriority="high" draggable={false} />
            <button className="is-pin is-play" aria-label="Ар-Рахман" onClick={start}>
              {map.completed ? (
                <>
                  <img width="46" src={art('sprout.webp')} alt="" />
                  <Icon name="check" />
                </>
              ) : (
                <Icon name="play" />
              )}
            </button>
            {[2, 3].map(n => (
              <button key={n} className={'is-pin is-lock pin' + n} onClick={() => show(String(n))}>
                <Icon name="lock" />
                {n}
              </button>
            ))}
            {[1, 2, 3].map(pins)}
          </div>
        </div>
      </div>
      <div className={'is-sky' + (ordinal > 1 ? ' away' : '')}>
        <div className="is-bar">
          <button className="bubble" onClick={() => show('chapters')}>
            <svg viewBox="0 0 24 24" fill="none" stroke="#ffe081" strokeWidth="2">
              <circle cx="12" cy="9" r="7" />
              <path d="M8 15 6 22l6-3 6 3-2-7" />
            </svg>
            {active.completed} из 9
          </button>
          <button className="bubble" onClick={() => go('profile')} aria-label="Мой профиль">
            <Icon name="person" />
          </button>
          <button className="bubble" onClick={() => show('cup')} aria-label="Таблица лидеров">
            <Sprite index={0} size={32} />
          </button>
          <button className="bubble" onClick={() => show('energy')} aria-label="Сердечки">
            <img alt="" width="28" src={art('ruby.webp')} />
            {map.energy.hearts}
          </button>
        </div>
        {ordinal === 1 && <h1>Острова света</h1>}
        <button className="is-link" onClick={() => show('chapters')}>
          Глава {active.number} · {active.title}
          <Icon name="next" />
        </button>
      </div>
      {earned !== undefined && ordinal === 1 && (
        <aside role="status" className="is-receipt">
          <Coin size={55} />
          <span>
            <strong>{earned ? '+' + earned + ' монет' : 'Урок повторён'}</strong>
            <span>{earned ? 'Урок «Ар-Рахман» пройден' : 'Монеты уже получены'}</span>
          </span>
          <button aria-label="Скрыть награду" className="bubble" onClick={() => receipt()}>
            <Icon name="close" />
          </button>
        </aside>
      )}
      <footer className="is-dock">
        <div>
          <strong>
            <small>{ordinal > 1 ? 'Глава ' + active.number + ' из 11' : 'Остров 1'}</small>
            <span>{ordinal > 1 ? 'Урок ' + ordinal + ' из 99' : 'Ар-Рахман'}</span>
          </strong>
          <button className="gold" onClick={ordinal > 1 ? () => jump(1) : start}>
            <Icon name={ordinal > 1 ? 'back' : 'play'} />
            {ordinal > 1 ? 'К маяку' : map.completed ? 'Повторить' : 'Начать'}
          </button>
        </div>
        <nav>
          {(
            [
              ['home', 'Мой остров', 'island'],
              ['mail', 'Письма', 'mail'],
              ['bookmark', 'Коллекция', 'collection'],
            ] as const
          ).map(([icon, label, to]) => (
            <button key={to} onClick={() => go(to)}>
              <Icon name={icon} />
              {label}
            </button>
          ))}
        </nav>
      </footer>
      {panel === 'cup' && <Cup close={() => show('')} />}
      {panel && panel !== 'cup' && (
        <Sheet close={() => show('')}>
          {panel === 'repeat' ? (
            <>
              <RepeatMenu />
              <button onClick={() => go('lesson')}>Пройти урок ещё раз</button>
            </>
          ) : panel === 'energy' ? (
            <Hearts energy={map.energy} close={() => show('')} />
          ) : panel === 'chapters' ? (
            <>
              <h2>Главы</h2>
              <p>11 глав · 99 уроков</p>
              <div className="is-chapters">
                {map.chapters.map((c, i) => (
                  <button
                    key={i}
                    className="is-row"
                    aria-current={i === chapter}
                    onClick={() => jump(c.first)}
                  >
                    <b>{c.number}</b>
                    <span>
                      {c.title}
                      <small>
                        Уроки {c.first}–{c.last}
                      </small>
                    </span>
                    <Icon name="next" />
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <Sprite land size={138} index={tile(Number(panel))} />
              <h2>Урок {panel}</h2>
              <p>Этот урок пока закрыт. Сейчас можно изучить имя Ар-Рахман.</p>
              <button className="gold" onClick={() => jump(1)}>
                Вернуться к маяку
              </button>
            </>
          )}
        </Sheet>
      )}
    </>
  );
}
function RepeatMenu() {
  const { api, go } = useWorld();
  const { data } = useData<{ review?: { due: boolean } }>(api, '/me/collection');
  return (
    <>
      {data?.review?.due ? (
        <>
          <h2>На следующий день</h2>
          <p>Помнишь, какое имя мы узнали на острове?</p>
        </>
      ) : (
        <h2>Ар-Рахман</h2>
      )}
      <button className="gold" onClick={() => go('practice', data?.review?.due ? 'tomorrow' : 'rehearse')}>
        {data?.review?.due ? 'Найти имя на слух' : 'Тренировка без сердечек'}
      </button>
    </>
  );
}
export function Profile() {
  const { user, prefs, save, openAccount, go, back, leave } = useWorld();
  return (
    <div className="is-stage is-profile" style={{ backgroundImage: 'url(' + art(51) + ')' }}>
      <header className="is-top">
        <button className="bubble" onClick={back} aria-label="Назад">
          <Icon name="back" />
        </button>
        <strong>Мой профиль</strong>
        <i />
      </header>
      <div className="is-profile-body">
        <h2>
          {user.displayName}
          <Sprite index={5} size={44} />
        </h2>
        <div className="is-box">
          <Row
            icon="person"
            title="Моя семья"
            sub={user.linked ? 'Родитель подключён' : 'Подключить родителя'}
            click={() => go('family')}
          />
          <Row
            icon="lock"
            title="Для взрослых"
            sub={user.registered ? 'Управление аккаунтом' : 'Вход и регистрация'}
            click={() => openAccount('account')}
          />
        </div>
        <h3>Настройки игры</h3>
        <div className="is-box">
          {(
            [
              ['sound', 'sound', 'Звуки игры', ''],
              ['image', 'people', 'Люди и животные', 'Показывать в игре'],
              ['download', 'downloads', 'Уроки без интернета', 'Скачивать автоматически'],
              ['search', 'avatars', 'Друзья на карте', 'Показывать аватарки'],
            ] as const
          ).map(([icon, key, title, sub]) => (
            <button
              className="is-row"
              key={key}
              role="switch"
              aria-checked={prefs[key]}
              onClick={() => save({ [key]: !prefs[key] })}
            >
              <Icon name={icon} />
              <span>
                {title}
                {sub && <small>{sub}</small>}
              </span>
              <i className="is-switch" />
            </button>
          ))}
        </div>
        <button className="is-link" onClick={leave}>
          Выйти из детского режима
        </button>
      </div>
    </div>
  );
}
export function Collection() {
  const { api, home, go } = useWorld();
  const { data, loading } = useData<{ badges: unknown[]; review: { due: boolean } | null }>(
    api,
    '/me/collection'
  );
  return (
    <div className="is-stage is-collection" style={{ backgroundImage: 'url(' + art(28) + ')' }}>
      <Top title="Моя коллекция" />
      {data && data.badges.length > 0 && <img className="is-sprout" alt="" src={art('sprout.webp')} />}
      <div className="is-foot">
        {!data ? (
          loading
        ) : data.badges.length ? (
          <>
            <p>Значок «Первый росток»</p>
            <h2>Ар-Рахман</h2>
            <p>Милостивый</p>
            {data.review?.due && (
              <button className="gold" onClick={() => go('practice', 'tomorrow')}>
                Повторить урок
              </button>
            )}
          </>
        ) : (
          <>
            <h2>Здесь появятся твои значки</h2>
            <p>Пройди первый урок, чтобы получить значок «Первый росток».</p>
            <button className="gold" onClick={() => go('lesson')}>
              Начать урок
            </button>
          </>
        )}
        <button className="is-link" onClick={home}>
          <Icon name="map" />
          На карту
        </button>
      </div>
    </div>
  );
}
