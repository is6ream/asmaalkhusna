import { useLayoutEffect, useRef, useState } from 'react';
import { AdultTitle, sectionInfo } from './AdultLayout';
import { Icon } from './ui';
import type { AdultLesson, Passage, ReadingPosition, SavedPassage, SectionId } from './adult-types';

export function PassageBox({ passage, heading, children }: { passage: Passage; heading?: string; children?: React.ReactNode }) {
  const hasSource = /^https?:\/\//i.test(passage.sourceUrl);
  return <div className="azure-quote">
    {heading && <h2>{heading}</h2>}
    <blockquote>{passage.text}</blockquote>
    <p>{hasSource ? <a href={passage.sourceUrl} target="_blank" rel="noreferrer">{passage.sourceTitle}</a> : passage.sourceTitle}
      {passage.editorialStatus === 'editorial_review' && ' · атрибуция на сверке'}</p>
    {children}
  </div>;
}

export function AdultReader({ lesson, sectionId, initialIndex, highlight, quotes, busy, onPosition, onTopic, onSave, onRead, onPractice, library }: {
  lesson: AdultLesson; sectionId: SectionId; initialIndex: number; highlight?: string;
  quotes: SavedPassage[]; busy: boolean; library?: boolean; onPosition: (position: ReadingPosition) => void;
  onTopic?: (position: ReadingPosition) => void;
  onSave: (passage: Passage, paragraphIndex: number) => void; onRead: () => void; onPractice: () => void;
}) {
  const paragraphRefs = useRef<Array<HTMLElement | null>>([]);
  const section = lesson.sections.find(item => item.id === sectionId);
  const [visibleIndex, setVisibleIndex] = useState(initialIndex);
  const positionCallback = useRef(onPosition);
  positionCallback.current = onPosition;

  useLayoutEffect(() => {
    const target = paragraphRefs.current[initialIndex];
    if (initialIndex > 0 || highlight) target?.scrollIntoView({ block: highlight ? 'center' : 'start' });
    if (highlight) target?.focus({ preventScroll: true });
    setVisibleIndex(initialIndex);
    positionCallback.current({ sectionId, paragraphIndex: initialIndex });
    const onScroll = () => {
      const current = paragraphRefs.current.findIndex(node => node && node.getBoundingClientRect().bottom > 125);
      if (current >= 0) {
        if (library) setVisibleIndex(current);
        positionCallback.current({ sectionId, paragraphIndex: current });
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [sectionId, initialIndex, highlight, lesson.revisionId, library]);

  if (!section) return <p role="status">Раздел пока недоступен.</p>;
  const number = lesson.sections.indexOf(section) + 1;
  const paragraphs = section.text.split('\n\n');
  const root = sectionId === 'root' ? paragraphs[0].match(/[\u0621-\u064A]+(?: [\u0621-\u064A]+){1,2}/)?.[0] : null;
  const topics = sectionId === 'lesson' ? paragraphs.flatMap((text, index) =>
    /^\d+\.\s/.test(text) || (index === 0 && text.length < 65) ? [index] : []) : [];
  const topic = Math.max(1, topics.filter(index => index <= visibleIndex).length);
  function openTopic(index: number) {
    const paragraphIndex = topics[index];
    if (paragraphIndex === undefined) return;
    setVisibleIndex(paragraphIndex);
    positionCallback.current({ sectionId, paragraphIndex });
    onTopic?.({ sectionId, paragraphIndex });
    window.scrollTo(0, 0);
  }
  return <>
    {library ? <div className="azure-line library-reading-title">
      <h1>{sectionId === 'lesson' ? sectionInfo.lesson.hint : sectionId === 'root' ? 'Корень имени' : sectionInfo.practice.label}</h1>
      {topics.length > 1 && <small>Тема {topic} из {topics.length}</small>}
    </div> : <AdultTitle eyebrow={lesson.title + ' / ' + number + ' из ' + lesson.sectionCount}>{sectionInfo[sectionId].label}</AdultTitle>}
    {sectionId === 'lesson' && lesson.editorialStatus === 'editorial_review' &&
      (!library || !lesson.passages.some(passage => passage.sectionId === sectionId &&
        passage.paragraphIndex >= (topics[topic - 1] ?? 0) && passage.paragraphIndex < (topics[topic] ?? paragraphs.length))) &&
      <p className="azure-subtitle">Рабочая редакция · источники на сверке</p>}
    {root && (library ? <div className="library-reading-root">
      <small><Icon name="sprout" />Корень имени</small><span lang="ar" dir="rtl">{root}</span>
    </div> : <div className="azure-sheet azure-root" lang="ar" dir="rtl">{root}</div>)}
    <article className="azure-reading" data-section={sectionId}>
      {library && sectionId === 'lesson' && <small className="library-reading-kicker"><Icon name="book" />Из урока «{lesson.title}»</small>}
      {paragraphs.map((text, index) => {
        if (library && topics.length > 1 && (index < (topics[topic - 1] ?? 0) || index >= (topics[topic] ?? paragraphs.length))) return null;
        const passage = lesson.passages.find(item => item.sectionId === sectionId && item.paragraphIndex === index);
        const saved = passage && quotes.some(quote => quote.anchor === passage.anchor && quote.revisionId === lesson.revisionId);
        const practiceCard = library && sectionId === 'practice' && /^Сегодня:\s/u.test(text);
        const isHeading = /^\d+\.\s/.test(text) || (text.length < 65 && paragraphs[index + 1]?.length > 100 && sectionId === 'lesson' && index === 0);
        return <div key={index} ref={node => { paragraphRefs.current[index] = node; }}
          className={passage && passage.anchor === highlight ? 'azure-highlight' : undefined} tabIndex={passage ? -1 : undefined}>
          {practiceCard ? <div className="library-reading-practice">
            <img src="/art/adult-quotes.jpg" alt="" /><div><small>Действие дня</small>
              <p>{text.replace(/^Сегодня:\s*/u, '')}</p></div>
          </div> : library && root && index === 0 ? null : passage && text.trim() === passage.text.trim() ? null :
            isHeading ? <h2>{library ? text.replace(/^\d+\.\s*/u, '') : text}</h2> : <p>{text}</p>}
          {passage && <PassageBox passage={passage}>
            <button type="button" className="azure-inline" disabled={busy || saved}
              onClick={() => onSave(passage, index)}><Icon name={saved ? 'check' : 'bookmark'} />{saved ? 'В цитатнике' : 'В цитатник'}</button>
          </PassageBox>}
        </div>;
      })}
    </article>
    {library && topics.length > 1 && <div className="library-reading-navigation">
      {topic > 1 && <button className="azure-inline" disabled={busy} onClick={() => openTopic(topic - 2)}><Icon name="back" />Предыдущая тема</button>}
      {topic < topics.length && <button className="azure-inline" disabled={busy} onClick={() => openTopic(topic)}>Следующая тема <Icon name="next" /></button>}
    </div>}
    {!library && sectionId === 'practice' && <button className="secondary azure-full" disabled={busy || !!lesson.practiceCompletedAt}
      onClick={onPractice}><Icon name="check" />{lesson.practiceCompletedAt ? 'Действие отмечено' : 'Отметить действие в жизни'}</button>}
    {!library && <button className="primary azure-full azure-read-done" disabled={busy}
      onClick={onRead}>{section.read ? 'К карточке имени' : 'Прочитано'}<Icon name="check" /></button>}
  </>;
}
