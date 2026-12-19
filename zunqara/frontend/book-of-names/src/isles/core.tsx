import { createContext, useContext, useEffect, useState, type ReactNode, type ComponentProps } from 'react';
import { ApiError, type Api, type Session } from '../api';
import { Icon } from '../ui';
import type { AccountProfile } from '../account-types';
export const art = (key: string | number) => '/art/isles/' + (typeof key === 'number' ? key + '.jpg' : key);
export type Preferences = {
  version: number;
  people: boolean;
  peopleVisible: boolean;
  sound: boolean;
  downloads: boolean;
  avatars: boolean;
  timeZone: string;
};
export type Energy = {
  hearts: number;
  observedAt?: number;
  serverTime: string;
  nextRefillAt: string | null;
  fullAt: string | null;
};
export type Relative = { id: string; name: string; state: string; relation: string };
export type Peer = {
  id: string;
  nickname: string;
  completed: number;
  current: number;
  avatar: string;
  rank: number;
  me: boolean;
};
export type Atlas = {
  completed: number;
  available: number;
  energy: Energy;
  markers: Peer[];
  chapters: { number: number; title: string; first: number; last: number; completed: number }[];
};
export type Home = { map: Atlas; prefs: Preferences; user: AccountProfile };
export type Place =
  | 'map'
  | 'profile'
  | 'family'
  | 'mail'
  | 'collection'
  | 'lesson'
  | 'practice'
  | 'review'
  | 'island'
  | 'friends'
  | 'cup'
  | 'visit'
  | 'archipelago'
  | 'wallet'
  | 'friend';
export type Page = { place: Place; id?: string };
export type Context = Home & {
  api: Api;
  session: Session;
  page: Page;
  go: (p: Place, id?: string) => void;
  back: () => void;
  home: () => void;
  earned?: number;
  receipt: (coins?: number) => void;
  openAccount: (section: 'family' | 'account') => void;
  leave: () => void;
  refresh: () => Promise<void>;
  busy: boolean;
  run: (task: () => Promise<unknown>) => void;
  save: (patch: Partial<Preferences>) => void;
};
export const World = createContext<Context>(null!);
export const useWorld = () => useContext(World);
export const message = (e: unknown) =>
  e instanceof ApiError
    ? (
        {
          version_conflict: 'Данные изменились. Обнови страницу.',
          offline_reserved: 'Сначала заверши занятие на другом устройстве.',
          already_praised: 'Сегодня вы уже похвалили ребёнка.',
          service_active: 'Повторение уже отправлено.',
          lesson_credit_required: 'Сначала нужно пройти урок.',
          book_unavailable: 'Доступ к курсу закрыт в настройках семьи.',
          assignment_closed: 'Повторение отменено или уже выполнено.',
          edition_unavailable: 'Урок обновляется. Попробуй позже.',
          not_found: 'Этот раздел пока недоступен.',
          network: 'Нет связи. Проверь подключение.',
          no_energy: 'Сердечки закончились. Вопрос сохранён.',
          insufficient_coins: 'Пока не хватает монет.',
        } as Record<string, string>
      )[e.code] || e.message
    : 'Не удалось загрузить. Попробуй ещё раз.';
