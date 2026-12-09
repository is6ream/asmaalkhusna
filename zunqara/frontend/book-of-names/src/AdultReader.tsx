import { useLayoutEffect, useRef } from 'react';
import { AdultTitle, sectionInfo } from './AdultLayout';
import { Icon } from './ui';
import type { AdultLesson, Passage, ReadingPosition, SavedPassage, SectionId } from './adult-types';

export function PassageBox({ passage, children }: { passage: Passage; children: React.ReactNode }) {
  const hasSource = /^https?:\/\//i.test(passage.sourceUrl);
  return <div className="azure-quote">
    <blockquote>{passage.text}</blockquote>
    <p>{hasSource ? <a href={passage.sourceUrl} target="_blank" rel="noreferrer">{passage.sourceTitle}</a> : passage.sourceTitle}
      {passage.editorialStatus === 'editorial_review' && ' · атрибуция на сверке'}</p>
    {children}
  </div>;
}

export function AdultReader({ lesson, sectionId, initialIndex, highlight, quotes, busy, onPosition, onSave, onRead, onPractice }: {
  lesson: AdultLesson; sectionId: SectionId; initialIndex: number; highlight?: string;
  quotes: SavedPassage[]; busy: boolean; onPosition: (position: ReadingPosition) => void;
  onSave: (passage: Passage, paragraphIndex: number) => void; onRead: () => void; onPractice: () => void;
}) {
  const paragraphRefs = useRef<Array<HTMLElement | null>>([]);
  const section = lesson.sections.find(item => item.id === sectionId);
  const positionCallback = useRef(onPosition);
  positionCallback.current = onPosition;

  useLayoutEffect(() => {
    const target = paragraphRefs.current[initialIndex];
    if (initialIndex > 0) target?.scrollIntoView({ block: highlight ? 'center' : 'start' });
    if (highlight) target?.focus({ preventScroll: true });
    positionCallback.current({ sectionId, paragraphIndex: initialIndex });
    const onScroll = () => {
      const current = paragraphRefs.current.findIndex(node => node && node.getBoundingClientRect().bottom > 125);
      if (current >= 0) positionCallback.current({ sectionId, paragraphIndex: current });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [sectionId, initialIndex, highlight, lesson.revisionId]);

  if (!section) return <p role="status">Раздел пока недоступен.</p>;
  const number = lesson.sections.indexOf(section) + 1;
  const paragraphs = section.text.split('\n\n');
  const root = sectionId === 'root' ? paragraphs[0].match(/[\u0621-\u064A]+(?: [\u0621-\u064A]+){1,2}/)?.[0] : null;
  return <>
    <AdultTitle eyebrow={lesson.title + ' / ' + number + ' из ' + lesson.sectionCount}>{sectionInfo[sectionId].label}</AdultTitle>
    {sectionId === 'lesson' && lesson.editorialStatus === 'editorial_review' && <p className="azure-subtitle">Рабочая редакция · источники на сверке</p>}
    {root && <div className="azure-sheet azure-root" lang="ar" dir="rtl">{root}</div>}
    <article className="azure-reading">
      {paragraphs.map((text, index) => {
        const passage = lesson.passages.find(item => item.sectionId === sectionId && item.paragraphIndex === index);
        const saved = passage && quotes.some(quote => quote.anchor === passage.anchor && quote.revisionId === lesson.revisionId);
        return <div key={index} ref={node => { paragraphRefs.current[index] = node; }}
          className={passage && passage.anchor === highlight ? 'azure-highlight' : undefined} tabIndex={passage ? -1 : undefined}>
          {passage && text.trim() === passage.text.trim() ? null :
            /^\d+\.\s/.test(text) || (text.length < 65 && paragraphs[index + 1]?.length > 100 && sectionId === 'lesson' && index === 0)
              ? <h2>{text}</h2> : <p>{text}</p>}
          {passage && <PassageBox passage={passage}>
            <button type="button" className="azure-inline" disabled={busy || saved}
              onClick={() => onSave(passage, index)}><Icon name={saved ? 'check' : 'bookmark'} />{saved ? 'В цитатнике' : 'В цитатник'}</button>
          </PassageBox>}
        </div>;
      })}
    </article>
    {sectionId === 'practice' && <button className="secondary azure-full" disabled={busy || !!lesson.practiceCompletedAt}
      onClick={onPractice}><Icon name="check" />{lesson.practiceCompletedAt ? 'Действие отмечено' : 'Отметить действие в жизни'}</button>}
    <button className="primary azure-full azure-read-done" disabled={busy}
      onClick={onRead}>{section.read ? 'К карточке имени' : 'Прочитано'}<Icon name="check" /></button>
  </>;
}
