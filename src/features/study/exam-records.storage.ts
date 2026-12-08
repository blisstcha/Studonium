import { guardedStorageWrite, STORAGE_CONFLICT } from '../../shared/local.transaction.ts';
import type { StorageWrite } from '../../shared/local.transaction';
import { isStudyTarget } from './study.targets.ts';
import type { ExamRecord, StudyTarget } from './study.targets';

export const EXAM_RECORDS_KEY = 'studonium.exam-records.v1';
export const EXAM_RECORDS_CHANGE = 'studonium:exam-records-changed';
export function validGrade(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= 1000);
}
export function readExamRecords(): { records: ExamRecord[]; error: string } {
  try {
    const raw = localStorage.getItem(EXAM_RECORDS_KEY);
    if (raw === null) return { records: [], error: '' };
    const records: unknown = JSON.parse(raw);
    if (!Array.isArray(records) || !records.every((item) => isStudyTarget(item) && item.type === 'exam' && validGrade((item as ExamRecord).grade)) ||
      new Set(records.map((item) => item.eventId)).size !== records.length) throw new Error('Invalid exam records');
    return { records, error: '' };
  } catch { return { records: [], error: 'No se ha podido leer el registro de exámenes. Tus notas anteriores no se han sobrescrito.' }; }
}
export function notifyExamRecords(): void { window.dispatchEvent(new Event(EXAM_RECORDS_CHANGE)); }
export function prepareExamRetention(targets: StudyTarget[]): { write: StorageWrite; expected: Record<string, string | null> } | null {
  const exams = targets.filter((target) => target.type === 'exam');
  if (!exams.length) return null;
  const raw = localStorage.getItem(EXAM_RECORDS_KEY);
  const stored = readExamRecords();
  if (stored.error) throw new Error(stored.error);
  const records = new Map(stored.records.map((record) => [record.eventId, record]));
  for (const target of exams) {
    if (!isStudyTarget(target)) throw new Error('Los datos del examen no son válidos.');
    records.set(target.eventId, { ...target, type: 'exam', grade: records.get(target.eventId)?.grade ?? null });
  }
  const value = JSON.stringify([...records.values()]);
  return value === raw ? null : { write: { key: EXAM_RECORDS_KEY, value }, expected: { [EXAM_RECORDS_KEY]: raw } };
}
export function saveExamGrade(target: StudyTarget, grade: number | null, expectedGrade?: number | null): void {
  if (!isStudyTarget(target) || target.type !== 'exam' || !validGrade(grade)) throw new Error('Escribe una nota entera del 1 al 1000, o deja el cuadro vacío.');
  const raw = localStorage.getItem(EXAM_RECORDS_KEY);
  const stored = readExamRecords();
  if (stored.error) throw new Error(stored.error);
  const current = stored.records.find((record) => record.eventId === target.eventId);
  if (expectedGrade !== undefined && (current?.grade ?? null) !== expectedGrade) throw new Error(STORAGE_CONFLICT);
  if (current && current.grade === grade) return;
  const record: ExamRecord = { ...(current ?? target), type: 'exam', grade };
  const records = current ? stored.records.map((item) => item.eventId === target.eventId ? record : item) : [...stored.records, record];
  guardedStorageWrite([{ key: EXAM_RECORDS_KEY, value: JSON.stringify(records) }], { [EXAM_RECORDS_KEY]: raw });
  notifyExamRecords();
}
