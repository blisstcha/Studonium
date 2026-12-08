import test from 'node:test';
import assert from 'node:assert/strict';
import { CALENDAR_KEY, deleteCalendarEvent, readEvents, saveCalendarEvent } from '../src/features/calendar/calendar.storage.ts';
import { appendFocusTime, beginFocusRun, commitPlanChange, deleteExamPlan, ensureLinkedExams, PLANNER_KEY, previewExamPlan, readPlanner, saveAgendaEvent, saveExamPlan } from '../src/features/planner/planner.storage.ts';
import { dayKey, MINUTE } from '../src/features/planner/planner.engine.ts';
import { EXAM_RECORDS_KEY, readExamRecords, saveExamGrade, validGrade } from '../src/features/study/exam-records.storage.ts';
import { eventStudyTarget, examStudyRows, formatDedicatedTime, targetStudyMs } from '../src/features/study/study.targets.ts';

const today = dayKey(new Date());
const after = n => {const date=new Date(`${today}T12:00:00`);date.setDate(date.getDate()+n);return dayKey(date);};
const event = (id='exam', more={}) => ({id,title:'Teoría de Máquinas',subject:'Máquinas',description:'Traer calculadora',type:'exam',date:after(3),startTime:'16:00',endTime:'19:00',allDay:false,color:'#A78BCC',completed:false,reminderSeconds:null,...more});
const plan = more => ({id:'plan',name:'Teoría de Máquinas',subject:'Máquinas',startDate:today,examDate:after(3),weekdays:[0,1,2,3,4,5,6],dailyMinutes:300,topics:[{id:'a',name:'Tema 1',minutes:60}],days:[],...more});
function setup(seed={}) {
  const values=new Map(Object.entries(seed).map(([key,value])=>[key,typeof value==='string'?value:JSON.stringify(value)]));
  let blocked=null;
  globalThis.localStorage={getItem:key=>values.get(key)??null,setItem:(key,value)=>{if(key===blocked)throw new Error('Full');values.set(key,String(value));},removeItem:key=>values.delete(key)};
  globalThis.window=new EventTarget();
  return {values,fail:key=>{blocked=key;}};
}
const rows=()=>examStudyRows(readEvents().events,readPlanner().data,readExamRecords().records,today);

test('exámenes manuales guardan el tiempo real sin crédito, incluso si la sesión sigue parcial',()=>{
  setup();saveCalendarEvent(event(),null);beginFocusRun('run',null,'daily','exam');
  appendFocusTime('run',[{date:today,ms:630000}]);
  const data=readPlanner().data;
  assert.equal(data.runs[0].studyTarget.type,'exam');
  assert.equal(data.runs[0].days[0].creditedMs,0);
  assert.equal(rows()[0].studiedMs,630000);
  assert.equal(formatDedicatedTime(rows()[0].studiedMs),'10 min');
});

test('tareas se vinculan a Focus y los eventos quedan rechazados sin crear sesiones',()=>{
  setup();saveCalendarEvent(event('task',{type:'task'}),null);saveCalendarEvent(event('meeting',{type:'event'}),null);
  beginFocusRun('task-run',null,'daily','task');appendFocusTime('task-run',[{date:today,ms:10*MINUTE}]);
  assert.equal(targetStudyMs(readPlanner().data,readEvents().events,{eventId:'task',type:'task'}),10*MINUTE);
  assert.equal(rows().length,0);
  const raw=localStorage.getItem(PLANNER_KEY);
  assert.throws(()=>beginFocusRun('bad',null,'daily','meeting'),/eventos/);
  assert.equal(localStorage.getItem(PLANNER_KEY),raw);
});

