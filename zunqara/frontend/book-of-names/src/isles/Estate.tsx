import { useState } from 'react';
import { Icon } from '../ui';
import { art, Row, Sheet, Top, useData, useWorld, message, type Relative } from './core';
import { type Api } from '../api';
import { Coin, Land, Tile, branches, titles, variants, type Branch, type Levels } from './Land';
import './estate.css';
import './details.css';

type State = {
  balance: number;
  levels: Levels;
  prices: number[];
  version: number;
  priceVersion: number;
  autoBuild: boolean;
  showIntro: boolean;
  nextAuto: Branch | null;
};
type Ledger = {
  balance: number;
  totals: Record<string, number>;
  items: { id: string; reason: string; source: string; amount: number; stamp: string }[];
  nextCursor?: string;
};
const reasons: Record<string, string> = {
  lesson: 'Урок',
  assignment: 'Задание',
  praise: 'Похвала',
  manual: 'Улучшение',
  auto: 'Автопрокачка',
};
export function Wallet({
  api,
  prices,
  close,
  adult,
}: {
  api: Api;
  prices: number[];
  close: () => void;
  adult: boolean;
}) {
  const [cursor, page] = useState('');
  const { data, loading } = useData<Ledger>(api, '/me/wallet' + (cursor ? '?cursor=' + cursor : ''));
  const today = useData<{ earned: number }>(api, '/me/wallet/today');
  return (
    <Sheet close={close}>
      <Coin size={62} />
      <h2>{adult ? 'История монет' : 'Мои монеты'}</h2>
      <p>
        {adult
          ? 'За первый зачёт каждого имени начисляется 10 монет.'
          : 'За каждый новый урок на карте ты получаешь 10 монет.'}
      </p>
      {!data ? (
        loading
      ) : (
        <>
          <div className="is-ledger">
            {Object.entries(data.totals).map(([k, n]) => (
              <div key={k}>
                {reasons[k] || k}
                <Coin value={n} />
              </div>
            ))}
            <div>
              Сегодня получено
              <Coin value={today.data?.earned} />
            </div>
            <div>
              Осталось
              <Coin value={data.balance} />
            </div>
          </div>
          <h3>Цена каждого уровня</h3>
          <div className="is-prices">
            {prices.map((p, i) => (
              <div key={i}>
                <small>Ур. {i + 1}</small>
                <Coin value={p} size={16} />
              </div>
            ))}
          </div>
          {data.items.length > 0 && (
            <details open={adult}>
              <summary>Все операции</summary>
              <div className="is-ledger">
                {data.items.map(i => (
                  <div key={i.id}>
                    <span>
                      {new Date(i.stamp).toLocaleDateString('ru')} · {reasons[i.reason]}{' '}
                      {titles[i.source.split('/')[0] as Branch]}
                    </span>
                    <Coin value={i.amount} />
                  </div>
                ))}
              </div>
              {data.nextCursor && <button onClick={() => page(data.nextCursor!)}>Раньше</button>}
              {cursor && <button onClick={() => page('')}>К последним</button>}
            </details>
          )}
        </>
      )}
      <button className="gold" onClick={close}>
        Понятно
      </button>
    </Sheet>
  );
}
function AdultWallet({
  api,
  state,
  close,
  toggle,
  busy,
  error,
}: {
  api: Api;
  state: State;
  close: () => void;
  toggle: () => void;
  busy: boolean;
  error: string;
}) {
  const [cursor, page] = useState('');
  const { data, loading } = useData<Ledger>(api, '/me/wallet' + (cursor ? '?cursor=' + cursor : ''));
  return (
    <div className="is-stage is-adult-wallet">
      <header className="is-top">
        <button className="bubble" onClick={close} aria-label="Назад">
          <Icon name="back" />
        </button>
        <strong>Мой остров</strong>
        <i />
      </header>
      <h1>Мои монеты</h1>
      <div className="is-total">
        <div>
          Ваш баланс<h2>{data?.balance ?? state.balance} монет</h2>
        </div>
        <Coin size={83} />
      </div>
      <h3>История монет</h3>
      {!data ? (
        loading
      ) : (
        <>
          <div className="is-box">
            {!data.items.length && <p>Пока нет операций</p>}
            {data.items.map(i => {
              const branch = i.source.split('/')[0] as Branch;
              const upgrade = i.amount < 0 && branches.includes(branch);
              return (
                <div className="is-row" key={i.id}>
                  {upgrade ? <Tile kind={branch} level={1} size={38} /> : <Icon name="book" />}
                  <span>
                    {upgrade ? titles[branch] : i.reason === 'lesson' ? 'Ар-Рахман' : reasons[i.reason]}
                    <small>
                      {new Date(i.stamp).toLocaleDateString('ru')} · {reasons[i.reason]}
                    </small>
                  </span>
                  <b className={upgrade ? 'spent' : 'earned'}>
                    {i.amount > 0 ? '+' : ''}
                    {i.amount}
                  </b>
                </div>
              );
            })}
          </div>
          {data.nextCursor && <button onClick={() => page(data.nextCursor!)}>Раньше</button>}
          {cursor && <button onClick={() => page('')}>К последним</button>}
        </>
      )}
      <h3>Как это работает</h3>
      <p>За каждое новое имя вы получаете 10 монет. Они идут на развитие острова.</p>
      <div className="is-box">
        <button
          className="is-row"
          role="switch"
          aria-checked={state.autoBuild}
          disabled={busy}
          onClick={toggle}
        >
          <span>
            Автопрокачка
            <small>
              {state.autoBuild ? 'Остров улучшается автоматически.' : 'Монеты копятся до вашей покупки.'}
            </small>
          </span>
          <i className="is-switch" />
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      <button className="gold" onClick={close}>
        Вернуться на остров
      </button>
    </div>
  );
}
function Daily({ api, close, levels }: { api: Api; close: () => void; levels: Levels }) {
  const { data, loading } = useData<{ earned: number; byReason: Record<string, number> }>(
    api,
    '/me/wallet/today'
  );
  return (
    <div className="is-stage is-estate" style={{ backgroundImage: 'url(' + art(31) + ')' }}>
      <Top title="Мой остров" back={close} />
      <div className="is-landscape">
        <Land levels={levels} />
      </div>
      <div className="is-foot">
        {!data ? (
          loading
        ) : (
          <div className="is-box is-daily">
            <h2>
              Сегодня <Coin value={data.earned} />
            </h2>
            {Object.entries(data.byReason).map(([k, v]) => (
              <div key={k} className="is-row">
                <span>{k === 'assignment' ? 'Задание от семьи' : reasons[k]}</span>+{v}
                <Coin />
              </div>
            ))}
          </div>
        )}
        <button className="gold" onClick={close}>
          Улучшить остров
        </button>
      </div>
    </div>
  );
}
export function Estate() {
  const { api, back, user, go, page } = useWorld();
  const [daily, summary] = useState(page.id === 'daily');
  const { data, loading } = useData<State>(api, '/me/island');
  if (daily && data) return <Daily api={api} levels={data.levels} close={() => summary(false)} />;
  return data ? (
    <Builder api={api} initial={data} back={back} family={user.linked} open={go} />
  ) : (
    <>
      <Top title="Мой остров" />
      {loading}
    </>
  );
}
type Props = { api: Api; back: () => void; visit?: (id: string) => void; firstLesson?: () => void };
export function AdultEstate({ api, back, visit, firstLesson }: Props) {
  const { data, loading } = useData<State>(api, '/me/island');
  return (
    <main className="is-world is-grown">
      {data ? (
        <Builder api={api} initial={data} back={back} visit={visit} firstLesson={firstLesson} />
      ) : (
        <>
          <button onClick={back}>Назад</button>
          {loading}
        </>
      )}
    </main>
  );
}
function Builder({
  api,
  back,
  visit,
  firstLesson,
  initial,
  family,
  open,
}: Props & { initial: State; family?: boolean; open?: (page: 'friends' | 'archipelago') => void }) {
  const adult = !open;
  const [state, set] = useState(initial),
    [wallet, purse] = useState(false),
    [selected, select] = useState<Branch>(),
    [peek, preview] = useState(0),
    [busy, lock] = useState(false),
    [error, fail] = useState('');
  const { levels, balance, priceVersion, prices, nextAuto, autoBuild } = state;
  const relatives = useData<Relative[]>(api, '/me/relatives');
  const level = selected ? levels[selected] : 0,
    cost = prices[level];
  async function change(body: object, settings = false) {
    if (busy) return;
    lock(true);
    fail('');
    try {
      set(
        await api.game.write<State>(
          '/me/island/' + (settings ? 'settings' : 'upgrades'),
          { ...body, expectedVersion: state.version },
          settings ? 'PUT' : 'POST'
        )
      );
      select(undefined);
    } catch (e) {
      fail(message(e));
      const latest = await api.game.get<State>('/me/island').catch(() => undefined);
      if (latest) set(latest);
    } finally {
      lock(false);
    }
  }
  if (adult && state.showIntro)
    return (
      <div className="is-stage is-introduce">
        <header className="is-top">
          <button className="bubble" onClick={back} aria-label="Назад">
            <Icon name="back" />
          </button>
          <strong>Профиль</strong>
          <i />
        </header>
        <h1>Мой остров</h1>
        <div className="is-landscape">
          <div>
            <Land levels={{ house: 0, island: 0, aircraft: 0, landscape: 0, pool: 0 }} />
          </div>
          <div>
            <Land levels={{ house: 0, island: 0, aircraft: 1, landscape: 1, pool: 2 }} />
          </div>
        </div>
        <div className="is-box">
          <h3>Учиться вместе интереснее</h3>
          <p>
            Ваш остров растёт сам, пока вы учитесь. Предложите ребёнку зайти в гости и найти, что изменилось.
          </p>
          <p>Загляните и вы на его остров. Спросите о занятии и похвалите за старания.</p>
        </div>
        <p>
          Островом можно не пользоваться. На ваши занятия и прогресс это не влияет. Автопрокачку за монеты
          можно отключить.
        </p>
        {error && <p role="alert">{error}</p>}
        <button
          className="gold"
          disabled={busy}
          onClick={() => change({ autoBuild, acknowledge: true }, true)}
        >
          Открыть мой остров
        </button>
        <button onClick={back}>Вернуться в профиль</button>
      </div>
    );
  if (wallet && adult)
    return (
      <AdultWallet
        api={api}
        close={() => purse(false)}
        state={state}
        error={error}
        busy={busy}
        toggle={() => change({ autoBuild: !autoBuild, acknowledge: true }, true)}
      />
    );
  const coins = (
    <button className="bubble is-wallet" onClick={() => purse(true)} aria-label="Мои монеты">
      <Coin value={balance} />
      {adult && <Icon name="next" />}
    </button>
  );
  const landscape = <Land levels={selected ? { ...levels, [selected]: peek } : levels} />;
  const upgrades = (
    <>
      <div className="is-line">
        <h3>Улучшения</h3>
        {!adult && <button onClick={() => purse(true)}>Как получить монеты?</button>}
      </div>
      <div className="is-box is-upgrades">
        {branches.map(b => (
          <button
            key={b}
            className="is-row"
            aria-label={titles[b]}
            onClick={() => {
              select(b);
              preview(Math.min(5, levels[b] + 1));
            }}
          >
            <i>
              <Tile kind={b} level={b === 'aircraft' && !levels[b] ? 1 : levels[b]} size={adult ? 34 : 42} />
            </i>
            <span>
              {titles[b]}
              {!adult && (
                <small>
                  Ур. {levels[b]}{' '}
                  <i className="is-dots">
                    {prices.map((_, i) => (
                      <i key={i} className={levels[b] > i ? 'lit' : ''} />
                    ))}
                  </i>
                </small>
              )}
            </span>
            {adult && <small>{levels[b]} / 5</small>}
            {levels[b] === 5 ? <Icon name="check" /> : <Coin size={20} value={prices[levels[b]]} />}
            <Icon name="next" />
          </button>
        ))}
      </div>
    </>
  );
  return (
    <div
      key={selected || 'island'}
      className={'is-stage is-estate' + (selected ? ' previewing' : '')}
      style={adult ? undefined : { backgroundImage: 'url(' + art(31) + ')' }}
    >
      <header className="is-top">
        <button className="bubble" onClick={() => (selected ? select(undefined) : back())} aria-label="Назад">
          <Icon name="back" />
        </button>
        <strong>{adult ? 'Книга имён' : selected ? titles[selected] : 'Мой остров'}</strong>
        {adult ? <i /> : coins}
      </header>
      {adult && (
        <div className="is-line">
          <h1>
            {selected
              ? selected === 'house'
                ? 'Улучшить дом'
                : 'Улучшение · ' + titles[selected]
              : 'Мой остров'}
          </h1>
          {coins}
        </div>
      )}
      {!selected && !adult && (
        <div className="is-tabs">
          <button aria-pressed>Остров</button>
          <button onClick={() => open('friends')}>Друзья</button>
          {family && <button onClick={() => open('archipelago')}>Моя семья</button>}
        </div>
      )}
      {selected && !adult && (
        <small className="is-after">
          {peek === level ? 'Сейчас' : peek === level + 1 ? 'После улучшения' : 'Предпросмотр'} · Уровень{' '}
          {peek}
        </small>
      )}
      <div className={'is-landscape' + (adult && !autoBuild && !selected ? ' compact' : '')}>
        {landscape}
        {adult && autoBuild && <small>{Object.values(levels).reduce((a, b) => a + b)} из 25 улучшений</small>}
      </div>
      {selected && adult ? (
        <div className="is-manual">
          <div className="is-box">
            <small>
              {titles[selected]} · Уровень {peek} из 5
            </small>
            <h2>{variants[selected][peek]}</h2>
            <p>{level === 5 ? 'Максимальный уровень' : 'Так будет выглядеть ваш остров.'}</p>
            {level < 5 && (
              <>
                <div className="is-row">
                  <span>Стоимость</span>
                  <Coin value={cost} />
                </div>
                <div className="is-row">
                  <span>{cost > balance ? 'Не хватает' : 'Останется'}</span>
                  <Coin value={Math.abs(balance - cost)} />
                </div>
              </>
            )}
          </div>
          {level < 5 && (
            <button
              className="gold"
              disabled={busy || balance < cost}
              onClick={() => change({ branch: selected, level: level + 1, priceVersion })}
            >
              Улучшить за {cost} монет
            </button>
          )}
          <button className="is-alt" onClick={() => select(undefined)}>
            Отмена
          </button>
        </div>
      ) : selected ? (
        <div className="is-building">
          <h2>{variants[selected][peek]}</h2>
          <div className="is-tabs">
            {[0, 1, 2, 3, 4, 5].map(i => (
              <button key={i} onClick={() => preview(i)} aria-pressed={peek === i}>
                {i}
              </button>
            ))}
          </div>
          {level === 5 ? (
            <p>Максимальный уровень</p>
          ) : peek !== level + 1 ? (
            <>
              <p>Сначала открой уровень {level + 1}</p>
              <button className="gold" onClick={() => preview(level + 1)}>
                Посмотреть уровень {level + 1}
              </button>
            </>
          ) : (
            <>
              {balance < cost ? (
                <p>Не хватает монет · {cost - balance}</p>
              ) : (
                <p>После улучшения останется монет · {balance - cost}</p>
              )}
              <button
                disabled={busy}
                className="gold"
                onClick={() =>
                  balance < cost ? purse(true) : change({ branch: selected, level: level + 1, priceVersion })
                }
              >
                {balance < cost
                  ? 'Как накопить?'
                  : selected === 'aircraft' && !level
                    ? 'Запустить за'
                    : 'Улучшить за'}{' '}
                <Coin value={cost} />
              </button>
            </>
          )}
          <button onClick={() => select(undefined)}>Вернуться на остров</button>
        </div>
      ) : adult ? (
        <>
          <div className="is-box">
            <button
              role="switch"
              aria-checked={autoBuild}
              className="is-row"
              disabled={busy}
              onClick={() => change({ autoBuild: !autoBuild, acknowledge: true }, true)}
            >
              <span>Автопрокачка</span>
              <i className="is-switch" />
            </button>
            <p>
              {autoBuild
                ? 'Монеты за уроки тратятся автоматически. Если их мало, они копятся.'
                : 'Монеты копятся. Выбирайте, что улучшить.'}
            </p>
            {autoBuild && nextAuto && (
              <div className="is-row">
                <Tile kind={nextAuto} level={levels[nextAuto] + 1} size={44} />
                <span>
                  {variants[nextAuto][levels[nextAuto] + 1]}
                  <small>Следующее улучшение</small>
                </span>
                <Coin value={prices[levels[nextAuto]]} />
              </div>
            )}
          </div>
          {!autoBuild && upgrades}
          {firstLesson && autoBuild ? (
            <button className="gold is-start-name" onClick={firstLesson}>
              Начать урок «Ар-Рахман»
            </button>
          ) : (
            <button className="is-alt" onClick={() => purse(true)}>
              История монет <Icon name="next" />
            </button>
          )}
          {relatives.data?.length ? (
            <>
              <h3>Семья</h3>
              <div className="is-box">
                {relatives.data.map(r => (
                  <Row
                    key={r.id}
                    title={r.name}
                    sub="В гости на остров"
                    icon="home"
                    click={() => visit?.(r.id)}
                  />
                ))}
              </div>
            </>
          ) : null}
        </>
      ) : (
        upgrades
      )}
      {wallet && <Wallet api={api} adult={adult} prices={prices} close={() => purse(false)} />}

      {error && (
        <button className="is-error" role="alert" onClick={() => fail('')}>
          {error}
        </button>
      )}
    </div>
  );
}
