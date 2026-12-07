import test from 'node:test';
import assert from 'node:assert/strict';
import { assertEventUnchanged, CALENDAR_KEY, deleteCalendarEvent, isCalendarEvent, readEvents, saveCalendarEvent } from '../src/features/calendar/calendar.storage.ts';
import { appendFocusTime, beginFocusRun, commitPlanChange, deleteAgendaEvent, ensureLinkedExams, PLANNER_KEY, previewCalendarEventChange, previewExamPlan, previewPlanReorganization, readPlanner, saveAgendaEvent, saveExamPlan, setExamPlanArchived } from '../src/features/planner/planner.storage.ts';
import { credited, dayAppliedCredit, dayKey, dayPending, MINUTE, topicProgress, topicsForRange } from '../src/features/planner/planner.engine.ts';
import { guardedStorageWrite } from '../src/shared/local.transaction.ts';

const today = dayKey(new Date());
const after = n => {const date = new Date(`${today}T12:00:00`);date.setDate(date.getDate()+n);return dayKey(date);};
const event = (id='exam', overrides={}) => ({id,title:'Física',description:'Traer calculadora',type:'exam',date:after(3),startTime:'10:00',endTime:'12:00',allDay:false,color:'#A78BCC',completed:false,reminderSeconds:3600,subject:'Mecánica',...overrides});
const draft = (overrides={}) => ({id:'physics',name:'Física',subject:'Mecánica',color:'#A78BCC',startDate:today,examDate:after(3),weekdays:[0,1,2,3,4,5,6],dailyMinutes:300,topics:[{id:'a',name:'Cinemática',minutes:40},{id:'b',name:'Dinámica',minutes:20}],days:[],...overrides});
function setup(seed={}) {
  const values = new Map(Object.entries(seed).map(([key,value])=>[key,typeof value==='string'?value:JSON.stringify(value)]));
  let failKey=null;
  globalThis.localStorage={getItem:key=>values.get(key)??null,setItem:(key,value)=>{if(key===failKey)throw new Error('Storage full');values.set(key,String(value));},removeItem:key=>values.delete(key)};
  globalThis.window=new EventTarget();
  return {values,fail:key=>{failKey=key;}};
}
const storedPlan = () => readPlanner().data.plans[0];

test('calendar record operations merge independent changes and reject stale edits/deletes',()=>{
  setup();
  saveCalendarEvent(event('b'),null);
  saveCalendarEvent(event('a'),null);
  assert.deepEqual(readEvents().events.map(e=>e.id),['b','a']);
  const previous=readEvents().events[0];
  saveCalendarEvent({...previous,title:'Física nueva'},previous);
  const raw=localStorage.getItem(CALENDAR_KEY);
  assert.throws(()=>saveCalendarEvent({...previous,title:'Versión atrasada'},previous),/otra pestaña/);
  assert.throws(()=>deleteCalendarEvent(previous.id,previous),/otra pestaña/);
  assert.equal(localStorage.getItem(CALENDAR_KEY),raw);
  assert.doesNotThrow(()=>assertEventUnchanged({...previous},{...previous}));
});

test('creation links a canonical exam and retains the selected manual exam reminder/time',()=>{
  setup();saveCalendarEvent(event(),null);
  saveExamPlan(draft({calendarEventId:'exam'}));
  const plan=storedPlan();const exams=readEvents().events;
  assert.equal(exams.length,1);assert.equal(plan.calendarEventId,'exam');assert.equal(exams[0].planId,plan.id);
  assert.equal(exams[0].startTime,'10:00');assert.equal(exams[0].reminderSeconds,3600);assert.equal(exams[0].description,'Traer calculadora');
  assert.equal(exams[0].planGenerated,undefined);
});

test('legacy migration is idempotent and never matches exams merely by title',()=>{
  const old=draft({days:[{date:today,minutes:60}],dailyMinutes:60});
  setup({[PLANNER_KEY]:{plans:[old],runs:[]},[CALENDAR_KEY]:[event('manual-same-title')]});
  ensureLinkedExams();
  const plan=storedPlan();assert.ok(plan.calendarEventId);assert.notEqual(plan.calendarEventId,'manual-same-title');
  assert.equal(readEvents().events.length,2);assert.equal(readEvents().events.find(e=>e.id===plan.calendarEventId).planGenerated,true);
  const first=[localStorage.getItem(PLANNER_KEY),localStorage.getItem(CALENDAR_KEY)];ensureLinkedExams();
  assert.deepEqual([localStorage.getItem(PLANNER_KEY),localStorage.getItem(CALENDAR_KEY)],first);
});

