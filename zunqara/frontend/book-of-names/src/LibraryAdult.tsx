import { libraryArt } from './LibraryShell';
import { useCallback, useState } from 'react';
import type { Api } from './api';
import { AdultPlate, AdultRow } from './AdultLayout';
import type { AdultLesson, AdultProfile, Catalog, QuizHistory, SavedPassage } from './adult-types';
import { Icon, Notice, useAction, useResource } from './ui';
import { AutoDownloadSetting } from './offline/automatic';
import './library-adult.css';

export function LibraryAdultContext({ label, detail, onBack }: { label?: string; detail?: string; onBack: () => void }) {
  if (!label && !detail) return null;
  return <div className="library-adult-context">
    {label && <button type="button" className="azure-inline" onClick={onBack}><Icon name="back" />{label}</button>}
    {detail && <small>{detail}</small>}
  </div>;
}

export function LibraryAdultResult({ lesson, catalog, plan }: { lesson: AdultLesson; catalog: Catalog; plan: () => void }) {
  return <>
    <h1>Имя изучено</h1>
    <div className="library-adult-result">
      <AdultPlate lesson={lesson} variant="compact" library />
      <p><Icon name="check" />Результат сохранён в вашем профиле.</p>
    </div>
    <div className="azure-line library-adult-result-progress"><h2>Прогресс курса</h2>
      <small>{catalog.completedCount} из {catalog.totalCount}</small></div>
    <progress className="azure-progress-bar" value={catalog.completedCount} max={catalog.totalCount} aria-label="Прогресс курса" />
    <p className="azure-subtitle">{lesson.completion?.method === 'audio' ? 'Зачёт за полный аудиоурок' : 'Зачёт за чтение трёх разделов'}</p>
    <section className="library-adult-review">
      <h2>Повторение</h2>
      <button type="button" className="azure-row" onClick={plan}>
        <img src="/art/adult-calendar.jpg" alt="" />
        <span className="azure-row-label"><strong>Запланировать повторение</strong><small>Выбрать день в календаре</small></span>
        <Icon name="next" />
      </button>
    </section>
  </>;
}

export function LibraryQuoteBanner({ count }: { count: number }) {
  const endings: Record<string, string> = { one: 'отрывок', few: 'отрывка', many: 'отрывков' };
  const quantity = endings[new Intl.PluralRules('ru').select(count)] ?? 'отрывков';
  return <div className="library-quote-banner">
    <img src={libraryArt('quotes-cover.jpg')} alt="" />
    <div><h2>Имена Аллаха</h2><p>{count === 1 ? 'Сохранён 1 отрывок' : count + ' ' + quantity + ' в цитатнике'}</p></div>
  </div>;
}

export function LibraryQuoteSource({ quote }: { quote: SavedPassage }) {
  const source = /^https?:\/\//i.test(quote.sourceUrl)
    ? <a href={quote.sourceUrl} target="_blank" rel="noreferrer">{quote.sourceTitle}</a> : quote.sourceTitle;
  return <div className="library-source-banner">
    <img src={libraryArt('names-banner.jpg')} alt="" />
    <div><small>По методичке курса</small>
      <h2>{source}</h2><p>{quote.sourceEdition}</p>
    </div>
  </div>;
}

export function LibraryStudyProgress({ catalog, lesson, history, profile, review }: {
  catalog: Catalog; lesson?: AdultLesson; history: QuizHistory[]; profile: AdultProfile; review: () => void;
}) {
  const title = (code: string) => catalog.items.find(item => item.nameCode === code)?.title ?? code;
  const events = [
    ...(lesson?.completion ? [{
      id: lesson.nameCode, title: lesson.title, label: 'Имя изучено', stamp: lesson.completion.completedAt, icon: 'check' as const,
    }] : []),
    ...history.map(item => ({
      id: item.id, title: title(item.nameCode), label: item.correct ? 'Самопроверка · верный ответ' : 'Самопроверка · была ошибка',
      stamp: item.answeredAt, icon: item.correct ? 'check' as const : 'book' as const,
    })),
  ].sort((a, b) => b.stamp.localeCompare(a.stamp));
  const day = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', timeZone: profile.timeZone });
  return <>
    <h1>Мой прогресс</h1>
    <div className="library-study-stats">
      <div><strong>{catalog.completedCount} <small>из {catalog.totalCount}</small></strong><p>Изучено имён</p></div>
      {catalog.completedRepeatCount !== undefined && <div>
        <strong>{catalog.completedRepeatCount}</strong><p>Повторений пройдено</p></div>}
    </div>
    <h2>История занятий</h2>
    {events.length ? <ul className="azure-sheet library-study-events">
      {events.map(item => <li key={item.id}>
        <span className="azure-symbol"><Icon name={item.icon} /></span>
        <div><strong>{item.title}</strong><small>{item.label}</small></div>
        <small>{day.format(new Date(item.stamp))}</small>
      </li>)}
    </ul> : <p className="azure-sheet">Здесь появятся пройденные имена и самопроверки.</p>}
    {catalog.completedCount > 0 && <AdultRow icon="calendar" label="Запланировать повторение"
      detail="Выбрать день в календаре" onClick={review} />}
  </>;
}

