import { useEffect, useRef, useState } from 'react';
import type { PlannerState } from '../planner/planner.types';
import type { PlanChangePreview } from '../planner/planner.storage';
import { deleteAgendaEvent, saveAgendaEvent } from '../planner/planner.storage';
import PlanDayCards from '../planner/PlanDayCards';
import { getPlanColor } from '../planner/planner.colors';
import CalendarArtwork from './CalendarArtwork';
import CalendarWeek from './CalendarWeek';
import CalendarDayPreview from './CalendarDayPreview';
import { formatDuration, formatRemaining } from '../../shared/duration';
import { WEEKDAYS, dateKey, formatFullDate, formatMonth, getMonthDays, moveMonth, startOfMonth } from './calendar.dates';
import { EVENT_LABELS } from './calendar.types';
import type { CalendarEvent } from './calendar.types';
import { isValidDate, useCalendarEvents } from './calendar.storage';
import { calendarPlansForDate, dayStudySummary, eventSchedule, hasCalendarExam, linkedPlanForEvent, sortCalendarEvents, weekLabel } from './calendar.view';
import EventEditor from './EventEditor';
import { formatReminder, formatReminderDate } from './calendar.reminders';
import { formatDedicatedTime, targetStudyMs } from '../study/study.targets';
import './calendar.css';
import './calendar.theme.css';
import './calendar.week.css';
import './calendar.study.css';

