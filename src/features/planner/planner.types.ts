import type { StudyTarget } from '../study/study.targets';

export interface Topic { id: string; name: string; minutes: number }
export interface PlanDay { date: string; minutes: number; archived?: boolean; creditBaseMs?: number }
export type CreditMode = 'daily' | 'advance';
export interface ExamPlan {
  id: string;
  name: string;
  subject: string;
  color?: string;
  calendarEventId?: string;
  archived?: boolean;
  scheduleRevision?: string;
  topicBaseline?: { creditedMs: number; done: Record<string, number> };
  startDate: string;
  examDate: string;
  weekdays: number[];
  dailyMinutes: number;
  topics: Topic[];
  days: PlanDay[];
}
export interface StudySlice { date: string; ms: number }
export interface CreditAllocation { date: string; ms: number; revision?: string }
export interface RunDay { date: string; studiedMs: number; creditedMs: number; allocations?: CreditAllocation[] }
export interface FocusRun { id: string; planId: string | null; days: RunDay[]; creditMode?: CreditMode; studyTarget?: StudyTarget }
export interface PlannerData { plans: ExamPlan[]; runs: FocusRun[] }
export interface PlannerState { data: PlannerData; error: string }
