import type { CalendarEvent } from '../calendar/calendar.types';
import type { ExamPlan, FocusRun, PlannerData } from '../planner/planner.types';
import { dayKey, validDay } from '../planner/planner.engine.ts';
import { formatDuration } from '../../shared/duration.ts';

export interface StudyTarget {
  eventId: string;
  type: 'exam' | 'task';
  title: string;
  subject: string;
  date: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
  color: string;
}
export interface ExamRecord extends StudyTarget { type: 'exam'; grade: number | null }
export interface ExamStudyRow extends ExamRecord { studiedMs: number; historical: boolean }

export function isStudyTarget(value: unknown): value is StudyTarget {
  if (!value || typeof value !== 'object') return false;
  const item = value as StudyTarget;
  const time = (text: unknown) => typeof text === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(text);
  return typeof item.eventId === 'string' && item.eventId.length > 0 && (item.type === 'exam' || item.type === 'task') &&
    typeof item.title === 'string' && item.title.trim().length > 0 && item.title.length <= 100 &&
    typeof item.subject === 'string' && item.subject.length <= 80 && validDay(item.date) &&
    time(item.startTime) && time(item.endTime) && typeof item.allDay === 'boolean' &&
    (item.allDay || item.endTime > item.startTime) && typeof item.color === 'string' && /^#[0-9a-f]{6}$/i.test(item.color);
}
export function eventStudyTarget(event: CalendarEvent): StudyTarget | null {
  if (event.type === 'event') return null;
  return { eventId: event.id, type: event.type, title: event.title, subject: event.subject ?? '', date: event.date,
    startTime: event.startTime, endTime: event.endTime, allDay: event.allDay, color: event.color };
}
export function planStudyTarget(plan: ExamPlan, events: CalendarEvent[]): StudyTarget {
  const event = events.find((item) => item.type === 'exam' && (item.id === plan.calendarEventId || item.planId === plan.id || item.id === plan.id));
  return event ? eventStudyTarget(event)! : { eventId: plan.calendarEventId ?? `exam-${plan.id}`, type: 'exam', title: plan.name,
    subject: plan.subject, date: plan.examDate, startTime: '09:00', endTime: '10:00', allDay: true, color: plan.color ?? '#A78BCC' };
}
export function runStudyTarget(run: FocusRun, data: PlannerData, events: CalendarEvent[]): StudyTarget | null {
  if (run.studyTarget) return run.studyTarget;
  const plan = data.plans.find((item) => item.id === run.planId);
  return plan ? planStudyTarget(plan, events) : null;
}
export function targetStudyMs(data: PlannerData, events: CalendarEvent[], target: Pick<StudyTarget, 'eventId' | 'type'>): number {
  return data.runs.reduce((sum, run) => {
    const assigned = runStudyTarget(run, data, events);
    return sum + (assigned?.eventId === target.eventId && assigned.type === target.type ? run.days.reduce((ms, day) => ms + day.studiedMs, 0) : 0);
  }, 0);
}
export function formatDedicatedTime(ms: number): string {
  return ms > 0 && ms < 60_000 ? 'Menos de 1 min' : formatDuration(Math.floor(ms / 60_000));
}
export function examStudyRows(events: CalendarEvent[], data: PlannerData, saved: ExamRecord[], today = dayKey(new Date())): ExamStudyRow[] {
  const records = new Map<string, ExamStudyRow>();
  const grades = new Map(saved.map((record) => [record.eventId, record.grade]));
  const put = (target: StudyTarget, historical: boolean) => {
    if (target.type !== 'exam') return;
    records.set(target.eventId, { ...target, type: 'exam', grade: grades.get(target.eventId) ?? null,
      studiedMs: records.get(target.eventId)?.studiedMs ?? 0, historical });
  };
  saved.forEach((record) => put(record, true));
  for (const run of data.runs) {
    const target = runStudyTarget(run, data, events);
    if (target?.type !== 'exam') continue;
    if (!records.has(target.eventId)) put(target, true);
    records.get(target.eventId)!.studiedMs += run.days.reduce((sum, day) => sum + day.studiedMs, 0);
  }
  data.plans.forEach((plan) => put(planStudyTarget(plan, events), false));
  events.filter((event) => event.type === 'exam').forEach((event) => put(eventStudyTarget(event)!, false));
  return [...records.values()].sort((a, b) => {
    const upcomingA = a.date >= today, upcomingB = b.date >= today;
    if (upcomingA !== upcomingB) return upcomingA ? -1 : 1;
    return (upcomingA ? a.date.localeCompare(b.date) : b.date.localeCompare(a.date)) || a.startTime.localeCompare(b.startTime) || a.title.localeCompare(b.title, 'es');
  });
}
