import { useState } from 'react';

export default function DurationField({ label, value, onChange }: { label: string; value: number; onChange: (minutes: number) => void }) {
  const [emptyHours, setEmptyHours] = useState(false);
  return (
    <fieldset className="studonium-duration-field">
      <legend>{label}</legend>
      <label>Horas<input type="text" inputMode="numeric" pattern="[0-9]*" maxLength={3}
        value={emptyHours ? '' : String(Math.floor(value / 60))}
        onChange={(event) => {
          const text = event.target.value;
          if (!/^\d*$/.test(text)) return;
          setEmptyHours(text === '');
          onChange(Number(text) * 60 + value % 60);
        }} onBlur={() => setEmptyHours(false)} /></label>
      <label>Minutos<select value={value % 60} onChange={(e) => onChange(Math.floor(value / 60) * 60 + Number(e.target.value))}>{[0, 10, 20, 30, 40, 50].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
    </fieldset>
  );
}
