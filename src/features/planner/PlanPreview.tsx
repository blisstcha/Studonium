import { useMemo, useState } from 'react';
import { MINUTE, topicsForRange } from './planner.engine';
import { getPlanColor } from './planner.colors';
import type { ExamPlan, PlanDay } from './planner.types';
import { formatDuration } from '../../shared/duration';
import './planner.preview.css';

const PAGE_SIZE = 14;
const DATE_FORMAT = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
function dateLabel(date: string) { return DATE_FORMAT.format(new Date(`${date}T12:00:00`)); }

export function pendingPreviewDays(days: PlanDay[]): PlanDay[] {
  return days.flatMap((day) => {
    const minutes = Math.max(0, day.minutes - (day.creditBaseMs ?? 0) / MINUTE);
    return minutes > 0.000001 ? [{ ...day, minutes }] : [];
  });
}

function PreviewPager({ page, pages, days, onChange, position }: { page: number; pages: number; days: PlanDay[]; onChange: (page: number) => void; position: string }) {
  if (pages <= 1) return null;
  return (
    <div className="studonium-preview-pagination" role="group" aria-label={`Paginación ${position} de la vista previa`}>
      <button type="button" disabled={page === 0} onClick={() => onChange(page - 1)}>‹ Anterior</button>
      <label>Página<select value={page} onChange={(event) => onChange(Number(event.target.value))}>
        {Array.from({ length: pages }, (_, index) => <option key={index} value={index}>{index + 1} de {pages} · {dateLabel(days[index * PAGE_SIZE].date)}</option>)}
      </select></label>
      <button type="button" disabled={page === pages - 1} onClick={() => onChange(page + 1)}>Siguiente ›</button>
    </div>
  );
}

export default function PlanPreview({ plan, days, intent = 'create', initialOffsetMs = 0 }: { plan: ExamPlan; days: PlanDay[]; intent?: 'create' | 'edit' | 'reorganize'; initialOffsetMs?: number }) {
  const [page, setPage] = useState(0);
  const displayDays = useMemo(() => intent === 'create' ? days : pendingPreviewDays(days), [days, intent]);
  const pages = Math.max(1, Math.ceil(displayDays.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const start = current * PAGE_SIZE;
  const items = useMemo(() => {
    let offset = initialOffsetMs;
    return displayDays.map((day) => { const item = { day, offset }; offset += day.minutes * MINUTE; return item; });
  }, [displayDays, initialOffsetMs]);
  return (
    <div className="studonium-plan-preview">
      <p className="studonium-preview-range" role="status">Mostrando {displayDays.length ? start + 1 : 0}–{Math.min(start + PAGE_SIZE, displayDays.length)} de {displayDays.length} días {intent === 'create' ? 'de estudio' : 'con estudio pendiente'}.</p>
      <PreviewPager page={current} pages={pages} days={displayDays} onChange={setPage} position="superior" />
      <ol className="studonium-planner-preview" start={start + 1}>
        {items.slice(start, start + PAGE_SIZE).map(({ day, offset }) => <li key={day.date} style={{ borderTopColor: getPlanColor(plan) }}>
          <strong><time dateTime={day.date}>{dateLabel(day.date)}</time></strong>
          <span className="studonium-preview-duration">{formatDuration(day.minutes)}</span>
          <span className="studonium-preview-topics">{topicsForRange(plan, offset, day.minutes * MINUTE).join(' → ')}</span>
        </li>)}
      </ol>
      <PreviewPager page={current} pages={pages} days={displayDays} onChange={setPage} position="inferior" />
      <p className="studonium-planner-help">{intent === 'create' ? 'Se añadirán los ' + displayDays.length + ' objetivos a tu agenda al guardar el plan.' : 'Este reparto muestra solo el tiempo pendiente y se aplicará al confirmar. El estudio anterior se conserva.'}</p>
    </div>
  );
}