export function useData<T>(api: Api, path: string) {
  const [result, set] = useState<{ path: string; data?: T; error?: string; code?: string }>();
  const [tick, retry] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    api.game.get<T>(path, c.signal).then(
      data => {
        if (!c.signal.aborted) set({ path, data });
      },
      e => {
        if (!c.signal.aborted)
          set({ path, error: message(e), code: e instanceof ApiError ? e.code : undefined });
      }
    );
    return () => c.abort();
  }, [api, path, tick]);
  const reload = () => retry(x => x + 1);
  return {
    code: result?.path === path ? result.code : undefined,
    data: result?.path === path ? result.data : undefined,
    reload,
    loading:
      result?.path === path && result.error ? (
        <button className="is-link" onClick={reload}>
          {result.error} Повторить
        </button>
      ) : (
        <p role="status">Загружаем…</p>
      ),
  };
}
type Glyph = ComponentProps<typeof Icon>['name'];
export function Top({ title, back }: { title: string; back?: () => void }) {
  const w = useWorld();
  return (
    <header className="is-top">
      <button className="bubble" onClick={back || w.back} aria-label="Назад">
        <Icon name="back" />
      </button>
      <strong>{title}</strong>
      <button
        className="bubble"
        aria-label="Звук"
        aria-pressed={w.prefs.sound}
        onClick={() => w.save({ sound: !w.prefs.sound })}
      >
        <Icon name="sound" />
      </button>
    </header>
  );
}
export function Sheet({ close, children }: { close: () => void; children: ReactNode }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [close]);
  return (
    <div
      className="is-shade"
      onClick={e => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section className="is-sheet" role="dialog" aria-modal="true">
        <button autoFocus className="bubble x" onClick={close} aria-label="Закрыть">
          <Icon name="close" />
        </button>
        {children}
      </section>
    </div>
  );
}
export function Row({
  title,
  sub,
  icon,
  click,
  children,
}: {
  title: string;
  sub?: string;
  icon?: Glyph;
  click: () => void;
  children?: ReactNode;
}) {
  return (
    <button className="is-row" onClick={click}>
      {icon && <Icon name={icon} />}
      <span>
        {title}
        {sub && <small>{sub}</small>}
      </span>
      {children || <Icon name="next" />}
    </button>
  );
}
export function Sprite({ index: n, size, land = false }: { index: number; size: number; land?: boolean }) {
  const ix = n % (land ? 4 : 3),
    iy = Math.floor(n / (land ? 4 : 3)),
    x = (land ? [0, 325, 604, 951] : [0, 421, 824])[ix],
    y = (land ? [0, 316, 622, 911] : [0, 420, 809])[iy];
  const width = land
      ? [324, 279, 316, 303, 324, 279, 347, 303, 324, 293, 314, 303, 324, 289, 347, 303][n]
      : [420, 403, 430][ix],
    height = (land ? [315, 306, 289, 321] : [420, 389, 409])[iy];
  const scale = size / Math.max(width, height);
  return (
    <i
      style={{
        width: size,
        height: size,
        display: 'inline-block',
        position: 'relative',
        overflow: 'hidden',
        flexShrink: 0,
      }}
    >
      <img
        draggable={false}
        src={art(land ? 'isles.webp' : 'pins.webp')}
        alt=""
        style={{
          position: 'absolute',
          maxWidth: 'none',
          width: 1254 * scale,
          left: (size - width * scale) / 2 - x * scale,
          top: (size - height * scale) / 2 - y * scale,
          clipPath:
            'inset(' + [y, 1254 - x - width, 1254 - y - height, x].map(v => v * scale + 'px').join(' ') + ')',
        }}
      />
    </i>
  );
}
export function Hearts({ energy, close }: { energy: Energy; close?: () => void }) {
  const [, tick] = useState(0);
  const [start] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => tick(x => x + 1), 10000);
    return () => clearInterval(t);
  }, []);
  const mins = Math.max(
    0,
    Math.ceil(
      (Date.parse(energy.nextRefillAt || '') -
        Date.parse(energy.serverTime) -
        Date.now() +
        (energy.observedAt ?? start)) /
        60000
    )
  );
  return (
    <>
      <h2>Твои сердечки</h2>
      <div className="is-hearts">
        {Array.from({ length: 5 }, (_, i) => (
          <img key={i} width="46" alt="" src={art(i < energy.hearts ? 'ruby.webp' : 'lost.webp')} />
        ))}
      </div>
      <h3>{energy.hearts} из 5</h3>
      {close ? (
        <div className="is-heart-help">
          <div>
            <Icon name="check" />
            <span>
              <b>В уроке можно ошибаться</b>Сердечко уходит только за неверный ответ в конце урока. В
              тренировке можно пробовать сколько угодно.
            </span>
          </div>
          <div>
            <Icon name="calendar" />
            <span>
              <b>
                {energy.hearts === 5
                  ? 'Одно сердечко в час'
                  : mins
                    ? 'Ещё одно через ' + mins + ' мин.'
                    : 'Проверяем запас'}
              </b>
              {energy.hearts === 5
                ? 'Пока все пять на месте, ждать не нужно.'
                : 'Каждый час возвращается одно сердечко. Можно закрыть игру и вернуться позже.'}
            </span>
          </div>
        </div>
      ) : (
        <p>{mins ? 'Ещё одно через ' + mins + ' мин.' : 'Проверяем запас'}</p>
      )}
      {close && (
        <button className="gold" onClick={close}>
          Понятно
        </button>
      )}
    </>
  );
}
