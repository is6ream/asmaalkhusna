import type { ReactNode } from 'react';
import { Audio, Icon } from './ui';
import { LibraryHeader } from './LibraryShell';
import { mapSteps, type NamesMapProps } from './SunnyTrail';
import { asset, gifts, type Gift, type ThemePreference } from './lesson-scenes';
import type { Attempt } from './api';
import './library-child.css';

export function LibraryChildHeader({ name, profile, settings }: {
  name?: string; profile: () => void; settings?: () => void;
}) {
  return <LibraryHeader name={name} child profile={profile} extra={settings &&
    <button type="button" className="plain library-header-bell" aria-label="Настройки" onClick={settings}><Icon name="settings" /></button>} />;
}

export function LibraryShelf({ title, arabic, artwork, sprout, learned, step, busy, hasAssignment,
  onLesson, onCollection, onLocked, onRepeat, children }: Omit<NamesMapProps, 'menu' | 'onProfile'>) {
  const { label, status } = mapSteps[step];
  const open = step === 'reward' ? onCollection : onLesson;
  return <div className="screen stack library-child-body">
    <header>
      <p className="library-child-kicker">Имена Аллаха</p>
      <div className="library-child-title"><h1>Моя полка</h1><span>Пройдено {learned ? 1 : 0} из 9</span></div>
    </header>
    <div className="library-shelf-art" role="group" aria-label="Карта имён">
      <img src={artwork} alt="" className="library-shelf-background" />
      <button type="button" className="library-shelf-pin library-pin-first" data-earned={learned}
        aria-label={title + ' — ' + status} onClick={open} disabled={busy}>
        {learned ? <><img src={sprout} alt="" /><span><Icon name="check" /></span></> : <Icon name="play" />}
      </button>
      <button type="button" className="library-shelf-pin library-pin-second" aria-label="Почему Ар-Рахим закрыт"
        onClick={onLocked}>2<span><Icon name="lock" /></span></button>
      <div className="library-shelf-pin library-pin-third" aria-label="Урок 3 пока закрыт" role="img">
        3<span><Icon name="lock" /></span>
      </div>
    </div>
    <section className="library-child-card library-shelf-lesson">
      <LibraryLessonTitle title={title} arabic={arabic} detail={'Урок 1 · ' + (hasAssignment ? 'Задание от родителя' : status)} />
      <p>Милостивый</p>
      <button className="primary" disabled={busy} onClick={open}>
        <Icon name={step === 'reward' ? 'bookmark' : 'play'} />{label}
      </button>
      {onRepeat && <button type="button" className="plain library-repeat" onClick={onRepeat}>Повторить урок</button>}
    </section>
    {!learned && <button type="button" className="plain library-child-link" onClick={onCollection}>
      <Icon name="bookmark" />В коллекции пока нет значков<Icon name="next" /></button>}
    {children}
  </div>;
}

function LibraryLessonTitle({ title, arabic, detail }: { title: string; arabic: string; detail: string }) {
  return <div className="library-lesson-title">
    <div><small>{detail}</small><h2>{title}</h2></div>
    <span className="arabic" dir="rtl" lang="ar">{arabic}</span>
  </div>;
}

export function LibraryResume({ attempt, title, arabic, preference, onResume, onShelf, disabled, children }: {
  attempt?: Attempt; title: string; arabic: string; preference: ThemePreference; onResume: () => void;
  onShelf: () => void; disabled: boolean; children?: ReactNode;
}) {
  const selected = new Set(attempt?.currentStep?.selectedChoiceIds ?? []);
  const ready = attempt?.state === 'ready';
  const gratitude = attempt?.currentStep?.id === 'thanks';
  const started = (attempt?.version ?? 0) > 1;
  const found = gratitude || ready ? gifts.length : gifts.filter(gift => selected.has(gift)).length;
  const nextGift = started && !gratitude && !ready ? gifts.find(gift => !selected.has(gift)) : undefined;
  const preview: Gift | 'game' | 'lesson' = nextGift === 'rain' ? 'game' :
    nextGift ?? (gratitude || ready ? 'game' : 'lesson');
  return <div className="screen stack library-child-body">
    <header><p className="library-child-kicker">Имена Аллаха</p><h1>Мой урок</h1></header>
    <article className="library-child-card library-resume-card">
      <img src={asset(preference, preview)} alt="" />
      <div className="library-resume-body">
        <LibraryLessonTitle title={title} arabic={arabic} detail="Урок в процессе" />
        {attempt && <>
          <strong>{ready ? 'Обе игры пройдены' : gratitude ? 'Спасибо, Ар-Рахман!' : 'Найди пять благ'}</strong>
          <div className="library-progress" aria-hidden="true">
            {gifts.map((gift, index) => <i key={gift} data-done={index < found} />)}
          </div>
          <p>Найдено {found} из {gifts.length}</p>
        </>}
        <button type="button" className="primary" disabled={disabled || !attempt} onClick={onResume}>
          <Icon name="play" />{ready ? 'К завершению урока' : started ? 'Продолжить игру' : 'Продолжить урок'}
        </button>
      </div>
    </article>
    {children}
    <button type="button" className="plain library-child-link" onClick={onShelf}>
      <Icon name="book" />На карту имён
    </button>
  </div>;
}


