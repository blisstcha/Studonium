import test from 'node:test';
import assert from 'node:assert/strict';
import { advanceTimer, createTimer, formatCountdown, pauseTimer, startTimer, validMinutes } from '../src/features/focus/focus.timer.ts';
import { DEFAULT_PLAN_COLOR, getPlanColor, validPlanColor } from '../src/features/planner/planner.colors.ts';

test('Focus acepta de 10 a 120 min en pasos de diez', () => {
  for (let minutes = 10; minutes <= 120; minutes += 10) assert.equal(validMinutes(minutes), true);
  for (const minutes of [0, 5, 15, 125, 130, -10, NaN, Infinity]) assert.equal(validMinutes(minutes), false);
  assert.throws(() => createTimer(5));
});

test('cuenta atrás sin ceros de relleno en segundos ni minutos', () => {
  assert.equal(formatCountdown(600000), '10 min 0 s');
  assert.equal(formatCountdown(61000), '1 min 1 s');
  assert.equal(formatCountdown(10000), '0 min 10 s');
  assert.equal(formatCountdown(1000), '0 min 1 s');
  assert.equal(formatCountdown(0), '0 min 0 s');
  assert.equal(formatCountdown(3600000), '1 h 0 min 0 s');
});

test('una sesión de 10 minutos se completa contando solo el tiempo activo', () => {
  let timer = startTimer(createTimer(10), 1000);
  timer = pauseTimer(timer, 241000);
  assert.equal(timer.remainingMs, 360000);
  assert.equal(advanceTimer(timer, 999999).remainingMs, 360000);
  timer = startTimer(timer, 1000000);
  timer = advanceTimer(timer, 1360000);
  assert.equal(timer.phase, 'completed');
  assert.equal(timer.remainingMs, 0);
});

test('los planes antiguos conservan su color lila y se validan los colores nuevos', () => {
  assert.equal(getPlanColor({}), DEFAULT_PLAN_COLOR);
  assert.equal(getPlanColor({ color: '#12aBcF' }), '#12aBcF');
  assert.equal(validPlanColor('#123456'), true);
  for (const value of ['red', '#123', '#12345678', 'url(test)', null, 123]) assert.equal(validPlanColor(value), false);
});
