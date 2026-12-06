import { credited, dayKey, dayPending, MINUTE, topicsForRange } from './planner.engine';
import { formatDuration, formatRemaining } from '../../shared/duration';
import type { PlannerData } from './planner.types';
import './planner.css';

export default function PlanDayCards({ data, date, onStudy }: { data: PlannerData; date: string; onStudy: (id: string) => void }) {
  return <div className="studonium-plan-day-list">{data.plans.filter((plan) => plan.examDate === date || plan.days.some((day) => day.date === date)).map((plan) => {
    const target = plan.days.find((day) => day.date === date);
    const done = credited(data, plan.id, date);
    const pending = dayPending(data, plan, date);
    const offset = date === dayKey(new Date())
      ? credited(data, plan.id) - done
      : plan.days.filter((day) => day.date < date).reduce((sum, day) => sum + (day.archived ? credited(data, plan.id, day.date) : day.minutes * MINUTE), 0);
    return <article className="studonium-plan-day-card" key={plan.id}>
      <span className="studonium-plan-badge">{plan.examDate === date ? 'EXAMEN' : 'OBJETIVO SIN HORA'}</span>
      <h3>{plan.name}</h3>
      {plan.subject && <p>{plan.subject}</p>}
      {target && <><p>Objetivo: <strong>{formatDuration(target.minutes)}</strong> · Estudiado: {formatDuration(Math.floor(done / MINUTE))}</p><p>{target.archived ? 'Pendiente anterior reorganizado; el estudio realizado se conserva.' : pending > 0 ? `Pendiente: ${formatRemaining(pending)}` : 'Objetivo completado ✓'}</p><p>{topicsForRange(plan, offset, target.minutes * MINUTE).join(' → ')}</p>{!target.archived && pending > 0 && date === dayKey(new Date()) && <button type="button" onClick={() => onStudy(plan.id)}>Estudiar este plan <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10" /></svg></button>}</>}
      {plan.examDate === date && <p>Hoy es tu examen. No se asigna estudio a este día.</p>}
    </article>;
  })}</div>;
}
