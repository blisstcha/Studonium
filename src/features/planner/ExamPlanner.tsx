import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { buildAutomaticSchedule, credited, DAY_LIMIT, dayKey, dayPending, MINUTE, planTotal, topicProgress, validDay, validStartDate } from './planner.engine';
import { commitPlanChange, previewExamPlan, setExamPlanArchived, setExamPlanColor } from './planner.storage';
import type { PlanChangePreview } from './planner.storage';
import type { ExamPlan, PlannerState } from './planner.types';
import type { CalendarEvent } from '../calendar/calendar.types';
import { readEvents, useCalendarEvents } from '../calendar/calendar.storage';
import { formatDuration, formatRemaining } from '../../shared/duration';
import DurationField from './DurationField';
import DailyStudySummary from './DailyStudySummary';
import StartDatePicker from './StartDatePicker';
import PlanColorField from './PlanColorField';
import PlanPreview from './PlanPreview';
import ReorganizePlanDialog from './ReorganizePlanDialog';
import { DEFAULT_PLAN_COLOR, getPlanColor } from './planner.colors';
import './planner.css';

const WEEK = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const DATE_FORMAT = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
function uid() { return crypto.randomUUID(); }
function dateLabel(date: string) { return DATE_FORMAT.format(new Date(date + 'T12:00:00')); }
function copyPlan(plan: ExamPlan): ExamPlan { return JSON.parse(JSON.stringify(plan)) as ExamPlan; }
function freshPlan(): ExamPlan {
  const exam = new Date();
  exam.setDate(exam.getDate() + 10);
  return { id: uid(), name: '', subject: '', color: DEFAULT_PLAN_COLOR, startDate: dayKey(new Date()), examDate: dayKey(exam), weekdays: [0, 1, 2, 3, 4, 5, 6], dailyMinutes: DAY_LIMIT, topics: [{ id: uid(), name: '', minutes: 60 }], days: [] };
}

interface ExamPlannerProps {
  state: PlannerState;
  onStudy: (id: string) => void;
  onOpenAgenda: () => void;
  targetPlanId?: string;
  targetExamId?: string;
  focusRunning?: boolean;
}

