import { useState } from 'react';
import { Icon } from '../ui';
import { art, Sheet, Sprite, Top, useData, useWorld, type Peer } from './core';
import { Land, titles, type Branch, type Levels } from './Land';
type Circle = { items: Peer[]; invitations: { nickname: string; id: string }[] };
type News = { nickname: string; id: string; event: string; object: Branch };
type Friend = Peer & { courses: { title: string; completed: number; total: number }[]; levels: Levels };
export const avatarIndex = (avatar: string) =>
  (({ bird: 7, flower: 3, book: 6, moon: 2 }) as Record<string, number>)[avatar] || 1;
function People({ rows, cup = false }: { rows: Peer[]; cup?: boolean }) {
  const { go } = useWorld();
  return (
    <div className="is-box is-friends">
      {rows.map(p => (
        <button
          key={p.id}
          className="is-row"
          aria-current={p.me}
          onClick={() => (p.me ? go('island') : go('friend', p.id))}
        >
          {cup && <b>{p.rank}</b>}
          <i>
            <Sprite index={avatarIndex(p.avatar)} size={36} />
          </i>
          <span>
            {p.me ? 'Ты' : p.nickname}
            <small>Остров {p.current}</small>
          </span>
          {cup && <strong>{p.completed} / 99</strong>}
          <Icon name="next" />
        </button>
      ))}
    </div>
  );
}
function Permission() {
  const { go, back, user } = useWorld();
  return (
    <>
      <h3>Друзья на островах</h3>
      <p>
        {user.linked
          ? 'Попроси родителя разрешить добавлять друзей в разделе «Доступ и семья».'
          : 'Подключи родителя, чтобы он мог разрешить добавлять друзей.'}
      </p>
      <button className="gold" onClick={() => (user.linked ? back() : go('family'))}>
        {user.linked ? 'Понятно' : 'Моя семья'}
      </button>
    </>
  );
}
export function Cup({ close }: { close: () => void }) {
  const { api } = useWorld();
  const { data, loading, code } = useData<Peer[]>(api, '/me/names/leaderboard');
  return (
    <Sheet close={close}>
      <div>
        <Sprite index={0} size={83} />
      </div>
      <h2>Таблица лидеров</h2>
      <p>Имена Аллаха · Среди друзей</p>
      {code === 'not_found' ? (
        <Permission />
      ) : data ? (
        <>
          <div className="is-line">
            <small>Место</small>
            <small>Пройдено уроков</small>
          </div>
          <People cup rows={data} />
          <p>Одинаковый результат — общее место</p>
        </>
      ) : (
        loading
      )}
      <button onClick={close}>Вернуться на карту</button>
    </Sheet>
  );
}
export function Friends() {
  const { api, home, run, back, user, go, refresh } = useWorld();
  const { data, loading, reload, code } = useData<Circle>(api, '/me/friends');
  const [invite, make] = useState(''),
    [input, edit] = useState(''),
    [status, info] = useState('');
  function decide(id: string, accept: boolean) {
    run(async () => {
      await api.game.write('/me/friend-requests/' + id, { accept }, 'PUT');
      reload();
      await refresh();
    });
  }
  return (
    <div className="is-stage is-social" style={{ backgroundImage: 'url(' + art(47) + ')' }}>
      <Top title="Мой остров" />
      <div className="is-tabs">
        <button onClick={back}>Остров</button>
        <button aria-pressed>Друзья</button>
        {user.linked && <button onClick={() => go('archipelago')}>Моя семья</button>}
      </div>
      {code === 'not_found' ? (
        <div className="is-foot">
          <Permission />
        </div>
      ) : !data ? (
        loading
      ) : (
        <>
          <div className="is-line">
            <h2>Мои друзья {data.items.length}</h2>
            <button aria-label="Обновить друзей" onClick={reload}>
              Обновить
            </button>
          </div>
          {data.items.length ? (
            <People rows={data.items} />
          ) : (
            <p>Обменяйтесь кодом с другом и подтвердите приглашение.</p>
          )}
          {data.invitations.map(i => (
            <div className="is-box" key={i.id}>
              <h3>{i.nickname} хочет дружить</h3>
              <button className="gold" onClick={() => decide(i.id, true)}>
                Принять
              </button>
              <button onClick={() => decide(i.id, false)}>Отклонить</button>
            </div>
          ))}
          <details open={!data.items.length}>
            <summary>Добавить друга</summary>
            <p>Передай код только тому, кого знаешь. Код действует сутки.</p>
            {invite ? (
              <>
                <code className="is-code">{invite}</code>
                <button
                  onClick={() =>
                    run(async () => {
                      await navigator.clipboard.writeText(invite);
                      info('Код скопирован');
                    })
                  }
                >
                  Скопировать код
                </button>
              </>
            ) : (
              <button
                className="gold"
                onClick={() =>
                  run(async () =>
                    make((await api.game.write<{ code: string }>('/me/friend-invitations', {})).code)
                  )
                }
              >
                Создать код
              </button>
            )}
            <input
              className="is-code"
              aria-label="Код друга"
              value={input}
              onChange={e => edit(e.target.value.trim())}
              placeholder="Код друга"
            />
            <button
              disabled={input.length !== 32}
              onClick={() =>
                run(async () => {
                  await api.game.write('/me/friend-requests', { code: input });
                  edit('');
                  info('Запрос отправлен');
                })
              }
            >
              Отправить запрос
            </button>
            <p role="status">{status}</p>
          </details>
          {data.items.length > 0 && <Feed peers={data.items} />}
          <button onClick={home}>
            <Icon name="map" />
            На карту
          </button>
        </>
      )}
    </div>
  );
}
function Feed({ peers }: { peers: Peer[] }) {
  const { api, go } = useWorld();
  const { data, loading } = useData<News[]>(api, '/me/friends/feed');
  return (
    <>
      <h3>Новости друзей</h3>
      {!data ? (
        loading
      ) : !data.length ? (
        <p>Новостей пока нет</p>
      ) : (
        <div className="is-box is-friends">
          {data.map((n, i) => (
            <button className="is-row" key={i} onClick={() => go('friend', n.id)}>
              <i>
                <Sprite index={avatarIndex(peers.find(p => p.id === n.id)?.avatar || '')} size={33} />
              </i>
              <span>
                {n.nickname}
                <small>{n.event === 'lesson' ? 'Урок пройден' : 'Улучшение · ' + titles[n.object]}</small>
              </span>
              <Icon name="next" />
            </button>
          ))}
        </div>
      )}
    </>
  );
}
export function FriendCard() {
  const { api, page, home, run, go, prefs } = useWorld();
  const { data, loading } = useData<Friend>(api, '/friends/' + page.id + '/profile');
  const [ask, confirm] = useState(false),
    [visiting, visit] = useState(false);
  if (data && !visiting)
    return (
      <div className="is-stage is-social is-friend-card" style={{ backgroundImage: 'url(' + art(47) + ')' }}>
        <Top title="Профиль друга" />
        <div className="is-medal">
          <Sprite index={avatarIndex(data.avatar)} size={76} />
        </div>
        <h2>{data.nickname}</h2>
        <button className="bubble" onClick={home}>
          <Icon name="map" />
          Остров {data.current}
          <Icon name="next" />
        </button>
        <h3>Курсы</h3>
        <div className="is-box is-friends">
          {data.courses.map((c, i) => (
            <div className="is-row" key={c.title}>
              <Sprite index={[2, 6, 8][i % 3]} size={39} />
              <span>
                <div className="is-line">
                  {c.title}
                  <small>
                    {c.completed} из {c.total}
                  </small>
                </div>
                <progress value={c.completed} max={c.total} />
              </span>
            </div>
          ))}
        </div>
        <p>Пройдено уроков в каждом курсе</p>
        <div className="is-foot">
          <button className="gold" onClick={() => visit(true)}>
            В гости на остров
          </button>
          {prefs.avatars ? (
            <button onClick={() => go('map', data.id + '@' + data.current)}>
              <Icon name="map" />
              Показать на карте
            </button>
          ) : (
            <button onClick={() => go('profile')}>Включить друзей на карте</button>
          )}
        </div>
      </div>
    );
  return (
    <div className="is-stage is-social" style={{ backgroundImage: 'url(' + art(31) + ')' }}>
      <Top title="В гостях" back={() => visit(false)} />
      {data ? (
        <>
          <h2>{data.nickname}</h2>
          <div className="is-landscape">
            <Land levels={data.levels} />
          </div>
          <div className="is-box">
            {data.courses.map(c => (
              <div className="is-line" key={c.title}>
                <h3>{c.title}</h3>
                <strong>
                  {c.completed} из {c.total}
                </strong>
              </div>
            ))}
          </div>
          <button className="gold" onClick={home}>
            На карту
          </button>
          <button onClick={() => confirm(true)}>Управлять дружбой</button>
          {ask && (
            <Sheet close={() => confirm(false)}>
              <h2>Удалить из друзей?</h2>
              <p>Остров и прогресс больше не будут доступны друг другу.</p>
              {[false, true].map(block => (
                <button
                  key={String(block)}
                  onClick={() =>
                    run(async () => {
                      await api.game.remove('/me/friends/' + page.id + '?block=' + block);
                      home();
                    })
                  }
                >
                  {block ? 'Удалить и заблокировать' : 'Удалить из друзей'}
                </button>
              ))}
            </Sheet>
          )}
        </>
      ) : (
        loading
      )}
    </div>
  );
}
