import { useEffect, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { childQrValue } from '../family-qr';
import { art, Row, Top, useData, useWorld, type Relative } from './core';
import { Coin, Land, type Levels } from './Land';
import type { IncomingLink } from '../account-types';
import { Icon } from '../ui';
import { Wallet } from './Estate';
import './family.css';
import './archipelago.css';

export type Proof = {
  stepId: string;
  label: string;
  assisted: boolean;
  errors: number;
  hintRequested: boolean;
};
export type Letter = {
  id: string;
  kind: 'review' | 'praise';
  message?: string;
  readAt?: string;
  thankedAt?: string;
  sentAt: string;
  dueDate?: string;
  version: number;
  status: string;
  author: string;
  coins: number;
  proofs?: Proof[];
};
export type Inbox = {
  items: Letter[];
  nextCursor?: string;
  lastSession?: { title: string; completedAt: string; proofs?: Proof[] };
};
export const labels: Record<string, string> = {
  pending: 'Назначено',
  active: 'Начато',
  complete: 'Выполнено',
  cancelled: 'Отменено',
};
export const active = (l: Letter) => l.status === 'pending' || l.status === 'active';
export function Letters() {
  const { api, go, home, run } = useWorld();
  const [selected, select] = useState(''),
    [cursor, flip] = useState('');
  const { data, loading, reload } = useData<Inbox>(api, '/me/letters' + (cursor ? '?cursor=' + cursor : ''));
  const items = data?.items || [];
  const letter =
    items.find(l => l.id === selected) || items.find(l => !l.readAt) || items.find(active) || items[0];
  const praise = letter?.kind === 'praise';
  const mailView = useRef<HTMLDivElement>(null);
  const viewed = useRef('');
  useEffect(() => {
    if (!letter || letter.readAt || viewed.current === letter.id) return;
    let cancelled = false;
    const id = letter.id;
    const t = setTimeout(() => {
      viewed.current = id;
      select(id);
      api.game
        .write('/me/letters/' + id + '/read', {}, 'PUT')
        .then(() => {
          if (!cancelled) reload();
        })
        .catch(() => {
          viewed.current = '';
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [letter, api]);

  function thank() {
    run(async () => {
      await api.game.write('/me/letters/' + letter.id + '/thanks', {}, 'PUT');
      reload();
    });
  }
  function read(l: Letter) {
    select(l.id);
    mailView.current?.scrollTo({ top: 0 });
  }
  const from =
    letter?.author === 'Мама'
      ? 'Письмо от мамы'
      : letter?.author === 'Папа'
        ? 'Письмо от папы'
        : 'Письмо от родителя';
  return (
    <div
      ref={mailView}
      className="is-stage is-mail"
      style={{ backgroundImage: 'url(' + art(praise ? 'pair-heart.webp' : 60) + ')' }}
    >
      <Top title="Мои письма" />
      {praise && (
        <>
          <h2>
            {letter.author === 'Мама'
              ? 'Мама тебя похвалила!'
              : letter.author === 'Папа'
                ? 'Папа тебя похвалил!'
                : 'Тебя похвалили!'}
          </h2>
          <div className="is-love" aria-hidden="true" />
        </>
      )}
      <div className="is-foot">
        {!data ? (
          loading
        ) : !letter ? (
          <>
            <h2>Новых писем пока нет</h2>
            <p>Здесь появятся задания и похвала от семьи.</p>
            <button className="gold" onClick={home}>
              На карту
            </button>
          </>
        ) : praise ? (
          <>
            <h3>«{letter.message}»</h3>
            <h2 className="is-coins">
              <Coin size={41} />+{letter.coins} монет
            </h2>
            <p>За похвалу · {letter.author}</p>
            {!letter.thankedAt ? (
              <button className="gold" onClick={thank}>
                Сказать спасибо
              </button>
            ) : (
              <p>Спасибо отправлено</p>
            )}
            <button onClick={() => go('island', 'daily')}>На свой остров</button>
          </>
        ) : (
          <>
            <p>{from}</p>
            <h2>{active(letter) ? 'Повторим имя Ар-Рахман?' : labels[letter.status]}</h2>
            {letter.message && <p>«{letter.message}»</p>}
            {letter.dueDate && <p>До {new Date(letter.dueDate + 'T12:00:00').toLocaleDateString('ru')}</p>}
            {active(letter) && (
              <p className="is-cash">
                <Coin />
                За выполнение +10 монет
              </p>
            )}
            {active(letter) ? (
              <button className="gold" onClick={() => go('review', letter.id)}>
                Начать повторение
              </button>
            ) : (
              letter.coins > 0 && <Coin value={letter.coins} />
            )}
            <button onClick={home}>На карту</button>
          </>
        )}
        {data && (
          <div className="is-box is-list">
            {items.map(l => (
              <Row
                key={l.id}
                click={() => read(l)}
                title={l.author + ' · ' + (l.kind === 'praise' ? 'Похвала' : 'Повторение')}
                sub={
                  new Date(l.sentAt).toLocaleDateString('ru') +
                  ' · ' +
                  (labels[l.status] || (l.readAt ? 'Прочитано' : 'Новое'))
                }
                icon="mail"
              />
            ))}
            {data.nextCursor && <button onClick={() => flip(data.nextCursor!)}>Раньше</button>}
            <button
              onClick={() => {
                flip('');
                select('');
                reload();
              }}
            >
              Обновить письма
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function ParentHome({ relative: r }: { relative: Relative }) {
  const { api, go } = useWorld();
  const { data, loading } = useData<{ levels: Levels }>(api, '/islands/' + r.id + '/visit');
  if (!data) return <div>{loading}</div>;
  return (
    <button className="is-parent-home" onClick={() => go('visit', r.id)}>
      <Land levels={data.levels} />
      <span>
        {r.relation}
        <Icon name="next" />
      </span>
    </button>
  );
}
function Archipelago() {
  const { api, back, go } = useWorld();
  const { data, loading } = useData<{ balance: number; levels: Levels; prices: number[] }>(api, '/me/island');
  const relatives = useData<Relative[]>(api, '/me/relatives');
  const [wallet, purse] = useState(false);
  const parents = relatives.data?.filter(r => r.state === 'active');
  return (
    <div className="is-stage is-estate is-arch" style={{ backgroundImage: 'url(' + art(31) + ')' }}>
      <header className="is-top">
        <button className="bubble" onClick={back} aria-label="Назад">
          <Icon name="back" />
        </button>
        <strong>Мой остров</strong>
        <button
          className="bubble is-wallet"
          disabled={!data}
          onClick={() => purse(true)}
          aria-label="Мои монеты"
        >
          <Coin value={data?.balance} />
        </button>
      </header>
      <div className="is-tabs">
        <button onClick={() => go('island')}>Остров</button>
        <button onClick={() => go('friends')}>Друзья</button>
        <button aria-pressed>Моя семья</button>
      </div>
      {!data ? (
        loading
      ) : !parents ? (
        relatives.loading
      ) : (
        <>
          <div className="is-arch-scene">
            <div className="is-parents">
              {parents.map(r => (
                <ParentHome key={r.id} relative={r} />
              ))}
            </div>
            <button className="is-local-home" onClick={() => go('island')}>
              <Land levels={data.levels} />
              <span>
                <Icon name="home" />
                Мой остров
                <Icon name="next" />
              </span>
            </button>
          </div>
          <div className="is-foot">
            <h2>Семейные острова</h2>
            <p>{parents.length ? 'Выбери дом, чтобы зайти в гости.' : 'Связанных островов пока нет.'}</p>
          </div>
          {wallet && <Wallet api={api} prices={data.prices} close={() => purse(false)} adult={false} />}
        </>
      )}
    </div>
  );
}
export function Family() {
  const { page } = useWorld();
  return page.place === 'archipelago' ? <Archipelago /> : <LinkFamily />;
}
function LinkFamily() {
  const { user, api, run, go, refresh, back } = useWorld();
  const { data, loading, reload } = useData<Relative[]>(api, '/me/relatives');
  const requests = useData<IncomingLink[]>(api, '/me/family-link-requests');
  const [copied, mark] = useState(false);

  function decide(id: string, accept: boolean, secondary = false) {
    run(async () => {
      if (secondary) await api.game.write('/me/guardian-invitations/' + id, { accept }, 'PUT');
      else await api.decideLink(id, accept);
      await refresh();
      reload();
      requests.reload();
    });
  }
  const pending = !!requests.data?.length || !!data?.some(r => r.state === 'requested');
  function request(id: string, title: string, secondary = false) {
    return (
      <section key={id} className="is-card">
        <h3>{title}</h3>
        <p>Подключить к семье? Этот взрослый увидит твои занятия и сможет присылать задания.</p>
        <button className="gold" onClick={() => decide(id, true, secondary)}>
          Подключить
        </button>
        <button onClick={() => decide(id, false, secondary)}>Отклонить</button>
      </section>
    );
  }
  return (
    <div
      className="is-stage is-kin"
      style={{ backgroundImage: 'url(' + art(pending ? 53 : user.linked ? 54 : 52) + ')' }}
    >
      <Top title="Моя семья" />
      <div className="is-foot">
        {!data ? (
          loading
        ) : (
          <>
            {requests.data?.map(l => request(l.id, l.senderName))}
            {data
              .filter(r => r.state === 'requested')
              .map(r => request(r.id, r.relation + ' · ' + r.name, true))}
            {!pending && !user.linked && user.publicId && (
              <>
                <h2>Мой QR-код</h2>
                <p>Покажи код маме или папе</p>
                <QRCodeSVG
                  value={childQrValue(user.publicId)}
                  size={165}
                  marginSize={3}
                  role="img"
                  aria-label="Семейный QR-код"
                />
                <button
                  className="bubble"
                  onClick={() =>
                    run(async () => {
                      await navigator.clipboard.writeText(user.publicId!);
                      mark(true);
                    })
                  }
                >
                  {copied ? 'ID скопирован' : 'Скопировать ID'}
                </button>
                <small>{user.publicId}</small>
              </>
            )}
            {user.linked && (
              <>
                <h2>Мои родители</h2>
                <div className="is-box is-list">
                  {data
                    .filter(r => r.state === 'active')
                    .map(r => (
                      <Row
                        key={r.id}
                        icon="home"
                        title={r.relation}
                        sub="В гости на остров"
                        click={() => go('visit', r.id)}
                      />
                    ))}
                </div>
                <p>Родители могут присылать задания и смотреть твои результаты.</p>
                <button className="gold" onClick={() => go('mail')}>
                  Открыть письма
                </button>
              </>
            )}
            <button
              className={user.linked ? 'is-link' : 'gold'}
              onClick={() => {
                reload();
                requests.reload();
                run(refresh);
              }}
            >
              Проверить заявки
            </button>
            {!user.linked && <button onClick={back}>В профиль</button>}
          </>
        )}
      </div>
    </div>
  );
}
export function Visit() {
  const { api, page, back, go } = useWorld();
  const relatives = useData<Relative[]>(api, '/me/relatives');
  const label = relatives.data?.find(r => r.id === page.id)?.relation;
  const { data, loading } = useData<{ name: string; levels: Levels }>(api, '/islands/' + page.id + '/visit');
  return (
    <div className="is-stage" style={{ backgroundImage: 'url(' + art(31) + ')' }}>
      <Top title="В гостях" />
      {data ? (
        <>
          <h2>
            {label === 'Мама' ? 'Мамин остров' : label === 'Папа' ? 'Папин остров' : label || data.name}
          </h2>
          <div className="is-landscape">
            <Land levels={data.levels} />
          </div>
          <div className="is-foot">
            {data.levels.aircraft > 0 && (
              <h2>Над домом {data.levels.aircraft === 1 ? 'воздушный шар!' : 'летательный аппарат!'}</h2>
            )}
            <button className="gold" onClick={back}>
              К семье
            </button>
            <button onClick={() => go('island')}>
              <Icon name="home" />
              На свой остров
            </button>
          </div>
        </>
      ) : (
        loading
      )}
    </div>
  );
}
