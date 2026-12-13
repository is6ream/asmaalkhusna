import { AdultPlate, AdultRow } from './AdultLayout';
import type { AdultLesson, AdultProfile, Catalog, QuizHistory, SavedPassage } from './adult-types';
import { Icon } from './ui';
import './library-adult.css';

export function LibraryAdultHeader({ profile, open }: { profile?: AdultProfile; open?: () => void }) {
  const name = profile?.displayName;
  const initial = name && name !== 'Взрослый' ? Array.from(name)[0].toLocaleUpperCase('ru') : undefined;
  return <header className="top library-adult-header">
    <strong><span className="brand-icon"><Icon name="book" /></span>Zungara</strong>
    {open && <button className="icon-button library-adult-avatar" aria-label="Личный профиль" onClick={open}>
      {initial ?? <Icon name="person" />}
    </button>}
  </header>;
}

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
    <img src="/art/adult-quotes.jpg" alt="" />
    <div><h2>Имена Аллаха</h2><p>{count === 1 ? 'Сохранён 1 отрывок' : count + ' ' + quantity + ' в цитатнике'}</p></div>
  </div>;
}

export function LibraryQuoteSource({ quote }: { quote: SavedPassage }) {
  const source = /^https?:\/\//i.test(quote.sourceUrl)
    ? <a href={quote.sourceUrl} target="_blank" rel="noreferrer">{quote.sourceTitle}</a> : quote.sourceTitle;
  return <div className="library-source-banner">
    <img src="/art/adult-folio.jpg" alt="" />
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
