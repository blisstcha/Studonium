import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAutomaticSchedule, buildSchedule, MINUTE, topicsForRange, splitStudyTime, validDay, validStartDate } from '../src/features/planner/planner.engine.ts';
import { formatDuration } from '../src/shared/duration.ts';

process.env.TZ = 'Europe/Madrid';
const empty = () => ({ plans: [], runs: [] });
const plan = (overrides = {}) => ({ id: 'physics', name: 'Física', subject: '', startDate: '2026-12-05', examDate: '2026-12-15', weekdays: [0, 1, 2, 3, 4, 5, 6], dailyMinutes: 120, topics: [{ id: 'a', name: 'Cinemática', minutes: 600 }, { id: 'b', name: 'Dinámica', minutes: 600 }], days: [], ...overrides });

test('20 h / 10 días: mínimo 2 h; nunca incluye el examen', () => {
  const insufficient = buildSchedule(empty(), plan({ dailyMinutes: 60 }));
  assert.equal(insufficient.minimum, 120);
  assert.equal(insufficient.missing, 600 * MINUTE);
  const result = buildSchedule(empty(), plan());
  assert.equal(result.days.length, 10);
  assert.ok(result.days.every((day) => day.minutes === 120 && day.date < '2026-12-15'));
});

test('reparto exacto en saltos de diez, temas en orden', () => {
  const p = plan({ examDate: '2026-12-12', topics: [{ id: 'a', name: 'Primero', minutes: 40 }, { id: 'b', name: 'Segundo', minutes: 260 }] });
  const result = buildSchedule(empty(), p);
  assert.deepEqual(result.days.map((d) => d.minutes), [50, 50, 40, 40, 40, 40, 40]);
  assert.deepEqual(topicsForRange(p, 0, 50 * MINUTE), ['1. Primero', '2. Segundo']);
  assert.deepEqual(topicsForRange(p, 50 * MINUTE, 50 * MINUTE), ['2. Segundo']);
});

test('5 h máximas conjuntas; otros planes elevan el mínimo viable', () => {
  const data = empty();
  data.plans.push(plan({ id: 'other', days: ['05', '06', '07', '08', '09'].map((day) => ({ date: `2026-12-${day}`, minutes: 240 })) }));
  assert.equal(buildSchedule(data, plan()).minimum, 180);
  const result = buildSchedule(data, plan({ dailyMinutes: 180 }));
  assert.equal(result.missing, 0);
  assert.ok(result.days.every((day) => day.minutes + (data.plans[0].days.find((d) => d.date === day.date)?.minutes ?? 0) <= 300));
  assert.equal(result.days.reduce((sum, day) => sum + day.minutes, 0), 1200);
});

test('inviable incluso a 5 h: no ofrece un mínimo inválido', () => {
  const result = buildSchedule(empty(), plan({ examDate: '2026-12-11', dailyMinutes: 300, topics: [{ id: 'a', name: 'Tema', minutes: 1860 }] }));
  assert.equal(result.minimum, null);
  assert.equal(result.missing, 60 * MINUTE);
});

test('respeta días elegidos y cambio de horario de verano', () => {
  const result = buildSchedule(empty(), plan({ startDate: '2026-03-27', examDate: '2026-03-31', weekdays: [5, 0], topics: [{ id: 'a', name: 'Tema', minutes: 60 }] }));
  assert.deepEqual(result.days.map((d) => d.date), ['2026-03-27', '2026-03-29']);
});

test('reorganiza lo pendiente conservando crédito parcial y capacidad', () => {
  const p = plan({ startDate: '2026-12-05', examDate: '2026-12-07', topics: [{ id: 'a', name: 'Tema', minutes: 120 }], days: [{ date: '2026-12-05', minutes: 60 }, { date: '2026-12-06', minutes: 60 }] });
  const data = { plans: [p], runs: [{ id: 'run', planId: p.id, days: [{ date: '2026-12-05', studiedMs: 30 * MINUTE, creditedMs: 30 * MINUTE }, { date: '2026-12-06', studiedMs: 10.5 * MINUTE, creditedMs: 10.5 * MINUTE }] }] };
  const result = buildSchedule(data, p, '2026-12-06', true);
  assert.equal(result.required, 79.5 * MINUTE);
  assert.equal(result.days[0].minutes, 90);
});

