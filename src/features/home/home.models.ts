import type { CalendarEvent } from '../calendar/calendar.types';
import type { ExamPlan, PlannerData } from '../planner/planner.types';
import { credited, dayKey, dayPending, MINUTE, planTotal, topicsForRange } from '../planner/planner.engine.ts';
import { getReminderTime } from '../calendar/calendar.reminders.ts';

// Algunos registros pueden conservar una vinculación explícita entre agenda y plan.
type LinkedEvent = CalendarEvent & { planId?: string; subject?: string };
type LinkedPlan = ExamPlan & { calendarEventId?: string; eventId?: string };
export interface HomeExam { id: string; name: string; subject: string; date: string; color: string; plan?: ExamPlan; event?: CalendarEvent; progress?: number }

export function dayDistance(from: string, to: string): number {
  const utc = (value: string) => { const [y, m, d] = value.split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((utc(to) - utc(from)) / 86_400_000);
}
export function examCountdown(date: string, today: string): string {
  const days = dayDistance(today, date);
  return days === 0 ? 'Hoy' : days === 1 ? 'Mañana' : `En ${days} días`;
}
export function upcomingExams(events: CalendarEvent[], data: PlannerData, today: string): HomeExam[] {
  const consumed = new Set<string>();
  const exams: HomeExam[] = [];
  for (const plan of data.plans as LinkedPlan[]) {
    if (plan.archived) continue;
    const linked = (events as LinkedEvent[]).filter((event) => event.type === 'exam' && (event.planId === plan.id || plan.calendarEventId === event.id || plan.eventId === event.id || event.id === plan.id));
    linked.forEach((event) => consumed.add(event.id));
    const event = linked[0];
    const date = event?.date ?? plan.examDate;
    if (date < today) continue;
    const total = planTotal(plan);
    const linkedSubject = typeof linked[0]?.subject === 'string' ? linked[0].subject : '';
    exams.push({ id: `plan:${plan.id}`, name: event?.title ?? plan.name, subject: linkedSubject || plan.subject, date, color: event?.color ?? plan.color ?? '#A78BCC', plan, event, progress: total > 0 ? Math.min(100, Math.floor(credited(data, plan.id) / total * 100)) : 0 });
  }
  for (const event of events as LinkedEvent[]) if (event.type === 'exam' && event.date >= today && !consumed.has(event.id)) exams.push({ id: `event:${event.id}`, name: event.title, subject: typeof event.subject === 'string' ? event.subject : '', date: event.date, color: event.color, event });
  return exams.sort((a, b) => a.date.localeCompare(b.date) || (a.event?.startTime ?? '').localeCompare(b.event?.startTime ?? '') || a.name.localeCompare(b.name, 'es'));
}
export function agendaForDay(events: CalendarEvent[], today: string) {
  return events.flatMap((event) => {
    if (event.type === 'task' && event.completed) return [];
    const reminder = getReminderTime(event);
    const reminderToday = reminder !== null && dayKey(new Date(reminder)) === today;
    if (event.date === today) return event.type === 'exam' ? [] : [{ event, reminderOnly: false, reminderToday, order: event.allDay ? 0 : new Date(`${event.date}T${event.startTime}`).getTime() }];
    return reminderToday ? [{ event, reminderOnly: true, reminderToday: true, order: reminder! }] : [];
  }).sort((a, b) => a.order - b.order || a.event.title.localeCompare(b.event.title, 'es'));
}
export function todayStudyTargets(data: PlannerData, today: string) {
  return data.plans.flatMap((plan) => {
    if (plan.archived) return [];
    const pending = dayPending(data, plan, today);
    return pending > 0 && plan.examDate >= today ? [{ plan, pending, title: topicsForRange(plan, credited(data, plan.id), pending).join(' · ') }] : [];
  }).sort((a, b) => a.plan.examDate.localeCompare(b.plan.examDate) || a.plan.name.localeCompare(b.plan.name, 'es'));
}
export function overdueStudyPlans(data: PlannerData, today: string) {
  return data.plans.flatMap((plan) => {
    if (plan.archived) return [];
    const remaining = planTotal(plan) - credited(data, plan.id);
    if (plan.examDate < today || remaining <= 0) return [];
    const days = plan.days.filter((day) => !day.archived && day.date < today && dayPending(data, plan, day.date) > 0);
    const pending = Math.min(remaining, days.reduce((sum, day) => sum + dayPending(data, plan, day.date), 0));
    return pending > 0 ? [{ plan, pending, days: days.length, title: topicsForRange(plan, credited(data, plan.id), pending).join(' · ') }] : [];
  }).sort((a, b) => a.plan.examDate.localeCompare(b.plan.examDate));
}
export function plannedMinutesToday(data: PlannerData, today: string): number {
  return data.plans.filter((plan) => !plan.archived).reduce((sum, plan) => {
    const target = plan.days.find((day) => day.date === today && !day.archived);
    if (!target) return sum;
    const advanced = data.runs.filter((run) => run.planId === plan.id).reduce((amount, run) => amount + run.days.filter((day) => day.date !== today).reduce((n, day) => n + (day.allocations ?? []).filter((item) => item.date === today && item.revision === plan.scheduleRevision).reduce((credit, item) => credit + item.ms, 0), 0), 0);
    return sum + Math.max(0, target.minutes * MINUTE - advanced) / MINUTE;
  }, 0);
}
export { MINUTE };
