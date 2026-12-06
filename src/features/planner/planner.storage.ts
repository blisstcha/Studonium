import { useEffect, useState } from 'react';
import { buildAutomaticSchedule, credited, dayPending, planTotal, validDay, validStartDate } from './planner.engine';
import type { ExamPlan, FocusRun, PlannerData, PlannerState, StudySlice } from './planner.types';
import { validPlanColor } from './planner.colors';

const KEY = 'studonium.planner.v1';
const CHANGE = 'studonium:planner-changed';
function finite(value: unknown): value is number { return typeof value === 'number' && Number.isFinite(value) && value >= 0; }
function validPlan(value: unknown): value is ExamPlan {
  if (!value || typeof value !== 'object') return false;
  const p = value as ExamPlan;
  return typeof p.id === 'string' && !!p.id && typeof p.name === 'string' && !!p.name.trim() && p.name.length <= 80 && typeof p.subject === 'string' && p.subject.length <= 80 && (p.color === undefined || validPlanColor(p.color)) &&
    validDay(p.startDate) && validDay(p.examDate) && p.startDate < p.examDate && Array.isArray(p.weekdays) && p.weekdays.length > 0 && p.weekdays.every((n) => Number.isInteger(n) && n >= 0 && n <= 6) &&
    Number.isInteger(p.dailyMinutes) && p.dailyMinutes >= 10 && p.dailyMinutes <= 300 && p.dailyMinutes % 10 === 0 && Array.isArray(p.topics) && p.topics.length > 0 &&
    p.topics.every((t) => t && typeof t.id === 'string' && typeof t.name === 'string' && !!t.name.trim() && t.name.length <= 80 && Number.isSafeInteger(t.minutes) && t.minutes >= 10 && t.minutes % 10 === 0) &&
    new Set(p.topics.map((t) => t.id)).size === p.topics.length && Number.isSafeInteger(planTotal(p)) && Array.isArray(p.days) && new Set(p.days.map((d) => d.date)).size === p.days.length &&
    p.days.every((d) => d && validDay(d.date) && d.date >= p.startDate && d.date < p.examDate && finite(d.minutes) && d.minutes > 0 && d.minutes <= 300 && (d.archived === undefined || typeof d.archived === 'boolean'));
}
function validRun(value: unknown): value is FocusRun {
  if (!value || typeof value !== 'object') return false;
  const r = value as FocusRun;
  return typeof r.id === 'string' && !!r.id && (r.planId === null || typeof r.planId === 'string') && Array.isArray(r.days) && new Set(r.days.map((d) => d.date)).size === r.days.length &&
    r.days.every((d) => d && validDay(d.date) && finite(d.studiedMs) && finite(d.creditedMs) && d.creditedMs <= d.studiedMs);
}
export function readPlanner(): PlannerState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { data: { plans: [], runs: [] }, error: '' };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') throw new Error('Invalid planner');
    const data = parsed as PlannerData;
    if (!Array.isArray(data.plans) || !data.plans.every(validPlan) || !Array.isArray(data.runs) || !data.runs.every(validRun) || new Set(data.plans.map((p) => p.id)).size !== data.plans.length || new Set(data.runs.map((r) => r.id)).size !== data.runs.length) throw new Error('Invalid planner');
    return { data, error: '' };
  } catch { return { data: { plans: [], runs: [] }, error: 'No se ha podido leer el planificador guardado. No se ha sobrescrito. Revisa el almacenamiento y recarga.' }; }
}
function mutate(change: (data: PlannerData) => void) {
  const stored = readPlanner();
  if (stored.error) throw new Error(stored.error);
  change(stored.data);
  try { localStorage.setItem(KEY, JSON.stringify(stored.data)); }
  catch { throw new Error('No se ha podido guardar el progreso. Revisa el almacenamiento del navegador y reintenta.'); }
  window.dispatchEvent(new Event(CHANGE));
}
export function usePlanner() {
  const [state, setState] = useState(readPlanner);
  useEffect(() => {
    const refresh = () => setState(readPlanner());
    window.addEventListener(CHANGE, refresh); window.addEventListener('storage', refresh); window.addEventListener('focus', refresh);
    const interval = window.setInterval(refresh, 60_000);
    return () => { window.clearInterval(interval); window.removeEventListener(CHANGE, refresh); window.removeEventListener('storage', refresh); window.removeEventListener('focus', refresh); };
  }, []);
  return state;
}
export function saveExamPlan(plan: ExamPlan) {
  mutate((data) => {
    if (!validStartDate(plan.startDate)) throw new Error('No puedes crear un plan que empiece antes de hoy. Elige hoy o un día posterior.');
    if (data.plans.some((p) => p.id === plan.id)) throw new Error('Este plan ya está guardado.');
    const schedule = buildAutomaticSchedule(data, plan);
    const next = { ...plan, dailyMinutes: schedule.dailyMinutes, days: schedule.days };
    if (schedule.missing > 1 || !validPlan(next)) throw new Error('El plan ya no cabe en tu disponibilidad. Revisa la vista previa.');
    data.plans.push(next);
  });
}
export function reorganizePlan(id: string, today: string) {
  mutate((data) => {
    const plan = data.plans.find((p) => p.id === id);
    if (!plan) throw new Error('No se encuentra el plan.');
    const schedule = buildAutomaticSchedule(data, plan, today > plan.startDate ? today : plan.startDate, true);
    if (schedule.missing > 1) throw new Error('El tiempo pendiente no cabe en los días restantes con el máximo conjunto de 5 h al día. Necesitas más días o reducir las horas totales en un plan nuevo. Tu progreso se conserva.');
    plan.dailyMinutes = schedule.dailyMinutes;
    plan.days = [...plan.days.filter((d) => d.date < today).map((d) => ({ ...d, archived: true })), ...schedule.days];
  });
}
export function setExamPlanColor(id: string, color: string) {
  if (!validPlanColor(color)) throw new Error('Elige un color válido para el plan.');
  mutate((data) => {
    const plan = data.plans.find((item) => item.id === id);
    if (!plan) throw new Error('No se encuentra el plan.');
    plan.color = color;
  });
}
export function deleteExamPlan(id: string) {
  mutate((data) => {
    if (!data.plans.some((plan) => plan.id === id)) throw new Error('Este plan ya no está en la agenda.');
    data.plans = data.plans.filter((plan) => plan.id !== id);
    // Conservamos todo el tiempo y crédito histórico, incluso si hay una sesión en curso.
    for (const run of data.runs) if (run.planId === id) run.planId = null;
  });
}
export function beginFocusRun(id: string, planId: string | null) {
  mutate((data) => {
    if (data.runs.some((run) => run.id === id)) return;
    if (planId !== null && !data.plans.some((p) => p.id === planId)) throw new Error('No se encuentra el plan seleccionado.');
    data.runs.push({ id, planId, days: [] });
  });
}
export function appendFocusTime(id: string, slices: StudySlice[]) {
  mutate((data) => {
    const run = data.runs.find((r) => r.id === id);
    if (!run) throw new Error('No se encuentra la sesión.');
    for (const slice of slices) {
      if (!validDay(slice.date) || !finite(slice.ms)) throw new Error('Tiempo no válido.');
      const plan = data.plans.find((p) => p.id === run.planId);
      const credit = plan ? Math.max(0, Math.min(slice.ms, dayPending(data, plan, slice.date), planTotal(plan) - credited(data, plan.id))) : 0;
      let day = run.days.find((d) => d.date === slice.date);
      if (!day) { day = { date: slice.date, studiedMs: 0, creditedMs: 0 }; run.days.push(day); }
      day.studiedMs += slice.ms; day.creditedMs += credit;
    }
  });
}