export default function ExamPlanner({ state, onStudy, onOpenAgenda, targetPlanId, targetExamId, focusRunning = false }: ExamPlannerProps) {
  const calendar = useCalendarEvents();
  const [draft, setDraft] = useState(freshPlan);
  const [editing, setEditing] = useState(false);
  const [editBase, setEditBase] = useState<ExamPlan | null>(null);
  const [examBase, setExamBase] = useState<CalendarEvent | null>(null);
  const [preview, setPreview] = useState<PlanChangePreview | null>(null);
  const [previewDay, setPreviewDay] = useState('');
  const [reorganizeId, setReorganizeId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const handledExam = useRef('');
  const today = dayKey(new Date());
  const total = planTotal(draft);
  const alreadyStudied = editBase ? credited(state.data, editBase.id) : 0;
  const from = editBase && today > draft.startDate ? today : draft.startDate;
  const schedule = buildAutomaticSchedule(state.data, draft, from, Boolean(editBase));
  const shortfall = total > 0 && schedule.missing > 1;
  const activePlans = state.data.plans.filter((plan) => !plan.archived);
  const archivedPlans = state.data.plans.filter((plan) => plan.archived);
  const visiblePlans = showArchived ? archivedPlans : activePlans;
  const availableExams = calendar.events.filter((event) => event.type === 'exam'
    && (event.date > today || event.id === draft.calendarEventId)
    && (!event.planId || event.planId === draft.id)
    && !state.data.plans.some((plan) => plan.id !== draft.id && plan.calendarEventId === event.id));
  const blocked = Boolean(state.error || calendar.error);

  useEffect(() => {
    if (!targetPlanId) return;
    if (state.data.plans.find((plan) => plan.id === targetPlanId)?.archived) setShowArchived(true);
    const frame = window.requestAnimationFrame(() => {
      const card = document.getElementById('exam-plan-' + targetPlanId);
      card?.focus({ preventScroll: true });
      card?.scrollIntoView({ block: 'center' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [targetPlanId]);

  useEffect(() => {
    if (!targetExamId || handledExam.current === targetExamId) return;
    const event = calendar.events.find((item) => item.id === targetExamId && item.type === 'exam');
    if (!event) return;
    handledExam.current = targetExamId;
    const linked = state.data.plans.find((plan) => plan.calendarEventId === event.id || event.planId === plan.id);
    if (linked) {
      beginEdit(linked);
      return;
    }
    const next = freshPlan();
    setDraft({ ...next, calendarEventId: event.id, name: event.title, subject: event.subject ?? '', examDate: event.date, color: event.color });
    setExamBase(event);
    setEditBase(null);
    setEditing(true);
    setPreview(null);
    setError('');
    setMessage('');
  }, [targetExamId, calendar.events, state.data.plans]);

  function beginNew() {
    setDraft(freshPlan());
    setEditBase(null);
    setExamBase(null);
    setEditing(true);
    setPreview(null);
    setError('');
    setMessage('');
  }

  function beginEdit(plan: ExamPlan) {
    const linked = calendar.events.find((event) => event.id === plan.calendarEventId || event.planId === plan.id);
    setDraft({ ...copyPlan(plan), ...(linked ? { calendarEventId: linked.id } : {}) });
    setEditBase(copyPlan(plan));
    setExamBase(linked ?? null);
    setEditing(true);
    setPreview(null);
    setError('');
    setMessage('');
    window.requestAnimationFrame(() => {
      document.getElementById('planner-edit-form')?.scrollIntoView({ block: 'start' });
      document.getElementById('planner-exam-name')?.focus({ preventScroll: true });
    });
  }

  function chooseExam(id: string) {
    const event = availableExams.find((item) => item.id === id);
    setExamBase(event ?? null);
    setDraft((current) => event
      ? { ...current, calendarEventId: event.id, name: event.title, subject: event.subject ?? '', examDate: event.date, color: event.color }
      : { ...current, calendarEventId: undefined });
  }

  function validate(): boolean {
    if (!draft.name.trim() || draft.topics.some((topic) => !topic.name.trim() || !Number.isSafeInteger(topic.minutes) || topic.minutes < 10 || topic.minutes % 10 !== 0)) {
      setError('Pon nombre al examen y a cada tema. Cada tema necesita al menos 10 minutos, en saltos de diez.');
      return false;
    }
    const retainsHistoricalStart = editBase && draft.startDate === editBase.startDate;
    if ((!retainsHistoricalStart && !validStartDate(draft.startDate)) || !validDay(draft.examDate) || draft.examDate <= draft.startDate) {
      setError('Elige un inicio válido y una fecha de examen posterior. El inicio histórico de un plan se conserva.');
      return false;
    }
    if (!draft.weekdays.length) { setError('Selecciona al menos un día de estudio.'); return false; }
    if (total + 1 < alreadyStudied) { setError('Las horas totales no pueden ser menores que el tiempo ya estudiado. Ese progreso se conserva.'); return false; }
    setError('');
    return true;
  }

  function showPreview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validate()) return;
    try {
      if (examBase && draft.calendarEventId === examBase.id) {
        const current = readEvents();
        if (current.error) throw new Error(current.error);
        if (JSON.stringify(current.events.find((item) => item.id === examBase.id)) !== JSON.stringify(examBase)) {
          throw new Error('El examen ha cambiado en otra pestaña. Vuelve a seleccionarlo para revisar sus datos antes de guardar.');
        }
      }
      const next = previewExamPlan({
        ...draft,
        name: draft.name.trim(),
        subject: draft.subject.trim(),
        topics: draft.topics.map((topic) => ({ ...topic, name: topic.name.trim() })),
      }, today, editBase ?? undefined);
      if (next.missing > 1) throw new Error('Las horas pendientes no caben en los días disponibles. Reduce las horas o amplía la fecha del examen.');
      setPreviewDay(today);
      setPreview(next);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se ha podido preparar el reparto.');
    }
  }

  function save() {
    if (!preview) return;
    if (previewDay !== dayKey(new Date())) {
      setError('Ha cambiado el día. Vuelve a editar y actualiza la vista previa antes de confirmar.');
      return;
    }
    try {
      commitPlanChange(preview);
      setEditing(false);
      setPreview(null);
      setEditBase(null);
      setExamBase(null);
      setDraft(freshPlan());
      setMessage(preview.kind === 'edit' ? 'Cambios guardados. Tu examen y sus objetivos se han actualizado conservando el estudio registrado.' : 'Plan añadido a Agenda sin horarios y vinculado a su examen.');
      setError('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se ha podido guardar el plan.');
    }
  }

  function reorder(index: number, direction: number) {
    const topics = [...draft.topics];
    const target = index + direction;
    [topics[index], topics[target]] = [topics[target], topics[index]];
    setDraft({ ...draft, topics });
  }

  function changeColor(id: string, color: string) {
    try { setExamPlanColor(id, color); setError(''); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'No se ha podido guardar el color.'); }
  }

  function archive(plan: ExamPlan) {
    try {
      setExamPlanArchived(plan.id, !plan.archived);
      setMessage(plan.archived ? 'Plan restaurado. Su historial y progreso se conservan.' : 'Plan archivado. Puedes consultarlo y restaurarlo desde Archivados.');
      setError('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se ha podido cambiar el archivo del plan.');
    }
  }

  return <section className="studonium-planner" aria-labelledby="exam-planner-title">
    <header className="studonium-planner-heading">
      <div><p className="studonium-planner-eyebrow">UN PLAN QUE SE ADAPTA A TI</p><h1 id="exam-planner-title">Plan personalizado para examen <span>✧</span></h1><p>Tus temas en orden. Tus objetivos sin horario. Estudia cuando te venga bien.</p></div>
      <button type="button" className="studonium-planner-primary" disabled={blocked} onClick={beginNew}>＋ Crear plan</button>
    </header>
    {state.error && <p className="studonium-planner-error" role="alert">{state.error}</p>}
    {calendar.error && <p className="studonium-planner-error" role="alert">{calendar.error}</p>}
    {message && <p className="studonium-planner-message" role="status">{message} <button type="button" onClick={onOpenAgenda}>Ver Agenda ↗</button></p>}
    {error && <p className="studonium-planner-error" role="alert">{error}</p>}
    {editing && focusRunning && <p className="studonium-planner-focus-running" role="status">Hay una sesión de Focus en marcha. Páusala antes de confirmar cambios en el plan.</p>}

    {editing && !preview && <form id="planner-edit-form" className="studonium-planner-card studonium-planner-form" onSubmit={showPreview}>
      <h2>{editBase ? 'Editar tu plan de estudio' : 'Prepara tu examen, paso a paso'}</h2>
      <div className="studonium-planner-exam-link"><label htmlFor="planner-calendar-exam">Examen de Agenda</label><select id="planner-calendar-exam" value={draft.calendarEventId ?? ''} onChange={(event) => chooseExam(event.target.value)}><option value="">Crear un examen nuevo</option>{availableExams.map((event) => <option key={event.id} value={event.id}>{event.title} · {dateLabel(event.date)}</option>)}</select></div>
      <p className="studonium-planner-help">Si ya añadiste el examen a Agenda, selecciónalo para mantener un único examen. Su horario y recordatorio se conservan.</p>
      <div className="studonium-planner-row">
        <label>Nombre del examen<input id="planner-exam-name" required maxLength={100} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Por ejemplo: Física · primer parcial" /></label>
        <label>Asignatura (opcional)<input maxLength={80} value={draft.subject} onChange={(event) => setDraft({ ...draft, subject: event.target.value })} /></label>
      </div>
      <div className="studonium-planner-row">
        {editBase && draft.startDate < today
          ? <div className="studonium-planner-original-start"><span>Inicio original</span><strong>{dateLabel(draft.startDate)}</strong><small>Los nuevos objetivos se reparten desde hoy; el estudio anterior se conserva.</small></div>
          : <StartDatePicker value={draft.startDate} onChange={(startDate) => setDraft({ ...draft, startDate })} />}
        <label>Fecha del examen<input required type="date" min={draft.startDate} max="2100-12-31" value={draft.examDate} onChange={(event) => setDraft({ ...draft, examDate: event.target.value })} /></label>
      </div>
      <p className="studonium-planner-help">El día del examen queda fuera del reparto.</p>
      <PlanColorField label="Color del plan y su examen" value={getPlanColor(draft)} onChange={(color) => setDraft({ ...draft, color })} />
      <fieldset className="studonium-planner-weekdays"><legend>¿Qué días puedes estudiar?</legend>{[1, 2, 3, 4, 5, 6, 0].map((day) => <label key={day}><input type="checkbox" checked={draft.weekdays.includes(day)} onChange={(event) => setDraft({ ...draft, weekdays: event.target.checked ? [...draft.weekdays, day] : draft.weekdays.filter((value) => value !== day) })} />{WEEK[day]}</label>)}</fieldset>
      <h3>Temas, del primero al último</h3>
      {editBase && alreadyStudied > 0 && <p className="studonium-planner-preserved-study">Se conservan {formatRemaining(alreadyStudied)} ya estudiados. Los temas con estudio registrado mantienen su progreso al cambiar de orden.</p>}
      <ol className="studonium-planner-topics">{draft.topics.map((topic, index) => <li key={topic.id}>
        <label><span>{index + 1}. Nombre del tema</span><input required maxLength={80} value={topic.name} placeholder={'Tema ' + (index + 1)} onChange={(event) => setDraft({ ...draft, topics: draft.topics.map((item) => item.id === topic.id ? { ...item, name: event.target.value } : item) })} /></label>
        <DurationField label={'Tiempo del tema ' + (index + 1)} value={topic.minutes} onChange={(minutes) => setDraft({ ...draft, topics: draft.topics.map((item) => item.id === topic.id ? { ...item, minutes } : item) })} />
        <div className="studonium-planner-topic-tools">
          <button type="button" disabled={index === 0} aria-label={'Subir tema ' + (index + 1)} onClick={() => reorder(index, -1)}>↑</button>
          <button type="button" disabled={index === draft.topics.length - 1} aria-label={'Bajar tema ' + (index + 1)} onClick={() => reorder(index, 1)}>↓</button>
          <button type="button" disabled={draft.topics.length === 1} onClick={() => setDraft({ ...draft, topics: draft.topics.filter((item) => item.id !== topic.id) })}>Quitar tema {index + 1}</button>
        </div>
      </li>)}</ol>
      <button type="button" className="studonium-planner-secondary" onClick={() => setDraft({ ...draft, topics: [...draft.topics, { id: uid(), name: '', minutes: 60 }] })}>＋ Añadir tema</button>
      <div className="studonium-planner-total">Total de estudio: <strong>{formatRemaining(total)}</strong>{editBase && alreadyStudied > 0 && <span> · {formatRemaining(Math.max(0, total - alreadyStudied))} pendientes</span>}</div>
      <DailyStudySummary minutes={shortfall || !total ? null : schedule.dailyMinutes} detail={shortfall ? 'Revisa las horas y los días de estudio para poder repartirlas.' : schedule.availableDays + ' días disponibles. Algunos días pueden ser más cortos.'} showAdvice />
      <p className="studonium-planner-help">Máximo conjunto: 5 h 0 min al día entre tus planes activos.</p>
      {shortfall && <div className="studonium-planner-error" role="status"><p>Las horas pendientes no caben en los {schedule.availableDays} días disponibles. Faltan {formatRemaining(schedule.missing)}.</p><p>Reduce las horas de los temas o amplía la fecha del examen.</p></div>}
      <div className="studonium-planner-actions"><button type="button" className="studonium-planner-secondary" onClick={() => setEditing(false)}>Cancelar</button><button type="submit" className="studonium-planner-primary" disabled={blocked}>{editBase ? 'Previsualizar cambios' : 'Previsualizar reparto'}</button></div>
    </form>}

    {editing && preview && <section className="studonium-planner-card" aria-labelledby="planner-preview-title">
      <h2 id="planner-preview-title">{editBase ? 'Revisa los cambios del plan' : 'Así quedaría tu plan'}</h2>
      <p><strong>{preview.plan.name}</strong> · Examen: {dateLabel(preview.plan.examDate)} · {formatRemaining(planTotal(preview.plan))} en total</p>
      {editBase && <p className="studonium-planner-preserved-study">El estudio registrado se conserva. Se actualizarán este examen y sus objetivos pendientes al confirmar.</p>}
      {preview.previousEventAction && <p className="studonium-planner-link-change">{preview.previousEventAction === 'remove-generated' ? 'La entrada de examen creada por este plan se sustituirá por el examen seleccionado.' : 'El examen anterior seguirá en Agenda sin este plan. El plan quedará vinculado al examen seleccionado.'} Se conservan el horario y el recordatorio del examen seleccionado.</p>}
      <DailyStudySummary minutes={preview.dailyMinutes} detail="Cada día puede tener un objetivo distinto, sin superar este máximo." />
      <p className="studonium-planner-help">Objetivos sin hora; elige cuándo cumplirlos desde Focus.</p>
      <PlanPreview plan={preview.plan} days={preview.days} intent={editBase ? 'edit' : 'create'} initialOffsetMs={editBase ? preview.plan.topicBaseline?.creditedMs ?? 0 : 0} />
      <div className="studonium-planner-actions"><button type="button" className="studonium-planner-secondary" onClick={() => setPreview(null)}>Volver a editar</button><button type="button" className="studonium-planner-primary" disabled={blocked} onClick={save}>{editBase ? 'Guardar cambios del plan' : 'Añadir a mi agenda'}</button></div>
    </section>}

    <div className="studonium-planner-filters" role="group" aria-label="Planes activos o archivados">
      <button type="button" aria-pressed={!showArchived} onClick={() => setShowArchived(false)}>Activos <span>{activePlans.length}</span></button>
      <button type="button" aria-pressed={showArchived} onClick={() => setShowArchived(true)}>Archivados <span>{archivedPlans.length}</span></button>
    </div>
    {!visiblePlans.length && !editing && <div className="studonium-planner-card"><h2>{showArchived ? 'No tienes planes archivados' : 'Tu próximo examen, con un poco más de calma'}</h2><p>{showArchived ? 'Los planes que archives conservarán aquí su historial y su progreso.' : 'Añade tus temas y el tiempo que necesitas, o crea un plan para un examen de tu Agenda.'}</p></div>}
    <div className="studonium-planner-saved">{visiblePlans.map((plan) => {
      const done = credited(state.data, plan.id);
      const pendingToday = dayPending(state.data, plan, today);
      const activeDays = plan.days.filter((day) => !day.archived);
      const maximum = activeDays.reduce((max, day) => Math.max(max, day.minutes), 0);
      const finished = done >= planTotal(plan);
      return <article key={plan.id} id={'exam-plan-' + plan.id} tabIndex={-1} className="studonium-planner-card">
        <span className="studonium-plan-badge">{plan.archived ? 'ARCHIVADO' : finished ? 'COMPLETADO ✓' : plan.examDate < today ? 'EXAMEN FINALIZADO' : 'EXAMEN · ' + dateLabel(plan.examDate)}</span>
        <h2>{plan.name}</h2>
        <p>{plan.subject && plan.subject + ' · '}{dateLabel(plan.examDate)}</p>
        <p>{formatDuration(Math.floor(done / MINUTE))} estudiado de {formatRemaining(planTotal(plan))}</p>
        <progress value={done} max={planTotal(plan)} aria-label={'Progreso de ' + plan.name} style={{ accentColor: getPlanColor(plan) }} />
        {!plan.archived && <PlanColorField label={'Color de ' + plan.name} value={getPlanColor(plan)} onChange={(color) => changeColor(plan.id, color)} />}
        <ol className="studonium-planner-topic-progress">{topicProgress(plan, done).map((topic) => <li key={topic.id}>{topic.name}<span>{formatDuration(Math.floor(topic.doneMs / MINUTE))} / {formatDuration(topic.minutes)}</span></li>)}</ol>
        {!plan.archived && <DailyStudySummary minutes={maximum ? Math.ceil(maximum / 10) * 10 : null} detail={activeDays.length + ' días con objetivos de estudio en el reparto actual.'} />}
        <div className="studonium-planner-actions">
          {!plan.archived && pendingToday > 0 && <button type="button" className="studonium-planner-primary" onClick={() => onStudy(plan.id)}>Estudiar hoy · {formatRemaining(pendingToday)}</button>}
          {!plan.archived && <button type="button" className="studonium-planner-secondary" aria-label={'Editar plan ' + plan.name} disabled={blocked} onClick={() => beginEdit(plan)}>Editar plan</button>}
          {!plan.archived && !finished && plan.examDate > today && <button type="button" className="studonium-planner-secondary" aria-label={'Reorganizar pendientes de ' + plan.name} disabled={blocked} onClick={() => setReorganizeId(plan.id)}>Reorganizar pendientes</button>}
          {(plan.archived || finished || plan.examDate < today) && <button type="button" className="studonium-planner-secondary" aria-label={(plan.archived ? 'Restaurar plan ' : 'Archivar plan ') + plan.name} disabled={blocked} onClick={() => archive(plan)}>{plan.archived ? 'Restaurar plan' : 'Archivar plan'}</button>}
        </div>
      </article>;
    })}</div>
    {reorganizeId && <ReorganizePlanDialog planId={reorganizeId} onClose={() => setReorganizeId(null)} onDone={() => { setMessage('Pendientes reorganizados. Tu estudio anterior se conserva.'); setError(''); }} />}
    <p className="studonium-planner-help">Todo se guarda en este navegador. Puedes repartir cada objetivo diario en varias sesiones de Focus.</p>
  </section>;
}
