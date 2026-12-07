import { useEffect, useId, useRef, useState } from 'react';
import { commitPlanChange, previewPlanReorganization, readPlanner } from './planner.storage';
import type { PlanChangePreview } from './planner.storage';
import { credited, dayKey, MINUTE } from './planner.engine';
import { formatDuration, formatRemaining } from '../../shared/duration';
import PlanPreview from './PlanPreview';
import './reorganize-dialog.css';

interface PreviewState { preview: PlanChangePreview | null; error: string; date: string; offset: number }
function prepare(planId: string): PreviewState {
  const date = dayKey(new Date());
  try {
    const preview = previewPlanReorganization(planId, date);
    const current = readPlanner();
    if (current.error) throw new Error(current.error);
    const offset = credited(current.data, planId);
    return { preview, date, offset, error: '' };
  } catch (caught) {
    return { preview: null, date, offset: 0, error: caught instanceof Error ? caught.message : 'No se ha podido preparar el reparto.' };
  }
}

export default function ReorganizePlanDialog({ planId, onClose, onDone }: {
  planId: string; onClose: () => void; onDone?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [state, setState] = useState(() => prepare(planId));
  const [error, setError] = useState('');
  const preview = state.preview;
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);
  function refresh() { setState(prepare(planId)); setError(''); }
  function confirm() {
    if (!preview) return;
    if (state.date !== dayKey(new Date())) { setError('Ha cambiado el día. Actualiza la vista previa antes de confirmar.'); return; }
    try { commitPlanChange(preview); onDone?.(); onClose(); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'No se ha podido guardar el reparto.'); }
  }
  return <dialog ref={ref} className="studonium-reorganize-dialog" aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header><div><p>REORGANIZAR PENDIENTES</p><h2 id={titleId}>{preview?.plan.name ?? 'Revisar el reparto'}</h2></div><button type="button" className="studonium-reorganize-close" aria-label="Cerrar reorganización" onClick={onClose}>×</button></header>
    <p>Este reparto sustituirá los objetivos pendientes desde hoy. El estudio registrado y el historial se conservan.</p>
    {preview && <>
      <div className="studonium-reorganize-summary"><div><span>Pendiente</span><strong>{formatRemaining(preview.required)}</strong></div><div><span>Máximo diario</span><strong>{formatDuration(preview.dailyMinutes)}</strong></div><div><span>Días pendientes</span><strong>{preview.days.filter((day) => day.minutes * MINUTE - (day.creditBaseMs ?? 0) > 1).length}</strong></div></div>
      {preview.missing > 1 ? <p className="studonium-planner-error">Faltan {formatRemaining(preview.missing)} por repartir. Edita las horas o la fecha del examen antes de reorganizar.</p> : preview.required > 0 ? <PlanPreview plan={preview.plan} days={preview.days} intent="reorganize" initialOffsetMs={state.offset} /> : <p>El estudio previsto ya está completado.</p>}
    </>}
    {(state.error || error) && <p className="studonium-planner-error" role="alert">{state.error || error}</p>}
    <footer><button type="button" className="studonium-planner-secondary" onClick={onClose}>Cancelar</button><button type="button" className="studonium-planner-secondary" onClick={refresh}>Actualizar vista previa</button><button type="button" className="studonium-planner-primary" disabled={!preview || preview.missing > 1 || preview.required <= 0} onClick={confirm}>Confirmar reorganización</button></footer>
  </dialog>;
}
