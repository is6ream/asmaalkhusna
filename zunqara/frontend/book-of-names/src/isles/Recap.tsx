import { useEffect } from 'react';
import { art, Top, useWorld } from './core';
import { Icon } from '../ui';
import type { Book } from './Journey';
export function Recap({ name, kind, close }: { name: Book['name']; kind: string; close: () => void }) {
  const apple = kind === 'apple';
  useEffect(() => {
    const t = setTimeout(close, 4200);
    return () => clearTimeout(t);
  }, [kind]);
  return (
    <div
      className="is-stage is-scene is-recap"
      style={{ backgroundImage: 'url(' + art(apple ? 10 : 15) + ')' }}
      data-scene={kind + '-done'}
    >
      <Top title={apple ? 'Яблоко на борту!' : 'К кому милостив Ар-Рахман?'} />
      {!apple && (
        <svg className="is-trace" viewBox="0 0 100 100" preserveAspectRatio="none">
          <path
            d="M50 54 C40 46 23 49 25 38"
            fill="none"
            stroke="white"
            strokeWidth="4"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
      <div className="is-foot">
        {apple && (
          <div className="is-arabic" lang="ar" dir="rtl">
            {name.arabic}
          </div>
        )}
        <h2>{apple ? name.title : 'Ар-Рахман милостив ко всем'}</h2>
        <b className="is-count">{apple ? name.meaning : 'И к людям, и к животным.'}</b>
        <button className="bubble" onClick={close}>
          {apple ? 'К мосту' : 'К пристани'}
        </button>
      </div>
    </div>
  );
}
export function Practice({ name, play, close }: { name: Book['name']; play: () => void; close: () => void }) {
  const due = useWorld().page.id === 'tomorrow';
  return (
    <div className="is-stage" style={{ backgroundImage: 'url(' + art(due ? 25 : 6) + ')' }}>
      <Top title={due ? 'На следующий день' : 'Тренировка'} />
      <div className="is-foot">
        <h2>{due ? 'Помнишь, какое имя мы узнали на острове?' : name.title}</h2>
        {!due && <b className="is-count">{name.meaning}</b>}
        <p>
          {due ? 'Попробуй вспомнить, что оно означает.' : 'Здесь можно ошибаться. Сердечки не тратятся.'}
        </p>
        <button className="gold" onClick={close}>
          {due ? 'Найти имя на слух' : 'К вопросам'}
        </button>
        <button onClick={play}>
          <Icon name="sound" />
          {due ? 'Послушать ответ' : 'Послушать имя'}
        </button>
      </div>
    </div>
  );
}
export function Source({ dua, close }: { dua: Book['dua']; close: () => void }) {
  return (
    <div className="is-stage is-source" style={{ backgroundImage: 'url(' + art(21) + ')' }}>
      <Top title="Источник" back={close} />
      <div className="is-foot">
        <b className="is-count">Фрагмент дуа</b>
        <h2>{dua.source}</h2>
        <p>{dua.translation}</p>
        <p>
          Здесь приведена часть дуа. Транскрипция поможет прочитать её, но не передаёт все звуки арабского
          языка.
        </p>
        <button className="gold" onClick={close}>
          Вернуться к дуа
        </button>
      </div>
    </div>
  );
}
