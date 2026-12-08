import { useEffect, useState } from 'react';
import type { CalendarEvent } from './calendar.types';
import { guardedStorageWrite, stableSnapshot, STORAGE_CONFLICT } from '../../shared/local.transaction.ts';
import { eventStudyTarget } from '../study/study.targets.ts';
import { notifyExamRecords, prepareExamRetention } from '../study/exam-records.storage.ts';
export const CALENDAR_KEY = 'studonium.calendar.v1';
export const CALENDAR_CHANGE = 'studonium:calendar-changed';
export function isValidDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '1900-01-01' || value > '2100-12-31') return false;
  const date = new Date(`${value}T12:00:00`);
  return !Number.isNaN(date.getTime()) && date.getFullYear() === Number(value.slice(0, 4)) && date.getMonth() + 1 === Number(value.slice(5, 7)) && date.getDate() === Number(value.slice(8, 10));
}
function isValidTime(value: unknown): value is string { return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value); }
export function isCalendarEvent(value: unknown): value is CalendarEvent {
  if (!value || typeof value !== 'object') return false;
  const event = value as Record<string, unknown>;
  return typeof event.id === 'string' && !!event.id && typeof event.title === 'string' && !!event.title.trim() && event.title.length <= 100 &&
    typeof event.description === 'string' && event.description.length <= 2000 && ['task', 'exam', 'event'].includes(String(event.type)) &&
    isValidDate(event.date) && isValidTime(event.startTime) && isValidTime(event.endTime) && typeof event.allDay === 'boolean' && (event.allDay || event.endTime > event.startTime) &&
    typeof event.color === 'string' && /^#[0-9a-f]{6}$/i.test(event.color) && typeof event.completed === 'boolean' && (event.type === 'task' || event.completed === false) &&
    (event.subject === undefined || (typeof event.subject === 'string' && event.subject.length <= 80)) &&
    (event.planId === undefined || (typeof event.planId === 'string' && event.planId.length > 0)) &&
    (event.planGenerated === undefined || typeof event.planGenerated === 'boolean') &&
    (event.reminderSeconds == null || (typeof event.reminderSeconds === 'number' && Number.isInteger(event.reminderSeconds) && event.reminderSeconds >= 0 && event.reminderSeconds <= 2678399));
}
export function readEvents(): { events: CalendarEvent[]; error: string } {
  try {
    const raw = localStorage.getItem(CALENDAR_KEY);
    if (raw === null) return { events: [], error: '' };
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || !parsed.every(isCalendarEvent) || new Set(parsed.map((event) => event.id)).size !== parsed.length) throw new Error('Invalid calendar');
    return { events: parsed, error: '' };
  } catch { return { events: [], error: 'No hemos podido recuperar la agenda guardada. No se ha borrado ni sobrescrito. Comprueba el almacenamiento del navegador y recarga.' }; }
}
export function requireEvents(): CalendarEvent[] { const stored = readEvents(); if (stored.error) throw new Error(stored.error); return stored.events; }
export function assertEventUnchanged(current: CalendarEvent | undefined, expected: CalendarEvent | null | undefined): void {
  if (expected !== undefined && stableSnapshot(current ?? null) !== stableSnapshot(expected)) throw new Error(STORAGE_CONFLICT);
}
export function validateEvents(events: CalendarEvent[]): void {
  if (!events.every(isCalendarEvent) || new Set(events.map((event) => event.id)).size !== events.length) throw new Error('Los datos del evento no son válidos. Revisa el formulario.');
}
export function notifyCalendarChange(): void { window.dispatchEvent(new Event(CALENDAR_CHANGE)); }
// Compatibility for imports and fixtures; interactive edits use the per-record APIs below.
export function writeEvents(events: CalendarEvent[]): void {
  validateEvents(events); guardedStorageWrite([{ key: CALENDAR_KEY, value: JSON.stringify(events) }]); notifyCalendarChange();
}
export function saveCalendarEvent(event: CalendarEvent, expected?: CalendarEvent | null): void {
  const raw = localStorage.getItem(CALENDAR_KEY); const events = requireEvents();
  const current = events.find((item) => item.id === event.id); assertEventUnchanged(current, expected);
  const next = current ? events.map((item) => item.id === event.id ? event : item) : [...events, event]; validateEvents(next);
  const retention = current?.type === 'exam' && event.type !== 'exam' ? prepareExamRetention([eventStudyTarget(current)!]) : null;
  guardedStorageWrite([{ key: CALENDAR_KEY, value: JSON.stringify(next) }, ...(retention ? [retention.write] : [])], { [CALENDAR_KEY]: raw, ...retention?.expected });
  notifyCalendarChange(); if (retention) notifyExamRecords();
}
export function deleteCalendarEvent(id: string, expected?: CalendarEvent): void {
  const raw = localStorage.getItem(CALENDAR_KEY); const events = requireEvents(); const current = events.find((item) => item.id === id);
  if (!current) throw new Error('Este evento ya se ha eliminado en otra pestaña.'); assertEventUnchanged(current, expected);
  const retention = current.type === 'exam' ? prepareExamRetention([eventStudyTarget(current)!]) : null;
  guardedStorageWrite([{ key: CALENDAR_KEY, value: JSON.stringify(events.filter((event) => event.id !== id)) }, ...(retention ? [retention.write] : [])], { [CALENDAR_KEY]: raw, ...retention?.expected });
  notifyCalendarChange(); if (retention) notifyExamRecords();
}
export function useCalendarEvents() {
  const [state, setState] = useState(readEvents);
  useEffect(() => {
    const refresh = () => setState(readEvents());
    const onStorage = (event: StorageEvent) => { if (event.key === CALENDAR_KEY || event.key === null) refresh(); };
    window.addEventListener(CALENDAR_CHANGE, refresh); window.addEventListener('storage', onStorage); window.addEventListener('focus', refresh); document.addEventListener('visibilitychange', refresh); refresh();
    return () => { window.removeEventListener(CALENDAR_CHANGE, refresh); window.removeEventListener('storage', onStorage); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  return state;
}
