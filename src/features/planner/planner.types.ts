export interface Topic { id: string; name: string; minutes: number }
export interface PlanDay { date: string; minutes: number; archived?: boolean }
export interface ExamPlan {
  id: string;
  name: string;
  subject: string;
  color?: string;
  startDate: string;
  examDate: string;
  weekdays: number[];
  dailyMinutes: number;
  topics: Topic[];
  days: PlanDay[];
}
export interface StudySlice { date: string; ms: number }
export interface RunDay { date: string; studiedMs: number; creditedMs: number }
export interface FocusRun { id: string; planId: string | null; days: RunDay[] }
export interface PlannerData { plans: ExamPlan[]; runs: FocusRun[] }
export interface PlannerState { data: PlannerData; error: string }
