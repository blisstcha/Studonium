import { useEffect, useId, useRef } from 'react';
import type { CalendarEvent } from './calendar.types';
import { EVENT_LABELS } from './calendar.types';
import type { PlannerData } from '../planner/planner.types';
import { dayPending } from '../planner/planner.engine';
import { getPlanColor } from '../planner/planner.colors';
import { formatDuration, formatRemaining } from '../../shared/duration';
import { formatFullDate } from './calendar.dates';
import { calendarPlansForDate, dayStudySummary, eventSchedule, sortCalendarEvents } from './calendar.view';
import { formatDedicatedTime, targetStudyMs } from '../study/study.targets';
import './calendar.day-preview.css';

export default function CalendarDayPreview({ date, events, data, error, onClose, onShowDetails, onStudyEvent }: {
  date: string;
  events: CalendarEvent[];
  data: PlannerData;
  error?: string;
  onClose: () => void;
  onShowDetails: () => void;
  onStudyEvent?: (eventId: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const dayEvents = events.filter((event) => event.date === date).sort(sortCalendarEvents);
  const plans = calendarPlansForDate(data, date, events);
  const exams = plans.filter((item) => item.isExam);
  const study = plans.filter((item) => item.target);
  const summary = dayStudySummary(data, date);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);

  return <dialog ref={ref} className="studonium-calendar-day-preview" aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header>
      <div><p>TU DÍA, DE UN VISTAZO</p><h2 id={titleId}>{formatFullDate(new Date(`${date}T12:00:00`))}</h2></div>
      <button type="button" className="studonium-calendar-preview-close" aria-label="Cerrar previsualización del día" onClick={onClose}>×</button>
    </header>
    {error && <p className="studonium-calendar-preview-error" role="alert">{error}</p>}
    {summary.minutes > 0 && <p className="studonium-calendar-preview-summary"><strong>{formatDuration(summary.minutes)} de estudio planificado</strong><span>{summary.pendingMs > 0 ? `${formatRemaining(summary.pendingMs)} pendientes` : 'Objetivos de estudio cubiertos'}</span></p>}
    {(dayEvents.length > 0 || exams.length > 0) && <section aria-label="Eventos y exámenes del día">
      <h3>Eventos y exámenes</h3>
      <ul className="studonium-calendar-preview-list">
        {dayEvents.map((event) => <li key={event.id} className={`studonium-calendar-preview-item ${event.completed ? 'is-completed' : ''}`} style={{ borderLeftColor: event.color }}>
          <div className="studonium-calendar-preview-meta"><span>{EVENT_LABELS[event.type]}</span><strong>{eventSchedule(event)}</strong></div>
          <h4>{event.title}</h4>
          {event.subject && <p className="studonium-calendar-preview-subject">{event.subject}</p>}
          {event.description && <p className="studonium-calendar-preview-description">{event.description}</p>}
          {event.completed && <span className="studonium-calendar-preview-status">Completada</span>}
          {event.type !== 'event' && <><p className="studonium-calendar-target-time">Dedicado en Focus: <strong>{formatDedicatedTime(targetStudyMs(data, events, {eventId:event.id,type:event.type}))}</strong></p>{onStudyEvent && <button type="button" className="studonium-calendar-focus-button" aria-label={`Usar en Focus: ${event.title}`} onClick={() => onStudyEvent(event.id)}>Usar en Focus</button>}</>}
        </li>)}
        {exams.map(({ plan }) => <li key={`exam-${plan.id}`} className="studonium-calendar-preview-item" style={{ borderLeftColor: getPlanColor(plan) }}><div className="studonium-calendar-preview-meta"><span>Examen</span><strong>Sin hora</strong></div><h4>{plan.name}</h4>{plan.subject && <p>{plan.subject}</p>}</li>)}
      </ul>
    </section>}
    {study.length > 0 && <section aria-label="Objetivos de estudio del día">
      <h3>Objetivos sin hora</h3>
      <ul className="studonium-calendar-preview-list">{study.map(({ plan, target }) => <li key={plan.id} className={`studonium-calendar-preview-item ${target?.archived ? 'is-history' : ''}`} style={{ borderLeftColor: getPlanColor(plan) }}>
        <div className="studonium-calendar-preview-meta"><span>{target?.archived ? 'Histórico · Reorganizado' : 'Estudio sin hora'}</span><strong>{formatDuration(target!.minutes)}</strong></div>
        <h4>{plan.name}</h4>{plan.subject && <p>{plan.subject}</p>}
        <p>{target?.archived ? 'El estudio anterior se conserva; el tiempo pendiente se ha repartido de nuevo.' : dayPending(data, plan, date) > 0 ? `${formatRemaining(dayPending(data, plan, date))} pendientes` : 'Objetivo cubierto'}</p>
      </li>)}</ul>
    </section>}
    {!error && !dayEvents.length && !plans.length && <p className="studonium-calendar-preview-empty">No tienes eventos ni objetivos para este día.</p>}
    <footer><button type="button" className="studonium-calendar-secondary" onClick={onClose}>Cerrar</button><button type="button" className="studonium-calendar-primary" onClick={onShowDetails}>Ver detalles del día</button></footer>
  </dialog>;
}
