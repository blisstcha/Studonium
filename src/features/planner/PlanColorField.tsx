import { EVENT_COLORS } from '../calendar/calendar.types';

export default function PlanColorField({ label, value, onChange }: { label: string; value: string; onChange: (color: string) => void }) {
  return (
    <fieldset className="studonium-plan-color-field">
      <legend>{label}</legend>
      <div className="studonium-plan-colors">
        {EVENT_COLORS.map((color) => <button key={color.value} type="button" aria-label={`${color.name} para el plan`}
          aria-pressed={value.toLowerCase() === color.value.toLowerCase()} style={{ backgroundColor: color.value }} onClick={() => onChange(color.value)}>
          {value.toLowerCase() === color.value.toLowerCase() && <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4 10-10" /></svg>}
        </button>)}
        <label className="studonium-plan-custom-color">Otro color<input type="color" value={value} onChange={(event) => onChange(event.target.value)} aria-label={`Elegir un color personalizado: ${label}`} /></label>
      </div>
    </fieldset>
  );
}
