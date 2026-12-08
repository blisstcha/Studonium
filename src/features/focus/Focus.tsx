import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { FOCUS_MINUTE_STEP, formatCountdown, MAX_FOCUS_MINUTES, MIN_FOCUS_MINUTES } from './focus.timer';
import type { FocusTimer } from './focus.timer';
import { useTrackedFocus } from './useTrackedFocus';
import FocusPlanet, { getFocusPlanetStage } from './FocusPlanet';
import FocusPlanetPicker from './FocusPlanetPicker';
import { getPlanet } from '../planets/planets.catalog';
import type { WalletController } from '../shop/useWallet';
import type { StudySession } from '../profile/activity.storage';
import type { CreditMode, PlannerState } from '../planner/planner.types';
import { useCalendarEvents } from '../calendar/calendar.storage';
import { eventStudyTarget, formatDedicatedTime, planStudyTarget, targetStudyMs } from '../study/study.targets';
import { credited, dayKey, dayPending, MINUTE, planTotal, topicsForRange } from '../planner/planner.engine';
import { formatDuration, formatRemaining } from '../../shared/duration';
import './focus.css';
import '../planner/planner.css';

const labels = {
  ready: 'Tu momento de calma empieza aquí.',
  running: 'Un paso, una idea, un minuto a la vez.',
  paused: 'Respira. Tu tiempo de estudio está en pausa.',
  completed: '¡Sesión completada! Ahora, un descanso merecido.',
};

