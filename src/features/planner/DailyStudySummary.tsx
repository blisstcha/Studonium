import { formatDuration } from '../../shared/duration';

export default function DailyStudySummary({ minutes, detail, showAdvice = false }: { minutes: number | null; detail: string; showAdvice?: boolean }) {
  return (
    <section className="studonium-daily-summary" aria-label="Horas máximas de estudio diarias según tu plan">
      <p className="studonium-daily-summary-title">Horas máximas de estudio diarias según tu plan</p>
      <div className="studonium-daily-summary-value">
        <svg width="27" height="27" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
        <strong>{minutes === null ? 'Pendiente de calcular' : formatDuration(minutes)}</strong>
        {minutes !== null && <span>al día, como máximo</span>}
      </div>
      <p className="studonium-daily-summary-detail">{detail}</p>
      {showAdvice && <p className="studonium-daily-summary-advice">Si quieres estudiar menos horas al día, reduce las horas totales de estudio.</p>}
    </section>
  );
}
