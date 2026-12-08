import test from 'node:test';
import assert from 'node:assert/strict';
import { agendaForDay, dayDistance, examCountdown, overdueStudyPlans, plannedMinutesToday, todayStudyTargets, upcomingExams } from '../src/features/home/home.models.ts';
import { addQuickTask, completeQuickTask, deleteQuickTask, editQuickTask, HOME_KEY, moveQuickTaskToToday, readHome, setDailyGoal } from '../src/features/home/home.storage.ts';

process.env.TZ = 'Europe/Madrid';
const minute = 60000;
const event = (overrides = {}) => ({ id: 'event', title: 'Física', description: '', type: 'exam', date: '2027-03-29', allDay: true, startTime: '10:00', endTime: '11:00', completed: false, color: '#A78BCC', ...overrides });
const plan = (overrides = {}) => ({ id: 'plan', name: 'Física', subject: 'Mecánica', startDate: '2027-03-26', examDate: '2027-03-29', dailyMinutes: 40, weekdays: [0,1,2,3,4,5,6], topics: [{id:'topic',name:'Dinámica',minutes:120}], days: ['26','27','28'].map(day => ({date:`2027-03-${day}`,minutes:40})), ...overrides });

test('el examen vinculado es la fuente de fecha, asignatura, nombre y color en Inicio', () => {
  const p = plan({ calendarEventId: 'linked' });
  const e = event({id:'linked', title:'Física aplazada', date:'2027-03-30', subject:'Óptica', color:'#86ABD3', planId:p.id});
  const result = upcomingExams([e], {plans:[p],runs:[]}, '2027-03-29');
  assert.equal(result.length, 1);
  assert.equal(result[0].name, e.title);
  assert.equal(result[0].date, e.date);
  assert.equal(result[0].subject, e.subject);
  assert.equal(result[0].color, e.color);
  assert.equal(result[0].plan.id, p.id);
});

test('archivar un plan conserva su examen y excluye sus objetivos activos de Inicio', () => {
  const p = plan({archived:true,calendarEventId:'linked'});
  const e = event({id:'linked',planId:p.id});
  const data = {plans:[p],runs:[]};
  const exams = upcomingExams([e], data, '2027-03-27');
  assert.equal(exams.length, 1);
  assert.equal(exams[0].plan, undefined);
  assert.equal(exams[0].progress, undefined);
  assert.equal(todayStudyTargets(data, '2027-03-27').length, 0);
  assert.equal(overdueStudyPlans(data, '2027-03-27').length, 0);
  assert.equal(plannedMinutesToday(data, '2027-03-27'), 0);
});

test('el objetivo de hoy descuenta lo adelantado otros días sin quitar el estudio real de hoy', () => {
  const p = plan({scheduleRevision:'revision',days:[{date:'2027-03-27',minutes:20}]});
  const data = {plans:[p],runs:[{id:'advance',planId:p.id,creditMode:'advance',days:[{date:'2027-03-26',studiedMs:10*minute,creditedMs:10*minute,allocations:[{date:'2027-03-27',ms:10*minute,revision:'revision'}]}]}]};
  assert.equal(plannedMinutesToday(data, '2027-03-27'), 10);
  data.runs.push({id:'today',planId:p.id,days:[{date:'2027-03-27',studiedMs:10*minute,creditedMs:10*minute,allocations:[{date:'2027-03-27',ms:10*minute,revision:'revision'}]}]});
  assert.equal(plannedMinutesToday(data, '2027-03-27'), 10);
  data.runs.pop();
  data.runs[0].days[0].allocations[0].ms = 20*minute;
  data.runs[0].days[0].creditedMs = 20*minute;
  data.runs[0].days[0].studiedMs = 20*minute;
  assert.equal(plannedMinutesToday(data, '2027-03-27'), 0);
});

test('adelantos de un reparto anterior no se descuentan dos veces tras reorganizar', () => {
  const p = plan({scheduleRevision:'new',days:[{date:'2027-03-27',minutes:10}]});
  const data = {plans:[p],runs:[{id:'advance',planId:p.id,days:[{date:'2027-03-26',studiedMs:20*minute,creditedMs:20*minute,allocations:[{date:'2027-03-27',ms:20*minute,revision:'old'}]}]}]};
  assert.equal(plannedMinutesToday(data, '2027-03-27'), 10);
});

test('exámenes ordenados; solo se deduplican los vinculados y solo los planes tienen progreso', () => {
  const p = plan({ calendarEventId: 'linked' });
  const data = { plans: [p], runs: [{id:'run',planId:p.id,days:[{date:'2027-03-26',studiedMs:30*minute,creditedMs:30*minute}]}] };
  const result = upcomingExams([event({id:'linked'}),event({id:'unlinked',date:'2027-03-28'}),event({id:'past',date:'2027-03-25'})], data, '2027-03-27');
  assert.equal(result.length, 2);
  assert.equal(result[0].id, 'event:unlinked');
  assert.equal(result[0].progress, undefined);
  assert.equal(result[1].progress, 25);
  assert.equal(result[1].subject, 'Mecánica');
});

