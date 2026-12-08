import { useEffect, useId, useRef, useState } from 'react';
import { useCalendarEvents } from '../calendar/calendar.storage';
import { usePlanner } from '../planner/planner.storage';
import { useExamRecords } from '../study/useExamRecords';
import { saveExamGrade, validGrade } from '../study/exam-records.storage';
import { examStudyRows, formatDedicatedTime } from '../study/study.targets';
import type { ExamStudyRow } from '../study/study.targets';
import './profile.exams.css';

function ExamGrade({ exam, blocked }: { exam: ExamStudyRow; blocked: boolean }) {
  const id = useId();
  const [text, setText] = useState(exam.grade === null ? '' : String(exam.grade));
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const focused = useRef(false);
  const cancelled = useRef(false);
  const expected = useRef(exam.grade);
  useEffect(() => {
    if (!focused.current && !error) setText(exam.grade === null ? '' : String(exam.grade));
  }, [exam.grade, error]);
  function save() {
    focused.current = false;
    if (cancelled.current) { cancelled.current = false; return; }
    const grade = text === '' ? null : Number(text);
    if (!validGrade(grade)) { setError('Del 1 al 1000, sin decimales.'); setStatus(''); return; }
    if (grade === exam.grade) { setText(grade === null ? '' : String(grade)); setError(''); return; }
    try {
      saveExamGrade(exam, grade, expected.current);
      expected.current = grade;
      setText(grade === null ? '' : String(grade));
      setError(''); setStatus(grade === null ? 'Nota retirada' : 'Nota guardada');
    } catch (caught) { setError(caught instanceof Error ? caught.message : 'No se ha podido guardar la nota.'); setStatus(''); }
  }
  return <div className="studonium-exam-grade">
    <label htmlFor={id}>Nota</label>
    <span className="studonium-exam-grade-slot"><input id={id} type="text" inputMode="numeric" pattern="[0-9]*" maxLength={4}
      value={text} placeholder="—" disabled={blocked} aria-label={`Calificación de ${exam.title}`} aria-describedby={`${id}-help${error ? ` ${id}-error` : ''}`}
      aria-invalid={Boolean(error)} style={{ width: `calc(${Math.max(1, text.length)}ch + 1.25rem)` }}
      onFocus={() => { focused.current = true; cancelled.current = false; expected.current = exam.grade; setStatus(''); }}
      onChange={(event) => { if (/^\d{0,4}$/.test(event.target.value)) { setText(event.target.value); setError(''); setStatus(''); } }}
      onBlur={save} onKeyDown={(event) => {
        if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); }
        if (event.key === 'Escape') { event.preventDefault(); cancelled.current = true; setText(exam.grade === null ? '' : String(exam.grade)); setError(''); setStatus(''); event.currentTarget.blur(); }
      }} /></span>
    <span id={`${id}-help`} className="studonium-exams-sr-only">Número entero del 1 al 1000. Deja vacío para quitar la nota. Se guarda al salir del cuadro.</span>
    {error && <span id={`${id}-error`} className="studonium-exam-grade-error" role="alert">{error}</span>}
    <span className="studonium-exam-grade-status" role="status">{status}</span>
  </div>;
}

export default function ProfileExams() {
  const calendar = useCalendarEvents();
  const planner = usePlanner();
  const saved = useExamRecords();
  const errors = [...new Set([calendar.error, planner.error, saved.error].filter(Boolean))];
  const rows = examStudyRows(calendar.events, planner.data, saved.records);
  const dateFormat = new Intl.DateTimeFormat('es-ES', {day:'numeric', month:'long', year:'numeric'});
  return <section className="studonium-profile-card studonium-profile-exams" aria-labelledby="profile-exams-title">
    <div className="studonium-profile-section-heading"><h2 id="profile-exams-title">Exámenes</h2><span>{rows.length} {rows.length === 1 ? 'examen' : 'exámenes'}</span></div>
    <p className="studonium-profile-muted">Tiempo dedicado y calificaciones. Toca la nota para editarla.</p>
    {errors.map((error) => <p key={error} className="studonium-profile-error" role="alert">{error}</p>)}
    {rows.length ? <ul className="studonium-exam-records">{rows.map((exam) => <li key={exam.eventId} data-exam-id={exam.eventId}>
      <div className="studonium-exam-record-info"><h3>{exam.title}</h3>{exam.subject && <p className="studonium-exam-record-subject">{exam.subject}</p>}
        <strong className="studonium-exam-record-time">{planner.error ? 'Tiempo no disponible' : formatDedicatedTime(exam.studiedMs)}</strong>
        <p className="studonium-exam-record-date"><time dateTime={exam.date}>{dateFormat.format(new Date(`${exam.date}T12:00:00`))}</time> · {exam.allDay ? 'Todo el día' : `${exam.startTime}–${exam.endTime}`}{exam.historical && <span> · Histórico</span>}</p>
      </div>
      <ExamGrade exam={exam} blocked={Boolean(saved.error)} />
    </li>)}</ul> : <p className="studonium-profile-muted">Tus exámenes de Agenda y de los planes de estudio aparecerán aquí.</p>}
  </section>;
}
