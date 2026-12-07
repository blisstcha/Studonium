import type { CalendarEvent } from './calendar.types';
import type { ExamPlan, PlannerData } from '../planner/planner.types';
import { dayPending } from '../planner/planner.engine';
import { dateKey } from './calendar.dates';

type LinkedPlan = ExamPlan & { calendarEventId?: string; archived?: boolean };
type LinkedEvent = CalendarEvent & { planId?: string };

export function linkedPlanForEvent(event: CalendarEvent, plans: ExamPlan[]): LinkedPlan | undefined {
  return (plans as LinkedPlan[]).find((plan) => plan.calendarEventId === event.id || (event as LinkedEvent).planId === plan.id || event.id === plan.id);
}

export function hasCalendarExam(plan: LinkedPlan, events: CalendarEvent[]): boolean {
  return events.some((event) => event.type === 'exam' && (event.id === plan.calendarEventId || (event as LinkedEvent).planId === plan.id || event.id === plan.id));
}

export function calendarPlansForDate(data: PlannerData, date: string, events: CalendarEvent[]) {
  return (data.plans as LinkedPlan[]).flatMap((plan) => {
    if (plan.archived) return [];
    const target = plan.days.find((day) => day.date === date);
    const isExam = plan.examDate === date && !hasCalendarExam(plan, events);
    return target || isExam ? [{ plan, target, isExam }] : [];
  });
}

export function dayStudySummary(data: PlannerData, date: string) {
  return (data.plans as LinkedPlan[]).reduce((summary, plan) => {
    if (plan.archived) return summary;
    const target = plan.days.find((day) => day.date === date && !day.archived);
    if (target) { summary.minutes += target.minutes; summary.pendingMs += dayPending(data, plan, date); }
    return summary;
  }, { minutes: 0, pendingMs: 0 });
}

export function weekDates(date: Date): Date[] {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - (date.getDay() + 6) % 7, 12);
  return Array.from({ length: 7 }, (_, index) => new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index, 12));
}

export function weekLabel(date: Date): string {
  const dates = weekDates(date);
  const format = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
  return `${format.format(dates[0])} – ${format.format(dates[6])}`;
}

export function sortCalendarEvents(first: CalendarEvent, second: CalendarEvent): number {
  if (first.allDay !== second.allDay) return first.allDay ? -1 : 1;
  return (!first.allDay ? first.startTime.localeCompare(second.startTime) : 0) || first.title.localeCompare(second.title, 'es');
}

export function eventSchedule(event: CalendarEvent): string {
  return event.allDay ? 'Todo el día' : `${event.startTime}–${event.endTime}`;
}

export { dateKey };