test('migration and create preserve corrupted keys and roll back a partial two-key write',()=>{
  const broken='{not json';const old=draft({days:[{date:today,minutes:60}],dailyMinutes:60});
  setup({[PLANNER_KEY]:{plans:[old],runs:[]},[CALENDAR_KEY]:broken});
  const before=localStorage.getItem(PLANNER_KEY);assert.throws(ensureLinkedExams,/agenda/);assert.equal(localStorage.getItem(CALENDAR_KEY),broken);assert.equal(localStorage.getItem(PLANNER_KEY),before);
  const store=setup();store.fail(PLANNER_KEY);
  assert.throws(()=>saveExamPlan(draft()),/Storage full/);
  assert.equal(localStorage.getItem(CALENDAR_KEY),null);assert.equal(localStorage.getItem(PLANNER_KEY),null);
});

test('linked event metadata syncs safely and date changes require a matching confirmed preview',()=>{
  setup();saveExamPlan(draft());const before=readEvents().events[0];
  const renamed={...before,title:'Examen final',subject:'Física II',color:'#85B39A',startTime:'11:00',endTime:'13:00',allDay:false,reminderSeconds:7200};
  saveAgendaEvent(renamed,before);assert.equal(storedPlan().name,'Examen final');assert.equal(storedPlan().subject,'Física II');assert.equal(storedPlan().color,'#85B39A');
  const moved={...renamed,date:after(5)};assert.throws(()=>saveAgendaEvent(moved,renamed),/Previsualiza/);
  const preview=previewCalendarEventChange(moved,renamed);assert.ok(preview);assert.equal(preview.kind,'exam');
  saveAgendaEvent(moved,renamed,preview);assert.equal(storedPlan().examDate,after(5));assert.equal(readEvents().events[0].date,after(5));
  assert.equal(readEvents().events[0].reminderSeconds,7200);
  assert.throws(()=>saveAgendaEvent({...moved,type:'task'},moved),/seguir siendo un examen/);
});

test('a stale preview cannot overwrite a new study session or another calendar write',()=>{
  setup();saveExamPlan(draft());const preview=previewPlanReorganization('physics',today);
  beginFocusRun('run','physics');appendFocusTime('run',[{date:today,ms:MINUTE}]);
  const raw=localStorage.getItem(PLANNER_KEY);assert.throws(()=>commitPlanChange(preview),/otra pestaña/);assert.equal(localStorage.getItem(PLANNER_KEY),raw);
  const fresh=previewPlanReorganization('physics',today);saveCalendarEvent(event('another'),null);
  assert.throws(()=>commitPlanChange(fresh),/otra pestaña/);assert.equal(readEvents().events.length,2);
});

test('daily mode keeps extra study separate; advance applies it to future goals without changing actual dates',()=>{
  setup();saveExamPlan(draft());beginFocusRun('daily','physics');appendFocusTime('daily',[{date:today,ms:40*MINUTE}]);
  let data=readPlanner().data;let plan=data.plans[0];assert.equal(data.runs[0].days[0].studiedMs,40*MINUTE);assert.equal(credited(data,plan.id),20*MINUTE);assert.equal(dayPending(data,plan,after(1)),20*MINUTE);
  beginFocusRun('advance','physics','advance');appendFocusTime('advance',[{date:today,ms:30*MINUTE}]);
  data=readPlanner().data;plan=data.plans[0];
  assert.equal(credited(data,plan.id),50*MINUTE);assert.equal(credited(data,plan.id,today),50*MINUTE);
  assert.equal(dayPending(data,plan,after(1)),0);assert.equal(dayAppliedCredit(data,plan,after(1)),20*MINUTE);assert.equal(dayPending(data,plan,after(2)),10*MINUTE);
  assert.ok(data.runs.every(run=>run.days.every(day=>day.date===today)));
  appendFocusTime('advance',[{date:today,ms:30*MINUTE}]);data=readPlanner().data;assert.equal(credited(data,plan.id),60*MINUTE);assert.equal(data.runs[1].days[0].studiedMs,60*MINUTE);
});

test('reorganizing after advance preserves real credit and avoids counting the future allocation twice',()=>{
  setup();saveExamPlan(draft());beginFocusRun('advance','physics','advance');appendFocusTime('advance',[{date:today,ms:40*MINUTE}]);
  const preview=previewPlanReorganization('physics',today);assert.equal(preview.required,20*MINUTE);commitPlanChange(preview);
  const data=readPlanner().data;const plan=data.plans[0];assert.equal(credited(data,plan.id),40*MINUTE);
  assert.equal(plan.days.reduce((sum,day)=>sum+dayPending(data,plan,day.date),0),20*MINUTE);
  assert.equal(dayPending(data,plan,today),0);
});

