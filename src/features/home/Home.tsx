import { useEffect, useState } from 'react';
import type { PlannerState } from '../planner/planner.types';
import type { FocusTimer } from '../focus/focus.timer';
import { formatCountdown } from '../focus/focus.timer';
import FocusPlanet, { getFocusPlanetStage } from '../focus/FocusPlanet';
import FocusPlanetPicker from '../focus/FocusPlanetPicker';
import type { WalletController } from '../shop/useWallet';
import { studyBuckets } from '../profile/study.statistics';
import { dayKey } from '../planner/planner.engine';
import ReorganizePlanDialog from '../planner/ReorganizePlanDialog';
import { formatReminder } from '../calendar/calendar.reminders';
import { formatRemaining } from '../../shared/duration';
import { agendaForDay, examCountdown, overdueStudyPlans, plannedMinutesToday, todayStudyTargets, upcomingExams } from './home.models';
import type { HomeExam } from './home.models';
import { addQuickTask } from './home.storage';
import { useHomeData } from './useHomeData';
import QuickTaskRow from './QuickTaskRow';
import DailyStudyCard from './DailyStudyCard';
import HomeIcon from './HomeIcon';
import './home.css';

interface HomeProps {
  planner: PlannerState;
  focus: FocusTimer | null;
  planetId: string;
  onOpenFocus: () => void;
  onStudy: (id: string) => void;
  onOpenAgenda: (date?: string, eventId?: string) => void;
  onOpenPlan: (id: string) => void;
  wallet: WalletController;
}
const DATE = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
function dateLabel(date: string) { return DATE.format(new Date(`${date}T12:00:00`)); }

