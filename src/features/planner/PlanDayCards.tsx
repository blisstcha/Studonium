import { useState } from 'react';
import { credited, dayAppliedCredit, dayKey, dayPending, MINUTE, topicsForRange } from './planner.engine';
import { deleteExamPlan } from './planner.storage';
import { getPlanColor } from './planner.colors';
import { formatDuration, formatRemaining } from '../../shared/duration';
import type { ExamPlan, PlannerData } from './planner.types';
import type { CalendarEvent } from '../calendar/calendar.types';
import './planner.css';
import './plan-day-cards.css';

export default function PlanDayCards({ data, date, onStudy, calendarEvents = [], onOpenPlan }: {
  data: PlannerData; date: string; onStudy: (id: string) => void;
  calendarEvents?: CalendarEvent[]; onOpenPlan?: (id: string) => void;
}) {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  function remove(plan: ExamPlan) {
    try {
      deleteExamPlan(plan.id);
      setConfirmId(null);
      setError('');
      setMessage(`Plan «${plan.name}» eliminado de la agenda. El tiempo estudiado se conserva en tu perfil.`);
      document.querySelector<HTMLButtonElement>('.studonium-calendar-day[aria-pressed="true"]')?.focus();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se ha podido eliminar el plan.');
    }
  }
  function cancel(id: string) {
    setConfirmId(null);
    document.getElementById(`plan-delete-${id}`)?.focus();
  }

  return <div className="studonium-plan-day-list">
    {message && <p className="studonium-plan-delete-feedback" role="status">{message}</p>}
    {error && <p className="studonium-planner-error" role="alert">{error}</p>}
    {data.plans.filter((plan) => !plan.archived && (plan.days.some((day) => day.date === date) || (plan.examDate === date && !calendarEvents.some((event) => event.type === 'exam' && (event.planId === plan.id || event.id === plan.calendarEventId))))).map((plan) => {
      const target = plan.days.find((day) => day.date === date);
      const done = target?.archived ? credited(data, plan.id, date) : dayAppliedCredit(data, plan, date);
      const studied = data.runs.filter((run) => run.planId === plan.id).reduce((sum, run) => sum + run.days.filter((day) => day.date === date).reduce((minutes, day) => minutes + day.studiedMs, 0), 0);
      const pending = dayPending(data, plan, date);
      const color = getPlanColor(plan);
      const offset = date === dayKey(new Date())
        ? Math.max(0, credited(data, plan.id) - done)
        : plan.days.filter((day) => day.date < date).reduce((sum, day) => sum + (day.archived ? credited(data, plan.id, day.date) : day.minutes * MINUTE), 0);
      return <article className={`studonium-plan-day-card${target?.archived ? ' is-history' : ''}`} key={plan.id} style={{ borderLeftColor: color, background: target?.archived ? '#faf7fb' : `linear-gradient(135deg, ${color}15, #fffaff)` }}>
        <div className="studonium-plan-day-top">
          <span className="studonium-plan-badge" style={{ backgroundColor: `${color}26` }}>{target?.archived ? 'HISTÓRICO · REORGANIZADO' : plan.examDate === date ? 'EXAMEN' : 'OBJETIVO SIN HORA'}</span>
          <button id={`plan-delete-${plan.id}`} type="button" className="studonium-plan-delete-button"
            aria-label={`Eliminar plan completo ${plan.name}`} aria-expanded={confirmId === plan.id}
            aria-controls={confirmId === plan.id ? `plan-confirm-${plan.id}` : undefined}
            onClick={() => { setConfirmId(confirmId === plan.id ? null : plan.id); setError(''); setMessage(''); }}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M9 6V4h6v2M5 6l1 14h12l1-14M10 10v6M14 10v6" /></svg>
          </button>
        </div>
        {confirmId === plan.id && <div id={`plan-confirm-${plan.id}`} className="studonium-plan-delete-confirm" role="group"
          aria-label={`Confirmar eliminación del plan ${plan.name}`} onKeyDown={(event) => { if (event.key === 'Escape') { event.preventDefault(); cancel(plan.id); } }}>
          <p>¿Eliminar el plan completo? Se quitarán todos sus objetivos y su examen de la agenda. El tiempo estudiado se conserva en tu perfil.</p>
          <div><button autoFocus type="button" onClick={() => cancel(plan.id)}>Cancelar</button><button type="button" onClick={() => remove(plan)}>Sí, eliminar plan</button></div>
        </div>}
        <h3>{plan.name}</h3>
        {plan.subject && <p>{plan.subject}</p>}
        {target && <>
          <p>{target.archived ? 'Objetivo anterior' : 'Objetivo'}: <strong>{formatDuration(target.minutes)}</strong> · Aplicado: {formatRemaining(done)}</p>
          {studied > 0 && <p>Estudiado este día: {formatDuration(Math.floor(studied / MINUTE))}</p>}
          <p>{target.archived ? 'El tiempo pendiente se ha repartido de nuevo. Tu estudio anterior se conserva.' : pending > 0 ? `Pendiente: ${formatRemaining(pending)}` : 'Objetivo cubierto ✓'}</p>
          {!target.archived && <p>{topicsForRange(plan, offset, target.minutes * MINUTE).join(' → ')}</p>}
          {!target.archived && pending > 0 && date === dayKey(new Date()) && <button type="button" onClick={() => onStudy(plan.id)}>Estudiar este plan <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10" /></svg></button>}
        </>}
        {onOpenPlan && <button type="button" className="studonium-plan-manage" onClick={() => onOpenPlan(plan.id)}>Ver o editar plan</button>}
        {plan.examDate === date && <p>Hoy es tu examen. No se asigna estudio a este día.</p>}
      </article>;
    })}
  </div>;
}
