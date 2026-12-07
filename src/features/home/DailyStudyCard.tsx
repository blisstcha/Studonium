import { useState } from 'react';
import DurationField from '../planner/DurationField';
import { formatDuration, formatRemaining } from '../../shared/duration';
import { setDailyGoal } from './home.storage';
import type { HomeAction } from './QuickTaskRow';
import HomeIcon from './HomeIcon';

export default function DailyStudyCard({ studiedMs, goal, planned, manualGoal, blocked, coveredByAdvance = false, perform }: { studiedMs: number | null; goal: number | null; planned: number; manualGoal: boolean; blocked: boolean; coveredByAdvance?: boolean; perform: HomeAction }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(0);
  const targetMs = (goal ?? 0) * 60_000;
  const percent = studiedMs !== null && targetMs > 0 ? Math.min(100, Math.floor(studiedMs / targetMs * 100)) : 0;
  const reached = studiedMs !== null && targetMs > 0 && studiedMs >= targetMs;
  return <section className="card studonium-home-card studonium-home-study" aria-labelledby="home-study-title">
    <div className="studonium-home-card-heading"><h2 id="home-study-title"><HomeIcon name="clock" />Tiempo estudiado hoy</h2><button type="button" className="studonium-home-icon-button" disabled={blocked} aria-label="Editar objetivo diario" onClick={() => { setDraft(goal ? Math.ceil(goal / 10) * 10 : 0); setEditing(true); }}><HomeIcon name="edit" /></button></div>
    <p className="studonium-home-study-total">{studiedMs === null ? 'No disponible' : studiedMs > 0 && studiedMs < 60_000 ? 'Menos de 1 min' : formatDuration(Math.floor(studiedMs / 60_000))}</p>
    {goal !== null && goal > 0 ? <>
      <p className="studonium-home-muted">Objetivo: <strong>{formatDuration(goal)}</strong>{!manualGoal && <span> · Según tus planes de hoy</span>}</p>
      {studiedMs !== null && <><div className="studonium-home-progress" role="progressbar" aria-label="Progreso del objetivo diario" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={`${percent} % del objetivo diario`}><span style={{ width: `${percent}%` }} /></div>
        <p className="studonium-home-study-status">{reached ? 'Objetivo alcanzado' : <><strong>{percent} %</strong><span>Te quedan {formatRemaining(targetMs - studiedMs)}</span></>}</p></>}
    </> : coveredByAdvance && !blocked ? <p className="studonium-home-study-status">Objetivo alcanzado<span>Completado con estudio adelantado</span></p> : <p className="studonium-home-empty">{blocked ? 'Objetivo no disponible.' : <>Sin objetivo diario. <button type="button" className="studonium-home-text-button" onClick={() => { setDraft(0); setEditing(true); }}>Definir objetivo</button></>}</p>}
    {editing && <form className="studonium-home-goal-edit" onSubmit={(event) => { event.preventDefault(); if (perform(() => setDailyGoal(draft))) setEditing(false); }}>
      <DurationField label="Objetivo diario" value={draft} onChange={setDraft} />
      <div className="studonium-home-actions"><button type="submit" className="studonium-home-primary">Guardar objetivo</button><button type="button" className="studonium-home-secondary" onClick={() => setEditing(false)}>Cancelar</button>{manualGoal && planned > 0 && <button type="button" className="studonium-home-text-button" onClick={() => { if (perform(() => setDailyGoal(null))) setEditing(false); }}>Usar los planes de hoy</button>}</div>
    </form>}
  </section>;
}
