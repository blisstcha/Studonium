import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { buildAutomaticSchedule, credited, DAY_LIMIT, dayKey, dayPending, MINUTE, planTotal, topicProgress, validDay, validStartDate } from './planner.engine';
import { reorganizePlan, saveExamPlan, setExamPlanColor } from './planner.storage';
import type { ExamPlan, PlannerState } from './planner.types';
import { formatDuration, formatRemaining } from '../../shared/duration';
import DurationField from './DurationField';
import DailyStudySummary from './DailyStudySummary';
import StartDatePicker from './StartDatePicker';
import PlanColorField from './PlanColorField';
import PlanPreview from './PlanPreview';
import { DEFAULT_PLAN_COLOR, getPlanColor } from './planner.colors';
import './planner.css';

const WEEK = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const DATE_FORMAT = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
function uid() { return crypto.randomUUID(); }
function dateLabel(date: string) { return DATE_FORMAT.format(new Date(`${date}T12:00:00`)); }
function freshPlan(): ExamPlan {
  const exam = new Date(); exam.setDate(exam.getDate() + 10);
  return { id: uid(), name: '', subject: '', color: DEFAULT_PLAN_COLOR, startDate: dayKey(new Date()), examDate: dayKey(exam), weekdays: [0, 1, 2, 3, 4, 5, 6], dailyMinutes: DAY_LIMIT, topics: [{ id: uid(), name: '', minutes: 60 }], days: [] };
}

