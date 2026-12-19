import { useState } from 'react';
import { Icon } from '../ui';
import { type Api } from '../api';
import { art, Row, Sheet, useData, message as errorText, type Relative } from './core';
import { Coin, Land, type Levels } from './Land';
import { active, labels, type Proof, type Letter, type Inbox } from './Letters';
import { Pair } from './Pair';

type Page = 'result' | 'main' | 'assign' | 'visit' | 'praise' | 'timeline' | 'pair-setup' | 'pair' | 'access';
type Props = { api: Api; parentName: string; back: () => void; manage: () => void; invited: string };
type Praise = {
  available: boolean;
  letterId?: string;
  thankedAt?: string;
  templates: { effort: string; together: string };
};
function Evidence({ items }: { items?: Proof[] }) {
  if (!items?.length) return null;
  return (
    <div className="is-box is-report">
      {items.map(p => (
        <div key={p.stepId}>
          <Icon name={p.assisted ? 'book' : 'check'} />
          <span>
            {p.label}
            <small>
              {p.assisted ? 'С подсказкой' : 'Самостоятельно'}
              {p.errors ? ' · Ошибок ' + p.errors : ''}
            </small>
          </span>
        </div>
      ))}
    </div>
  );
}

export function Diary({ api, parentName, back, manage, invited }: Props) {
  const family = useData<Relative[]>(api, '/me/relatives');
  const [id, pick] = useState(invited),
    [invite, set] = useState(''),
    [status, info] = useState('');
  const [assignTo, setAssignTo] = useState(false);
  const child = family.data?.find(r => r.id === id) || family.data?.[0];
  const connect = (
    <div className="is-box is-connect">
      <Row title="Подключить ребёнка" sub="По ID или QR-коду" click={manage} icon="scan" />
      <details>
        <summary>Я второй родитель</summary>
        <input
          aria-label="Код приглашения"
          value={invite}
          placeholder="Код от первого родителя"
          onChange={e => set(e.target.value.trim())}
        />
        <button
          disabled={invite.length !== 32}
          onClick={async () => {
            try {
              await api.game.write('/me/guardian-invitations', { code: invite });
              set('');
              info('Осталось подтвердить подключение в профиле ребёнка.');
            } catch (e) {
              info(errorText(e));
            }
          }}
        >
          Принять приглашение
        </button>
        <p>{status}</p>
      </details>
      <button onClick={family.reload}>Обновить список</button>
    </div>
  );
  return (
    <main>
      {child ? (
        <ChildDiary
          key={child.id}
          {...{ api, parentName, back, child, manage, invited }}
          recipients={family.data || []}
          assignTo={assignTo}
          changeChild={(newId, assign) => {
            setAssignTo(assign);
            pick(newId);
          }}
          picker={
            <div className="is-children">
              {family.data?.map(r => (
                <button
                  key={r.id}
                  aria-pressed={child.id === r.id}
                  onClick={() => {
                    setAssignTo(false);
                    pick(r.id);
                  }}
                >
                  <b>{r.name[0]}</b>
                  {r.name}
                  {r.id === child.id && <Icon name="check" />}
                </button>
              ))}
            </div>
          }
          connect={connect}
        />
      ) : (
        <div className="is-world is-grown">
          <div className="is-stage is-diary">
            <header className="is-top">
              <button className="bubble" onClick={back} aria-label="Назад">
                <Icon name="back" />
              </button>
              <strong>Книга имён</strong>
              <i />
            </header>
            <h1>Моя семья</h1>
            {family.data ? connect : family.loading}
          </div>
        </div>
      )}
    </main>
  );
}