test('editing topics preserves credited progress by topic ID across reordering and prevents erasing completed work',()=>{
  setup();saveExamPlan(draft());beginFocusRun('run','physics');appendFocusTime('run',[{date:today,ms:20*MINUTE}]);
  const old=storedPlan();const update={...old,name:'Física revisada',examDate:after(5),topics:[old.topics[1],{...old.topics[0],name:'Cinemática revisada'}]};
  const preview=previewExamPlan(update,today,old);commitPlanChange(preview);
  let data=readPlanner().data;let plan=data.plans[0];assert.deepEqual(topicProgress(plan,credited(data,plan.id)).map(t=>[t.id,t.doneMs]),[['b',0],['a',20*MINUTE]]);
  assert.deepEqual(topicsForRange(plan,20*MINUTE,10*MINUTE),['1. Dinámica']);
  beginFocusRun('next','physics','advance');appendFocusTime('next',[{date:today,ms:10*MINUTE}]);data=readPlanner().data;plan=data.plans[0];assert.deepEqual(topicProgress(plan,credited(data,plan.id)).map(t=>[t.id,t.doneMs]),[['b',10*MINUTE],['a',20*MINUTE]]);
  assert.throws(()=>previewExamPlan({...plan,topics:[{...plan.topics[0],minutes:10},{...plan.topics[1],minutes:10}]},today,plan),/menores|registrado/);
  assert.throws(()=>previewExamPlan({...plan,topics:[plan.topics[0],{...plan.topics[1],minutes:10}]},today,plan),/registrado/);
});

test('explicit relink preserves manual exam provenance and replaces only generated exams',()=>{
  setup();saveCalendarEvent(event('manual-a'),null);saveExamPlan(draft({calendarEventId:'manual-a'}));
  let plan=storedPlan();let preview=previewExamPlan({...plan,calendarEventId:undefined,name:'Nuevo examen'},today,plan);
  assert.equal(preview.previousEventAction,'detach');assert.notEqual(preview.event.id,'manual-a');commitPlanChange(preview);
  assert.equal(readEvents().events.find(e=>e.id==='manual-a').title,'Física');assert.equal(readEvents().events.find(e=>e.id==='manual-a').planId,undefined);
  plan=storedPlan();const generated=plan.calendarEventId;saveCalendarEvent(event('manual-b'),null);
  preview=previewExamPlan({...plan,calendarEventId:'manual-b'},today,plan);assert.equal(preview.previousEventAction,'remove-generated');commitPlanChange(preview);
  assert.equal(readEvents().events.some(e=>e.id===generated),false);assert.equal(readEvents().events.some(e=>e.id==='manual-a'),true);
});

test('linked whole-plan deletion is explicit and retains all real study history',()=>{
  setup();saveExamPlan(draft());beginFocusRun('run','physics');appendFocusTime('run',[{date:today,ms:10*MINUTE}]);const exam=readEvents().events[0];
  assert.throws(()=>deleteAgendaEvent(exam.id,exam),/Confirma/);deleteAgendaEvent(exam.id,exam,true);
  const data=readPlanner().data;assert.equal(data.plans.length,0);assert.equal(readEvents().events.length,0);assert.equal(data.runs.length,1);assert.equal(data.runs[0].planId,null);assert.equal(data.runs[0].days[0].studiedMs,10*MINUTE);
});

test('archive preserves exam and history, ignores capacity, and restore cannot overbook 5h',()=>{
  setup();saveExamPlan(draft());setExamPlanArchived('physics',true);assert.equal(readEvents().events.length,1);assert.equal(storedPlan().archived,true);
  saveExamPlan(draft({id:'full',topics:[{id:'all',name:'Todo',minutes:900}]}));
  assert.throws(()=>setExamPlanArchived('physics',false),/no cabe/);assert.equal(readPlanner().data.plans.find(p=>p.id==='physics').archived,true);
});

test('invalid provenance is rejected and rollback never overwrites a concurrent value',()=>{
  assert.equal(isCalendarEvent(event('bad',{planGenerated:'yes'})),false);
  const storage=setup({a:'old-a',b:'old-b'});const original=localStorage.setItem;
  localStorage.setItem=(key,value)=>{original(key,value);if(key==='b')storage.values.set('a','concurrent');};
  assert.throws(()=>guardedStorageWrite([{key:'a',value:'new-a'},{key:'b',value:'new-b'}]),/otra pestaña/);
  assert.equal(localStorage.getItem('a'),'concurrent');assert.equal(localStorage.getItem('b'),'old-b');
});

test('moving an unstudied old plan start forward preserves archived history outside its new start range',()=>{
  const old=draft({startDate:after(-6),examDate:after(3),dailyMinutes:20,days:[{date:after(-6),minutes:20},{date:after(-5),minutes:20},{date:after(-4),minutes:20}]});
  setup({[PLANNER_KEY]:{plans:[old],runs:[]}});ensureLinkedExams();
  const current=storedPlan();const preview=previewExamPlan({...current,startDate:after(1)},today,current);commitPlanChange(preview);
  const saved=storedPlan();assert.equal(saved.startDate,after(1));assert.ok(saved.days.filter(d=>d.date<today).every(d=>d.archived));
  assert.ok(saved.days.filter(d=>!d.archived).every(d=>d.date>=after(1)));
});