test('tiempo real separado por medianoche local; fechas válidas', () => {
  assert.deepEqual(splitStudyTime(new Date('2026-12-06T00:01:00+01:00').getTime(), 2 * MINUTE), [{ date: '2026-12-05', ms: MINUTE }, { date: '2026-12-06', ms: MINUTE }]);
  assert.equal(validDay('2028-02-29'), true);
  assert.equal(validDay('2026-02-29'), false);
});

test('duraciones legibles a partir de una hora', () => {
  assert.equal(formatDuration(30), '30 min');
  assert.equal(formatDuration(60), '1 h 0 min');
  assert.equal(formatDuration(90), '1 h 30 min');
  assert.equal(formatDuration(120), '2 h 0 min');
  assert.equal(formatDuration(300), '5 h 0 min');
});

test('inicio: bloquea fechas anteriores al día de creación, permite hoy y futuro', () => {
  assert.equal(validStartDate('2026-12-04', '2026-12-05'), false);
  assert.equal(validStartDate('2026-12-05', '2026-12-05'), true);
  assert.equal(validStartDate('2026-12-06', '2026-12-05'), true);
  assert.equal(validStartDate('2026-02-30', '2026-02-01'), false);
  assert.equal(validStartDate('2026-12-05', '2026-12-06'), false);
});

test('máximo automático: 18 h en 12 días son 1 h 30 min diarios', () => {
  const p = plan({ examDate: '2026-12-17', dailyMinutes: 10, topics: [{ id: 'a', name: 'Física', minutes: 1080 }] });
  const result = buildAutomaticSchedule(empty(), p);
  assert.equal(result.dailyMinutes, 90);
  assert.deepEqual(result.days.map((d) => d.minutes), Array(12).fill(90));
  assert.equal(result.missing, 0);
});

test('máximo automático: 17 h 50 min dejan 1 h 20 min para el último día', () => {
  const p = plan({ examDate: '2026-12-17', topics: [{ id: 'a', name: 'Física', minutes: 1070 }] });
  const result = buildAutomaticSchedule(empty(), p);
  assert.equal(result.dailyMinutes, 90);
  assert.deepEqual(result.days.map((d) => d.minutes), [...Array(11).fill(90), 80]);
  assert.equal(result.days.reduce((sum, d) => sum + d.minutes, 0), 1070);
});

test('el máximo automático respeta otros planes y rechaza sobrepasar 5 h conjuntas', () => {
  const data = empty();
  data.plans.push(plan({ id: 'other', days: ['05', '06', '07', '08', '09'].map((day) => ({ date: `2026-12-${day}`, minutes: 240 })) }));
  const result = buildAutomaticSchedule(data, plan());
  assert.equal(result.dailyMinutes, 180);
  assert.equal(result.days.reduce((sum, d) => sum + d.minutes, 0), 1200);
  assert.ok(result.days.every((d) => d.minutes + (data.plans[0].days.find((day) => day.date === d.date)?.minutes ?? 0) <= 300));
  const impossible = buildAutomaticSchedule(empty(), plan({ examDate: '2026-12-06' }));
  assert.equal(impossible.minimum, null);
  assert.ok(impossible.missing > 0);
});

test('reorganiza automáticamente lo pendiente sin perder crédito parcial', () => {
  const p = plan({ examDate: '2026-12-08', dailyMinutes: 10, topics: [{ id: 'a', name: 'Tema', minutes: 360 }] });
  const data = { plans: [p], runs: [{ id: 'run', planId: p.id, days: [{ date: '2026-12-05', studiedMs: 30 * MINUTE, creditedMs: 30 * MINUTE }, { date: '2026-12-06', studiedMs: 10.5 * MINUTE, creditedMs: 10.5 * MINUTE }] }] };
  const result = buildAutomaticSchedule(data, p, '2026-12-06', true);
  assert.equal(result.required, 319.5 * MINUTE);
  assert.equal(result.dailyMinutes, 170);
  assert.equal(result.days.reduce((sum, d) => sum + d.minutes, 0), 330);
  assert.ok(result.days.every((d) => d.date >= '2026-12-06' && d.minutes <= 170));
});
