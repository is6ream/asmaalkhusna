import { useEffect, useRef, useState, type ComponentProps, type CSSProperties, type ReactNode } from 'react';
import { Icon } from './ui';
import type { AdultLesson, SectionId } from './adult-types';

type IconName = ComponentProps<typeof Icon>['name'];
export const tabs = [
  ['home', 'Занятия', 'home'], ['map', 'Имена', 'map'],
  ['calendar', 'Календарь', 'calendar'], ['quotes', 'Цитатник', 'bookmark'],
] as const;
export type AdultTab = typeof tabs[number][0];
export const sectionInfo = {
  lesson: { label: 'Урок', hint: 'Смысл имени', icon: 'book' },
  root: { label: 'Корень', hint: 'Разбор слова', icon: 'sprout' },
  practice: { label: 'Практика', hint: 'Действие дня', icon: 'sun' },
  audio: { label: 'Аудиоурок', hint: 'Полная запись', icon: 'headphones' },
} as const;

export function AdultHeader({ back, profile }: { back?: () => void; profile?: () => void }) {
  return <header className="azure-header">
    {back ? <button className="azure-mark" aria-label="Назад" onClick={back}><Icon name="back" /></button> :
      <span className="azure-mark"><Icon name="book" /></span>}
    <strong>Книга имён</strong>
    {profile && <button className="azure-circle" aria-label="Личный профиль" onClick={profile}><Icon name="person" /></button>}
  </header>;
}

export function AdultNav({ active, navigate }: { active: AdultTab; navigate: (tab: AdultTab) => void }) {
  return <nav className="azure-nav" aria-label="Разделы приложения">
    {tabs.map(([tab, title, icon]) => <button key={tab} type="button" aria-current={active === tab ? 'page' : undefined}
      onClick={() => navigate(tab)}><Icon name={icon} />{title}</button>)}
  </nav>;
}

export function AdultTitle({ eyebrow, children }: { eyebrow: string; children: ReactNode }) {
  return <><p className="azure-eyebrow">{eyebrow}</p><h1>{children}</h1></>;
}

export function AdultRow({ icon, label, detail, end, onClick, className = '' }: {
  icon: IconName; label: string; detail?: string; end?: ReactNode; onClick: () => void; className?: string;
}) {
  return <button className={'azure-row ' + className} type="button" onClick={onClick}>
    <span className="azure-symbol"><Icon name={icon} /></span>
    <span className="azure-row-label"><strong>{label}</strong>{detail && <small>{detail}</small>}</span>
    {end ?? <Icon name="next" />}
  </button>;
}

export function Ring({ count, total }: { count: number; total: number }) {
  return <span className="azure-ring" style={{ '--percent': total ? (100 * count / total) + '%' : '0%' } as CSSProperties}>
    <span>{count}<small>/{total}</small></span>
  </span>;
}

export function AdultPlate({ lesson, favorite, sound = false, variant = 'card', action }: {
  lesson: Pick<AdultLesson, 'arabic' | 'title' | 'translation' | 'ordinal' | 'isFavorite'>;
  favorite?: () => void; sound?: boolean; variant?: 'card' | 'cover' | 'compact'; action?: ReactNode;
}) {
  return <div className={'azure-plate azure-plate-' + variant}>
    <img src="/art/adult-folio.jpg" alt="" />
    <div className="azure-plate-copy">
      {variant === 'cover' && <p className="azure-eyebrow">Имя {String(lesson.ordinal).padStart(2, '0')} / 99</p>}
      <span className="azure-ar" lang="ar" dir="rtl">{lesson.arabic}</span>
      {variant !== 'compact' && <strong>{lesson.title}</strong>}
      {variant !== 'cover' && <span className="azure-translation">{lesson.translation}</span>}
      {action}
    </div>
    {favorite && <button type="button" className="azure-circle azure-star" aria-label="Избранное имя"
      aria-pressed={lesson.isFavorite} onClick={favorite}><Icon name="star" /></button>}
    {sound && <Speak text={lesson.arabic} arabic label="Послушать произношение имени" iconOnly />}
  </div>;
}

export function Speak({ text, label, iconOnly, arabic }: {
  text: string; label: string; iconOnly?: boolean; arabic?: boolean;
}) {
  const active = useRef<SpeechSynthesisUtterance | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => () => {
    if (active.current) window.speechSynthesis?.cancel();
  }, []);
  function speak() {
    const synth = window.speechSynthesis;
    const prefix = arabic ? 'ar' : 'ru';
    const voice = synth?.getVoices().find(item => item.lang.toLowerCase().startsWith(prefix));
    if (!voice || !synth) { setUnavailable(true); return; }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = voice.lang;
    utterance.voice = voice;
    utterance.onend = () => { if (active.current === utterance) active.current = null; };
    utterance.onerror = event => {
      if (event.error !== 'interrupted' && event.error !== 'canceled') setUnavailable(true);
      if (active.current === utterance) active.current = null;
    };
    setUnavailable(false);
    synth.cancel();
    active.current = utterance;
    synth.speak(utterance);
  }
  return <><button type="button" className={iconOnly ? 'azure-circle azure-speak' : 'azure-inline'}
    aria-label={label} onClick={speak}><Icon name="sound" />{!iconOnly && label}</button>
    {unavailable && <small className={iconOnly ? 'azure-sound-note' : 'azure-subtitle'} role="status">Озвучка недоступна на этом устройстве.</small>}</>;
}

export function SectionRows({ lesson, open }: { lesson: AdultLesson; open: (id: SectionId | 'audio') => void }) {
  return <div className="azure-rows azure-part-list">
    {(['lesson', 'root', 'practice', 'audio'] as const).map(id => {
      const row = sectionInfo[id];
      const read = id === 'audio' ? lesson.audioProgress?.complete : lesson.sections.some(section => section.id === id && section.read);
      return <AdultRow key={id} className={'azure-part azure-part-' + id} icon={row.icon} label={row.label} detail={row.hint}
        end={<span className="azure-part-state" aria-label={read ? 'Готово' : undefined}><Icon name={read ? 'check' : 'next'} /></span>}
        onClick={() => open(id)} />;
    })}
  </div>;
}
