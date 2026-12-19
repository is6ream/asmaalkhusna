import { useState, type ReactNode } from 'react';
import { Icon, Notice } from './ui';
import type { Course, Progress } from './api';
import { libraryArt } from './LibraryShell';
import type { AdultEntry } from './adult-types';

type Book = {
  code: string; title: string; image: string; detail: string; audience: 'child' | 'all';
  open?: () => void; progress?: Progress; searchable?: string;
};
export type CatalogFilter = 'all' | 'child' | 'adult';

export function libraryBooks(courses: Course[], openCourse: (course: Course) => void, openNature: () => void,
  lettersProgress?: Progress): Book[] {
  return [
    ...[...courses].sort((a, b) => Number(a.code !== 'letters') - Number(b.code !== 'letters')).map(course => ({
        code: course.code, title: course.title,
        image: course.code === 'letters' || course.code === 'names' ? libraryArt(course.code + '-cover.jpg') : '/art/platform/book.webp',
        searchable: [course.title, course.firstLessonTitle].filter(Boolean).join(' '),
        detail: course.code === 'names' ? 'Детям и взрослым' : 'Детям · ' + course.unitCount + ' уроков',
        audience: course.code === 'letters' ? 'child' as const : 'all' as const,
        open: () => openCourse(course), progress: course.code === 'letters' ? lettersProgress : undefined,
      })),
    { code: 'nature', title: 'Мир вокруг нас', image: libraryArt('nature-cover.jpg'), detail: 'Детям', audience: 'child', open: openNature },
    { code: 'stories', title: 'Истории и поступки', image: '/art/platform/library-service-audio.jpg', detail: 'В подготовке', audience: 'child' },
  ];
}

function LibraryBook({ book, shelf, open }: { book: Book; shelf?: boolean; open?: () => void }) {
  const view = <>
    <img alt="" src={book.image} />
    <span><strong>{book.title}</strong>
      {!shelf && <small>{book.progress ? 'Пройдено ' + book.progress.completedCount + ' из ' + book.progress.course.unitCount : book.detail}</small>}
      {!shelf && book.progress && <progress aria-label={'Прогресс · ' + book.title}
        value={book.progress.completedCount} max={book.progress.course.unitCount} />}
    </span>
  </>;
  const action = open ?? book.open;
  return action ? <button className="library-book" type="button" aria-label={book.title} onClick={action}>{view}</button> :
    <article className="library-book">{view}</article>;
}

function SectionTitle({ title, link, open }: { title: string; link: string; open: () => void }) {
  return <div className="library-section-title"><h2>{title}</h2><button className="plain" onClick={open}>{link}<Icon name="next" /></button></div>;
}

export function LibraryHome({ books, childName, openCatalog, openServices, openAdult }: {
  books: Book[]; childName?: string; openCatalog: () => void; openServices: () => void; openAdult: (section?: AdultEntry) => void;
}) {
  const main = books.find(book => book.code === 'letters');
  const mainProgress = main?.progress;
  return <>
    <h1>Библиотека</h1>
    {main && <article className="library-feature">
      <img alt="" src={libraryArt('letters-banner.jpg')} />
      <div>
        <small>{childName ? childName + ' · Текущий курс' : 'Курс для детей'}</small>
        <h2>{main.title}</h2>
        <p>{mainProgress ? 'Пройдено ' + mainProgress.completedCount + ' из ' + mainProgress.course.unitCount : '28 букв · 14 уроков'}</p>
        <button className="library-feature-action" type="button" onClick={main.open}>Выбрать урок <Icon name="next" /></button>
      </div>
    </article>}
    <section className="library-home-section">
      <SectionTitle title="Книжная полка" link="В каталог" open={openCatalog} />
      <div className="library-books library-shelf-books">{books.filter(book => book.code !== 'letters').map(book =>
        <LibraryBook key={book.code} book={book} shelf open={book.code === 'names' ? () => openAdult('home') : undefined} />)}</div>
    </section>
    <section className="library-home-section">
      <SectionTitle title="Сервисы" link="Все сервисы" open={openServices} />
      <div className="platform-grid library-shortcuts">
        {([['audio', 'Аудиотека'], ['quotes', 'Цитатник']] as const).map(([entry, title]) =>
          <button type="button" key={entry} onClick={() => openAdult(entry)}>
            <img src={libraryArt(entry + '-cover.jpg')} alt="" />
            {title}<span aria-hidden="true">→</span>
          </button>)}
      </div>
    </section>
  </>;
}

export function LibraryCatalogList({ books, loaded, error, retry, searchBox, match, clear }: {
  books: Book[]; loaded: boolean; error?: string; retry: () => void; searchBox: ReactNode;
  match: (value: string) => boolean; clear: () => void;
}) {
  const [filter, setFilter] = useState<CatalogFilter>('all');
  const visible = books.filter(book => (filter !== 'adult' || book.audience === 'all') &&
    match(book.searchable || book.title));
  return <>
    <h1>Каталог курсов</h1>
    {searchBox}
    <div className="library-catalog-filters" role="group" aria-label="Для кого курс">
      {([['all','Все'], ['child','Детям'], ['adult','Взрослым']] as const).map(([id, title]) =>
        <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{title}</button>)}
    </div>
    {error ? <Notice message={error} retry={retry} /> : !loaded ? <p role="status">Загружаем курсы…</p> :
      visible.length ? <section className="library-course-grid" aria-label="Курсы платформы">
        <div className="library-books">{visible.map(book => <LibraryBook book={book} key={book.code} />)}</div>
      </section> : <div className="panel stack catalog-empty">
        <span className="mini-icon"><Icon name="search" /></span>
        <div role="status"><h2>Курсы не найдены</h2><p>Попробуйте другое название или посмотрите весь каталог.</p></div>
        <button className="primary" type="button" onClick={() => { setFilter('all'); clear(); }}>
          <Icon name="book" />Показать все курсы
        </button>
      </div>}
  </>;
}