test('un examen con plan suma todo el tiempo dedicado una sola vez, no solo el crédito diario',()=>{
  setup();saveCalendarEvent(event(),null);saveExamPlan(plan({calendarEventId:'exam'}));
  beginFocusRun('run','plan');appendFocusTime('run',[{date:today,ms:40*MINUTE}]);
  const result=rows();
  assert.equal(result.length,1);
  assert.equal(result[0].eventId,'exam');
  assert.equal(result[0].studiedMs,40*MINUTE);
  assert.equal(readPlanner().data.runs[0].days[0].creditedMs,20*MINUTE);
  assert.throws(()=>beginFocusRun('wrong','plan','daily','missing'),/Selecciona/);
});

test('el estudio libre tras completar el objetivo conserva su examen sin avanzar el plan',()=>{
  setup();saveCalendarEvent(event(),null);saveExamPlan(plan({calendarEventId:'exam'}));
  beginFocusRun('daily','plan');appendFocusTime('daily',[{date:today,ms:20*MINUTE}]);
  beginFocusRun('extra',null,'daily','exam');appendFocusTime('extra',[{date:today,ms:30*MINUTE}]);
  assert.equal(rows()[0].studiedMs,50*MINUTE);
  assert.equal(readPlanner().data.runs[1].planId,null);
  assert.equal(readPlanner().data.runs[1].days[0].creditedMs,0);
});

test('los planes antiguos conservan fechas y tiempos y reciben una referencia estadística estable',()=>{
  const old=plan({days:[{date:today,minutes:60}],dailyMinutes:60});
  const days=[{date:today,studiedMs:25*MINUTE,creditedMs:20*MINUTE}];
  setup({[PLANNER_KEY]:{plans:[old],runs:[{id:'legacy',planId:'plan',days}]}});
  ensureLinkedExams();
  const data=readPlanner().data;
  assert.equal(data.runs[0].studyTarget.eventId,data.plans[0].calendarEventId);
  assert.deepEqual(data.runs[0].days,days);
  assert.equal(rows().length,1);assert.equal(rows()[0].studiedMs,25*MINUTE);
  const raw=localStorage.getItem(PLANNER_KEY);ensureLinkedExams();assert.equal(localStorage.getItem(PLANNER_KEY),raw);
});

test('borrar un examen conserva su historial, horario, nota y el estudio posterior de una sesión iniciada',()=>{
  setup();const exam=event();saveCalendarEvent(exam,null);saveExamGrade(eventStudyTarget(exam),999,null);
  beginFocusRun('run',null,'daily','exam');appendFocusTime('run',[{date:today,ms:5*MINUTE}]);
  deleteCalendarEvent('exam',exam);appendFocusTime('run',[{date:today,ms:5*MINUTE}]);
  assert.equal(readEvents().events.length,0);
  assert.equal(rows().length,1);assert.equal(rows()[0].historical,true);
  assert.equal(rows()[0].studiedMs,10*MINUTE);assert.equal(rows()[0].grade,999);
  assert.equal(rows()[0].startTime,'16:00');
});

test('borrar un plan conserva la atribución de los registros y las sesiones siguen contando igual',()=>{
  setup();saveCalendarEvent(event(),null);saveExamPlan(plan({calendarEventId:'exam'}));
  beginFocusRun('run','plan');appendFocusTime('run',[{date:today,ms:10*MINUTE}]);
  deleteExamPlan('plan');
  const run=readPlanner().data.runs[0];
  assert.equal(run.planId,null);assert.equal(run.studyTarget.eventId,'exam');
  assert.equal(run.days[0].studiedMs,10*MINUTE);assert.equal(rows()[0].studiedMs,10*MINUTE);
});