function ExamRow({ exam, today, onOpenPlan, onOpenAgenda }: { exam: HomeExam; today: string; onOpenPlan: HomeProps['onOpenPlan']; onOpenAgenda: HomeProps['onOpenAgenda'] }) {
  return <li className="studonium-home-exam" style={{ borderLeftColor: exam.color }}>
    <div className="studonium-home-exam-heading"><strong>{exam.name}</strong><span className="studonium-home-countdown">{examCountdown(exam.date, today)}</span></div>
    <div className="studonium-home-exam-meta"><p>{exam.subject || 'Sin asignatura'} · <time dateTime={exam.date}>{dateLabel(exam.date)}</time></p>{!exam.plan && <button type="button" className="studonium-home-text-button" aria-label={`Ver examen ${exam.name} en Agenda`} onClick={() => onOpenAgenda(exam.date, exam.event?.id)}>Ver examen</button>}</div>
    {exam.plan && <div className="studonium-home-exam-progress"><div className="studonium-home-progress" role="progressbar" aria-label={`Progreso de ${exam.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={exam.progress}><span style={{ width: `${exam.progress}%`, backgroundColor: exam.color }} /></div><span>{exam.progress} %</span><button type="button" className="studonium-home-text-button" aria-label={`Ver plan de ${exam.name}`} onClick={() => onOpenPlan(exam.plan!.id)}>Ver plan</button></div>}
  </li>;
}

export default function Home({ planner, focus, planetId, onOpenFocus, onStudy, onOpenAgenda, onOpenPlan, wallet }: HomeProps) {
  const { now, home, calendar, activity } = useHomeData();
  const today = dayKey(now);
  const [newTask, setNewTask] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [reorganizing, setReorganizing] = useState<string | null>(null);
  const [choosingPlanet, setChoosingPlanet] = useState(false);
  useEffect(() => {
    if (focus?.phase === 'ready' || focus?.phase === 'completed') setChoosingPlanet(false);
  }, [focus?.phase]);
  const exams = upcomingExams(calendar.events, planner.data, today);
  const agenda = agendaForDay(calendar.events, today);
  const tasks = home.data.tasks.filter((task) => task.date === today);
  const oldTasks = home.data.tasks.filter((task) => task.date < today && !task.completed).sort((a, b) => a.date.localeCompare(b.date));
  const oldEvents = calendar.events.filter((event) => event.type === 'task' && !event.completed && event.date < today).sort((a, b) => a.date.localeCompare(b.date));
  const oldPlans = overdueStudyPlans(planner.data, today);
  const nextTarget = todayStudyTargets(planner.data, today)[0];
  const planned = plannedMinutesToday(planner.data, today);
  const coveredByAdvance = !planner.error && planned === 0 && home.data.dailyGoalMinutes === null && planner.data.plans.some((plan) => !plan.archived && plan.days.some((day) => day.date === today && !day.archived));
  const goal = home.error ? null : home.data.dailyGoalMinutes ?? (planned > 0 && !planner.error ? planned : null);
  const studied = activity.error || planner.error ? null : studyBuckets(activity.sessions, planner.data.runs).get(today) ?? 0;
  const active = focus?.phase === 'running' || focus?.phase === 'paused';
  const focusProgress = focus ? Math.min(100, Math.max(0, (1 - focus.remainingMs / focus.durationMs) * 100)) : 0;
  const errors = [...new Set([home.error, calendar.error, activity.error, planner.error, error].filter(Boolean))];
  const overdueCount = oldTasks.length + oldEvents.length + oldPlans.length;

  function perform(action: () => void): boolean {
    try { action(); setError(''); setMessage(''); return true; }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'No se ha podido guardar el cambio.'); return false; }
  }

  return <section className="studonium-home" aria-label="Tu organización diaria">
    <p className="studonium-home-date"><time dateTime={today}>{new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).format(now)}</time></p>
    {errors.map((text) => <p key={text} className="studonium-home-error" role="alert">{text}</p>)}
    {message && <p className="studonium-home-message" role="status">{message}</p>}
    <div className="studonium-home-grid">
      <section className="card studonium-home-card studonium-home-agenda" aria-labelledby="home-agenda-title">
        <div className="studonium-home-card-heading"><h2 id="home-agenda-title"><HomeIcon name="agenda" />Agenda</h2><button type="button" className="studonium-home-text-button" onClick={() => onOpenAgenda()}>Ver agenda</button></div>
        {calendar.error ? <p className="studonium-home-empty">Agenda no disponible.</p> : agenda.length > 0 ? <><h3>Hoy</h3><ul className="studonium-home-day-events">{agenda.map(({ event, reminderOnly, reminderToday }) => <li key={event.id}><button type="button" onClick={() => onOpenAgenda(event.date, event.id)}><span className="studonium-home-event-dot" style={{ backgroundColor: event.color }} /><span><strong>{event.title}</strong><small>{reminderOnly ? `Recordatorio · ${dateLabel(event.date)}` : event.allDay ? 'Todo el día' : `${event.startTime}–${event.endTime}`}{reminderToday && !reminderOnly ? ` · Aviso: ${formatReminder(event.reminderSeconds)}` : ''}</small></span></button></li>)}</ul></> : exams.length > 0 && <p className="studonium-home-empty">Sin eventos hoy.</p>}
        <h3>Próximos exámenes</h3>
        {exams.length ? <><ul className="studonium-home-exams">{exams.slice(0, 3).map((exam) => <ExamRow key={exam.id} exam={exam} today={today} onOpenPlan={onOpenPlan} onOpenAgenda={onOpenAgenda} />)}</ul>{exams.length > 3 && <details className="studonium-home-more"><summary>Ver {exams.length - 3} exámenes más</summary><ul className="studonium-home-exams">{exams.slice(3).map((exam) => <ExamRow key={exam.id} exam={exam} today={today} onOpenPlan={onOpenPlan} onOpenAgenda={onOpenAgenda} />)}</ul></details>}</>
          : <p className="studonium-home-empty">{calendar.error || planner.error ? 'No se han podido consultar todos tus exámenes.' : agenda.length ? 'No tienes exámenes próximos.' : 'No tienes eventos ni exámenes próximos.'}</p>}
      </section>

      <section className="card studonium-home-card studonium-home-focus" aria-labelledby="home-focus-title">
        <div className="studonium-home-card-heading"><h2 id="home-focus-title"><HomeIcon name="focus" />Focus</h2>{active && <span className="studonium-home-session-state">{focus.phase === 'paused' ? 'En pausa' : 'En marcha'}</span>}</div>
        <div className="studonium-home-focus-summary">
          <button type="button" className="studonium-home-focus-dial studonium-home-planet-button" aria-label="Cambiar planeta de Focus" aria-haspopup="dialog" onClick={() => setChoosingPlanet(true)}><svg viewBox="0 0 280 280" className="studonium-focus-ring" aria-hidden="true"><circle className="studonium-focus-ring-track" cx="140" cy="140" r="120" /><circle className="studonium-focus-ring-progress" cx="140" cy="140" r="120" strokeDasharray={2 * Math.PI * 120} strokeDashoffset={2 * Math.PI * 120 * (1 - focusProgress / 100)} /></svg><FocusPlanet stage={getFocusPlanetStage(focusProgress)} planetId={planetId} /></button>
          <div><p>¡Gana experiencia estudiando!</p><span className="studonium-home-muted" aria-live="off">{active ? formatCountdown(focus.remainingMs) : focus?.phase === 'completed' ? 'Última sesión completada' : 'Sin sesión activa'}</span><button type="button" className="studonium-home-primary" onClick={onOpenFocus}>{active ? 'Continuar sesión' : 'Empezar Focus'}</button></div>
        </div>
        {nextTarget && !planner.error && <div className="studonium-home-next-target"><span>Siguiente objetivo de hoy</span><strong>{nextTarget.title}</strong><p>{nextTarget.plan.name} · {formatRemaining(nextTarget.pending)} pendientes</p><button type="button" className="studonium-home-text-button" onClick={() => active ? onOpenPlan(nextTarget.plan.id) : onStudy(nextTarget.plan.id)}>{active ? 'Ver objetivo' : 'Estudiar objetivo'}</button></div>}
      </section>

      <DailyStudyCard studiedMs={studied} goal={goal} planned={planned} manualGoal={home.data.dailyGoalMinutes !== null} blocked={Boolean(home.error)} coveredByAdvance={coveredByAdvance} perform={perform} />

      <section className="card studonium-home-card studonium-home-tasks" aria-labelledby="home-tasks-title">
        <div className="studonium-home-card-heading"><h2 id="home-tasks-title"><HomeIcon name="tasks" />Tareas pendientes para hoy</h2><span className="studonium-home-task-count" aria-label={`${tasks.filter((task) => task.completed).length} de ${tasks.length} tareas completadas`}>{tasks.filter((task) => task.completed).length}/{tasks.length}</span></div>
        <form className="studonium-home-task-add" onSubmit={(event) => { event.preventDefault(); if (perform(() => addQuickTask(newTask))) setNewTask(''); }}><input aria-label="Nueva tarea rápida" placeholder="Añadir una tarea…" required maxLength={180} disabled={Boolean(home.error)} value={newTask} onChange={(event) => setNewTask(event.target.value)} /><button type="submit" className="studonium-home-primary" disabled={Boolean(home.error)}>Añadir</button></form>
        {tasks.length ? <ul className="studonium-home-quick-list">{tasks.map((task) => <QuickTaskRow key={task.id} task={task} perform={perform} />)}</ul> : <p className="studonium-home-empty">{home.error ? 'Tus tareas no están disponibles.' : 'No tienes tareas rápidas para hoy.'}</p>}
      </section>
    </div>

    {overdueCount > 0 && <section className="card studonium-home-card studonium-home-overdue" aria-labelledby="home-overdue-title">
      <div className="studonium-home-card-heading"><h2 id="home-overdue-title">Pendientes atrasados</h2><span className="studonium-home-task-count">{overdueCount}</span></div>
      <div className="studonium-home-overdue-grid">
        {oldTasks.length > 0 && <ul className="studonium-home-quick-list">{oldTasks.map((task) => <QuickTaskRow key={task.id} task={task} overdue perform={perform} />)}</ul>}
        {oldEvents.length > 0 && <ul className="studonium-home-overdue-list">{oldEvents.map((event) => <li key={event.id}><span className="studonium-home-origin origin-agenda">Agenda · {dateLabel(event.date)}</span><strong>{event.title}</strong><button type="button" className="studonium-home-text-button" aria-label={`Gestionar tarea de Agenda ${event.title}`} onClick={() => onOpenAgenda(event.date, event.id)}>Gestionar en Agenda</button></li>)}</ul>}
        {oldPlans.length > 0 && <ul className="studonium-home-overdue-list">{oldPlans.map(({ plan, pending, title, days }) => <li key={plan.id}><span className="studonium-home-origin origin-plan">Plan de examen · {days} {days === 1 ? 'objetivo' : 'objetivos'}</span><strong>{title}</strong><p>{plan.name} · {formatRemaining(pending)} pendientes</p><div className="studonium-home-actions"><button type="button" className="studonium-home-text-button" aria-label={`Ver plan atrasado de ${plan.name}`} onClick={() => onOpenPlan(plan.id)}>Ver plan</button><button type="button" className="studonium-home-secondary" aria-label={`Reorganizar pendientes de ${plan.name}`} onClick={() => setReorganizing(plan.id)}>Reorganizar pendientes</button></div>
        </li>)}</ul>}
      </div>
    </section>}
    {reorganizing && <ReorganizePlanDialog planId={reorganizing} onClose={() => setReorganizing(null)} onDone={() => setMessage('Pendientes reorganizados. El estudio anterior se conserva.')} />}
    {choosingPlanet && <FocusPlanetPicker wallet={wallet} onClose={() => setChoosingPlanet(false)} />}
  </section>;
}
