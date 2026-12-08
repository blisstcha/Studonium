import { useEffect, useState } from 'react';
import { buildAutomaticSchedule, credited, dayAppliedCredit, dayKey, MINUTE, planTotal, topicProgress, validDay, validStartDate } from './planner.engine.ts';
import type { CreditMode, ExamPlan, FocusRun, PlannerData, PlannerState, StudySlice } from './planner.types';
import { validPlanColor } from './planner.colors.ts';
import { assertEventUnchanged, CALENDAR_KEY, deleteCalendarEvent, isCalendarEvent, notifyCalendarChange, readEvents, requireEvents, saveCalendarEvent, validateEvents } from '../calendar/calendar.storage.ts';
import type { CalendarEvent } from '../calendar/calendar.types';
import { guardedStorageWrite, stableSnapshot, STORAGE_CONFLICT } from '../../shared/local.transaction.ts';
import { eventStudyTarget, isStudyTarget, planStudyTarget } from '../study/study.targets.ts';
import { notifyExamRecords, prepareExamRetention } from '../study/exam-records.storage.ts';

export const PLANNER_KEY = 'studonium.planner.v1';
const CHANGE = 'studonium:planner-changed';
function finite(value: unknown): value is number { return typeof value === 'number' && Number.isFinite(value) && value >= 0; }
function optionalId(value: unknown) { return value === undefined || (typeof value === 'string' && value.length > 0); }
function validPlan(value: unknown): value is ExamPlan {
  if (!value || typeof value !== 'object') return false;
  const p = value as ExamPlan;
  return typeof p.id === 'string' && !!p.id && typeof p.name === 'string' && !!p.name.trim() && p.name.length <= 100 && typeof p.subject === 'string' && p.subject.length <= 80 && (p.color === undefined || validPlanColor(p.color)) &&
    optionalId(p.calendarEventId) && optionalId(p.scheduleRevision) && (p.archived === undefined || typeof p.archived === 'boolean') &&
    validDay(p.startDate) && validDay(p.examDate) && p.startDate < p.examDate && Array.isArray(p.weekdays) && p.weekdays.length > 0 && p.weekdays.every((n) => Number.isInteger(n) && n >= 0 && n <= 6) &&
    Number.isInteger(p.dailyMinutes) && p.dailyMinutes >= 10 && p.dailyMinutes <= 300 && p.dailyMinutes % 10 === 0 && Array.isArray(p.topics) && p.topics.length > 0 &&
    p.topics.every((t) => t && typeof t.id === 'string' && !!t.id && typeof t.name === 'string' && !!t.name.trim() && t.name.length <= 80 && Number.isSafeInteger(t.minutes) && t.minutes >= 10 && t.minutes % 10 === 0) &&
    new Set(p.topics.map((t) => t.id)).size === p.topics.length && Number.isSafeInteger(planTotal(p)) && Array.isArray(p.days) && new Set(p.days.map((d) => d.date)).size === p.days.length &&
    p.days.every((d) => d && validDay(d.date) && (d.archived || (d.date >= p.startDate && d.date < p.examDate)) && finite(d.minutes) && d.minutes > 0 && d.minutes <= 300 && (d.archived === undefined || typeof d.archived === 'boolean') && (d.creditBaseMs === undefined || (finite(d.creditBaseMs) && d.creditBaseMs <= d.minutes * MINUTE + 1))) &&
    (p.topicBaseline === undefined || (p.topicBaseline && finite(p.topicBaseline.creditedMs) && p.topicBaseline.creditedMs <= planTotal(p) + 1 && p.topicBaseline.done && typeof p.topicBaseline.done === 'object' && !Array.isArray(p.topicBaseline.done) &&
      Object.entries(p.topicBaseline.done).every(([id, value]) => finite(value) && p.topics.some((topic) => topic.id === id && value <= topic.minutes * MINUTE + 1)) &&
      Math.abs(Object.values(p.topicBaseline.done).reduce((sum, value) => sum + value, 0) - p.topicBaseline.creditedMs) <= 1));
}
function validRun(value: unknown): value is FocusRun {
  if (!value || typeof value !== 'object') return false;
  const r = value as FocusRun;
  return typeof r.id === 'string' && !!r.id && (r.planId === null || typeof r.planId === 'string') && (r.creditMode === undefined || r.creditMode === 'daily' || r.creditMode === 'advance') && Array.isArray(r.days) && new Set(r.days.map((d) => d.date)).size === r.days.length &&
    (r.studyTarget === undefined || isStudyTarget(r.studyTarget)) &&
    r.days.every((d) => d && validDay(d.date) && finite(d.studiedMs) && finite(d.creditedMs) && d.creditedMs <= d.studiedMs &&
      (d.allocations === undefined || (Array.isArray(d.allocations) && d.allocations.every((a) => a && validDay(a.date) && finite(a.ms) && optionalId(a.revision)) && d.allocations.reduce((sum, a) => sum + a.ms, 0) <= d.creditedMs + 1)));
}
function validateData(data: PlannerData) {
  if (!data || !Array.isArray(data.plans) || !data.plans.every(validPlan) || !Array.isArray(data.runs) || !data.runs.every(validRun) || new Set(data.plans.map((p) => p.id)).size !== data.plans.length || new Set(data.runs.map((r) => r.id)).size !== data.runs.length) throw new Error('Los datos del plan no son válidos. Revisa las fechas, los temas y las horas.');
}
export function readPlanner(): PlannerState {
  try {
    const raw = localStorage.getItem(PLANNER_KEY);
    if (!raw) return { data: { plans: [], runs: [] }, error: '' };
    const data = JSON.parse(raw) as PlannerData; validateData(data); return { data, error: '' };
  } catch { return { data: { plans: [], runs: [] }, error: 'No se ha podido leer el planificador guardado. No se ha sobrescrito. Revisa el almacenamiento y recarga.' }; }
}
function requirePlanner() { const state = readPlanner(); if (state.error) throw new Error(state.error); return state.data; }
function announce() { window.dispatchEvent(new Event(CHANGE)); }
function context() {
  const raw = { [PLANNER_KEY]: localStorage.getItem(PLANNER_KEY), [CALENDAR_KEY]: localStorage.getItem(CALENDAR_KEY) };
  const data = requirePlanner(); const events = requireEvents();
  const backfilledIds: string[] = [];
  for (const run of data.runs) {
    const plan = data.plans.find((item) => item.id === run.planId);
    if (!run.studyTarget && plan) { run.studyTarget = planStudyTarget(plan, events); backfilledIds.push(run.id); }
  }
  return { data, events, raw, snapshot: stableSnapshot(raw), backfilledIds };
}
function commitContext(state: ReturnType<typeof context>, data: PlannerData, events: CalendarEvent[]) {
  validateData(data); validateEvents(events);
  const previous: CalendarEvent[] = JSON.parse(state.raw[CALENDAR_KEY] ?? '[]');
  const removed = previous.filter((event) => event.type === 'exam' && !events.some((next) => next.id === event.id && next.type === 'exam'));
  const previousPlans: PlannerData = JSON.parse(state.raw[PLANNER_KEY] ?? '{"plans":[],"runs":[]}');
  const removedPlans = previousPlans.plans.filter((plan) => !data.plans.some((next) => next.id === plan.id));
  const retention = prepareExamRetention([...removed.map((event) => eventStudyTarget(event)!), ...removedPlans.map((plan) => planStudyTarget(plan, previous))]);
  guardedStorageWrite([{ key: CALENDAR_KEY, value: JSON.stringify(events) }, { key: PLANNER_KEY, value: JSON.stringify(data) }, ...(retention ? [retention.write] : [])], { ...state.raw, ...retention?.expected });
  notifyCalendarChange(); announce(); if (retention) notifyExamRecords();
}
function mutate(change: (data: PlannerData) => void) {
  const raw = localStorage.getItem(PLANNER_KEY); const data = requirePlanner(); change(data); validateData(data);
  guardedStorageWrite([{ key: PLANNER_KEY, value: JSON.stringify(data) }], { [PLANNER_KEY]: raw }); announce();
}
function examForPlan(plan: ExamPlan, events: CalendarEvent[], old?: ExamPlan): CalendarEvent {
  const wantsNew = Boolean(old && Object.hasOwn(plan, 'calendarEventId') && plan.calendarEventId === undefined);
  const wanted = wantsNew ? undefined : plan.calendarEventId ?? old?.calendarEventId;
  const existing = wantsNew ? undefined : wanted ? events.find((event) => event.id === wanted) : events.find((event) => event.planId === plan.id || (event.id === plan.id && event.type === 'exam'));
  if (wanted && !existing && wanted !== old?.calendarEventId) throw new Error('El examen seleccionado ya no existe. Revisa Agenda y vuelve a elegirlo.');
  if (existing && (existing.type !== 'exam' || (existing.planId && existing.planId !== plan.id))) throw new Error('Este examen ya está vinculado a otro plan o no es un examen.');
  const proposedId = `exam-${plan.id}`;
  const id = existing?.id ?? wanted ?? (events.some((event) => event.id === proposedId) ? `${proposedId}-${crypto.randomUUID()}` : proposedId);
  if (!existing && events.some((event) => event.id === id)) throw new Error('El identificador del examen ya está en uso.');
  return { ...(existing ?? { id, description: '', type: 'exam' as const, startTime: '09:00', endTime: '10:00', allDay: true, completed: false, reminderSeconds: null, planGenerated: true }),
    title: plan.name, subject: plan.subject, date: plan.examDate, color: plan.color ?? '#A78BCC', planId: plan.id };
}
function withPlanEvent(events: CalendarEvent[], plan: ExamPlan, event: CalendarEvent, old?: ExamPlan): CalendarEvent[] {
  if (event.planId !== plan.id) throw new Error('El examen no corresponde a este plan.');
  let next = events;
  if (old?.calendarEventId && old.calendarEventId !== event.id) {
    next = next.flatMap((item) => item.id !== old.calendarEventId ? [item] : item.planGenerated === true ? [] : [{ ...item, planId: undefined }]);
  }
  if (next.some((item) => item.id === event.id)) return next.map((item) => item.id === event.id ? event : item);
  return [...next, event];
}
// Non-destructive legacy migration. Only explicit IDs link records; titles never merge exams.
export function ensureLinkedExams(): void {
  const state = context(); let changed = state.backfilledIds.length > 0;
  for (const plan of state.data.plans) {
    const existing = plan.calendarEventId ? state.events.find((event) => event.id === plan.calendarEventId) : state.events.find((event) => event.planId === plan.id || (event.id === plan.id && event.type === 'exam'));
    if (existing && existing.type !== 'exam') throw new Error('Un plan tiene una referencia a un evento que no es un examen. Revisa sus datos antes de cambiarlo.');
    if (existing && existing.planId && existing.planId !== plan.id) throw new Error('Dos planes intentan compartir el mismo examen. Revisa la vinculación.');
    if (existing && plan.calendarEventId === existing.id && existing.planId === plan.id) continue;
    const event = existing ? { ...existing, planId: plan.id, subject: existing.subject ?? plan.subject } : examForPlan(plan, state.events, plan);
    plan.calendarEventId = event.id; state.events = withPlanEvent(state.events, plan, event); changed = true;
  }
  for (const run of state.data.runs) {
    if (!state.backfilledIds.includes(run.id)) continue;
    const plan = state.data.plans.find((item) => item.id === run.planId);
    if (plan) run.studyTarget = planStudyTarget(plan, state.events);
  }
  if (changed) commitContext(state, state.data, state.events);
}
export function usePlanner() {
  const [state, setState] = useState(readPlanner);
  useEffect(() => {
    let refreshing = false;
    const refresh = () => {
      if (refreshing) return; refreshing = true;
      try { ensureLinkedExams(); setState(readPlanner()); }
      catch (caught) { const current = readPlanner(); setState({ ...current, error: current.error || (caught instanceof Error ? caught.message : 'No se ha podido vincular el examen. No se han reemplazado los datos.') }); }
      finally { refreshing = false; }
    };
    window.addEventListener(CHANGE, refresh); window.addEventListener('studonium:calendar-changed', refresh); window.addEventListener('storage', refresh); window.addEventListener('focus', refresh);
    refresh(); const interval = window.setInterval(refresh, 60_000);
    return () => { window.clearInterval(interval); window.removeEventListener(CHANGE, refresh); window.removeEventListener('studonium:calendar-changed', refresh); window.removeEventListener('storage', refresh); window.removeEventListener('focus', refresh); };
  }, []);
  return state;
}

