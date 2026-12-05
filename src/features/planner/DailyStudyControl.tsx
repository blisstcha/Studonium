import { useId } from 'react';
import type { KeyboardEvent } from 'react';
import { formatDuration } from '../../shared/duration';

interface DailyStudyControlProps {
  label: string;
  value: number;
  onChange: (minutes: number) => void;
  invalid?: boolean;
}

export default function DailyStudyControl({ label, value, onChange, invalid = false }: DailyStudyControlProps) {
  const id = useId();
  function change(delta: number) {
    const next = value + delta;
    if (next >= 10 && next <= 300) onChange(next);
  }
  function keyboard(event: KeyboardEvent<HTMLSpanElement>, step: number) {
    if (event.key === 'ArrowUp' || event.key === 'ArrowRight') { event.preventDefault(); change(step); }
    else if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') { event.preventDefault(); change(-step); }
    else if (event.key === 'Home') { event.preventDefault(); onChange(10); }
    else if (event.key === 'End') { event.preventDefault(); onChange(300); }
  }
  return (
    <fieldset className={`studonium-daily-control ${invalid ? 'is-invalid' : ''}`} aria-invalid={invalid} aria-describedby={`${id}-help`}>
      <legend>{label}</legend>
      <div className="studonium-daily-control-parts">
        <div className="studonium-daily-control-part">
          <div className="studonium-daily-pill">
            <button type="button" aria-label="Restar una hora" disabled={value - 60 < 10} onClick={() => change(-60)}>‹</button>
            <span role="spinbutton" tabIndex={0} aria-label="Horas diarias" aria-valuemin={0} aria-valuemax={5} aria-valuenow={Math.floor(value / 60)} aria-valuetext={formatDuration(value)} onKeyDown={(event) => keyboard(event, 60)}>{Math.floor(value / 60)}</span>
            <button type="button" aria-label="Añadir una hora" disabled={value + 60 > 300} onClick={() => change(60)}>›</button>
          </div>
          <span className="studonium-daily-unit">h</span>
        </div>
        <div className="studonium-daily-control-part">
          <div className="studonium-daily-pill">
            <button type="button" aria-label="Restar diez minutos diarios" disabled={value <= 10} onClick={() => change(-10)}>‹</button>
            <span role="spinbutton" tabIndex={0} aria-label="Minutos diarios" aria-valuemin={0} aria-valuemax={50} aria-valuenow={value % 60} aria-valuetext={formatDuration(value)} onKeyDown={(event) => keyboard(event, 10)}>{String(value % 60).padStart(2, '0')}</span>
            <button type="button" aria-label="Añadir diez minutos diarios" disabled={value >= 300} onClick={() => change(10)}>›</button>
          </div>
          <span className="studonium-daily-unit">min</span>
        </div>
      </div>
      <p id={`${id}-help`} className="studonium-daily-bounds">Mínimo 10 min <span>·</span> Máximo 5 h 00 min</p>
    </fieldset>
  );
}
