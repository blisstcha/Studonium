import type { PlannerState } from '../planner/planner.types';
import PlanDayCards from '../planner/PlanDayCards';
import { getPlanColor } from '../planner/planner.colors';
import CalendarArtwork from './CalendarArtwork';
import { formatDuration } from '../../shared/duration';
import { useEffect, useState } from 'react';
import {
  WEEKDAYS,
  dateKey,
  formatFullDate,
  formatMonth,
  getMonthDays,
  moveMonth,
  startOfMonth,
} from './calendar.dates';
import { EVENT_LABELS } from './calendar.types';
import type { CalendarEvent } from './calendar.types';
import { isValidDate, readEvents, writeEvents } from './calendar.storage';
import EventEditor from './EventEditor';
import './calendar.css';
import './calendar.theme.css';
import {
  formatReminder,
  formatReminderDate,
} from './calendar.reminders';

function sortEvents(first: CalendarEvent, second: CalendarEvent): number {
  if (first.allDay !== second.allDay) {
    return first.allDay ? -1 : 1;
  }

  if (!first.allDay) {
    const byTime = first.startTime.localeCompare(second.startTime);
    if (byTime !== 0) return byTime;
  }

  return first.title.localeCompare(second.title, 'es');
}

function eventSchedule(event: CalendarEvent): string {
  return event.allDay
    ? 'Todo el día'
    : `${event.startTime}–${event.endTime}`;
}

