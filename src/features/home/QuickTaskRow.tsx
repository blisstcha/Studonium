import { useState } from 'react';
import { completeQuickTask, deleteQuickTask, editQuickTask, moveQuickTaskToToday } from './home.storage';
import type { QuickTask } from './home.storage';
import HomeIcon from './HomeIcon';

export type HomeAction = (action: () => void) => boolean;
export default function QuickTaskRow({ task, overdue = false, perform }: { task: QuickTask; overdue?: boolean; perform: HomeAction }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(task.text);
  return <li className={`studonium-home-quick-task ${task.completed ? 'is-completed' : ''}`}>
    {overdue && <span className="studonium-home-origin">Tarea rápida · {new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(new Date(`${task.date}T12:00:00`))}</span>}
    <div className="studonium-home-quick-row">
      <label><input type="checkbox" checked={task.completed} onChange={(event) => perform(() => completeQuickTask(task.id, event.target.checked))} /><span>{task.text}</span></label>
      <div className="studonium-home-row-tools">
        {!overdue && <button type="button" className="studonium-home-icon-button" aria-label={`Editar tarea rápida ${task.text}`} onClick={() => { setText(task.text); setEditing(true); }}><HomeIcon name="edit" /></button>}
        <button type="button" className="studonium-home-icon-button" aria-label={`Eliminar tarea rápida ${task.text}`} onClick={() => perform(() => deleteQuickTask(task.id))}><HomeIcon name="trash" /></button>
      </div>
    </div>
    {overdue && <button type="button" className="studonium-home-text-button" onClick={() => perform(() => moveQuickTaskToToday(task.id))} aria-label={`Pasar a hoy: ${task.text}`}>Pasar a hoy</button>}
    {editing && <form className="studonium-home-task-edit" onSubmit={(event) => { event.preventDefault(); if (perform(() => editQuickTask(task.id, text))) setEditing(false); }}>
      <input autoFocus required maxLength={180} aria-label={`Texto de la tarea ${task.text}`} value={text} onChange={(event) => setText(event.target.value)} />
      <div className="studonium-home-actions"><button type="submit" className="studonium-home-primary">Guardar</button><button type="button" className="studonium-home-secondary" onClick={() => setEditing(false)}>Cancelar</button></div>
    </form>}
  </li>;
}
