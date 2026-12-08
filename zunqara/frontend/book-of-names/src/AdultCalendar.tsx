import { useCallback, useState } from 'react';
import type { Api } from './api';
import { AdultRow, AdultTitle } from './AdultLayout';
import type { AdultProfile, Catalog } from './adult-types';
import { Icon, Notice, useAction, useResource } from './ui';

const months = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const days = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
function dateInZone(zone: string) {
  const value = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' });
  return value.format(new Date());
}

const dayLabel = (day: string) => new Date(day + 'T12:00:00Z').toLocaleDateString('ru-RU', {
  timeZone: 'UTC', day: 'numeric', month: 'long',
});
const isoDay = (year: number, month: number, day: number) =>
  [year, String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-');

export function AdultCalendar({ api, profile, catalog, onError, startQuiz, openName, initialDate }: {
  api: Api; profile: AdultProfile; catalog: Catalog; onError: (error: unknown) => void;
  initialDate?: string; startQuiz: (name: string, reviewDate: string) => void; openName: (name: string) => void;
}) {
  const today = dateInZone(profile.timeZone);
  const [selected, setSelected] = useState(initialDate ?? today);
  const [list, setList] = useState(false);
  const [choose, setChoose] = useState(false);
  const [year, month] = selected.split('-').map(Number);
  const fetchMonth = useCallback((signal: AbortSignal) => api.adultCalendar(year, month, signal), [api, year, month]);
  const { result, error, refresh } = useResource(fetchMonth, onError);
  const action = useAction(onError);
  const events = result?.year === year && result.month === month ? result.items : [];
  const visibleEvents = list ? events : events.filter(item => item.date === selected);
  const completed = catalog.items.filter(item => item.status === 'completed');
  const firstDay = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7;
  const dayCount = new Date(Date.UTC(year, month, 0)).getUTCDate();
  function turn(offset: number) {
    const target = new Date(Date.UTC(year, month - 1 + offset, 1));
    const key = isoDay(target.getUTCFullYear(), target.getUTCMonth() + 1, 1);
    setSelected(key.slice(0, 7) === today.slice(0, 7) ? today : key);
    setChoose(false);
  }
  return <>
    <AdultTitle eyebrow="Личный маршрут">Мой календарь</AdultTitle>
    <div className="azure-toggle">
      <button type="button" aria-pressed={!list} onClick={() => setList(false)}>Календарь</button>
      <button type="button" aria-pressed={list} onClick={() => setList(true)}>Список</button>
    </div>
    <div className="azure-sheet azure-calendar">
      <div className="azure-line">
        <h2>{months[month - 1]} {year}</h2>
        <div className="azure-month-arrows">
          <button type="button" className="azure-circle" aria-label="Предыдущий месяц" disabled={year === 2000 && month === 1}
            onClick={() => turn(-1)}><Icon name="back" /></button>
          <button type="button" className="azure-circle" aria-label="Следующий месяц" disabled={year === 9998 && month === 12}
            onClick={() => turn(1)}><Icon name="next" /></button>
        </div>
      </div>
      {!list && <div className="azure-days">
        {days.map(day => <small key={day}>{day}</small>)}
        {Array.from({ length: firstDay }, (_, index) => <span key={'gap' + index} />)}
        {Array.from({ length: dayCount }, (_, index) => {
          const key = isoDay(year, month, index + 1);
          return <button type="button" key={key} aria-label={dayLabel(key)} aria-pressed={selected === key}
            aria-current={key === today ? 'date' : undefined} className={events.some(item => item.date === key) ? 'has-event' : ''}
            onClick={() => { setSelected(key); setChoose(false); }}>{index + 1}</button>;
        })}
      </div>}
    </div>
    <div className="azure-line azure-calendar-heading"><h2>{list ? 'Занятия месяца' : dayLabel(selected)}</h2>
      {!list && <small>Занятия дня</small>}</div>
    {error ? <Notice message={error} retry={refresh} /> : !result ?
      <p className="azure-subtitle" role="status">Загружаем занятия…</p> :
      visibleEvents.length === 0 ? <p className="azure-sheet">Занятий {list ? 'в этом месяце' : 'на этот день'} пока нет.</p> :
      <div className="azure-rows">{visibleEvents.map(event => <AdultRow key={[event.date, event.kind, event.nameCode].join('/')}
        icon={event.completedAt ? 'check' : 'book'}
        label={catalog.items.find(item => item.nameCode === event.nameCode)?.title ?? event.nameCode}
        detail={(list ? dayLabel(event.date) + ' · ' : '') +
          (event.kind === 'learned' ? 'Имя изучено' : event.completedAt ? 'Повторено' : 'Повторение')}
        onClick={() => event.kind === 'learned' ? openName(event.nameCode) : startQuiz(event.nameCode, event.date)} />)}</div>}
    <button className="secondary azure-full" disabled={!completed.length || selected < today || action.busy}
      onClick={() => { action.clear(); setChoose(!choose); }}>{choose ? 'Закрыть выбор' : 'Назначить себе повторение'}</button>
    {choose && <div className="azure-rows">{completed.map(item => <AdultRow key={item.nameCode} icon="calendar"
      label={item.title} detail={'Повторить ' + dayLabel(selected)}
      onClick={() => void action.run(async () => {
        await api.scheduleReview(selected, item.nameCode); setChoose(false); refresh();
      })} />)}</div>}
    {action.error && <Notice message={action.error} />}
  </>;
}