interface FocusProps {
  onSessionCompleted: (session: StudySession) => void;
  planner: PlannerState;
  selectedPlanId: string;
  onSelectPlan: (id: string) => void;
  selectedEventId: string;
  onSelectEvent: (id: string) => void;
  onTargetChange?: (eventId: string | null) => void;
  onBusyChange: (busy: boolean) => void;
  planetId: string;
  wallet: WalletController;
  onTimerChange?: (timer: FocusTimer) => void;
}
export default function Focus({ onSessionCompleted, planner, selectedPlanId, onSelectPlan, selectedEventId, onSelectEvent, onTargetChange, onBusyChange, planetId, wallet, onTimerChange }: FocusProps) {
  const calendar = useCalendarEvents();
  const [minutesInput, setMinutesInput] = useState('30');
  const [confirmReset, setConfirmReset] = useState(false);
  const [planetPickerOpen, setPlanetPickerOpen] = useState(false);
  const [creditMode, setCreditMode] = useState<CreditMode>('daily');
  const tracked = useTrackedFocus((session) => {
    setPlanetPickerOpen(false);
    onSessionCompleted(session);
  });
  const { timer, warning: historyWarning } = tracked;
  useEffect(() => { onTimerChange?.(timer); }, [timer, onTimerChange]);
  const minutes = Number(minutesInput);
  const locked = timer.phase === 'running' || timer.phase === 'paused';
  useEffect(() => onBusyChange(locked), [locked, onBusyChange]);
  const displayMs = timer.phase === 'ready' ? minutes * MINUTE : timer.remainingMs;
  const progress = Math.min(100, Math.max(0, (1 - timer.remainingMs / timer.durationMs) * 100));
  const planetStage = getFocusPlanetStage(progress);
  const planet = getPlanet(planetId);
  const studiedMinutes = Math.floor((timer.durationMs - timer.remainingMs) / MINUTE);
  const circumference = 2 * Math.PI * 120;
  const today = dayKey(new Date());
  const selectedPlan = planner.data.plans.find((plan) => plan.id === selectedPlanId);
  const run = planner.data.runs.find((item) => item.id === tracked.runId);
  useEffect(() => { onTargetChange?.(locked ? run?.studyTarget?.eventId ?? null : null); }, [locked, run?.studyTarget?.eventId, onTargetChange]);
  const runCredit = run?.days.reduce((sum, day) => sum + day.creditedMs, 0) ?? 0;
  const runExtra = run?.days.reduce((sum, day) => sum + day.studiedMs - day.creditedMs, 0) ?? 0;
  const availablePlans = planner.data.plans.filter((plan) => !plan.archived && plan.examDate > today && planTotal(plan) > credited(planner.data, plan.id));
  const selectedEvent = calendar.events.find((event) => event.id === selectedEventId && event.type !== 'event');
  const selectableEvents = calendar.events.filter((event) => event.type !== 'event' &&
    (event.id === selectedEventId || !availablePlans.some((plan) => plan.calendarEventId === event.id || event.planId === plan.id)));
  const selectedValue = selectedPlanId ? `plan:${selectedPlanId}` : selectedEventId ? `event:${selectedEventId}` : '';
  const target = locked && run?.studyTarget ? run.studyTarget : selectedPlan ? planStudyTarget(selectedPlan, calendar.events) : selectedEvent ? eventStudyTarget(selectedEvent) : null;
  const dedicated = target ? targetStudyMs(planner.data, calendar.events, target) : 0;
  const selectedPlanActive = selectedPlan && !selectedPlan.archived && selectedPlan.examDate > today;
  const pendingToday = selectedPlanActive ? dayPending(planner.data, selectedPlan, today) : 0;
  const totalPending = selectedPlan ? Math.max(0, planTotal(selectedPlan) - credited(planner.data, selectedPlan.id)) : 0;
  const pending = selectedPlanActive ? creditMode === 'advance' ? totalPending : pendingToday : 0;
  const nextTopics = selectedPlan ? topicsForRange(selectedPlan, credited(planner.data, selectedPlan.id), Math.min(pending, minutes * MINUTE)).join(' → ') : '';
  const selectionAvailable = selectedPlanId ? creditMode === 'daily' || Boolean(selectedPlanActive && totalPending > 0) : !selectedEventId || Boolean(selectedEvent);
  const freeAfterDaily = Boolean(selectedPlanId && creditMode === 'daily' && pendingToday <= 0);
  function beginSession(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const planId = freeAfterDaily ? null : selectedPlanId || null;
    if (tracked.begin(minutes, planId, selectedPlanId ? creditMode : 'daily', target?.eventId)) setConfirmReset(false);
  }
  function resetSession() { if (tracked.reset()) { setMinutesInput(String(timer.durationMs / MINUTE)); setConfirmReset(false); } }
  return (
    <section className="studonium-focus" aria-labelledby="focus-title">
      <header className="studonium-focus-heading">
        <div>
          <p className="studonium-focus-eyebrow">UN POQUITO DE CALMA, UN MONTÓN DE POSIBILIDADES</p>
          <h1 id="focus-title">Tu momento <span>focus.</span></h1>
          <p>El mundo puede esperar. Este ratito es para ti.</p>
        </div>
        <span className="studonium-focus-sticker">one thing at a time ♡</span>
      </header>

      <div className="studonium-focus-layout">
        <section className="studonium-focus-clock-card" aria-label="Temporizador de concentración">
          <div className="studonium-focus-clock-top">
            <span className="studonium-focus-mode">✧ ESPACIO DE CONCENTRACIÓN</span>
            <span className={`studonium-focus-status is-${timer.phase}`}>
              {timer.phase === 'ready' ? 'A tu ritmo' : timer.phase === 'running' ? 'En marcha' : timer.phase === 'paused' ? 'En pausa' : 'Lo conseguiste'}
            </span>
          </div>

          <div className="studonium-focus-dial">
            <span className="studonium-focus-spark spark-left" aria-hidden="true">✦</span>
            <svg viewBox="0 0 280 280" className="studonium-focus-ring" aria-hidden="true">
              <circle className="studonium-focus-ring-track" cx="140" cy="140" r="120" />
              <circle className="studonium-focus-ring-progress" cx="140" cy="140" r="120"
                strokeDasharray={circumference}
                strokeDashoffset={circumference * (1 - progress / 100)} />
            </svg>
            <button type="button" className="studonium-focus-planet-button" aria-label={`Cambiar planeta de Focus. Actual: ${planet.name}`} title="Cambiar planeta" aria-haspopup="dialog" onClick={() => setPlanetPickerOpen(true)}>
              <FocusPlanet stage={planetStage} planetId={planet.id} />
            </button>
            <span className="studonium-focus-spark spark-right" aria-hidden="true">✧</span>
          </div>

          <div className="studonium-focus-countdown">
            <span className="studonium-focus-time" role="timer" aria-label="Tiempo restante" aria-live="off">
              {formatCountdown(displayMs)}
            </span>
            <span className="studonium-focus-time-label" aria-live="polite">{planet.name} · Etapa {planetStage + 1} de 3 · {planet.stages[planetStage].label}</span>
          </div>

          <p className="studonium-focus-encouragement" role="status">{labels[timer.phase]}</p>
          {historyWarning && <div className="studonium-focus-history-warning" role="alert"><p>{historyWarning}</p><button type="button" className="studonium-focus-secondary" onClick={tracked.retry}>Reintentar guardado</button></div>}

          {locked && (
            <div className="studonium-focus-controls">
              <button type="button" className="studonium-focus-primary" onClick={() => {
                setConfirmReset(false);
                tracked.pauseOrResume();
              }}>
                {timer.phase === 'running' ? 'Ⅱ Pausar' : '▷ Continuar'}
              </button>
              <button type="button" className="studonium-focus-secondary" aria-expanded={confirmReset}
                aria-controls={confirmReset ? 'focus-reset-confirm' : undefined}
                onClick={() => setConfirmReset((current) => !current)}>
                ↺ Reiniciar
              </button>
            </div>
          )}

          {confirmReset && (
            <div id="focus-reset-confirm" className="studonium-focus-reset" role="group" aria-label="Confirmar reinicio">
              <p>¿Volver a empezar? El tiempo ya estudiado se conserva en tu perfil y en el plan. Solo se reinicia la cuenta atrás; esta sesión no contará como completada.</p>
              <button type="button" className="studonium-focus-secondary" onClick={() => setConfirmReset(false)}>Cancelar</button>
              <button type="button" className="studonium-focus-primary" onClick={resetSession}>Sí, reiniciar</button>
            </div>
          )}

          <div className="studonium-focus-session-summary">
            <span><strong>{formatDuration(timer.phase === 'ready' ? 0 : studiedMinutes)}</strong> de concentración</span>
            <span><strong>{Math.floor(progress)} %</strong> del objetivo</span>
          </div>
        </section>

        <aside className="studonium-focus-side">
          <form className="studonium-focus-settings" onSubmit={beginSession}>
            <label className="studonium-focus-duration-label" htmlFor="focus-minutes">Duración de la sesión</label>
            <div className="studonium-focus-duration-controls">
              <select id="focus-minutes" value={minutesInput} disabled={locked} onChange={(event) => setMinutesInput(event.target.value)}>{Array.from({ length: (MAX_FOCUS_MINUTES - MIN_FOCUS_MINUTES) / FOCUS_MINUTE_STEP + 1 }, (_, index) => MIN_FOCUS_MINUTES + index * FOCUS_MINUTE_STEP).map((value) => <option key={value} value={value}>{formatDuration(value)}</option>)}</select>
            </div>
            {(!selectedEventId && availablePlans.length > 0 || selectedPlan) &&
              <div className="studonium-focus-credit-mode"><label><input type="checkbox" checked={creditMode === 'advance'} disabled={locked} onChange={(event) => setCreditMode(event.target.checked ? 'advance' : 'daily')} /><span>Cuando termines tu sesión diaria, ¿quieres adelantar horas del plan?</span></label><p>{!selectedPlanId ? creditMode === 'advance' ? 'Elige un plan para aplicar el tiempo adicional.' : 'Esta sesión cuenta como estudio libre.' : creditMode === 'advance' ? 'El tiempo adicional se aplica a los siguientes objetivos del plan.' : 'El tiempo que supere el objetivo de hoy cuenta como estudio libre.'}</p></div>
            }
            <label className="studonium-focus-plan-select" htmlFor="focus-study-target">Estudiar para</label>
            <select id="focus-study-target" className="studonium-focus-target-select" value={selectedValue} disabled={locked} onChange={(event) => {
              const value = event.target.value;
              if (value.startsWith('plan:')) onSelectPlan(value.slice(5));
              else { setCreditMode('daily'); onSelectEvent(value.startsWith('event:') ? value.slice(6) : ''); }
            }}>
              <option value="">Estudio libre</option>
              {availablePlans.length > 0 && <optgroup label="Planes de estudio">{availablePlans.map((plan) => <option key={plan.id} value={`plan:${plan.id}`}>{plan.name} · {creditMode === 'advance' ? 'Plan' : 'Hoy'}: {formatRemaining(creditMode === 'advance' ? planTotal(plan) - credited(planner.data, plan.id) : dayPending(planner.data, plan, today))} pendiente</option>)}</optgroup>}
              {selectableEvents.some((event) => event.type === 'exam') && <optgroup label="Exámenes de Agenda">{selectableEvents.filter((event) => event.type === 'exam').map((event) => <option key={event.id} value={`event:${event.id}`}>{event.title}</option>)}</optgroup>}
              {selectableEvents.some((event) => event.type === 'task') && <optgroup label="Tareas de Agenda">{selectableEvents.filter((event) => event.type === 'task').map((event) => <option key={event.id} value={`event:${event.id}`}>{event.title}{event.completed ? ' · Completada' : ''}</option>)}</optgroup>}
              {selectedPlan && !availablePlans.some((plan) => plan.id === selectedPlan.id) && <option value={`plan:${selectedPlan.id}`} disabled>{selectedPlan.name} · {locked ? 'Sesión en curso' : 'Registro de estudio'}</option>}
              {!selectedPlanId && selectedEventId && !selectedEvent && <option value={`event:${selectedEventId}`} disabled>{run?.studyTarget?.title ?? 'Elemento fuera de Agenda'}</option>}
            </select>
            {target && <div className="studonium-focus-target-summary"><strong>{target.title}</strong><span>{target.type === 'exam' ? 'Examen' : 'Tarea'} · Tiempo dedicado: {planner.error ? 'No disponible' : formatDedicatedTime(dedicated)}</span></div>}
            {calendar.error && <p className="studonium-focus-help" role="alert">{calendar.error}</p>}
            {selectedPlan && <div className="studonium-focus-plan-summary"><strong>{selectedPlan.name}</strong>{freeAfterDaily ? <p>{locked && run?.planId ? 'Objetivo de hoy cubierto; el resto cuenta como estudio libre.' : 'Sin objetivo pendiente hoy: esta sesión cuenta como estudio libre.'}</p> : <p>{creditMode === 'advance' ? 'Pendiente del plan' : 'Hoy queda'}: {formatRemaining(pending)}{nextTopics && ` · ${nextTopics}`}</p>}{locked && <p>Esta sesión: {formatDuration(Math.floor(runCredit / MINUTE))} al plan{runExtra > 0 && ` · ${formatDuration(Math.floor(runExtra / MINUTE))} de estudio libre`}.</p>}{pending > 0 && pending < MIN_FOCUS_MINUTES * MINUTE && <p>Puedes completar lo pendiente durante una sesión de 10 min. Si paras antes, el tiempo efectivo también queda guardado.</p>}</div>}
            {!locked && !selectionAvailable && <p className="studonium-focus-help" role="status">Este elemento no está disponible en esta modalidad. Elige otro examen, tarea o estudio libre.</p>}
            {planner.error && <p role="alert" className="studonium-planner-error">{planner.error}</p>}
            {locked && <p className="studonium-focus-help">La duración se mantiene durante la sesión.</p>}
            {!locked && <button type="submit" className="studonium-focus-primary studonium-focus-start" disabled={!selectionAvailable || Boolean(planner.error)}>
              {timer.phase === 'completed' ? '▷ Empezar otra sesión' : '▷ Empezar mi sesión'}
            </button>}
          </form>

        </aside>
      </div>

      <p className="studonium-focus-footnote">Las pausas no suman. El tiempo real se guarda cada segundo, al pausar y al salir. Si recargas, se detiene la sesión en curso y su progreso guardado se conserva. Solo las sesiones terminadas suman una sesión completada.</p>
      {planetPickerOpen && <FocusPlanetPicker wallet={wallet} onClose={() => setPlanetPickerOpen(false)} />}
    </section>
  );
}