function ChildDiary({
  api,
  parentName,
  back,
  child,
  manage,
  invited,
  picker,
  connect,
  recipients,
  assignTo,
  changeChild,
}: Props & {
  recipients: Relative[];
  assignTo: boolean;
  changeChild: (id: string, assign: boolean) => void;
  child: Relative;
  picker: React.ReactNode;
  connect: React.ReactNode;
}) {
  const [page, show] = useState<Page>(assignTo ? 'assign' : invited ? 'visit' : 'main'),
    [cursor, flip] = useState('');
  const [first, startWith] = useState<'child' | 'adult'>('child');
  const [report, openResult] = useState<Letter>();
  const base = '/children/' + child.id;
  const diary = useData<Inbox>(api, base + '/diary' + (cursor ? '?cursor=' + cursor : ''));
  const praise = useData<Praise>(api, base + '/praises');
  const [busy, lock] = useState(false),
    [notice, info] = useState(''),
    [text, set] = useState(''),
    [date, due] = useState(''),
    [option, choose] = useState('effort');
  const [source, origin] = useState('diary'),
    [confirm, ask] = useState<() => Promise<unknown>>(),
    [code, invite] = useState(''),
    [nick, nickname] = useState(''),
    [wide, share] = useState(false);
  const { data, loading } = diary;
  const pending = data?.items.some(active);
  const status = praise.data;
  const leave = () => {
    if (page === 'main' || (page === 'visit' && invited)) {
      back();
      return;
    }
    if (page === 'praise' && source === 'visit') show('visit');
    else {
      show('main');
      flip('');
    }
    info('');
    set('');
    due('');
  };
  async function action(fn: () => Promise<unknown>, done: string) {
    if (busy) return;
    lock(true);
    info('');
    try {
      await fn();
      diary.reload();
      praise.reload();
      set('');
      due('');
      info(done);
    } catch (e) {
      info(errorText(e));
    } finally {
      lock(false);
    }
  }
  const congratulate = (context: string) => {
    origin(context);
    show('praise');
    info('');
    set('');
    choose('effort');
  };
  const praiseButton = (context: string) => (
    <button
      className={context === 'visit' && status?.available ? 'gold' : 'is-alt'}
      disabled={!status?.available}
      onClick={() => congratulate(context)}
    >
      {status?.available
        ? 'Похвалить'
        : status?.thankedAt
          ? 'Ребёнок сказал спасибо'
          : 'Сегодня похвала уже отправлена'}
    </button>
  );
  const sections = (
    <div className="is-tabs">
      <button
        aria-pressed={page === 'main' || page === 'pair-setup'}
        onClick={() => {
          show('main');
          flip('');
        }}
      >
        Дневник
      </button>
      <button
        aria-pressed={page === 'timeline'}
        onClick={() => {
          diary.reload();
          show('timeline');
        }}
      >
        Письма
      </button>
    </div>
  );
  const latest = data?.lastSession;
  const done = data?.items.find(i => i.kind === 'review' && i.status === 'complete');
  const praised = data?.items.find(i => i.id === status?.letterId);
  if (page === 'pair')
    return (
      <Pair
        api={api}
        child={child}
        first={first}
        parentName={parentName}
        replay={() => show('pair-setup')}
        back={leave}
        praise={status?.available ? () => congratulate('pair') : undefined}
      />
    );
  return (
    <div className="is-world is-grown">
      <div className="is-stage is-diary" key={page}>
        <header className="is-top">
          <button className="bubble" onClick={leave} aria-label="Назад">
            <Icon name="back" />
          </button>
          <strong>
            {page === 'main' || page === 'pair-setup'
              ? 'Книга имён'
              : page === 'assign' || page === 'result'
                ? 'Моя семья'
                : child.name}
          </strong>
          {page === 'assign' || page === 'result' ? (
            <i />
          ) : (
            <button
              className="bubble"
              onClick={() => {
                diary.reload();
                praise.reload();
              }}
              aria-label="Обновить"
            >
              <Icon name="calendar" />
            </button>
          )}
        </header>
        {notice && (
          <p role="status" className="is-notice">
            {notice}
          </p>
        )}
        {page === 'visit' ? (
          <>
            <h1>Остров · {child.name}</h1>
            <ChildLand api={api} id={child.id} />
            {done && status?.available && (
              <section className="is-box is-guest-benefit">
                <small>✓ Повторение завершено</small>
                <h3>{child.name} · Ар-Рахман</h3>
                <p>Значение имени и произношение</p>
              </section>
            )}
            {(!status?.letterId || status.available) && praiseButton('visit')}
            {status?.available ? (
              <p>За похвалу ребёнок получит 10 монет. Хвалить можно раз в день.</p>
            ) : (
              status?.letterId && (
                <section className="is-praise-preview">
                  <img src={art('heart.webp')} width={64} alt="" />
                  <div>
                    <h3>Похвала отправлена</h3>
                    <p>
                      {child.name} · +{praised?.coins ?? 10} монет
                    </p>
                    {status.thankedAt && <strong>Ребёнок сказал спасибо</strong>}
                  </div>
                </section>
              )
            )}
            <button onClick={leave}>Вернуться в {invited ? 'мой остров' : 'дневник'}</button>
          </>
        ) : page === 'access' ? (
          <>
            <h1>Доступ и семья</h1>
            <h3>Друзья на островах</h3>
            <p>Псевдоним и прогресс будут видны подтверждённым друзьям. Используйте вымышленное имя.</p>
            <input
              aria-label="Псевдоним"
              placeholder="Псевдоним"
              maxLength={30}
              value={nick}
              onChange={e => nickname(e.target.value)}
            />
            <label>
              <input type="checkbox" checked={wide} onChange={e => share(e.target.checked)} /> Показывать
              другие курсы
            </label>
            <button
              className="gold"
              disabled={busy || !/^[-а-яёa-z]{2,30}$/i.test(nick)}
              onClick={() =>
                action(
                  () =>
                    api.game.write(
                      base + '/social',
                      { enabled: true, nickname: nick, sharedCourses: wide },
                      'PUT'
                    ),
                  'Друзья доступны'
                )
              }
            >
              Разрешить общение с друзьями
            </button>
            <button
              onClick={() =>
                ask(
                  () => () =>
                    api.game.write(base + '/social', { enabled: false, nickname: nick || 'Игрок' }, 'PUT')
                )
              }
            >
              Отключить и удалить дружеские связи
            </button>
            <h3>Второй родитель</h3>
            <p>Передайте код лично. Он действует сутки. Ребёнок подтвердит подключение.</p>
            {code ? (
              <code>{code}</code>
            ) : (
              <div className="is-pair">
                {['Мама', 'Папа'].map(relation => (
                  <button
                    className="is-alt"
                    key={relation}
                    onClick={() =>
                      action(
                        async () =>
                          invite(
                            (
                              await api.game.write<{ code: string }>(base + '/guardian-invitations', {
                                relation,
                              })
                            ).code
                          ),
                        'Приглашение создано'
                      )
                    }
                  >
                    {relation}
                  </button>
                ))}
              </div>
            )}
            <button onClick={() => ask(() => () => api.game.remove(base + '/additional-guardian'))}>
              Отозвать доступ второго родителя
            </button>
            {connect}
            <button className="is-alt" onClick={manage}>
              Профиль и устройства
            </button>
          </>
        ) : !data ? (
          loading
        ) : page === 'pair-setup' ? (
          <>
            <h1>Моя семья</h1>
            {sections}
            {picker}
            <section className="is-box is-pair-intro">
              <div>
                <img alt="" src={art('cards.webp')} />
                <small>Игра вдвоём</small>
                <h2>Угадай имя</h2>
                <p>Один пишет, что значит имя Аллаха. Другой угадывает и называет имя вслух.</p>
              </div>
              <strong>Кто загадает первым?</strong>
              <div className="is-children">
                <button aria-pressed={first === 'child'} onClick={() => startWith('child')}>
                  {first === 'child' && <Icon name="check" />}
                  {child.name}
                </button>
                <button aria-pressed={first === 'adult'} onClick={() => startWith('adult')}>
                  {first === 'adult' && <Icon name="check" />}
                  {parentName}
                </button>
              </div>
              <button className="gold" onClick={() => show('pair')}>
                {first === 'child' ? 'Передать телефон ребёнку' : 'Загадать имя'}
              </button>
            </section>
            <h3>Занятия · {child.name}</h3>
            <div className="is-box">
              <Row
                icon="mail"
                title={pending ? 'Посмотреть задание' : 'Дать задание'}
                click={() => show(pending ? 'timeline' : 'assign')}
              />
              <Row icon="book" title="Последнее занятие" click={leave} />
              <Row icon="calendar" title="Отчёт за неделю и устройства" click={manage} />
            </div>
          </>
        ) : page === 'main' ? (
          <>
            <h1>Моя семья</h1>
            {sections}
            {picker}
            <h3>Последнее занятие</h3>
            {latest ? (
              <>
                <div className="is-folio">
                  <small>{new Date(latest.completedAt).toLocaleDateString('ru')}</small>
                  <h2>{latest.title}</h2>Милостивый<b>✓ Урок пройден</b>
                </div>
                <details>
                  <summary>Результат занятия</summary>
                  <Evidence items={latest.proofs} />
                </details>
                <h3>Повторение имени</h3>
                <p>Предложите вспомнить, как звучит имя и что оно означает.</p>
                <button
                  className="gold"
                  onClick={() => {
                    info('');
                    show(pending ? 'timeline' : 'assign');
                  }}
                >
                  {pending ? 'Посмотреть задание' : 'Дать задание'}
                </button>
              </>
            ) : (
              <p>Когда ребёнок пройдёт первый урок, здесь появятся результат и повторение.</p>
            )}
            <div className="is-box">
              <Row icon="home" title="В гости на остров" click={() => show('visit')} />
              {latest && (
                <Row icon="book" title="Угадай имя" sub="Игра вдвоём" click={() => show('pair-setup')} />
              )}
              <Row
                icon="mail"
                title="Все задания и похвала"
                click={() => {
                  show('timeline');
                  diary.reload();
                }}
              />
              <Row icon="settings" title="Доступ и семья" click={() => show('access')} />
            </div>
            {praiseButton('diary')}
            <button onClick={manage}>Отчёт за неделю и устройства</button>
          </>
        ) : page === 'timeline' ? (
          <>
            <h1>Письма</h1>
            {sections}
            {picker}
            {!data.items.length && <p>Писем пока нет.</p>}
            {data.items.map(l => (
              <div className="is-box" key={l.id}>
                <h3>{l.kind === 'praise' ? 'Похвала' : 'Повторение · Ар-Рахман'}</h3>
                <p>
                  {new Date(l.sentAt).toLocaleDateString('ru')} · {l.author} ·{' '}
                  {labels[l.status] ||
                    (l.thankedAt ? 'Ребёнок сказал спасибо' : l.readAt ? 'Прочитано' : 'Отправлено')}
                </p>
                {l.message && <p>«{l.message}»</p>}
                {l.kind === 'review' && l.status === 'complete' ? (
                  <button
                    className="is-alt"
                    onClick={() => {
                      info('');
                      openResult(l);
                      show('result');
                    }}
                  >
                    Посмотреть результат
                  </button>
                ) : (
                  <Evidence items={l.proofs} />
                )}
                {l.coins > 0 && (
                  <p>
                    Начислено <Coin value={l.coins} />
                  </p>
                )}
                {active(l) && (
                  <button
                    onClick={() =>
                      ask(
                        () => () =>
                          api.game.write(
                            base + '/reviews/' + l.id + '/cancel',
                            { expectedVersion: l.version },
                            'PUT'
                          )
                      )
                    }
                  >
                    Отменить задание
                  </button>
                )}
              </div>
            ))}
            {data.nextCursor && <button onClick={() => flip(data.nextCursor!)}>Раньше</button>}
            {cursor && <button onClick={() => flip('')}>К последним</button>}
          </>
        ) : page === 'result' && report ? (
          <>
            <h1>Результат · {child.name}</h1>
            <div className="is-folio">
              <small>Повторение</small>
              <h2>Ар-Рахман</h2>Милостивый<b>✓ Задание выполнено</b>
            </div>
            <h3>Как прошло повторение</h3>
            <div className="is-summary">
              <Evidence items={report.proofs} />
              <div className="is-pay">
                <Coin />
                Начислено<strong>+{report.coins} монет</strong>
              </div>
            </div>
            {report.message && (
              <section className="is-post-preview">
                <small>
                  <Icon name="mail" />
                  Из вашего письма
                </small>
                <p>«{report.message}»</p>
              </section>
            )}
            <button className="gold is-to-bottom" onClick={manage}>
              Отчёт за неделю и устройства
            </button>
            <button onClick={leave}>Вернуться в дневник</button>
          </>
        ) : page === 'assign' ? (
          <>
            <h1>Дать задание</h1>
            <label>
              Кому
              <select value={child.id} disabled={busy} onChange={e => changeChild(e.target.value, true)}>
                {recipients.map(c => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <div className="is-purpose">
              <span>
                Тип задания<b>Повторение</b>
              </span>
              <span>
                Урок<b>Ар-Рахман</b>
              </span>
            </div>
            <label className="is-due">
              <Icon name="calendar" />
              Срок
              <input type="date" value={date} onChange={e => due(e.target.value)} />
              {date ? <button onClick={() => due('')}>Убрать</button> : <small>Без срока</small>}
            </label>
            <label>
              Сообщение <small>необязательно</small>
              <textarea
                className="is-draft"
                placeholder="Например, давай вспомним имя вместе"
                maxLength={350}
                value={text}
                onChange={e => set(e.target.value)}
              />
            </label>
            <section className="is-post-preview">
              <small>
                <Icon name="mail" />
                Так увидит ребёнок
              </small>
              <strong>Повторим имя Ар-Рахман?</strong>
              {text.trim() && <p>«{text.trim()}»</p>}
              <div className="is-pay">
                <Coin />
                За выполнение<strong>+10 монет</strong>
              </div>
            </section>
            {pending ? (
              <p>У ребёнка уже есть задание на повторение.</p>
            ) : (
              !latest && <p>Сначала ребёнку нужно пройти урок.</p>
            )}
            <button
              className="gold is-to-bottom"
              disabled={busy || pending || !latest}
              onClick={() =>
                action(async () => {
                  await api.game.write(base + '/reviews', {
                    message: text.trim() || null,
                    dueDate: date || null,
                  });
                  show('timeline');
                }, 'Задание отправлено')
              }
            >
              Отправить задание
            </button>
            <button onClick={leave}>Вернуться в дневник</button>
          </>
        ) : (
          <>
            <h1>Похвалить · {child.name}</h1>
            <div className="is-praise-preview">
              <div>
                <small>{source === 'pair' ? 'После игры вдвоём' : 'За старание'}</small>
                <h3>
                  {source === 'pair'
                    ? 'Вы вместе повторили имя Ар-Рахман'
                    : 'Поддержите ребёнка тёплыми словами'}
                </h3>
              </div>
              <img width={98} src={art('heart.webp')} alt="" />
            </div>
            <h3>Что сказать?</h3>
            {status &&
              Object.entries({ ...status.templates, custom: 'Написать своими словами' }).map(([k, v]) => (
                <button key={k} className="is-radio" aria-pressed={option === k} onClick={() => choose(k)}>
                  {v}
                </button>
              ))}
            {option === 'custom' && (
              <textarea
                value={text}
                aria-label="Похвала"
                maxLength={350}
                onChange={e => set(e.target.value)}
              />
            )}
            <div className="is-reward">
              <Coin size={39} />
              <div>
                Ребёнок получит 10 монет.<p>Хвалить можно раз в день. Монеты с вашего счёта не спишутся.</p>
              </div>
            </div>
            <button
              className="gold"
              disabled={busy || !status?.available || (option === 'custom' && !text.trim())}
              onClick={() =>
                action(async () => {
                  await api.game.write(base + '/praises', {
                    context: source,
                    ...(option === 'custom' ? { message: text.trim() } : { template: option }),
                  });
                  show('timeline');
                }, 'Похвала отправлена')
              }
            >
              Отправить похвалу
            </button>
          </>
        )}
        {confirm && (
          <Sheet close={() => ask(undefined)}>
            <h2>Подтвердите действие</h2>
            <p>
              {page === 'timeline'
                ? 'Задание будет отменено.'
                : 'Связи будут удалены. Для повторного подключения понадобится приглашение.'}
            </p>
            <button
              className="gold"
              onClick={() => {
                ask(undefined);
                action(confirm, 'Готово');
              }}
            >
              Подтвердить
            </button>
            <button onClick={() => ask(undefined)}>Оставить как есть</button>
          </Sheet>
        )}
      </div>
    </div>
  );
}
function ChildLand({ api, id }: { api: Api; id: string }) {
  const { data, loading } = useData<{ levels: Levels }>(api, '/islands/' + id + '/visit');
  return <div className="is-landscape is-visit-art">{data ? <Land levels={data.levels} /> : loading}</div>;
}
