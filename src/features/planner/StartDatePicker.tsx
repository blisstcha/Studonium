import { useEffect, useRef, useState } from 'react';
import { formatFullDate, formatMonth, getMonthDays, moveMonth, startOfMonth, WEEKDAYS } from '../calendar/calendar.dates';
import { dayKey, validStartDate } from './planner.engine';

export default function StartDatePicker({ value, onChange }: { value: string; onChange: (date: string) => void }) {
  const [open, setOpen] = useState(false);
  const [today, setToday] = useState(() => dayKey(new Date()));
  const [month, setMonth] = useState(() => startOfMonth(new Date()));
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const refresh = () => setToday(dayKey(new Date()));
    const interval = window.setInterval(refresh, 30_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.clearInterval(interval); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, []);

  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, [open]);

  function show() {
    const now = dayKey(new Date());
    setToday(now);
    setMonth(startOfMonth(new Date(`${value >= now ? value : now}T12:00:00`)));
    setOpen(true);
  }

  return <div className="studonium-start-date">
    <span id="planner-start-label">Empiezo a estudiar</span>
    <button type="button" className="studonium-start-date-trigger" aria-labelledby="planner-start-label planner-start-value" aria-haspopup="dialog" aria-invalid={!validStartDate(value, today)} onClick={show}><span id="planner-start-value">{formatFullDate(new Date(`${value}T12:00:00`))}</span><span aria-hidden="true">▦</span></button>
    {open && <dialog ref={dialogRef} className="studonium-start-date-dialog" aria-labelledby="planner-date-title" aria-describedby="planner-date-help" onCancel={(event) => { event.preventDefault(); setOpen(false); }}>
      <div className="studonium-start-date-heading"><h2 id="planner-date-title">Elige el día de inicio</h2><button type="button" aria-label="Cerrar calendario de inicio" onClick={() => setOpen(false)}>×</button></div>
      <p id="planner-date-help">Puedes empezar hoy o cualquier día posterior. Los días anteriores están bloqueados.</p>
      <div className="studonium-start-date-month"><button type="button" aria-label="Mes anterior de inicio" disabled={dayKey(month).slice(0, 7) <= today.slice(0, 7)} onClick={() => setMonth(moveMonth(month, -1))}>‹</button><strong aria-live="polite">{formatMonth(month)}</strong><button type="button" aria-label="Mes siguiente de inicio" disabled={dayKey(month) >= '2100-12-01'} onClick={() => setMonth(moveMonth(month, 1))}>›</button></div>
      <div className="studonium-start-date-week" aria-hidden="true">{WEEKDAYS.map((day) => <span key={day}>{day}</span>)}</div>
      <div className="studonium-start-date-days" role="group" aria-label="Días disponibles para empezar">{getMonthDays(month).map((day) => {
        const key = dayKey(day);
        const disabled = !validStartDate(key, today) || key > '2100-12-30';
        return <button key={key} type="button" disabled={disabled} aria-label={formatFullDate(day)} aria-pressed={key === value} aria-current={key === today ? 'date' : undefined} className={day.getMonth() === month.getMonth() ? '' : 'is-outside'} onClick={() => { if (validStartDate(key)) { onChange(key); setOpen(false); } else setToday(dayKey(new Date())); }}>{day.getDate()}</button>;
      })}</div>
      <button type="button" className="studonium-start-date-today" onClick={() => { onChange(dayKey(new Date())); setOpen(false); }}>Empezar hoy</button>
    </dialog>}
  </div>;
}
