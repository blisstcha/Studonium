import type { CalendarEvent } from './calendar.types';
import type { PlannerData } from '../planner/planner.types';
import { getPlanColor } from '../planner/planner.colors';
import { formatDuration, formatRemaining } from '../../shared/duration';
import { calendarPlansForDate, dateKey, dayStudySummary, eventSchedule, sortCalendarEvents, weekDates } from './calendar.view';
import { formatFullDate } from './calendar.dates';

export default function CalendarWeek({ date, selectedKey, todayKey, events, data, onSelect }: {
  date: Date;
  selectedKey: string;
  todayKey: string;
  events: CalendarEvent[];
  data: PlannerData;
  onSelect: (date: Date) => void;
}) {
  return <div className="studonium-calendar-week-list" role="group" aria-label="Días de la semana">
    {weekDates(date).map((day) => {
      const key = dateKey(day);
      const dayEvents = events.filter((event) => event.date === key).sort(sortCalendarEvents);
      const planItems = calendarPlansForDate(data, key, events);
      const study = dayStudySummary(data, key);
      return <button key={key} type="button" className={`studonium-calendar-week-day ${selectedKey === key ? 'is-selected' : ''} ${todayKey === key ? 'is-today' : ''}`}
        data-date={key} aria-label={`${formatFullDate(day)}. ${dayEvents.length + planItems.length} elementos`} aria-pressed={selectedKey === key} aria-current={todayKey === key ? 'date' : undefined} onClick={() => onSelect(day)}>
        <span className="studonium-calendar-week-date"><strong>{new Intl.DateTimeFormat('es-ES', { weekday: 'long' }).format(day)}</strong><span>{new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(day)}{todayKey === key ? ' · Hoy' : ''}</span></span>
        {study.minutes > 0 && <span className="studonium-calendar-week-workload">{formatDuration(study.minutes)} de estudio · {formatRemaining(study.pendingMs)} pendientes</span>}
        <span className="studonium-calendar-week-items">
          {dayEvents.slice(0, 3).map((event) => <span key={event.id} className={`studonium-calendar-week-item ${event.completed ? 'is-completed' : ''}`} style={{ borderLeftColor: event.color }}><strong>{event.title}</strong><small>{eventSchedule(event)}{event.type === 'exam' ? ' · Examen' : ''}</small></span>)}
          {dayEvents.length > 3 && <span className="studonium-calendar-week-more">+{dayEvents.length - 3} eventos</span>}
          {planItems.slice(0, 3).map(({ plan, target, isExam }) => <span key={plan.id} className={`studonium-calendar-week-item ${target?.archived ? 'is-history' : ''}`} style={{ borderLeftColor: getPlanColor(plan) }}><strong>{plan.name}</strong><small>{isExam ? 'Examen' : target?.archived ? `Histórico · ${formatDuration(target.minutes)}` : `Sin hora · ${formatDuration(target!.minutes)}`}</small></span>)}
          {planItems.length > 3 && <span className="studonium-calendar-week-more">+{planItems.length - 3} objetivos</span>}
          {!dayEvents.length && !planItems.length && <span className="studonium-calendar-week-empty">Sin eventos ni objetivos.</span>}
        </span>
      </button>;
    })}
  </div>;
}
