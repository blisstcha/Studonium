import type { ExamPlan, PlannerData, PlanDay, StudySlice } from './planner.types';

export const MINUTE = 60_000;
export const DAY_LIMIT = 300;
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function validDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '1900-01-01' || value > '2100-12-31') return false;
  const date = new Date(`${value}T12:00:00`);
  return Number.isFinite(date.getTime()) && dayKey(date) === value;
}
export function validStartDate(value: unknown, today = dayKey(new Date())): value is string {
  return validDay(value) && value >= today;
}
export function planTotal(plan: ExamPlan): number { return plan.topics.reduce((sum, topic) => sum + topic.minutes, 0) * MINUTE; }
export function credited(data: PlannerData, planId: string, date?: string): number {
  return data.runs.filter((run) => run.planId === planId).reduce((sum, run) => sum + run.days.filter((day) => !date || day.date === date).reduce((n, day) => n + day.creditedMs, 0), 0);
}
export function dayPending(data: PlannerData, plan: ExamPlan, date: string): number {
  if (plan.archived) return 0;
  const target = plan.days.find((day) => day.date === date && !day.archived);
  return Math.max(0, Math.min((target?.minutes ?? 0) * MINUTE - dayAppliedCredit(data, plan, date), planTotal(plan) - credited(data, plan.id)));
}
// Objective allocation can differ from the actual day studied when a student advances a plan.
// credited(..., date) deliberately continues to report study on its actual local date.
export function dayAppliedCredit(data: PlannerData, plan: ExamPlan, date: string): number {
  const baseline = plan.days.find((day) => day.date === date && !day.archived)?.creditBaseMs ?? 0;
  return baseline + data.runs.filter((run) => run.planId === plan.id).reduce((sum, run) => sum + run.days.reduce((n, day) => {
    if (!day.allocations) return n + (plan.scheduleRevision === undefined && day.date === date ? day.creditedMs : 0);
    return n + day.allocations.filter((item) => item.date === date && item.revision === plan.scheduleRevision).reduce((a, item) => a + item.ms, 0);
  }, 0), 0);
}
export function topicProgress(plan: ExamPlan, elapsedMs: number) {
  let remaining = Math.max(0, elapsedMs - (plan.topicBaseline?.creditedMs ?? 0));
  return plan.topics.map((topic) => {
    const baseline = Math.min(topic.minutes * MINUTE, plan.topicBaseline?.done[topic.id] ?? 0);
    const added = Math.min(topic.minutes * MINUTE - baseline, Math.max(0, remaining));
    const doneMs = baseline + added;
    remaining -= added;
    return { ...topic, doneMs };
  });
}
export function topicsForRange(plan: ExamPlan, offsetMs: number, durationMs: number): string[] {
  let remaining = durationMs;
  return topicProgress(plan, offsetMs).flatMap((topic, index) => {
    const amount = Math.min(Math.max(0, remaining), topic.minutes * MINUTE - topic.doneMs);
    remaining -= amount;
    return amount > 0 ? [`${index + 1}. ${topic.name}`] : [];
  });
}

export function buildSchedule(data: PlannerData, plan: ExamPlan, from = plan.startDate, reorganize = false) {
  const required = Math.max(0, planTotal(plan) - (reorganize ? credited(data, plan.id) : 0));
  const dates: string[] = [];
  const cursor = new Date(`${from}T12:00:00`);
  for (let count = 0; validDay(dayKey(cursor)) && dayKey(cursor) < plan.examDate && count < 36600; count++) {
    if (plan.weekdays.includes(cursor.getDay())) dates.push(dayKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  const existing = dates.map((date) => reorganize ? Math.min(DAY_LIMIT * MINUTE, credited(data, plan.id, date)) : 0);
  const capacities = dates.map((date, index) => {
    const others = data.plans.filter((item) => item.id !== plan.id && !item.archived).reduce((sum, item) => sum + item.days.filter((day) => day.date === date && !day.archived).reduce((n, day) => n + day.minutes * MINUTE, 0), 0);
    return Math.max(0, DAY_LIMIT * MINUTE - others - existing[index]);
  });
  function capacity(limit: number) { return capacities.reduce((sum, cap, index) => sum + Math.min(cap, Math.max(0, limit * MINUTE - existing[index])), 0); }
  let minimum = 10;
  while (minimum <= DAY_LIMIT && capacity(minimum) + 1 < required) minimum += 10;
  const available = capacity(plan.dailyMinutes);
  const allocations = dates.map(() => 0);
  let remaining = required;
  if (available + 1 >= required) {
    while (remaining > 0.01) {
      let advanced = false;
      for (let index = 0; index < dates.length && remaining > 0.01; index++) {
        const room = Math.min(capacities[index], Math.max(0, plan.dailyMinutes * MINUTE - existing[index])) - allocations[index];
        const add = Math.min(10 * MINUTE, room, remaining);
        if (add > 0.01) { allocations[index] += add; remaining -= add; advanced = true; }
      }
      if (!advanced) break;
    }
  }
  const days: PlanDay[] = dates.flatMap((date, index) => allocations[index] + existing[index] > 0 ? [{ date, minutes: (allocations[index] + existing[index]) / MINUTE }] : []);
  return { days, required, available, missing: Math.max(0, required - available), minimum: minimum <= DAY_LIMIT ? minimum : null, availableDays: dates.length };
}

export function buildAutomaticSchedule(data: PlannerData, plan: ExamPlan, from = plan.startDate, reorganize = false) {
  const capacity = buildSchedule(data, { ...plan, dailyMinutes: DAY_LIMIT }, from, reorganize);
  if (capacity.minimum === null) return { ...capacity, dailyMinutes: DAY_LIMIT };
  const schedule = buildSchedule(data, { ...plan, dailyMinutes: capacity.minimum }, from, reorganize);
  // El tiempo ya estudiado hoy también forma parte del máximo del día.
  const peak = schedule.days.reduce((max, day) => Math.max(max, day.minutes), 0);
  return { ...schedule, dailyMinutes: Math.max(capacity.minimum, Math.ceil(peak / 10) * 10) };
}

export function splitStudyTime(endTime: number, ms: number): StudySlice[] {
  let start = endTime - ms;
  const slices: StudySlice[] = [];
  while (start < endTime) {
    const date = new Date(start);
    const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
    const end = Math.min(next, endTime);
    slices.push({ date: dayKey(date), ms: end - start });
    start = end;
  }
  return slices;
}