export default function Calendar({ planner, onStudy, onStudyEvent, onOpenPlanner, target }: {
  planner: PlannerState;
  onStudy: (id: string) => void;
  onStudyEvent: (eventId: string) => void;
  onOpenPlanner: (eventId?: string) => void;
  target?: { date: string; eventId?: string } | null;
}) {
  const [today, setToday] = useState(() => new Date());
  const [visibleMonth, setVisibleMonth] = useState(() => startOfMonth(new Date()));
  const [selectedDate, setSelectedDate] = useState(() => new Date());
  const [view, setView] = useState<'month' | 'week'>('month');
  const loaded = useCalendarEvents();
  const events = loaded.events;
  const storageBlocked = Boolean(loaded.error);
  const [message, setMessage] = useState('');
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [quickDelete, setQuickDelete] = useState<CalendarEvent | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [undoEvent, setUndoEvent] = useState<CalendarEvent | null>(null);
  const [dayPreviewOpen, setDayPreviewOpen] = useState(false);
  const handledTarget = useRef('');

  useEffect(() => {
    if (!target || !isValidDate(target.date)) return;
    const key = `${target.date}:${target.eventId ?? ''}`;
    if (handledTarget.current === key) return;
    const date = new Date(`${target.date}T12:00:00`);
    setDayPreviewOpen(false);
    setVisibleMonth(startOfMonth(date)); setSelectedDate(date);
    const event = events.find((item) => item.id === target.eventId);
    if (event) { setEditingEvent(event); setEditorOpen(true); }
    if (!target.eventId || event) handledTarget.current = key;
  }, [target?.date, target?.eventId, events]);

  useEffect(() => {
    const refresh = () => setToday(new Date());
    const interval = window.setInterval(refresh, 30_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.clearInterval(interval); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, []);

  const todayKey = dateKey(today);
  const selectedKey = dateKey(selectedDate);
  const monthKey = dateKey(visibleMonth).slice(0, 7);
  const monthEvents = events.filter((event) => event.date.startsWith(monthKey));
  const monthExams = monthEvents.filter((event) => event.type === 'exam').length + planner.data.plans.filter((plan) => !plan.archived && plan.examDate.startsWith(monthKey) && !hasCalendarExam(plan, events)).length;
  const monthTasks = monthEvents.filter((event) => event.type === 'task' && !event.completed).length;
  const monthStudy = planner.data.plans.filter((plan) => !plan.archived).reduce((sum, plan) => sum + plan.days.filter((day) => day.date.startsWith(monthKey) && !day.archived).reduce((minutes, day) => minutes + day.minutes, 0), 0);
  const selectedEvents = events.filter((event) => event.date === selectedKey).sort(sortCalendarEvents);
  const selectedPlans = calendarPlansForDate(planner.data, selectedKey, events);
  const selectedStudy = dayStudySummary(planner.data, selectedKey);

  function navigate(amount: number) {
    setDayPreviewOpen(false);
    const next = view === 'week' ? new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate() + amount * 7, 12) : moveMonth(visibleMonth, amount);
    setVisibleMonth(startOfMonth(next)); setSelectedDate(next);
  }
  function setDay(date: Date) { setSelectedDate(date); setVisibleMonth(startOfMonth(date)); }
  function selectDay(date: Date) {
    if (dateKey(date) === selectedKey) { setDayPreviewOpen(true); return; }
    setDayPreviewOpen(false);
    setDay(date);
  }
  function goToToday() { const now = new Date(); setToday(now); setDayPreviewOpen(false); setDay(now); }
  function openNewEvent() { setEditingEvent(null); setEditorOpen(true); }
  function closeEditor() { setEditorOpen(false); setEditingEvent(null); }

  function saveEvent(event: CalendarEvent, preview?: PlanChangePreview) {
    saveAgendaEvent(event, editingEvent, preview);
    setDay(new Date(`${event.date}T12:00:00`));
    closeEditor();
    setMessage(editingEvent ? 'Cambios guardados en tu agenda.' : 'Evento añadido a tu agenda.');
  }
  function deleteEvent(event: CalendarEvent) {
    const linked = linkedPlanForEvent(event, planner.data.plans);
    deleteAgendaEvent(event.id, event, Boolean(linked));
    closeEditor(); setQuickDelete(null); setDeleteError('');
    setUndoEvent(linked ? null : event);
    setMessage(linked ? 'Examen y plan eliminados. El estudio registrado se conserva.' : 'Evento eliminado de tu agenda.');
  }
  function confirmQuickDelete() {
    if (!quickDelete) return;
    try { deleteEvent(quickDelete); }
    catch (caught) { setDeleteError(caught instanceof Error ? caught.message : 'No se ha podido eliminar el evento.'); }
  }
  function cancelQuickDelete(id: string) { setQuickDelete(null); setDeleteError(''); document.getElementById(`calendar-delete-${id}`)?.focus(); }
  function undoDeletion() {
    if (!undoEvent) return;
    try { saveAgendaEvent(undoEvent, null); setUndoEvent(null); setMessage('Evento recuperado.'); }
    catch (caught) { setMessage(caught instanceof Error ? caught.message : 'No se ha podido recuperar el evento.'); }
  }
  function toggleTask(event: CalendarEvent) {
    try { saveAgendaEvent({ ...event, completed: !event.completed }, event); setMessage(event.completed ? 'Tarea marcada como pendiente.' : 'Tarea completada.'); }
    catch (caught) { setMessage(caught instanceof Error ? caught.message : 'No se ha podido guardar el cambio.'); }
  }

  return <section className="studonium-calendar" aria-labelledby="calendar-title">
    <header className="studonium-calendar-intro">
      <div><p className="studonium-calendar-eyebrow">HAZ ESPACIO PARA LO QUE IMPORTA</p><h1 id="calendar-title">Tu agenda <span aria-hidden="true">✷</span></h1><p>Tus eventos, tus exámenes y tus objetivos de estudio.</p></div>
      <CalendarArtwork />
      <button type="button" className="studonium-calendar-primary" onClick={openNewEvent} disabled={storageBlocked}><span aria-hidden="true">＋</span> Nuevo evento</button>
    </header>
    <button type="button" className="studonium-exam-plan-cta" onClick={() => onOpenPlanner()}><span className="studonium-exam-plan-mark" aria-hidden="true">✦</span><span className="studonium-exam-plan-copy"><strong>Plan personalizado para examen</strong><small>Crea tu plan o consulta tus objetivos</small></span><svg className="studonium-exam-plan-arrow" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M7 7h10v10" /></svg></button>
    {planner.error && <p className="studonium-planner-error" role="alert">{planner.error}</p>}
    {loaded.error && <p className="studonium-calendar-message" role="alert">{loaded.error}</p>}
    {message && <p className="studonium-calendar-message" role="status">{message}{undoEvent && <button type="button" className="studonium-calendar-plan-link" onClick={undoDeletion}>Deshacer eliminación</button>}</p>}
    <dl className="studonium-calendar-month-summary" aria-label={`Resumen de ${formatMonth(visibleMonth)}`}>
      <div className="studonium-calendar-summary-exams"><dt><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="16" rx="3" /><path d="M8 3v4m8-4v4M4 10h16m-12 5h3" /></svg>Exámenes este mes</dt><dd>{monthExams}</dd></div>
      <div className="studonium-calendar-summary-tasks"><dt><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="5" /><path d="m8 12 3 3 5-6" /></svg>Tareas pendientes</dt><dd>{monthTasks}</dd></div>
      <div className="studonium-calendar-summary-study"><dt><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>Estudio planificado</dt><dd>{formatDuration(monthStudy)}</dd></div>
    </dl>
    <div className="studonium-calendar-view-switch" role="group" aria-label="Vista de la agenda"><button type="button" aria-pressed={view === 'month'} onClick={() => setView('month')}>Mes</button><button type="button" aria-pressed={view === 'week'} onClick={() => setView('week')}>Semana</button></div>
    <div className="studonium-calendar-layout">
      <section className="studonium-calendar-month" aria-labelledby="calendar-month-title">
        <div className="studonium-calendar-toolbar">
          <div className="studonium-calendar-month-heading"><p>{view === 'month' ? 'TU MES, A TU RITMO' : 'TU SEMANA, DE UN VISTAZO'}</p><h2 id="calendar-month-title" aria-live="polite" aria-atomic="true">{view === 'month' ? formatMonth(visibleMonth) : weekLabel(selectedDate)}</h2></div>
          <div className="studonium-calendar-controls"><button type="button" onClick={goToToday}>Hoy</button><button type="button" onClick={() => navigate(-1)} aria-label={view === 'month' ? 'Mes anterior' : 'Semana anterior'}><span aria-hidden="true">←</span></button><button type="button" onClick={() => navigate(1)} aria-label={view === 'month' ? 'Mes siguiente' : 'Semana siguiente'}><span aria-hidden="true">→</span></button></div>
        </div>
        {view === 'week' ? <CalendarWeek date={selectedDate} selectedKey={selectedKey} todayKey={todayKey} events={events} data={planner.data} onSelect={selectDay} /> : <>
          <div className="studonium-calendar-weekdays" aria-hidden="true">{WEEKDAYS.map((day) => <span key={day}>{day}</span>)}</div>
          <div className="studonium-calendar-days" role="group" aria-label={`Días de ${formatMonth(visibleMonth)}`}>
            {getMonthDays(visibleMonth).map((day) => {
              const key = dateKey(day);
              const planItems = calendarPlansForDate(planner.data, key, events);
              const dayEvents = events.filter((event) => event.date === key).sort(sortCalendarEvents);
              const classes = ['studonium-calendar-day', key === todayKey ? 'is-today' : '', key === selectedKey ? 'is-selected' : '', day.getMonth() !== visibleMonth.getMonth() || day.getFullYear() !== visibleMonth.getFullYear() ? 'is-outside' : '', day.getDay() === 0 || day.getDay() === 6 ? 'is-weekend' : '', dayEvents.length + planItems.length ? 'has-items' : ''].filter(Boolean).join(' ');
              return <button key={key} type="button" className={classes} data-date={key} aria-label={`${formatFullDate(day)}. ${dayEvents.length + planItems.length} elementos`} aria-current={key === todayKey ? 'date' : undefined} aria-pressed={key === selectedKey} onClick={() => selectDay(day)}>
                <span className="studonium-calendar-number">{day.getDate()}</span>{key === todayKey && <span className="studonium-calendar-today-dot" aria-hidden="true" />}
                <span className="studonium-calendar-day-events" aria-hidden="true">
                  {planItems.slice(0, 2).map(({ plan, target: studyDay, isExam }) => <span className={`studonium-calendar-plan-chip ${studyDay?.archived ? 'is-history' : ''}`} key={plan.id} style={{ borderLeftColor: getPlanColor(plan), backgroundColor: `${getPlanColor(plan)}26` }}>{isExam ? 'Examen' : studyDay?.archived ? `Histórico · ${formatDuration(studyDay.minutes)}` : formatDuration(studyDay!.minutes)} · {plan.name}</span>)}
                  {planItems.length > 2 && <span className="studonium-calendar-more">+{planItems.length - 2} objetivos</span>}
                  {dayEvents.slice(0, 2).map((event) => <span key={event.id} className={`studonium-calendar-event-chip ${event.completed ? 'is-completed' : ''}`} style={{ borderLeftColor: event.color, backgroundColor: `${event.color}1c` }}><span className="studonium-calendar-event-dot" style={{ backgroundColor: event.color }} /><span>{event.title}</span></span>)}
                  {dayEvents.length > 2 && <span className="studonium-calendar-more">+{dayEvents.length - 2} más</span>}
                </span>
              </button>;
            })}
          </div>
        </>}
        <div className="studonium-calendar-legend"><span><i className="studonium-calendar-legend-today" />Hoy</span><span><i className="studonium-calendar-legend-selected" />Día seleccionado</span><span>Histórico: objetivos reorganizados</span></div>
      </section>
      <aside className="studonium-calendar-details" aria-labelledby="calendar-selected-title">
        <div className="studonium-calendar-details-ribbon"><p className="studonium-calendar-eyebrow">UN VISTAZO A TU DÍA</p><div className="studonium-calendar-date-tile" aria-hidden="true"><strong>{selectedDate.getDate()}</strong><span>{new Intl.DateTimeFormat('es-ES', { month: 'short' }).format(selectedDate).replace('.', '')}</span></div></div>
        <div aria-live="polite" aria-atomic="true"><h2 id="calendar-selected-title" tabIndex={-1}>{formatFullDate(selectedDate)}</h2><p className="studonium-calendar-day-count">{selectedEvents.length} eventos · {selectedPlans.filter((item) => !item.target?.archived).length} objetivos de estudio</p></div>
        {selectedStudy.minutes > 0 && <p className="studonium-calendar-daily-study"><strong>{formatDuration(selectedStudy.minutes)} de estudio planificado</strong><span>{selectedStudy.pendingMs > 0 ? `${formatRemaining(selectedStudy.pendingMs)} pendientes` : 'Objetivos de estudio completados'}</span></p>}
        <button type="button" className="studonium-calendar-add-day" onClick={openNewEvent} disabled={storageBlocked}>＋ Añadir a este día</button>
        <PlanDayCards data={planner.data} date={selectedKey} onStudy={onStudy} calendarEvents={events} onOpenPlan={(id) => onOpenPlanner(planner.data.plans.find((plan) => plan.id === id)?.calendarEventId)} />
        {!selectedEvents.length && !selectedPlans.length ? <div className="studonium-calendar-empty"><span className="studonium-calendar-empty-art" aria-hidden="true">✧</span><h3>Un espacio para tus planes</h3><p>Añade una tarea, un examen o un evento.</p></div> : <ul className="studonium-calendar-event-list">
          {selectedEvents.map((event) => {
            const linked = event.type === 'exam' ? linkedPlanForEvent(event, planner.data.plans) : undefined;
            return <li key={event.id} className={`studonium-calendar-event-detail ${event.completed ? 'is-completed' : ''}`} style={{ borderLeftColor: event.color }}>
              <div className="studonium-calendar-event-top"><span><i className="studonium-calendar-event-dot" style={{ backgroundColor: event.color }} />{EVENT_LABELS[event.type]}</span><div className="studonium-calendar-event-tools">
                <button type="button" className="studonium-calendar-edit-button" onClick={() => { setEditingEvent(event); setEditorOpen(true); }} aria-label={`Editar ${event.title}`} disabled={storageBlocked}>Editar</button>
                <button id={`calendar-delete-${event.id}`} type="button" className="studonium-calendar-quick-trash" aria-label={`Eliminar ${event.title}`} aria-expanded={quickDelete?.id === event.id} aria-controls={quickDelete?.id === event.id ? `calendar-confirm-${event.id}` : undefined} title="Eliminar evento" disabled={storageBlocked} onClick={() => { setQuickDelete(quickDelete?.id === event.id ? null : event); setDeleteError(''); }}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6M14 10v6" /></svg></button>
              </div></div>
              {quickDelete?.id === event.id && <div id={`calendar-confirm-${event.id}`} className="studonium-calendar-quick-confirm" role="group" aria-label={`Confirmar eliminación de ${event.title}`} onKeyDown={(keyEvent) => { if (keyEvent.key === 'Escape') { keyEvent.preventDefault(); cancelQuickDelete(event.id); } }}><p>{linked ? '¿Eliminar este examen y su plan completo? Se retirarán sus objetivos; el tiempo estudiado se conserva.' : '¿Eliminar este evento?'}</p>{deleteError && <p role="alert">{deleteError}</p>}<div className="studonium-calendar-quick-confirm-actions"><button type="button" className="studonium-calendar-quick-cancel" onClick={() => cancelQuickDelete(event.id)}>Cancelar</button><button type="button" className="studonium-calendar-quick-remove" onClick={confirmQuickDelete}>{linked ? 'Sí, eliminar examen y plan' : 'Sí, eliminar'}</button></div></div>}
              <h3>{event.title}</h3>{event.description && <p className="studonium-calendar-event-description">{event.description}</p>}{event.type === 'exam' && event.subject && <p className="studonium-calendar-event-subject">{event.subject}</p>}
              <p className="studonium-calendar-event-time">{eventSchedule(event)}</p>
              {event.type !== 'event' && <><p className="studonium-calendar-target-time">Dedicado en Focus: <strong>{planner.error ? 'No disponible' : formatDedicatedTime(targetStudyMs(planner.data, events, {eventId:event.id,type:event.type}))}</strong></p><button type="button" className="studonium-calendar-focus-button" aria-label={`Usar en Focus: ${event.title}`} onClick={() => onStudyEvent(event.id)}>Usar en Focus</button></>}
              {event.reminderSeconds != null && <p className="studonium-calendar-event-reminder">Aviso: {formatReminder(event.reminderSeconds)}<span>{formatReminderDate(event)}</span></p>}
              {event.type === 'exam' && (linked || event.date > todayKey) && <button type="button" className="studonium-calendar-plan-link" onClick={() => onOpenPlanner(event.id)}>{linked ? 'Ver plan de estudio' : 'Crear plan para este examen'}</button>}
              {event.type === 'task' && <label className="studonium-calendar-check"><input type="checkbox" checked={event.completed} onChange={() => toggleTask(event)} disabled={storageBlocked} />{event.completed ? 'Completada' : 'Marcar como completada'}</label>}
            </li>;
          })}
        </ul>}
      </aside>
    </div>
    <p className="studonium-calendar-caption">Guardado en este navegador · Sin sincronización entre dispositivos. Borrar los datos del sitio también borra tu agenda.</p>
    {dayPreviewOpen && <CalendarDayPreview date={selectedKey} events={events} data={planner.data} error={loaded.error || planner.error} onStudyEvent={(id) => { setDayPreviewOpen(false); onStudyEvent(id); }} onClose={() => setDayPreviewOpen(false)} onShowDetails={() => {
      setDayPreviewOpen(false);
      window.requestAnimationFrame(() => { const heading = document.getElementById('calendar-selected-title'); heading?.focus({ preventScroll: true }); heading?.scrollIntoView({ block: 'start' }); });
    }} />}
    {editorOpen && <EventEditor event={editingEvent} selectedDate={selectedKey} linkedPlanName={editingEvent ? linkedPlanForEvent(editingEvent, planner.data.plans)?.name : undefined} onSave={saveEvent} onDelete={deleteEvent} onClose={closeEditor} />}
  </section>;
}
