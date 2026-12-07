import { dayKey, validDay } from '../planner/planner.engine.ts';

export interface QuickTask { id: string; text: string; date: string; completed: boolean }
export interface HomeData { tasks: QuickTask[]; dailyGoalMinutes: number | null }
export const HOME_KEY = 'studonium.home.v1';
export const HOME_CHANGE = 'studonium:home-changed';

export function readHome(): { data: HomeData; error: string } {
  try {
    const raw = localStorage.getItem(HOME_KEY);
    if (raw === null) return { data: { tasks: [], dailyGoalMinutes: null }, error: '' };
    const data = JSON.parse(raw) as HomeData;
    if (!data || !Array.isArray(data.tasks) || !data.tasks.every((task) => task && typeof task.id === 'string' && task.id.length > 0 && typeof task.text === 'string' && task.text.trim().length > 0 && task.text.length <= 180 && validDay(task.date) && typeof task.completed === 'boolean') || new Set(data.tasks.map((task) => task.id)).size !== data.tasks.length || !(data.dailyGoalMinutes === null || validGoal(data.dailyGoalMinutes))) throw new Error('Invalid Home data');
    return { data, error: '' };
  } catch { return { data: { tasks: [], dailyGoalMinutes: null }, error: 'No se han podido leer tus tareas u objetivo de Inicio. Los datos guardados se conservan; revisa el almacenamiento y recarga.' }; }
}
function validGoal(value: unknown): value is number { return typeof value === 'number' && Number.isInteger(value) && value >= 10 && value <= 1440 && value % 10 === 0; }
function mutate(change: (data: HomeData) => void) {
  const stored = readHome();
  if (stored.error) throw new Error(stored.error);
  change(stored.data);
  try { localStorage.setItem(HOME_KEY, JSON.stringify(stored.data)); }
  catch { throw new Error('No se ha podido guardar el cambio. Tus tareas y objetivo anteriores se conservan.'); }
  window.dispatchEvent(new Event(HOME_CHANGE));
}
function taskById(data: HomeData, id: string): QuickTask {
  const task = data.tasks.find((item) => item.id === id);
  if (!task) throw new Error('Esta tarea ya no está disponible.');
  return task;
}
function cleanText(text: string): string {
  const clean = text.trim();
  if (!clean || clean.length > 180) throw new Error('Escribe una tarea de entre 1 y 180 caracteres.');
  return clean;
}
export function addQuickTask(text: string) {
  const clean = cleanText(text);
  mutate((data) => data.tasks.push({ id: crypto.randomUUID(), text: clean, date: dayKey(new Date()), completed: false }));
}
export function completeQuickTask(id: string, completed: boolean) { mutate((data) => { taskById(data, id).completed = completed; }); }
export function editQuickTask(id: string, text: string) { const clean = cleanText(text); mutate((data) => { taskById(data, id).text = clean; }); }
export function deleteQuickTask(id: string) { mutate((data) => { taskById(data, id); data.tasks = data.tasks.filter((task) => task.id !== id); }); }
export function moveQuickTaskToToday(id: string) { mutate((data) => { taskById(data, id).date = dayKey(new Date()); }); }
export function setDailyGoal(minutes: number | null) {
  if (minutes !== null && !validGoal(minutes)) throw new Error('Elige un objetivo entre 10 min y 24 h, en bloques de 10 min.');
  mutate((data) => { data.dailyGoalMinutes = minutes; });
}