export default function Calendar({ planner, onStudy, onOpenPlanner, target }: { planner: PlannerState; onStudy: (id: string) => void; onOpenPlanner: () => void; target?: { date: string; eventId?: string } | null }) {
  const [today, setToday] = useState(() => new Date());
  const [visibleMonth, setVisibleMonth] = useState(() =>
    startOfMonth(new Date()),
  );
  const [selectedDate, setSelectedDate] = useState(() => new Date());

  const [loaded] = useState(readEvents);
  const [events, setEvents] = useState<CalendarEvent[]>(loaded.events);
  const [storageBlocked] = useState(Boolean(loaded.error));
  const [message, setMessage] = useState(loaded.error);

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [quickDeleteId, setQuickDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!target || !isValidDate(target.date)) return;
    const date = new Date(`${target.date}T12:00:00`);
    setVisibleMonth(startOfMonth(date)); setSelectedDate(date);
    const event = loaded.events.find((item) => item.id === target.eventId);
    if (event) { setEditingEvent(event); setEditorOpen(true); }
  }, [target?.date, target?.eventId, loaded.events]);

  const days = getMonthDays(visibleMonth);
  const todayKey = dateKey(today);
  const selectedKey = dateKey(selectedDate);
  const monthKey = dateKey(visibleMonth).slice(0, 7);
  const monthEvents = events.filter((event) => event.date.startsWith(monthKey));
  const monthExams = monthEvents.filter((event) => event.type === 'exam').length + planner.data.plans.filter((plan) => plan.examDate.startsWith(monthKey)).length;
  const monthTasks = monthEvents.filter((event) => event.type === 'task' && !event.completed).length;
  const monthStudy = planner.data.plans.reduce((sum, plan) => sum + plan.days.filter((day) => day.date.startsWith(monthKey) && !day.archived).reduce((minutes, day) => minutes + day.minutes, 0), 0);

  const selectedEvents = events
    .filter((event) => event.date === selectedKey)
    .sort(sortEvents);

  useEffect(() => {
    const updateToday = () => setToday(new Date());
    const interval = window.setInterval(updateToday, 30_000);

    window.addEventListener('focus', updateToday);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', updateToday);
    };
  }, []);

  function navigateMonth(amount: number) {
    const nextMonth = moveMonth(visibleMonth, amount);
    setVisibleMonth(nextMonth);
    setSelectedDate(nextMonth);
  }

  function goToToday() {
    const now = new Date();
    setToday(now);
    setVisibleMonth(startOfMonth(now));
    setSelectedDate(now);
  }

  function selectDay(date: Date) {
    setSelectedDate(date);
    setVisibleMonth(startOfMonth(date));
  }

  function persistEvents(nextEvents: CalendarEvent[]): boolean {
    if (storageBlocked) {
      setMessage(
        'El guardado está bloqueado porque no se pudo recuperar la agenda anterior. No sobrescribiremos los datos. Revisa el almacenamiento y recarga la página.',
      );
      return false;
    }

    try {
      // Actualizamos la pantalla solo si el guardado ha funcionado.
      writeEvents(nextEvents);
      setEvents(nextEvents);
      return true;
    } catch {
      setMessage(
        'No se ha podido guardar el cambio. El almacenamiento puede estar bloqueado o lleno. Los datos anteriores se conservan.',
      );
      return false;
    }
  }

  function openNewEvent() {
    setEditingEvent(null);
    setEditorOpen(true);
  }

  function openExistingEvent(event: CalendarEvent) {
    setEditingEvent(event);
    setEditorOpen(true);
  }

  function saveEvent(event: CalendarEvent): boolean {
    const exists = events.some((item) => item.id === event.id);

    const nextEvents = exists
      ? events.map((item) => item.id === event.id ? event : item)
      : [...events, event];

    if (!persistEvents(nextEvents)) return false;

    const eventDate = new Date(`${event.date}T12:00:00`);
    setSelectedDate(eventDate);
    setVisibleMonth(startOfMonth(eventDate));
    setEditorOpen(false);
    setEditingEvent(null);
    setMessage(exists ? 'Cambios guardados en tu agenda.' : 'Nuevo plan guardado.');
    return true;
  }

  function deleteEvent(id: string): boolean {
    if (!persistEvents(events.filter((event) => event.id !== id))) {
      return false;
    }
  
    setEditorOpen(false);
    setEditingEvent(null);
    setQuickDeleteId(null);
    setMessage('Plan eliminado de tu agenda.');
    return true;
  }
  
  function cancelQuickDelete(id: string) {
    setQuickDeleteId(null);
    document.getElementById(`calendar-delete-${id}`)?.focus();
  }
  function toggleTask(event: CalendarEvent) {
    if (event.type !== 'task') return;

    const nextEvents = events.map((item) =>
      item.id === event.id
        ? { ...item, completed: !item.completed }
        : item,
    );

    if (persistEvents(nextEvents)) {
      setMessage(
        event.completed
          ? 'Tarea marcada como pendiente.'
          : '¡Un paso más! Tarea completada.',
      );
    }
  }

  return (
    <section
      className="studonium-calendar"
      aria-labelledby="calendar-title"
    >
      <header className="studonium-calendar-intro">
        <div>
          <p className="studonium-calendar-eyebrow">
            HAZ ESPACIO PARA LO QUE IMPORTA
          </p>
          <h1 id="calendar-title">
            Tu agenda <span aria-hidden="true">✷</span>
          </h1>
          <p>Un lugar para tus planes, tus metas y tus ratitos libres.</p>
        </div>
        <CalendarArtwork />

        <button
          type="button"
          className="studonium-calendar-primary"
          onClick={openNewEvent}
          disabled={storageBlocked}
        >
          <span aria-hidden="true">＋</span> Nuevo evento
        </button>
      </header>

      <button type="button" className="studonium-exam-plan-cta" onClick={onOpenPlanner}><span className="studonium-exam-plan-mark" aria-hidden="true">✦</span><span className="studonium-exam-plan-copy"><strong>Plan personalizado para examen</strong><small>Crea tu plan o consulta tus objetivos</small></span><svg className="studonium-exam-plan-arrow" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M7 7h10v10" /></svg></button>
      {planner.error && <p className="studonium-planner-error" role="alert">{planner.error}</p>}
      {message && (
        <p className="studonium-calendar-message" role="status">
          {message}
        </p>
      )}

      <dl className="studonium-calendar-month-summary" aria-label={`Resumen de ${formatMonth(visibleMonth)}`}>
        <div className="studonium-calendar-summary-exams"><dt><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="16" rx="3" /><path d="M8 3v4m8-4v4M4 10h16m-12 5h3" /></svg>Exámenes este mes</dt><dd>{monthExams}</dd></div>
        <div className="studonium-calendar-summary-tasks"><dt><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="5" /><path d="m8 12 3 3 5-6" /></svg>Tareas pendientes</dt><dd>{monthTasks}</dd></div>
        <div className="studonium-calendar-summary-study"><dt><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>Estudio planificado</dt><dd>{formatDuration(monthStudy)}</dd></div>
      </dl>

      <div className="studonium-calendar-layout">
        <section
          className="studonium-calendar-month"
          aria-labelledby="calendar-month-title"
        >
          <div className="studonium-calendar-toolbar">
            <div className="studonium-calendar-month-heading"><p>TU MES, A TU RITMO</p><h2
              id="calendar-month-title"
              aria-live="polite"
              aria-atomic="true"
            >
              {formatMonth(visibleMonth)}
            </h2></div>

            <div className="studonium-calendar-controls">
              <button type="button" onClick={goToToday}>
                Hoy
              </button>

              <button
                type="button"
                onClick={() => navigateMonth(-1)}
                aria-label="Mes anterior"
              >
                <span aria-hidden="true">←</span>
              </button>

              <button
                type="button"
                onClick={() => navigateMonth(1)}
                aria-label="Mes siguiente"
              >
                <span aria-hidden="true">→</span>
              </button>
            </div>
          </div>

          <div className="studonium-calendar-weekdays" aria-hidden="true">
            {WEEKDAYS.map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>

          <div
            className="studonium-calendar-days"
            role="group"
            aria-label={`Días de ${formatMonth(visibleMonth)}`}
          >
            {days.map((day) => {
              const key = dateKey(day);
              const planItems = planner.data.plans.filter((plan) => plan.examDate === key || plan.days.some((target) => target.date === key));
              const isToday = key === todayKey;
              const isSelected = key === selectedKey;
              const isOutside =
                day.getMonth() !== visibleMonth.getMonth() ||
                day.getFullYear() !== visibleMonth.getFullYear();

              const dayEvents = events
                .filter((event) => event.date === key)
                .sort(sortEvents);

              const classes = [
                'studonium-calendar-day',
                isToday ? 'is-today' : '',
                isSelected ? 'is-selected' : '',
                isOutside ? 'is-outside' : '',
                day.getDay() === 0 || day.getDay() === 6 ? 'is-weekend' : '',
                dayEvents.length + planItems.length > 0 ? 'has-items' : '',
              ].filter(Boolean).join(' ');

              return (
                <button
                  key={key}
                  type="button"
                  className={classes}
                  data-date={key}
                  aria-label={`${formatFullDate(day)}. ${dayEvents.length + planItems.length} elementos`}
                  aria-current={isToday ? 'date' : undefined}
                  aria-pressed={isSelected}
                  onClick={() => selectDay(day)}
                >
                  <span className="studonium-calendar-number">
                    {day.getDate()}
                  </span>

                  {isToday && (
                    <span
                      className="studonium-calendar-today-dot"
                      aria-hidden="true"
                    />
                  )}

                  <span
                    className="studonium-calendar-day-events"
                    aria-hidden="true"
                  >
                    {planItems.slice(0, 2).map((plan) => <span className="studonium-calendar-plan-chip" key={plan.id} style={{ borderLeftColor: getPlanColor(plan), backgroundColor: `${getPlanColor(plan)}26` }}>{plan.examDate === key ? 'Examen' : formatDuration(plan.days.find((target) => target.date === key)!.minutes)} · {plan.name}</span>)}
                    {planItems.length > 2 && <span className="studonium-calendar-more">+{planItems.length - 2} objetivos</span>}
                    {dayEvents.slice(0, 2).map((event) => (
                      <span
                        key={event.id}
                        className={`studonium-calendar-event-chip ${
                          event.completed ? 'is-completed' : ''
                        }`}
                        style={{ borderLeftColor: event.color, backgroundColor: `${event.color}1c` }}
                      >
                        <span
                          className="studonium-calendar-event-dot"
                          style={{ backgroundColor: event.color }}
                        />
                        <span>{event.title}</span>
                      </span>
                    ))}

                    {dayEvents.length > 2 && (
                      <span className="studonium-calendar-more">
                        +{dayEvents.length - 2} más
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="studonium-calendar-legend">
            <span>
              <i className="studonium-calendar-legend-today" />
              Hoy
            </span>
            <span>
              <i className="studonium-calendar-legend-selected" />
              Día seleccionado
            </span>
          </div>
        </section>

        <aside
          className="studonium-calendar-details"
          aria-labelledby="calendar-selected-title"
        >
          <div className="studonium-calendar-details-ribbon">
            <p className="studonium-calendar-eyebrow">UN VISTAZO A TU DÍA</p>
            <div className="studonium-calendar-date-tile" aria-hidden="true"><strong>{selectedDate.getDate()}</strong><span>{new Intl.DateTimeFormat('es-ES', { month: 'short' }).format(selectedDate).replace('.', '')}</span></div>
          </div>

          <div aria-live="polite" aria-atomic="true">
            <h2 id="calendar-selected-title">
              {formatFullDate(selectedDate)}
            </h2>
            <p className="studonium-calendar-day-count">
              {selectedEvents.length} eventos · {planner.data.plans.filter((plan) => plan.examDate === selectedKey || plan.days.some((day) => day.date === selectedKey)).length} elementos de examen
            </p>
          </div>

          <button
            type="button"
            className="studonium-calendar-add-day"
            onClick={openNewEvent}
            disabled={storageBlocked}
          >
            ＋ Añadir a este día
          </button>

          <PlanDayCards data={planner.data} date={selectedKey} onStudy={onStudy} />
          {selectedEvents.length === 0 && !planner.data.plans.some((plan) => plan.examDate === selectedKey || plan.days.some((day) => day.date === selectedKey)) ? (
            <div className="studonium-calendar-empty">
              <span
                className="studonium-calendar-empty-art"
                aria-hidden="true"
              >
                ✧
              </span>
              <h3>Un espacio para tus planes</h3>
              <p>
                Añade una tarea, un examen o algo que te haga ilusión.
                También hay espacio para descansar.
              </p>
            </div>
          ) : (
            <ul className="studonium-calendar-event-list">
              {selectedEvents.map((event) => (
                <li
                  key={event.id}
                  className={`studonium-calendar-event-detail ${
                    event.completed ? 'is-completed' : ''
                  }`}
                  style={{ borderLeftColor: event.color }}
                >
                  <div className="studonium-calendar-event-top">
  <span>
    <i
      className="studonium-calendar-event-dot"
      style={{ backgroundColor: event.color }}
    />
    {EVENT_LABELS[event.type]}
  </span>

  <div className="studonium-calendar-event-tools">
    <button
      type="button"
      className="studonium-calendar-edit-button"
      onClick={() => openExistingEvent(event)}
      aria-label={`Editar ${event.title}`}
      disabled={storageBlocked}
    >
      Editar
    </button>

    <button
      id={`calendar-delete-${event.id}`}
      type="button"
      className="studonium-calendar-quick-trash"
      aria-label={`Eliminar ${event.title}`}
      aria-expanded={quickDeleteId === event.id}
      aria-controls={
        quickDeleteId === event.id
          ? `calendar-confirm-${event.id}`
          : undefined
      }
      title="Eliminar plan"
      disabled={storageBlocked}
      onClick={() =>
        setQuickDeleteId((current) =>
          current === event.id ? null : event.id,
        )
      }
    >
      <svg
        width="17"
        height="17"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6M14 10v6" />
      </svg>
    </button>
  </div>
</div>

{quickDeleteId === event.id && (
  <div
    id={`calendar-confirm-${event.id}`}
    className="studonium-calendar-quick-confirm"
    role="group"
    aria-label={`Confirmar eliminación de ${event.title}`}
    onKeyDown={(keyEvent) => {
      if (keyEvent.key === 'Escape') {
        keyEvent.preventDefault();
        cancelQuickDelete(event.id);
      }
    }}
  >
    <p>¿Eliminar este plan? No se podrá recuperar.</p>

    <div className="studonium-calendar-quick-confirm-actions">
      <button
        type="button"
        className="studonium-calendar-quick-cancel"
        onClick={() => cancelQuickDelete(event.id)}
      >
        Cancelar
      </button>

      <button
        type="button"
        className="studonium-calendar-quick-remove"
        onClick={() => deleteEvent(event.id)}
      >
        Sí, eliminar
      </button>
    </div>
  </div>
)}

                  <h3>{event.title}</h3>
                  {event.description && (
                    <p className="studonium-calendar-event-description">
                      {event.description}
                    </p>
                  )}

                  <p className="studonium-calendar-event-time">
                    {eventSchedule(event)}
                  </p>
                  {event.reminderSeconds != null && (
  <p className="studonium-calendar-event-reminder">
    Aviso: {formatReminder(event.reminderSeconds)}
    <span>{formatReminderDate(event)}</span>
  </p>
)}



                  {event.type === 'task' && (
                    <label className="studonium-calendar-check">
                      <input
                        type="checkbox"
                        checked={event.completed}
                        onChange={() => toggleTask(event)}
                        disabled={storageBlocked}
                      />
                      {event.completed ? 'Completada' : 'Marcar como completada'}
                    </label>
                  )}
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>

      <p className="studonium-calendar-caption">
        Guardado en este navegador · Sin sincronización entre dispositivos.
        Borrar los datos del sitio también borra tu agenda.
      </p>

      {editorOpen && (
        <EventEditor
          event={editingEvent}
          selectedDate={selectedKey}
          onSave={saveEvent}
          onDelete={deleteEvent}
          onClose={() => {
            setEditorOpen(false);
            setEditingEvent(null);
          }}
        />
      )}
    </section>
  );
}
