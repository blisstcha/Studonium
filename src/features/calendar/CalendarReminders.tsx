import { useState } from 'react';
import { useCalendarReminders } from './useCalendarReminders';
import './calendar.css';

export default function CalendarReminders() {
  const { notices, systemState, systemMessage, storageMessage, enableSystemNotifications, dismissNotice } = useCalendarReminders();
  const [requesting, setRequesting] = useState(false);

  async function requestPermission() {
    setRequesting(true);
    try { await enableSystemNotifications(); }
    finally { setRequesting(false); }
  }

  // Sin tarjeta permanente: los avisos solo aparecen cuando hay alguno pendiente.
  if (!notices.length) return null;

  return (
    <aside className="studonium-reminder-alerts" aria-label="Avisos de tu agenda">
      <p className="studonium-reminder-announcement" role="status">{notices.length === 1 ? 'Tienes un aviso de tu agenda' : `Tienes ${notices.length} avisos de tu agenda`}</p>
      <ul className="studonium-reminder-notices">
        {notices.map((notice) => <li key={notice.id}>
          <div><strong>{notice.title}</strong><span>{new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short' }).format(new Date(`${notice.date}T12:00:00`))} · {notice.schedule}</span></div>
          <button type="button" onClick={() => dismissNotice(notice.id)} aria-label={`Marcar como leído el aviso de ${notice.title}`}>Entendido</button>
        </li>)}
      </ul>
      {systemState === 'default' && <button type="button" className="studonium-calendar-secondary" disabled={requesting} onClick={requestPermission}>{requesting ? 'Esperando autorización…' : 'Activar notificaciones del sistema'}</button>}
      {systemMessage && <p className="studonium-reminder-permission" role="status">{systemMessage}</p>}
      {storageMessage && <p className="studonium-reminder-permission" role="status">{storageMessage}</p>}
    </aside>
  );
}
