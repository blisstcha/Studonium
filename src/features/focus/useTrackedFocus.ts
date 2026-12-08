import { useEffect, useRef, useState } from 'react';
import { advanceTimer, createTimer, startTimer, validMinutes } from './focus.timer';
import type { FocusTimer } from './focus.timer';
import { appendFocusTime, beginFocusRun, readPlanner } from '../planner/planner.storage';
import { credited, dayKey, dayPending, planTotal, splitStudyTime } from '../planner/planner.engine';
import type { CreditMode, StudySlice } from '../planner/planner.types';
import { saveStudySession } from '../profile/activity.storage';
import type { StudySession } from '../profile/activity.storage';

interface ActiveRun { session: StudySession; pending: StudySlice[] }

export function useTrackedFocus(onCompleted: (session: StudySession) => void) {
  const [timer, setTimer] = useState(() => createTimer(30));
  const timerRef = useRef(timer);
  const active = useRef<ActiveRun | null>(null);
  const [warning, setWarning] = useState('');
  const [runId, setRunId] = useState<string | null>(null);
  const updateRef = useRef<() => void>(() => {});

  function display(next: FocusTimer) { timerRef.current = next; setTimer(next); }
  function flush(): boolean {
    const run = active.current;
    if (!run?.pending.length) return true;
    try { appendFocusTime(run.session.id, run.pending); run.pending = []; setWarning(''); return true; }
    catch (caught) { setWarning(`${caught instanceof Error ? caught.message : 'No se ha podido guardar.'} La sesión se pausa para que puedas reintentar sin perder el tiempo pendiente de guardar.`); return false; }
  }
  function complete(): boolean {
    if (timerRef.current.phase !== 'completed' || !active.current) return true;
    if (!flush()) return false;
    const session = active.current.session;
    if (!session.completedAt) session.completedAt = new Date().toISOString();
    try {
      saveStudySession(session);
      active.current = null;
      setRunId(null);
      setWarning('');
      display(createTimer(session.minutes));
      onCompleted(session);
      return true;
    }
    catch { setWarning('El tiempo ya está guardado, pero falta registrar la sesión completada. Reintenta antes de cerrar la página.'); return false; }
  }
  function update() {
    const current = timerRef.current;
    if (current.phase !== 'running') return;
    const next = advanceTimer(current, performance.now());
    const elapsed = current.remainingMs - next.remainingMs;
    if (active.current && elapsed > 0) active.current.pending.push(...splitStudyTime(Date.now(), elapsed));
    display(next);
    if (!flush()) {
      if (next.phase === 'running') display({ ...next, phase: 'paused', startedAt: null });
      return;
    }
    if (next.phase === 'completed') complete();
  }
  updateRef.current = update;

  useEffect(() => {
    if (timer.phase !== 'running') return;
    const updateTime = () => updateRef.current();
    const interval = window.setInterval(updateTime, 1000);
    window.addEventListener('focus', updateTime); window.addEventListener('pagehide', updateTime); document.addEventListener('visibilitychange', updateTime);
    return () => { window.clearInterval(interval); window.removeEventListener('focus', updateTime); window.removeEventListener('pagehide', updateTime); document.removeEventListener('visibilitychange', updateTime); };
  }, [timer.phase]);

  function begin(minutes: number, planId: string | null, creditMode: CreditMode = 'daily', targetEventId?: string | null): boolean {
    if (timerRef.current.phase === 'running' || timerRef.current.phase === 'paused') return false;
    if (active.current) { complete(); return false; }
    if (!validMinutes(minutes)) { setWarning('Elige de 10 min a 2 h 0 min, en saltos de diez minutos.'); return false; }
    try {
      const state = readPlanner();
      if (state.error) throw new Error(state.error);
      if (planId) {
        const plan = state.data.plans.find((p) => p.id === planId);
        const today = dayKey(new Date());
        const pending = plan ? creditMode === 'advance' ? planTotal(plan) - credited(state.data, plan.id) : dayPending(state.data, plan, today) : 0;
        if (!plan || plan.archived || plan.examDate <= today || pending <= 0) throw new Error('Este plan no tiene estudio disponible en esta modalidad. Elige otro plan o estudio libre.');
      }
      const id = crypto.randomUUID();
      beginFocusRun(id, planId, creditMode, targetEventId);
      setRunId(id);
      active.current = { session: { id, minutes, completedAt: '', comment: '', published: false }, pending: [] };
      setWarning(''); display(startTimer(createTimer(minutes), performance.now())); return true;
    } catch (caught) { setWarning(caught instanceof Error ? caught.message : 'No se ha podido iniciar la sesión.'); return false; }
  }
  function pauseOrResume() {
    if (timerRef.current.phase === 'running') {
      update();
      if (timerRef.current.phase === 'running') display({ ...timerRef.current, phase: 'paused', startedAt: null });
    } else if (timerRef.current.phase === 'paused' && flush()) display(startTimer(timerRef.current, performance.now()));
  }
  function reset(): boolean {
    if (timerRef.current.phase === 'running') update();
    if (!flush() || !complete()) return false;
    active.current = null; setRunId(null); setWarning(''); display(createTimer(timerRef.current.durationMs / 60_000)); return true;
  }
  return { timer, warning, runId, begin, pauseOrResume, reset, retry: () => { if (flush()) complete(); } };
}
