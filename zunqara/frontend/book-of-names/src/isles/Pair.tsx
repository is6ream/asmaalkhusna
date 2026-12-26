import { useEffect, useRef, useState } from 'react';
import { type Api } from '../api';
import { Icon } from '../ui';
import { art, type Relative, useData } from './core';

type Deal = {
  peopleVisible?: boolean;
  cards: { name: { title: string; meaning: string; explanation: string }; pronunciation: { url: string } }[];
};
export function Pair({
  api,
  first,
  parentName,
  replay,
  child,
  back,
  praise,
}: {
  api: Api;
  first: 'child' | 'adult';
  parentName: string;
  replay: () => void;
  child: Relative;
  back: () => void;
  praise?: () => void;
}) {
  const [who, turn] = useState(first),
    [step, next] = useState(1),
    [clue, type] = useState(''),
    [hint, help] = useState(false),
    [sound, toggle] = useState(true);
  const [second, change] = useState(false);
  const { data, loading } = useData<Deal>(api, '/children/' + child.id + '/pair-play/cards?first=' + who);
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(
    () => () => {
      audio.current?.pause();
      window.speechSynthesis?.cancel();
    },
    [step, sound]
  );
  const card = data?.cards[0],
    kid = who === 'child',
    author = kid ? child.name : parentName,
    reader = kid ? parentName : child.name;
  const leak =
    card &&
    (clue
      .normalize('NFKD')
      .replace(/[^\u0621-\u064A]/g, '')
      .includes('الرحمن') ||
      clue
        .toLowerCase()
        .replace(/[^а-яё]/g, '')
        .includes(card.name.title.toLowerCase().replace(/[^а-яё]/g, '')));
  return (
    <div className="is-world">
      <div
        key={step}
        className={'is-stage is-pair-game step-' + step}
        style={{
          backgroundImage:
            'url(' +
            art(
              step === 3 ? (kid && data?.peopleVisible ? 'pair-cats.webp' : 'pair-fruit.webp') : 'pair.webp'
            ) +
            ')',
        }}
      >
        <header className="is-top">
          <button className="bubble" onClick={back} aria-label="Выйти из игры">
            <Icon name="back" />
          </button>
          <strong>Игра вдвоём</strong>
          <button className="bubble" onClick={() => toggle(!sound)} aria-label="Звук" aria-pressed={sound}>
            <Icon name="sound" />
          </button>
        </header>
        {!card ? (
          loading
        ) : step === 3 ? (
          <>
            <p>Имя от игрока · {author}</p>
            <h2>{card.name.title}</h2>
            <p>{card.name.meaning}</p>
            <div className="is-foot">
              <button
                className="bubble"
                disabled={!sound}
                onClick={() => {
                  audio.current?.pause();
                  audio.current = new Audio(card.pronunciation.url);
                  void audio.current.play().catch(() => toggle(false));
                }}
              >
                <Icon name="sound" />
                Послушать имя
              </button>
              <b className="is-count">Из урока</b>
              <h3>{card.name.explanation}</h3>
              {second ? (
                <>
                  <button className="gold" onClick={back}>
                    Завершить игру
                  </button>
                  <button onClick={replay}>Сыграть ещё раз</button>
                </>
              ) : (
                <>
                  <button
                    className="gold"
                    onClick={() => {
                      type('');
                      turn(kid ? 'adult' : 'child');
                      change(true);
                      next(1);
                    }}
                  >
                    Поменяться ролями
                  </button>
                  <button onClick={back}>Завершить игру</button>
                </>
              )}
              {praise && <button onClick={praise}>Похвалить ребёнка</button>}
            </div>
          </>
        ) : (
          <>
            <h2>{step === 1 ? author + ', твой ход!' : step === 2 ? reader + ', угадай!' : 'Ар-Рахман'}</h2>
            <p>
              {step === 1
                ? 'Попроси второго игрока закрыть глаза.'
                : step === 2
                  ? 'Какое имя Аллаха загадано?'
                  : card.name.meaning}
            </p>
            <div className="is-mystery">
              <img
                alt=""
                src={art(
                  step === 2
                    ? kid
                      ? 'back.webp'
                      : 'teal.webp'
                    : kid && data?.peopleVisible
                      ? 'kitten-card.webp'
                      : 'apple-card.webp'
                )}
              />
              {step !== 2 && <strong>{card.name.title}</strong>}
            </div>
            <div className="is-foot">
              {step === 1 ? (
                <>
                  <h3>Что значит это имя?</h3>
                  <p>Объясни своими словами. Имя не пиши.</p>
                  <textarea
                    aria-label="Подсказка"
                    autoComplete="off"
                    maxLength={220}
                    placeholder="Напиши подсказку…"
                    value={clue}
                    onChange={e => type(e.target.value)}
                  />
                  {leak && <p>Оставь само имя в секрете.</p>}
                  {hint && <p>{card.name.explanation}</p>}
                  <button
                    className="gold"
                    disabled={!clue.trim() || !!leak}
                    onClick={() => {
                      help(false);
                      next(2);
                    }}
                  >
                    Спрятать имя и передать телефон
                  </button>
                  <button onClick={() => help(!hint)}>Вспомнить значение</button>
                </>
              ) : (
                <>
                  <p>Подсказка · {author}</p>
                  <h3>«{clue}»</h3>
                  {sound && window.speechSynthesis && (
                    <button
                      className="bubble"
                      onClick={() => {
                        const s = new SpeechSynthesisUtterance(clue);
                        s.lang = 'ru-RU';
                        speechSynthesis.cancel();
                        speechSynthesis.speak(s);
                      }}
                    >
                      <Icon name="sound" />
                      Послушать подсказку
                    </button>
                  )}
                  <p>Назови имя вслух</p>
                  <button className="gold" onClick={() => next(3)}>
                    Открыть имя
                  </button>
                </>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
