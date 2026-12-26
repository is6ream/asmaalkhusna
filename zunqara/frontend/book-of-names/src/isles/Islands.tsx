import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, type Api, type Session } from '../api';
import { World, message, type Page, type Home, type Context, type Preferences } from './core';
import { Chart, Profile, Collection } from './Chart';
import './isles.css';
import { Letters, Family, Visit } from './Letters';
import { Friends, FriendCard } from './Social';
import { Estate } from './Estate';
import { pendingTrip, restoredHome, stash, upload } from './travelStore';
import { Journey } from './Journey';

type Props = {
  api: Api;
  session: Session;
  onError: (e: unknown) => void;
  accountOpen: boolean;
  openAccount: Context['openAccount'];
  leave: () => void;
};
const root: Page = { place: 'map' };
export default function Islands({ api, session, onError, accountOpen, openAccount, leave }: Props) {
  const [trail, set] = useState([root]),
    [data, load] = useState<Home>(),
    [error, fail] = useState(''),
    [busy, lock] = useState(false);
  const [earned, receipt] = useState<number>();
  const pending = useRef(false),
    seq = useRef(0);
  const refresh = useCallback(async () => {
    const n = ++seq.current;
    try {
      const [map, prefs, user] = await Promise.all([
        api.game.get<Home['map']>('/me/names/map'),
        api.game.get<Preferences>('/me/game-preferences'),
        api.account(),
      ]);
      if (n === seq.current) {
        map.energy.observedAt = Date.now();
        load({ map, prefs, user });
        stash(session, { map, prefs, user });
      }
    } catch (e) {
      const cache = restoredHome(session);
      if (e instanceof ApiError && e.status === 0 && cache) {
        if (n === seq.current) load(cache);
        return;
      }
      throw e;
    }
  }, [api, session]);
  const report = useCallback(
    (e: unknown) => {
      onError(e);
      fail(message(e));
    },
    [onError]
  );
  useEffect(() => {
    if (accountOpen) return;
    const reload = () => {
      if (!document.hidden && !pending.current) refresh().catch(report);
    };
    reload();
    document.addEventListener('visibilitychange', reload);
    window.addEventListener('online', reload);
    return () => {
      ++seq.current;
      document.removeEventListener('visibilitychange', reload);
      window.removeEventListener('online', reload);
    };
  }, [accountOpen, refresh, report]);
  useEffect(() => {
    const e = data?.map.energy;
    if (!e?.nextRefillAt) return;
    const t = setTimeout(
      () => refresh().catch(report),
      Math.max(1000, Date.parse(e.nextRefillAt) - Date.parse(e.serverTime) + 200)
    );
    return () => clearTimeout(t);
  }, [data?.map.energy, refresh, report]);
  const run: Context['run'] = async task => {
    if (pending.current) return;
    fail('');
    pending.current = true;
    lock(true);
    try {
      await task();
    } catch (e) {
      report(e);
    } finally {
      pending.current = false;
      lock(false);
    }
  };
  const page = trail[trail.length - 1];
  useEffect(() => {
    if (!['map', 'mail'].includes(page.place)) return;
    const flush = () => {
      if (pendingTrip(session) && navigator.onLine)
        upload(api, session)
          .then(r => {
            if (r?.receipt) receipt(r.receipt.coins);
            if (r) refresh().catch(report);
          })
          .catch(report);
    };
    flush();
    window.addEventListener('online', flush);
    return () => window.removeEventListener('online', flush);
  }, [page, session, api, refresh, report]);
  const home = () => {
    set([root]);
    refresh().catch(report);
  };
  const go: Context['go'] = (place, id) => {
    fail('');
    if (place === 'map') {
      set([{ place, id }]);
      refresh().catch(report);
      return;
    }
    set(prev => {
      const islandIndex = prev.findIndex(p => p.place === 'island');
      if (islandIndex !== -1 && ['island', 'friends', 'archipelago'].includes(place)) {
        const root = prev.slice(0, islandIndex + 1);
        return place === 'island' ? root : [...root, { place, id }];
      }
      return [...prev, { place, id }];
    });
  };
  const back = () => {
    if (trail.length <= 2) home();
    else set(trail.slice(0, -1));
  };
  const save: Context['save'] = patch =>
    run(async () => {
      const { version, people, avatars, sound, downloads, timeZone } = data!.prefs;
      const prefs = await api.game.write<Preferences>(
        '/me/game-preferences',
        { expectedVersion: version, people, avatars, sound, downloads, timeZone, ...patch },
        'PUT'
      );
      load(prev => prev && { ...prev, prefs });
      await refresh();
    });
  return (
    <main className="is-world" aria-busy={busy}>
      {data ? (
        <World.Provider
          value={{
            ...data,
            earned,
            receipt,
            api,
            session,
            go,
            back,
            page,
            home,
            refresh,
            run,
            busy,
            save,
            openAccount,
            leave,
          }}
        >
          {page.place === 'friends' ? (
            <Friends />
          ) : page.place === 'friend' ? (
            <FriendCard />
          ) : page.place === 'mail' ? (
            <Letters />
          ) : page.place === 'family' || page.place === 'archipelago' ? (
            <Family />
          ) : page.place === 'visit' ? (
            <Visit />
          ) : page.place === 'profile' ? (
            <Profile />
          ) : page.place === 'collection' ? (
            <Collection />
          ) : ['lesson', 'review', 'practice'].includes(page.place) ? (
            <Journey key={page.place + page.id} />
          ) : page.place === 'island' ? (
            <Estate />
          ) : (
            <Chart />
          )}
        </World.Provider>
      ) : (
        !error && <p role="status">Открываем карту…</p>
      )}
      {error && (
        <button
          className="is-error"
          role="alert"
          onClick={() => {
            fail('');
            if (!data) run(refresh);
          }}
        >
          {error} {data ? 'Закрыть' : 'Повторить'}
        </button>
      )}
    </main>
  );
}