test('cuenta atrás por fechas locales, incluso durante cambios de horario', () => {
  assert.equal(dayDistance('2027-03-27','2027-03-29'), 2);
  assert.equal(dayDistance('2027-10-30','2027-11-01'), 2);
  assert.equal(examCountdown('2027-03-28','2027-03-28'), 'Hoy');
  assert.equal(examCountdown('2027-03-29','2027-03-28'), 'Mañana');
});

test('agenda de hoy incluye avisos de eventos futuros sin duplicar la misma entrada', () => {
  const events = [event({id:'today',type:'event',date:'2027-03-27',allDay:false,reminderSeconds:3600}),event({id:'reminder',date:'2027-03-28',allDay:false,reminderSeconds:86400}),event({id:'done',type:'task',date:'2027-03-27',completed:true}),event({id:'exam',date:'2027-03-27'})];
  const result = agendaForDay(events,'2027-03-27');
  assert.deepEqual(result.map(item => item.event.id), ['reminder','today']);
  assert.equal(result[0].reminderOnly, true);
  assert.equal(result[1].reminderOnly, false);
});

test('atrasados: un grupo por plan activo, sin objetivos archivados ni crédito duplicado', () => {
  const p = plan();
  const data = { plans: [p,plan({id:'ended',examDate:'2027-03-27'}),plan({id:'archived',days:[{date:'2027-03-26',minutes:40,archived:true}]})], runs: [{id:'run',planId:p.id,days:[{date:'2027-03-26',studiedMs:20*minute,creditedMs:20*minute},{date:'2027-03-28',studiedMs:20*minute,creditedMs:20*minute}]}] };
  const result = overdueStudyPlans(data,'2027-03-28');
  assert.equal(result.length,1);
  assert.equal(result[0].days,2);
  assert.equal(result[0].pending,60*minute);
  assert.equal(todayStudyTargets(data,'2027-03-28')[0].pending,20*minute);
  assert.equal(plannedMinutesToday({plans:[p],runs:[]},'2027-03-28'),40);
});

const values = new Map();
function setupHomeStorage() {
  values.clear();
  globalThis.window = new EventTarget();
  globalThis.localStorage = { getItem: key => values.get(key) ?? null, setItem: (key,value) => values.set(key,value) };
}

test('tareas y objetivo propios: CRUD persistente sin escribir en agenda ni planificador', () => {
  setupHomeStorage(); values.set('studonium.calendar.v1','calendar-original'); values.set('studonium.planner.v1','planner-original');
  assert.equal(readHome().data.dailyGoalMinutes,null);
  addQuickTask('  Preparar apuntes  ');
  const task = readHome().data.tasks[0];
  editQuickTask(task.id,'Revisar apuntes'); completeQuickTask(task.id,true); completeQuickTask(task.id,false);
  const saved = readHome().data; saved.tasks[0].date='2026-01-01'; values.set(HOME_KEY,JSON.stringify(saved));
  moveQuickTaskToToday(task.id);
  assert.equal(readHome().data.tasks.length,1);
  assert.equal(readHome().data.tasks[0].id,task.id);
  assert.notEqual(readHome().data.tasks[0].date,'2026-01-01');
  setDailyGoal(90); assert.equal(readHome().data.dailyGoalMinutes,90);
  deleteQuickTask(task.id); assert.equal(readHome().data.tasks.length,0);
  assert.equal(values.get('studonium.calendar.v1'),'calendar-original');
  assert.equal(values.get('studonium.planner.v1'),'planner-original');
});

test('datos corruptos y fallos de guardado conservan el registro anterior', () => {
  setupHomeStorage();
  values.set(HOME_KEY,'broken');
  assert.ok(readHome().error);
  assert.throws(() => addQuickTask('No sobrescribir'));
  assert.equal(values.get(HOME_KEY),'broken');
  values.set(HOME_KEY,JSON.stringify({tasks:[],dailyGoalMinutes:30}));
  const before=values.get(HOME_KEY); const original=globalThis.localStorage.setItem;
  globalThis.localStorage.setItem=()=>{throw new Error('Blocked');};
  try { assert.throws(() => setDailyGoal(60)); } finally { globalThis.localStorage.setItem=original; }
  assert.equal(values.get(HOME_KEY),before);
  assert.throws(()=>setDailyGoal(0)); assert.throws(()=>setDailyGoal(1441));
});