export type PlanChangePreview = ReturnType<typeof buildAutomaticSchedule> & {
  plan: ExamPlan; expectedSnapshot: string; kind: 'create' | 'edit' | 'reorganize' | 'exam'; event?: CalendarEvent;
  previousEventAction?: 'remove-generated' | 'detach'; previousEvent?: CalendarEvent;
};
export function previewExamPlan(draft: ExamPlan, today = dayKey(new Date()), expectedPlan?: ExamPlan): PlanChangePreview {
  const state = context(); const old = state.data.plans.find((plan) => plan.id === draft.id);
  if (expectedPlan && stableSnapshot(old) !== stableSnapshot(expectedPlan)) throw new Error(STORAGE_CONFLICT);
  if (!old && !validStartDate(draft.startDate, today)) throw new Error('El inicio debe ser hoy o después.');
  if (old && draft.startDate !== old.startDate && !validStartDate(draft.startDate, today)) throw new Error('Un nuevo inicio debe ser hoy o después. El estudio anterior se conserva.');
  if (!validDay(draft.startDate) || !validDay(draft.examDate) || draft.examDate <= draft.startDate) throw new Error('El examen debe ser posterior al inicio del plan.');
  const done = credited(state.data, draft.id);
  if (done > planTotal(draft) + 1) throw new Error('Las horas del plan no pueden ser menores que el estudio que ya has completado. Tu progreso se conserva.');
  let plan: ExamPlan = { ...draft, scheduleRevision: crypto.randomUUID() };
  if (old) {
    if (done > 0 && draft.startDate !== old.startDate) throw new Error('El inicio de un plan con estudio registrado se conserva. Puedes cambiar los días futuros y la fecha del examen.');
    const progress = topicProgress(old, done);
    for (const topic of progress) {
      const next = plan.topics.find((item) => item.id === topic.id);
      if (topic.doneMs > 0 && (!next || next.minutes * MINUTE + 1 < topic.doneMs)) throw new Error(`El tema «${topic.name}» ya tiene estudio registrado. Conserva el tema y al menos el tiempo completado.`);
    }
    plan = { ...plan, topicBaseline: { creditedMs: done, done: Object.fromEntries(progress.filter((topic) => plan.topics.some((next) => next.id === topic.id)).map((topic) => [topic.id, topic.doneMs])) } };
  }
  const schedule = buildAutomaticSchedule(state.data, plan, old && today > plan.startDate ? today : plan.startDate, Boolean(old));
  const days = schedule.days.map((day) => {
    const base = old ? Math.min(day.minutes * MINUTE, credited(state.data, plan.id, day.date)) : 0;
    return base > 0 ? { ...day, creditBaseMs: base } : day;
  });
  const history = old?.days.filter((day) => day.date < today).map((day) => ({ ...day, archived: true })) ?? [];
  plan = { ...plan, dailyMinutes: schedule.dailyMinutes, days: [...history, ...days] };
  const event = examForPlan(plan, state.events, old); plan.calendarEventId = event.id;
  if (!validPlan(plan)) throw new Error('Revisa el nombre, las fechas, los días y los tiempos de los temas.');
  const previousEvent = old?.calendarEventId !== event.id ? state.events.find((item) => item.id === old?.calendarEventId) : undefined;
  return { ...schedule, days, plan, event, expectedSnapshot: state.snapshot, kind: old ? 'edit' : 'create',
    ...(previousEvent ? { previousEvent, previousEventAction: previousEvent.planGenerated === true ? 'remove-generated' as const : 'detach' as const } : {}) };
}
export function previewPlanReorganization(id: string, today = dayKey(new Date())): PlanChangePreview {
  const plan = requirePlanner().plans.find((item) => item.id === id);
  if (!plan) throw new Error('No se encuentra el plan.');
  if (plan.archived) throw new Error('Recupera el plan archivado antes de reorganizarlo.');
  return { ...previewExamPlan(plan, today, plan), kind: 'reorganize' };
}
export function commitPlanChange(preview: PlanChangePreview): void {
  const state = context(); if (state.snapshot !== preview.expectedSnapshot) throw new Error(STORAGE_CONFLICT);
  if (preview.missing > 1) throw new Error('El tiempo pendiente no cabe con el máximo conjunto de 5 h al día. Revisa las horas o la fecha del examen.');
  const old = state.data.plans.find((plan) => plan.id === preview.plan.id);
  const event = preview.event ?? examForPlan(preview.plan, state.events, old);
  if (!isCalendarEvent(event) || event.id !== preview.plan.calendarEventId || event.planId !== preview.plan.id || event.type !== 'exam') throw new Error('La vinculación del examen no es válida. Vuelve a previsualizar.');
  if (state.data.plans.some((plan) => plan.id !== preview.plan.id && plan.calendarEventId === event.id)) throw new Error('Este examen ya tiene otro plan.');
  state.data.plans = old ? state.data.plans.map((plan) => plan.id === preview.plan.id ? preview.plan : plan) : [...state.data.plans, preview.plan];
  commitContext(state, state.data, withPlanEvent(state.events, preview.plan, event, old));
}
export function saveExamPlan(plan: ExamPlan): void {
  if (requirePlanner().plans.some((item) => item.id === plan.id)) throw new Error('Este plan ya está guardado. Usa Editar plan.');
  commitPlanChange(previewExamPlan(plan));
}
export function reorganizePlan(id: string, today: string, expectedPreview?: PlanChangePreview): void {
  const preview = expectedPreview ?? previewPlanReorganization(id, today);
  if (preview.plan.id !== id) throw new Error('El plan de la previsualización no coincide.'); commitPlanChange(preview);
}
function linkedPlan(data: PlannerData, event: CalendarEvent | undefined) {
  return event ? data.plans.find((plan) => plan.calendarEventId === event.id || plan.id === event.planId || plan.id === event.id) : undefined;
}
export function previewCalendarEventChange(event: CalendarEvent, expected?: CalendarEvent | null): PlanChangePreview | null {
  const state = context(); const current = state.events.find((item) => item.id === event.id); assertEventUnchanged(current, expected);
  const plan = linkedPlan(state.data, current);
  if (!plan) return null;
  if (event.type !== 'exam') throw new Error('Un examen vinculado debe seguir siendo un examen. Puedes editar sus datos o eliminar el plan completo.');
  if (event.date === plan.examDate) return null;
  const preview = previewExamPlan({ ...plan, name: event.title, subject: event.subject ?? '', color: event.color, examDate: event.date }, dayKey(new Date()), plan);
  return { ...preview, kind: 'exam', event: { ...event, planId: plan.id } };
}
export function saveAgendaEvent(event: CalendarEvent, expected?: CalendarEvent | null, confirmedPreview?: PlanChangePreview | null): void {
  const state = context(); const current = state.events.find((item) => item.id === event.id); assertEventUnchanged(current, expected);
  const plan = linkedPlan(state.data, current);
  if (!plan) { saveCalendarEvent(event, expected); return; }
  if (event.type !== 'exam') throw new Error('Un examen vinculado debe seguir siendo un examen.');
  if (event.date !== plan.examDate) {
    if (!confirmedPreview || confirmedPreview.plan.id !== plan.id || stableSnapshot(confirmedPreview.event) !== stableSnapshot({ ...event, planId: plan.id })) throw new Error('Previsualiza y confirma el nuevo reparto antes de cambiar la fecha.');
    commitPlanChange(confirmedPreview); return;
  }
  const updated = { ...plan, name: event.title, subject: event.subject ?? '', color: event.color };
  state.data.plans = state.data.plans.map((item) => item.id === plan.id ? updated : item);
  commitContext(state, state.data, state.events.map((item) => item.id === event.id ? { ...event, planId: plan.id } : item));
}
export function deleteAgendaEvent(id: string, expected?: CalendarEvent, deleteLinkedPlan = false): void {
  const state = context(); const event = state.events.find((item) => item.id === id);
  if (!event) throw new Error('Este evento ya se ha eliminado.'); assertEventUnchanged(event, expected);
  const plan = linkedPlan(state.data, event);
  if (!plan) { deleteCalendarEvent(id, expected); return; }
  if (!deleteLinkedPlan) throw new Error('Este examen tiene un plan de estudio. Confirma la eliminación del examen y su plan completo.');
  state.data.plans = state.data.plans.filter((item) => item.id !== plan.id);
  for (const run of state.data.runs) if (run.planId === plan.id) run.planId = null;
  commitContext(state, state.data, state.events.filter((item) => item.id !== id));
}
export function setExamPlanColor(id: string, color: string): void {
  if (!validPlanColor(color)) throw new Error('Elige un color válido para el plan.');
  const state = context(); const plan = state.data.plans.find((item) => item.id === id); if (!plan) throw new Error('No se encuentra el plan.');
  plan.color = color; const event = examForPlan(plan, state.events, plan); plan.calendarEventId = event.id;
  commitContext(state, state.data, withPlanEvent(state.events, plan, event));
}
export function setExamPlanArchived(id: string, archived: boolean): void {
  const state = context(); const plan = state.data.plans.find((item) => item.id === id); if (!plan) throw new Error('No se encuentra el plan.');
  if (Boolean(plan.archived) === archived) return;
  if (archived) { plan.archived = true; commitContext(state, state.data, state.events); }
  else {
    if (plan.examDate <= dayKey(new Date()) && credited(state.data, plan.id) < planTotal(plan)) throw new Error('El examen ya ha pasado y aún queda estudio pendiente. Cambia su fecha desde Agenda antes de restaurar este plan. Tu progreso se conserva.');
    commitPlanChange(previewExamPlan({ ...plan, archived: false }));
  }
}
export function deleteExamPlan(id: string): void {
  const state = context(); const plan = state.data.plans.find((item) => item.id === id); if (!plan) throw new Error('Este plan ya no está en la agenda.');
  state.data.plans = state.data.plans.filter((item) => item.id !== id);
  for (const run of state.data.runs) if (run.planId === id) run.planId = null;
  commitContext(state, state.data, state.events.filter((event) => event.id !== plan.calendarEventId && event.planId !== id && !(event.id === id && event.type === 'exam')));
}
export function beginFocusRun(id: string, planId: string | null, creditMode: CreditMode = 'daily', targetEventId?: string | null): void {
  if (creditMode !== 'daily' && creditMode !== 'advance') throw new Error('Elige cómo aplicar el estudio al plan.');
  mutate((data) => {
    if (data.runs.some((run) => run.id === id)) return;
    const plan = data.plans.find((item) => item.id === planId);
    if (planId !== null && (!plan || plan.archived)) throw new Error('No se encuentra un plan activo con ese identificador.');
    const calendar = readEvents();
    const event = targetEventId ? calendar.events.find((item) => item.id === targetEventId) : undefined;
    if (targetEventId && calendar.error) throw new Error(calendar.error);
    if (targetEventId && (!event || event.type === 'event')) throw new Error('Selecciona un examen o una tarea de Agenda. Los eventos no se usan en Focus.');
    const studyTarget = event ? eventStudyTarget(event) : plan ? planStudyTarget(plan, calendar.events) : null;
    if (plan && studyTarget && (studyTarget.type !== 'exam' || studyTarget.eventId !== planStudyTarget(plan, calendar.events).eventId)) throw new Error('El examen seleccionado no corresponde al plan de estudio.');
    data.runs.push({ id, planId, days: [], creditMode, ...(studyTarget ? { studyTarget } : {}) });
  });
}
export function appendFocusTime(id: string, slices: StudySlice[]): void {
  mutate((data) => {
    const run = data.runs.find((item) => item.id === id); if (!run) throw new Error('No se encuentra la sesión.');
    for (const slice of slices) {
      if (!validDay(slice.date) || !finite(slice.ms)) throw new Error('Tiempo no válido.');
      const plan = data.plans.find((item) => item.id === run.planId);
      let day = run.days.find((item) => item.date === slice.date);
      if (!day) { day = { date: slice.date, studiedMs: 0, creditedMs: 0, allocations: [] }; run.days.push(day); }
      if (!day.allocations) day.allocations = day.creditedMs > 0 ? [{ date: day.date, ms: day.creditedMs }] : [];
      day.studiedMs += slice.ms;
      if (!plan || plan.archived || slice.date >= plan.examDate) continue;
      let remaining = Math.min(slice.ms, Math.max(0, planTotal(plan) - credited(data, plan.id)));
      const targets = run.creditMode === 'advance' ? [...plan.days].filter((target) => !target.archived).sort((a, b) => a.date.localeCompare(b.date)) : plan.days.filter((target) => target.date === slice.date && !target.archived);
      for (const target of targets) {
        const amount = Math.min(remaining, Math.max(0, target.minutes * MINUTE - dayAppliedCredit(data, plan, target.date)));
        if (amount <= 0) continue;
        let allocation = day.allocations.find((item) => item.date === target.date && item.revision === plan.scheduleRevision);
        if (!allocation) { allocation = { date: target.date, ms: 0, ...(plan.scheduleRevision ? { revision: plan.scheduleRevision } : {}) }; day.allocations.push(allocation); }
        allocation.ms += amount; day.creditedMs += amount; remaining -= amount;
        if (remaining <= 0) break;
      }
    }
  });
}
