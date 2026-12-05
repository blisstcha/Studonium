import type { StudySession } from './activity.storage';
import type { FocusRun } from '../planner/planner.types';
import { dayKey, MINUTE } from '../planner/planner.engine';

export function studyBuckets(sessions: StudySession[], runs: FocusRun[]): Map<string, number> {
  const buckets = new Map<string, number>();
  const trackedIds = new Set(runs.map((run) => run.id));
  for (const run of runs) for (const day of run.days) buckets.set(day.date, (buckets.get(day.date) ?? 0) + day.studiedMs);
  // Completed sessions with a tracked run are already counted, including
  // any study before midnight. Older sessions keep their original history.
  for (const session of sessions) if (!trackedIds.has(session.id)) {
    const date = dayKey(new Date(session.completedAt));
    buckets.set(date, (buckets.get(date) ?? 0) + session.minutes * MINUTE);
  }
  return buckets;
}