test('renombrar un examen mantiene su identidad y cambiarlo a tarea no mezcla los tiempos',()=>{
  setup();const exam=event();saveCalendarEvent(exam,null);beginFocusRun('exam-run',null,'daily','exam');appendFocusTime('exam-run',[{date:today,ms:10*MINUTE}]);
  const renamed={...exam,title:'Máquinas final'};saveAgendaEvent(renamed,exam);
  assert.equal(rows()[0].title,'Máquinas final');assert.equal(rows()[0].studiedMs,10*MINUTE);
  const task={...renamed,type:'task'};saveAgendaEvent(task,renamed);
  beginFocusRun('task-run',null,'daily','exam');appendFocusTime('task-run',[{date:today,ms:20*MINUTE}]);
  assert.equal(rows()[0].studiedMs,10*MINUTE);
  assert.equal(targetStudyMs(readPlanner().data,readEvents().events,{eventId:'exam',type:'task'}),20*MINUTE);
});

test('cambiar el examen vinculado no reasigna el estudio histórico a otro examen',()=>{
  setup();saveExamPlan(plan());
  const original=readPlanner().data.plans[0];beginFocusRun('old','plan');appendFocusTime('old',[{date:today,ms:10*MINUTE}]);
  saveCalendarEvent(event('new',{title:'Nuevo examen'}),null);
  commitPlanChange(previewExamPlan({...original,calendarEventId:'new',name:'Nuevo examen'},today,original));
  assert.equal(rows().find(row=>row.eventId===original.calendarEventId).studiedMs,10*MINUTE);
  assert.equal(rows().find(row=>row.eventId==='new').studiedMs,0);
});

test('notas: solo enteros del 1 al 1000 o vacío, sin sobrescribir datos inválidos',()=>{
  setup();const target=eventStudyTarget(event());
  for(const valid of [null,1,9,999,1000])assert.equal(validGrade(valid),true);
  for(const invalid of [0,-1,1001,9.5,NaN,Infinity,'9'])assert.equal(validGrade(invalid),false);
  saveExamGrade(target,1,null);saveExamGrade(target,1000,1);
  const raw=localStorage.getItem(EXAM_RECORDS_KEY);
  assert.throws(()=>saveExamGrade(target,0,1000),/1 al 1000/);
  assert.equal(localStorage.getItem(EXAM_RECORDS_KEY),raw);
  saveExamGrade(target,null,1000);assert.equal(readExamRecords().records[0].grade,null);
});

test('notas de distintos exámenes se combinan y una edición atrasada del mismo campo se rechaza',()=>{
  setup();const a=eventStudyTarget(event('a')),b=eventStudyTarget(event('b'));
  saveExamGrade(a,9,null);saveExamGrade(b,99,null);
  assert.equal(readExamRecords().records.length,2);
  saveExamGrade(a,10,9);const raw=localStorage.getItem(EXAM_RECORDS_KEY);
  assert.throws(()=>saveExamGrade(a,8,9),/otra pestaña/);
  assert.equal(localStorage.getItem(EXAM_RECORDS_KEY),raw);
  assert.equal(readExamRecords().records.find(row=>row.eventId==='b').grade,99);
});

test('fallos y datos corruptos del registro no destruyen notas, calendario ni progreso',()=>{
  const state=setup();saveCalendarEvent(event(),null);saveExamPlan(plan({calendarEventId:'exam'}));
  beginFocusRun('run','plan');appendFocusTime('run',[{date:today,ms:10*MINUTE}]);
  const calendar=localStorage.getItem(CALENDAR_KEY),data=localStorage.getItem(PLANNER_KEY);
  state.fail(EXAM_RECORDS_KEY);assert.throws(()=>deleteExamPlan('plan'));
  assert.equal(localStorage.getItem(CALENDAR_KEY),calendar);assert.equal(localStorage.getItem(PLANNER_KEY),data);
  state.fail(null);localStorage.setItem(EXAM_RECORDS_KEY,'bad');
  assert.ok(readExamRecords().error);assert.throws(()=>saveExamGrade(eventStudyTarget(event()),9,null));
  assert.equal(localStorage.getItem(EXAM_RECORDS_KEY),'bad');
  assert.throws(()=>deleteCalendarEvent('exam',readEvents().events[0]));
  assert.equal(localStorage.getItem(CALENDAR_KEY),calendar);
});