const textScales = [
  { value: 'standard', label: 'Обычный' },
  { value: 'large', label: 'Крупный' },
  { value: 'extra-large', label: 'Очень крупный' },
] as const;

export function LibraryAdultSettings({ api, onError, profile, busy, change }: {
  api: Api; onError: (error: unknown) => void; profile: AdultProfile; busy: boolean;
  change: (changes: Partial<AdultProfile>) => void;
}) {
  return <div className="library-study-settings">
    <h1>Настройки</h1>
    <section>
      <h2>Занятия</h2>
      <div className="library-preference-panel">
        <label className="library-preference-row">
          <i><Icon name="sound" /></i>
          <span><strong>Кнопки озвучки</strong><small>На карточках имён</small></span>
          <input type="checkbox" role="switch" aria-label="Кнопки озвучки" checked={profile.soundEnabled}
            disabled={busy} onChange={event => change({ soundEnabled: event.currentTarget.checked })} />
        </label>
        <AutoDownloadSetting library />
      </div>
    </section>
    <section>
      <h2>Размер текста</h2>
      <div className="library-preference-panel library-preference-reading">
        <div role="group" aria-label="Размер текста">
          {textScales.map(option => <button key={option.value} type="button" aria-pressed={profile.textScale === option.value}
            disabled={busy} onClick={() => change({ textScale: option.value })}>{option.label}</button>)}
        </div>
        <p data-scale={profile.textScale}>Ар-Рахман — Милостивый.</p>
      </div>
    </section>
    <FamilyIllustrations api={api} onError={onError} />
  </div>;
}

function FamilyIllustrations({ api, onError }: { api: Api; onError: (error: unknown) => void }) {
  const load = useCallback(async (signal: AbortSignal) => {
    const families = await api.families(signal);
    return (await Promise.all(families.map(family => api.children(family.id, signal)))).flat();
  }, [api]);
  const { result: children, error, refresh } = useResource(load, onError);
  const action = useAction(onError);
  const [selected, setSelected] = useState('');
  const [saved, setSaved] = useState<Record<string, boolean>>({});
  const child = children?.find(item => item.id === selected) ?? children?.[0];
  if (error) return <Notice message={error} retry={refresh} />;
  if (!children || !child) return null;
  const allowed = saved[child.id] ?? child.namesPeopleAllowed ?? true;
  return <section className="library-family-illustrations">
    <h2>{children.length === 1 ? 'Детский курс · ' + child.displayName : 'Детский курс'}</h2>
    {children.length > 1 && <label className="field">Ребёнок
      <select aria-label="Ребёнок" value={child.id} disabled={action.busy} onChange={event => {
        action.clear();
        setSelected(event.currentTarget.value);
      }}>
        {children.map(item => <option key={item.id} value={item.id}>{item.displayName}</option>)}
      </select>
    </label>}
    <div className="library-preference-panel">
      <label className="library-preference-row">
        <i><Icon name="image" /></i>
        <span><strong>Показывать людей и животных</strong><small>В иллюстрациях и играх курса «Имена Аллаха»</small></span>
        <input type="checkbox" role="switch" aria-label="Показывать людей и животных" checked={allowed}
          disabled={action.busy} onChange={event => {
            const next = event.currentTarget.checked;
            void action.run(async () => {
              const setting = await api.setChildNamesIllustrations(child.id, next);
              setSaved(items => ({ ...items, [child.id]: setting.namesPeopleAllowed }));
            });
          }} />
      </label>
    </div>
    <p className="azure-subtitle">Если показ разрешён, ребёнок может скрыть изображения в своих настройках.</p>
    {action.error && <Notice message={action.error} />}
  </section>;
}
