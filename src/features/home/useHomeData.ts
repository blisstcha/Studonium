import { useEffect, useState } from 'react';
import { readEvents } from '../calendar/calendar.storage';
import { readStudySessions } from '../profile/activity.storage';
import { HOME_CHANGE, readHome } from './home.storage';

export function useHomeData() {
  const [now, setNow] = useState(() => new Date());
  const [home, setHome] = useState(readHome);
  const [calendar, setCalendar] = useState(readEvents);
  const [activity, setActivity] = useState(readStudySessions);
  useEffect(() => {
    let midnight: number;
    // Reloj de fechas locales; no ejecuta ni replica el temporizador de Focus.
    const clockTick = () => {
      const current = new Date();
      setNow(current);
      window.clearTimeout(midnight);
      midnight = window.setTimeout(refresh, new Date(current.getFullYear(), current.getMonth(), current.getDate() + 1).getTime() - current.getTime() + 20);
    };
    const refresh = () => { clockTick(); setHome(readHome()); setCalendar(readEvents()); setActivity(readStudySessions()); };
    clockTick();
    const tick = window.setInterval(clockTick, 15_000);
    const names = [HOME_CHANGE, 'studonium:calendar-changed', 'studonium:activity-changed', 'storage', 'focus'];
    names.forEach((name) => window.addEventListener(name, refresh));
    document.addEventListener('visibilitychange', refresh);
    return () => { window.clearInterval(tick); window.clearTimeout(midnight); names.forEach((name) => window.removeEventListener(name, refresh)); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  return { now, home, calendar, activity };
}
