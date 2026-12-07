import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { EVENT_COLORS, EVENT_LABELS } from './calendar.types';
import type { CalendarEvent, EventType } from './calendar.types';
import { isValidDate } from './calendar.storage';
import { previewCalendarEventChange } from '../planner/planner.storage';
import type { PlanChangePreview } from '../planner/planner.storage';
import PlanPreview from '../planner/PlanPreview';
import ReminderPicker from './ReminderPicker';
import { formatReminderDate, getReminderTime } from './calendar.reminders';
import { formatDuration, formatRemaining } from '../../shared/duration';

interface EventEditorProps {
  event: CalendarEvent | null;
  selectedDate: string;
  linkedPlanName?: string;
  onSave: (event: CalendarEvent, preview?: PlanChangePreview) => void;
  onDelete: (event: CalendarEvent) => void;
  onClose: () => void;
}
function createId(): string { return typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `event-${Date.now()}-${Math.random().toString(36).slice(2)}`; }

export default function EventEditor({ event, selectedDate, linkedPlanName, onSave, onDelete, onClose }: EventEditorProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState(event?.title ?? '');
  const [description, setDescription] = useState(event?.description ?? '');
  const [subject, setSubject] = useState(event?.subject ?? '');
  const [type, setType] = useState<EventType>(event?.type ?? 'task');
  const [date, setDate] = useState(event?.date ?? selectedDate);
  const [startTime, setStartTime] = useState(event?.startTime ?? '17:00');
  const [endTime, setEndTime] = useState(event?.endTime ?? '18:00');
  const [allDay, setAllDay] = useState(event?.allDay ?? false);
  const [color, setColor] = useState(event?.color ?? EVENT_COLORS[0].value);
  const [completed, setCompleted] = useState(event?.completed ?? false);
  const [reminderSeconds, setReminderSeconds] = useState<number | null>(event?.reminderSeconds ?? null);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [changePreview, setChangePreview] = useState<PlanChangePreview | null>(null);
  const [pendingEvent, setPendingEvent] = useState<CalendarEvent | null>(null);
  const linked = Boolean(linkedPlanName || event?.planId);

  useEffect(() => { const dialog = dialogRef.current; if (dialog && !dialog.open) dialog.showModal(); return () => { if (dialog?.open) dialog.close(); }; }, []);

  function handleSubmit(submitEvent: FormEvent<HTMLFormElement>) {
    submitEvent.preventDefault(); setError('');
    if (!title.trim()) { setError('Escribe un título para el evento.'); return; }
    if (!isValidDate(date)) { setError('Elige una fecha válida entre 1900 y 2100.'); return; }
    if (!allDay && (!startTime || !endTime || endTime <= startTime)) { setError('La hora de finalización debe ser posterior a la de inicio.'); return; }
    const next: CalendarEvent = { ...event, id: event?.id ?? createId(), title: title.trim(), description: description.trim(), subject: type === 'exam' ? subject.trim() : undefined, type, date, startTime, endTime, allDay, color, completed: type === 'task' ? completed : false, reminderSeconds };
    try {
      const preview = previewCalendarEventChange(next, event);
      if (preview) { setPendingEvent(next); setChangePreview(preview); setConfirmDelete(false); return; }
      onSave(next);
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'No se ha podido guardar el evento. Tu formulario se conserva.'); }
  }
  function confirmChange() {
    if (!pendingEvent || !changePreview) return;
    try { onSave(pendingEvent, changePreview); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'No se ha podido guardar. Revisa el cambio antes de reintentar.'); }
  }
  function handleDelete() {
    if (!event) return;
    try { onDelete(event); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'No se ha podido guardar la eliminación.'); }
  }
  const reminderPreview: CalendarEvent = { id: 'preview', title, description, type, date, startTime, endTime, allDay, color, completed: false, reminderSeconds };
  const reminderTime = isValidDate(date) && (allDay || startTime) ? getReminderTime(reminderPreview) : null;

  return <dialog ref={dialogRef} className="studonium-calendar-editor" aria-labelledby="calendar-editor-title" onCancel={(cancelEvent) => { cancelEvent.preventDefault(); onClose(); }}>
    <div className="studonium-calendar-editor-heading"><div><p className="studonium-calendar-eyebrow">TU AGENDA, A TU MANERA</p><h2 id="calendar-editor-title">{changePreview ? 'Revisar cambio de examen' : event ? 'Editar evento' : 'Algo nuevo en tu agenda'}</h2></div><button type="button" className="studonium-calendar-close" aria-label="Cerrar editor" onClick={onClose}>×</button></div>
    <form className="studonium-calendar-form" onSubmit={handleSubmit}>
      {changePreview && pendingEvent ? <section className="studonium-calendar-confirm-preview" role="group" aria-label="Confirmar cambio del examen y su plan">
        <h3>{pendingEvent.title}</h3><p>El examen pasará al <strong>{new Intl.DateTimeFormat('es-ES', { dateStyle: 'long' }).format(new Date(`${pendingEvent.date}T12:00:00`))}</strong>.</p><p>Se conservará todo el tiempo estudiado y se redistribuirán <strong>{formatRemaining(changePreview.required)}</strong> pendientes.</p><p>Nuevo máximo diario: <strong>{formatDuration(changePreview.dailyMinutes)}</strong> · {changePreview.days.filter((day) => !day.archived).length} días con objetivos.</p>
        {changePreview.missing > 1 ? <p role="alert">El tiempo pendiente no cabe con el límite de 5 h diarias. Faltan {formatRemaining(changePreview.missing)}. Vuelve a editar la fecha o ajusta antes el plan.</p> : <PlanPreview plan={changePreview.plan} days={changePreview.days} />}
        <div className="studonium-calendar-actions"><button type="button" className="studonium-calendar-secondary" onClick={() => { setChangePreview(null); setPendingEvent(null); setError(''); }}>Volver a editar</button><button type="button" className="studonium-calendar-primary" disabled={changePreview.missing > 1} onClick={confirmChange}>Confirmar cambio y reparto</button></div>
      </section> : <>
        <label className="studonium-calendar-field"><span>Título</span><input autoFocus required maxLength={100} placeholder="Por ejemplo: repasar biología" value={title} onChange={(change) => setTitle(change.target.value)} /></label>
        <label className="studonium-calendar-field"><span>Descripción <small>opcional</small></span><textarea rows={3} maxLength={2000} placeholder="¿Qué te gustaría recordar?" value={description} onChange={(change) => setDescription(change.target.value)} /></label>
        <div className="studonium-calendar-form-row"><label className="studonium-calendar-field"><span>Tipo</span><select value={type} disabled={linked} onChange={(change) => setType(change.target.value as EventType)}><option value="task">{EVENT_LABELS.task}</option><option value="exam">{EVENT_LABELS.exam}</option><option value="event">{EVENT_LABELS.event}</option></select></label><label className="studonium-calendar-field"><span>Fecha</span><input required type="date" min="1900-01-01" max="2100-12-31" value={date} onChange={(change) => setDate(change.target.value)} /></label></div>
        {type === 'exam' && <label className="studonium-calendar-field"><span>Asignatura <small>(opcional)</small></span><input maxLength={80} value={subject} placeholder="Por ejemplo: Física" onChange={(change) => setSubject(change.target.value)} /></label>}
        {linked && <p className="studonium-calendar-form-help">Este examen está vinculado a «{linkedPlanName ?? title}». Los cambios de nombre, asignatura y color se comparten con el plan. Si cambias la fecha, podrás revisar el nuevo reparto.</p>}
        <label className="studonium-calendar-check"><input type="checkbox" checked={allDay} onChange={(change) => setAllDay(change.target.checked)} />Todo el día</label>
        {!allDay && <div className="studonium-calendar-form-row"><label className="studonium-calendar-field"><span>Hora de inicio</span><input required type="time" value={startTime} onChange={(change) => setStartTime(change.target.value)} /></label><label className="studonium-calendar-field"><span>Hora de finalización</span><input required type="time" value={endTime} onChange={(change) => setEndTime(change.target.value)} /></label></div>}
        <fieldset className="studonium-calendar-color-field"><legend>Color del evento</legend><div className="studonium-calendar-colors">{EVENT_COLORS.map((option) => <button key={option.value} type="button" className="studonium-calendar-color-option" style={{ backgroundColor: option.value }} aria-label={option.name} aria-pressed={color.toLowerCase() === option.value.toLowerCase()} onClick={() => setColor(option.value)}>{color.toLowerCase() === option.value.toLowerCase() ? '✓' : ''}</button>)}<label className="studonium-calendar-custom-color"><input type="color" value={color} aria-label="Elegir un color personalizado" onChange={(change) => setColor(change.target.value)} />Otro color</label></div></fieldset>
        {type === 'task' && <label className="studonium-calendar-check"><input type="checkbox" checked={completed} onChange={(change) => setCompleted(change.target.checked)} />Tarea completada</label>}
        <ReminderPicker value={reminderSeconds} onChange={setReminderSeconds} />
        {reminderTime !== null && <p className="studonium-reminder-preview">Aviso previsto: <strong>{formatReminderDate(reminderPreview)}</strong>.{reminderTime < Date.now() && <span> Esa hora ya ha pasado. Si el evento todavía no ha empezado, el aviso aparecerá al guardar.</span>}</p>}
        <p className="studonium-calendar-form-help">Los horarios corresponden a la hora local de tu dispositivo. Cada evento empieza y termina el mismo día. En los eventos de día completo el inicio se considera a las 00:00. Los recordatorios requieren que Studonium esté abierta.</p>
        {confirmDelete && <div className="studonium-calendar-delete-confirm"><p>{linked ? '¿Eliminar este examen y su plan completo? Se retirarán todos sus objetivos; el tiempo estudiado se conserva.' : '¿Eliminar este evento?'}</p><div className="studonium-calendar-actions"><button type="button" className="studonium-calendar-secondary" onClick={() => setConfirmDelete(false)}>Conservar</button><button type="button" className="studonium-calendar-danger" onClick={handleDelete}>{linked ? 'Sí, eliminar examen y plan' : 'Sí, eliminar'}</button></div></div>}
        <div className="studonium-calendar-editor-footer">{event && <button type="button" className="studonium-calendar-delete-link" onClick={() => setConfirmDelete(true)}>Eliminar</button>}<div className="studonium-calendar-actions"><button type="button" className="studonium-calendar-secondary" onClick={onClose}>Cancelar</button><button type="submit" className="studonium-calendar-primary">{event ? 'Guardar cambios' : 'Guardar evento'}</button></div></div>
      </>}
      {error && <p className="studonium-calendar-error" role="alert">{error}</p>}
    </form>
  </dialog>;
}