export function LibraryLessonCard({ title, arabic, text, artwork, giftCount, ready, busy, onShelf,
  openName, openStory, beginGifts, openThanks, complete, children }: {
  title: string; arabic: string; text: string; artwork: string; giftCount: number; ready: boolean; busy: boolean;
  onShelf: () => void; openName: () => void; openStory: () => void; beginGifts: () => void; openThanks: () => void;
  complete: () => void; children?: ReactNode;
}) {
  const games = ready ? 2 : Number(giftCount >= 5);
  return <div className="screen library-lesson-content">
    <div className="library-course-context">
      <button className="plain library-child-link" type="button" onClick={onShelf}><Icon name="back" />Моя полка</button>
      <small>Имена Аллаха · Урок 1</small>
    </div>
    <div className="library-lesson-cover">
      <img alt="" src={artwork} />
      <div><span className="arabic" lang="ar" dir="rtl">{arabic}</span><h1>{title}</h1><strong>Милостивый</strong></div>
    </div>
    <p>{text}</p>
    <button className="plain library-child-link" type="button" onClick={openName}>
      <Icon name="sound" />Послушать имя и объяснение
    </button>
    <div className="library-course-context"><h2>Две игры</h2><small>Пройдено {games} из 2</small></div>
    <button className="library-program-row" data-state={games >= 1 ? 'done' : undefined}
      type="button" onClick={beginGifts} disabled={busy || games >= 1}>
      <span><Icon name={games >= 1 ? 'check' : 'drop'} /></span><span><strong>Помоги — прояви милость</strong><small>Найди пять благ</small></span><Icon name="next" />
    </button>
    <button className="library-program-row" data-state={ready ? 'done' : undefined}
      type="button" onClick={openThanks} disabled={busy || games !== 1}>
      <span><Icon name={ready ? 'check' : 'sun'} /></span><span><strong>Спасибо, Ар-Рахман!</strong><small>Выбери, за что поблагодарить</small></span><Icon name="next" />
    </button>
    {children}
    <button className="secondary" type="button" onClick={openStory}>Открыть историю «После дождя»</button>
    <button className="primary" type="button" onClick={complete} disabled={!ready || busy}>Далее</button>
    {!ready && <small className="library-lesson-note">Кнопка откроется после двух игр</small>}
  </div>;
}

export function LibraryPronunciation({ title, arabic, text, source, sound, toggle, back }: {
  title: string; arabic: string; text: string; source?: string; sound: boolean; toggle: () => void; back: () => void;
}) {
  return <div className="screen library-lesson-content">
    <button className="plain library-child-link" type="button" onClick={back}><Icon name="back" />К уроку</button>
    <p className="library-child-kicker">Имена Аллаха · Урок 1</p>
    <h1>Как звучит имя</h1>
    <div className="library-pronunciation-name">
      <span className="arabic" lang="ar" dir="rtl">{arabic}</span><h2>{title}</h2><strong>Милостивый</strong>
    </div>
    {sound && <>
      <Audio text={arabic} lang="ar" label="Послушать имя" rate={.9} />
      <Audio text={arabic} lang="ar" label="Послушать медленно" rate={.65} />
    </>}
    <div className="panel stack">
      <h2>Что значит Милостивый</h2><p>{text}</p>
      {sound && <Audio text={text} src={source} label="Послушать объяснение" />}
    </div>
    <button className="secondary" aria-pressed={sound} onClick={toggle}>{sound ? 'Звук включён' : 'Звук выключен'}</button>
  </div>;
}