export default function ExamPlanner({ state, onStudy, onOpenAgenda, targetPlanId }: { state: PlannerState; onStudy: (id: string) => void; onOpenAgenda: () => void; targetPlanId?: string }) {
  const [draft, setDraft] = useState(freshPlan);
  const [editing, setEditing] = useState(false);
  const [preview, setPreview] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!targetPlanId) return;
    const frame = window.requestAnimationFrame(() => { const card = document.getElementById(`exam-plan-${targetPlanId}`); card?.focus({ preventScroll: true }); card?.scrollIntoView({ block: 'center' }); });
    return () => window.cancelAnimationFrame(frame);
  }, [targetPlanId]);
  const schedule = buildAutomaticSchedule(state.data, draft);
  const today = dayKey(new Date());
  const total = planTotal(draft);
  const shortfall = total > 0 && schedule.missing > 1;

  function validate(): boolean {
    if (!draft.name.trim() || draft.topics.some((topic) => !topic.name.trim() || !Number.isSafeInteger(topic.minutes) || topic.minutes < 10 || topic.minutes % 10 !== 0)) { setError('Pon nombre al examen y a cada tema. Cada tema necesita al menos 10 minutos, en saltos de diez.'); return false; }
    if (!validStartDate(draft.startDate) || !validDay(draft.examDate) || draft.examDate <= draft.startDate) { setError('El inicio debe ser hoy o después, y el examen posterior al inicio.'); return false; }
    if (!draft.weekdays.length) { setError('Selecciona al menos un día de estudio.'); return false; }
    if (shortfall) { setError('Las horas totales no caben en los días disponibles. Reduce las horas de los temas o amplía los días de estudio.'); return false; }
    setError(''); return true;
  }
  function showPreview(event: FormEvent<HTMLFormElement>) { event.preventDefault(); if (validate()) setPreview(true); }
  function save() {
    if (!validate()) { setPreview(false); return; }
    try { saveExamPlan({ ...draft, name: draft.name.trim(), subject: draft.subject.trim(), topics: draft.topics.map((topic) => ({ ...topic, name: topic.name.trim() })) }); setEditing(false); setPreview(false); setDraft(freshPlan()); setMessage('Plan añadido a Agenda sin horarios. Puedes cumplir sus objetivos diarios desde Focus.'); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'No se ha podido guardar el plan.'); setPreview(false); }
  }
  function reorder(index: number, direction: number) {
    const topics = [...draft.topics]; const target = index + direction;
    [topics[index], topics[target]] = [topics[target], topics[index]];
    setDraft({ ...draft, topics });
  }
  function reorganize(id: string) {
    try { reorganizePlan(id, today); setMessage('Pendientes reorganizados desde hoy. El máximo diario se ha recalculado y el progreso anterior se conserva.'); setError(''); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'No se ha podido reorganizar.'); }
  }
  function changeColor(id: string, color: string) {
    try { setExamPlanColor(id, color); setError(''); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'No se ha podido guardar el color.'); }
  }

  return <section className="studonium-planner" aria-labelledby="exam-planner-title">
    <header className="studonium-planner-heading"><div><p className="studonium-planner-eyebrow">UN PLAN QUE SE ADAPTA A TI</p><h1 id="exam-planner-title">Plan personalizado para examen <span>✧</span></h1><p>Tus temas en orden. Tus objetivos sin horario. Estudia cuando te venga bien.</p></div><button type="button" className="studonium-planner-primary" onClick={() => { setEditing(true); setPreview(false); setDraft(freshPlan()); setError(''); }}>＋ Crear plan</button></header>
    {state.error && <p className="studonium-planner-error" role="alert">{state.error}</p>}
    {message && <p className="studonium-planner-message" role="status">{message} <button type="button" onClick={onOpenAgenda}>Ver Agenda ↗</button></p>}
    {error && <p className="studonium-planner-error" role="alert">{error}</p>}

    {editing && !preview && <form className="studonium-planner-card studonium-planner-form" onSubmit={showPreview}>
      <h2>Prepara tu examen, paso a paso</h2>
      <div className="studonium-planner-row"><label>Nombre del examen<input required maxLength={80} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Por ejemplo: Física · primer parcial" /></label><label>Asignatura (opcional)<input maxLength={80} value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} /></label></div>
      <div className="studonium-planner-row"><StartDatePicker value={draft.startDate} onChange={(startDate) => setDraft({ ...draft, startDate })} /><label>Fecha del examen<input required type="date" min={draft.startDate} max="2100-12-31" value={draft.examDate} onChange={(e) => setDraft({ ...draft, examDate: e.target.value })} /></label></div>
      <p className="studonium-planner-help">El día del examen queda fuera del reparto.</p>
      <PlanColorField label="Color del plan y su examen" value={getPlanColor(draft)} onChange={(color) => setDraft({ ...draft, color })} />
      <fieldset className="studonium-planner-weekdays"><legend>¿Qué días puedes estudiar?</legend>{[1, 2, 3, 4, 5, 6, 0].map((day) => <label key={day}><input type="checkbox" checked={draft.weekdays.includes(day)} onChange={(e) => setDraft({ ...draft, weekdays: e.target.checked ? [...draft.weekdays, day] : draft.weekdays.filter((n) => n !== day) })} />{WEEK[day]}</label>)}</fieldset>
      <h3>Temas, del primero al último</h3>
      <p className="studonium-planner-help">Cada tema puede ocupar varios días o compartir una sesión con el siguiente.</p>
      <ol className="studonium-planner-topics">{draft.topics.map((topic, index) => <li key={topic.id}>
        <label><span>{index + 1}. Nombre del tema</span><input required maxLength={80} value={topic.name} placeholder={`Tema ${index + 1}`} onChange={(e) => setDraft({ ...draft, topics: draft.topics.map((t) => t.id === topic.id ? { ...t, name: e.target.value } : t) })} /></label>
        <DurationField label={`Tiempo del tema ${index + 1}`} value={topic.minutes} onChange={(minutes) => setDraft({ ...draft, topics: draft.topics.map((t) => t.id === topic.id ? { ...t, minutes } : t) })} />
        <div className="studonium-planner-topic-tools"><button type="button" disabled={index === 0} aria-label={`Subir tema ${index + 1}`} onClick={() => reorder(index, -1)}>↑</button><button type="button" disabled={index === draft.topics.length - 1} aria-label={`Bajar tema ${index + 1}`} onClick={() => reorder(index, 1)}>↓</button><button type="button" disabled={draft.topics.length === 1} onClick={() => setDraft({ ...draft, topics: draft.topics.filter((t) => t.id !== topic.id) })}>Quitar tema {index + 1}</button></div>
      </li>)}</ol>
      <button type="button" className="studonium-planner-secondary" onClick={() => setDraft({ ...draft, topics: [...draft.topics, { id: uid(), name: '', minutes: 60 }] })}>＋ Añadir tema</button>
      <div className="studonium-planner-total">Total de estudio: <strong>{formatRemaining(total)}</strong></div>
      <DailyStudySummary minutes={shortfall || !total ? null : schedule.dailyMinutes} detail={shortfall ? 'Revisa las horas totales y los días de estudio para poder repartirlas.' : `${schedule.availableDays} días disponibles. Los objetivos se ajustan en bloques de 10 min; algunos días pueden ser más cortos.`} showAdvice />
      <p className="studonium-planner-help">Máximo conjunto: 5 h 0 min al día entre todos tus planes. Tus otros planes ya se tienen en cuenta.</p>
      {shortfall && <div className="studonium-planner-error" role="status"><p>En los {schedule.availableDays} días disponibles caben {formatRemaining(schedule.available)} de {formatRemaining(total)}. Faltan {formatRemaining(schedule.missing)}.</p><p>El máximo conjunto es de 5 h al día. Reduce las horas totales o amplía los días disponibles.</p></div>}
      <div className="studonium-planner-actions"><button type="button" className="studonium-planner-secondary" onClick={() => setEditing(false)}>Cancelar</button><button type="submit" className="studonium-planner-primary" disabled={Boolean(state.error)}>Previsualizar reparto</button></div>
    </form>}

    {editing && preview && <section className="studonium-planner-card" aria-labelledby="planner-preview-title"><h2 id="planner-preview-title">Así quedaría tu plan</h2><p>{draft.name} · {formatRemaining(total)} · {schedule.days.length} días de estudio</p><DailyStudySummary minutes={schedule.dailyMinutes} detail="Cada día puede tener un objetivo distinto, sin superar este máximo." /><p className="studonium-planner-help">Objetivos sin hora; elige cuándo cumplirlos desde Focus.</p><PlanPreview plan={draft} days={schedule.days} /><div className="studonium-planner-actions"><button type="button" className="studonium-planner-secondary" onClick={() => setPreview(false)}>Volver a editar</button><button type="button" className="studonium-planner-primary" onClick={save}>Añadir a mi agenda</button></div></section>}

    {!state.data.plans.length && !editing && <div className="studonium-planner-card"><h2>Tu próximo examen, con un poco más de calma</h2><p>Añade los temas y el tiempo que necesitas. Nosotros repartimos; tú decides a qué hora estudiar.</p></div>}
    <div className="studonium-planner-saved">{state.data.plans.map((plan) => {
      const done = credited(state.data, plan.id);
      const pendingToday = dayPending(state.data, plan, today);
      const activeDays = plan.days.filter((day) => !day.archived);
      const maximum = activeDays.reduce((max, day) => Math.max(max, day.minutes), 0);
      const remainingSchedule = done < planTotal(plan) ? buildAutomaticSchedule(state.data, plan, today > plan.startDate ? today : plan.startDate, true) : null;
      return <article key={plan.id} id={`exam-plan-${plan.id}`} tabIndex={-1} className="studonium-planner-card">
        <span className="studonium-plan-badge">{done >= planTotal(plan) ? 'COMPLETADO ✓' : `EXAMEN · ${dateLabel(plan.examDate)}`}</span>
        <h2>{plan.name}</h2><p>{formatDuration(Math.floor(done / MINUTE))} estudiado de {formatRemaining(planTotal(plan))}</p>
        <progress value={done} max={planTotal(plan)} aria-label={`Progreso de ${plan.name}`} style={{ accentColor: getPlanColor(plan) }} />
        <PlanColorField label={`Color de ${plan.name}`} value={getPlanColor(plan)} onChange={(color) => changeColor(plan.id, color)} />
        <ol className="studonium-planner-topic-progress">{topicProgress(plan, done).map((topic) => <li key={topic.id}>{topic.name}<span>{formatDuration(Math.floor(topic.doneMs / MINUTE))} / {formatDuration(topic.minutes)}</span></li>)}</ol>
        <DailyStudySummary minutes={maximum ? Math.ceil(maximum / 10) * 10 : null} detail={`${activeDays.length} días con objetivos de estudio en el reparto actual.`} />
        {remainingSchedule && <p className="studonium-planner-help">{remainingSchedule.missing > 1 ? 'Los objetivos pendientes ya no caben en los días restantes con el máximo conjunto de 5 h al día.' : `Si reorganizas desde hoy, el nuevo máximo será ${formatDuration(remainingSchedule.dailyMinutes)} al día. El estudio anterior se conserva.`}</p>}
        <div className="studonium-planner-actions">{pendingToday > 0 && <button type="button" className="studonium-planner-primary" onClick={() => onStudy(plan.id)}>Estudiar hoy · {formatRemaining(pendingToday)}</button>}{done < planTotal(plan) && <button type="button" className="studonium-planner-secondary" onClick={() => reorganize(plan.id)}>Reorganizar pendientes desde hoy</button>}</div>
      </article>;
    })}</div>
    <p className="studonium-planner-help">Todo se guarda en este navegador. Las sesiones de Focus duran de 10 min a 2 h 0 min; puedes repartir cada objetivo diario en varias sesiones.</p>
  </section>;
}
