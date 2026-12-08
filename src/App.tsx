import { Fragment, useEffect, useState } from 'react';
import './App.css';
import Calendar from './features/calendar/Calendar';
import CalendarReminders from './features/calendar/CalendarReminders';
import Focus from './features/focus/Focus';
import ExamPlanner from './features/planner/ExamPlanner';
import { usePlanner } from './features/planner/planner.storage';
import SessionReview from './features/focus/SessionReview';
import type { StudySession } from './features/profile/activity.storage';
import Profile from './features/profile/Profile';
import { readProfile, writeProfile } from './features/profile/profile.storage';
import type { LocalProfile } from './features/profile/profile.storage';
import Shop from './features/shop/Shop';
import { useWallet } from './features/shop/useWallet';
import { formatCoins } from './features/shop/shop.catalog';
import type { ShopCategory } from './features/shop/shop.catalog';
import FramedAvatar from './features/frames/FramedAvatar';
import Home from './features/home/Home';
import type { FocusTimer } from './features/focus/focus.timer';
import { readEvents } from './features/calendar/calendar.storage';
import { credited, dayKey, planTotal } from './features/planner/planner.engine';
import StudoniumCoin from './shared/StudoniumCoin';
import './theme/cozy-space.css';

type IconName = 'home' | 'calendar' | 'focus' | 'social' | 'profile' | 'shop';

function Icon({ name }: { name: IconName }) {
  const paths: Record<IconName, string> = {
    home: 'm3 10 9-7 9 7M5 9v12h5v-7h4v7h5V9',
    calendar: 'M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2Z',
    focus:
      'M9 2h6m-3 4v2m0 4v4l3 2M19 6l2 2M12 6a8 8 0 1 0 0 16 8 8 0 0 0 0-16Z',
    social:
      'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.87M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm8 0a4 4 0 0 1 0 8',
    shop: 'M3 9l2-6h14l2 6M3 9v3a3 3 0 0 0 5 2 3 3 0 0 0 4 0 3 3 0 0 0 4 0 3 3 0 0 0 5-2V9M5 15v6h14v-6M9 21v-5h6v5M3 9h18',
    profile: 'M20 21a8 8 0 0 0-16 0M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z',
  };

  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}

const navigation: { name: IconName; label: string }[] = [
  { name: 'home', label: 'Inicio' },
  { name: 'calendar', label: 'Agenda' },
  { name: 'focus', label: 'Focus' },
  { name: 'social', label: 'Social' },
  { name: 'shop', label: 'Tienda' },
  { name: 'profile', label: 'Perfil' },
];

export default function App() {
  const [notice, setNotice] = useState('');
  const [sessionToReview, setSessionToReview] = useState<StudySession | null>(null);
  const [activePage, setActivePage] = useState<'home' | 'calendar' | 'focus' | 'profile' | 'shop' | 'planner'>('home');

  const planner = usePlanner();
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [selectedEventId, setSelectedEventId] = useState('');
  const [activeTargetId, setActiveTargetId] = useState<string | null>(null);
  const [focusBusy, setFocusBusy] = useState(false);
  const [focusSnapshot, setFocusSnapshot] = useState<FocusTimer | null>(null);
  const [calendarTarget, setCalendarTarget] = useState<{ date: string; eventId?: string } | null>(null);
  const [planTarget, setPlanTarget] = useState('');
  const [examTarget, setExamTarget] = useState('');
  function openAgenda(date?: string, eventId?: string) {
    setCalendarTarget(date ? { date, eventId } : null);
    setActivePage('calendar'); setNotice(''); document.getElementById('inicio')?.focus();
  }
  function openPlan(id: string) {
    setExamTarget(''); setPlanTarget(id); setActivePage('planner'); setNotice(''); document.getElementById('inicio')?.focus();
  }
  useEffect(() => {
    if (!planner.error && selectedPlanId && !planner.data.plans.some((plan) => plan.id === selectedPlanId)) {
      setSelectedPlanId('');
      if (focusBusy) { setSelectedEventId(activeTargetId ?? ''); setNotice('El plan se ha eliminado. La sesión continúa y el estudio conserva su registro.'); }
    }
  }, [planner.data.plans, planner.error, selectedPlanId, focusBusy, activeTargetId]);
  function selectFocusPlan(id: string) { setSelectedPlanId(id); setSelectedEventId(''); }
  function selectFocusEvent(id: string) { setSelectedEventId(id); setSelectedPlanId(''); }
  function studyPlan(id: string) {
    setActivePage('focus');
    const targetId = planner.data.plans.find((plan) => plan.id === id)?.calendarEventId;
    if (focusBusy && (selectedPlanId !== id || activeTargetId !== targetId)) {
      setNotice('Ya tienes una sesión en curso. Termínala o reiníciala antes de cambiar de plan.');
      return;
    }
    selectFocusPlan(id);
    setNotice('');
    document.getElementById('inicio')?.focus();
  }
  function studyEvent(eventId: string) {
    const calendar = readEvents();
    const event = calendar.events.find((item) => item.id === eventId && item.type !== 'event');
    if (calendar.error || !event) { setNotice(calendar.error || 'Este examen o tarea ya no está en Agenda.'); return; }
    setActivePage('focus');
    if (focusBusy) {
      setNotice(activeTargetId === eventId ? '' : 'Ya tienes una sesión en curso. Termínala o reiníciala antes de cambiar de examen o tarea.');
      document.getElementById('inicio')?.focus(); return;
    }
    const date = dayKey(new Date());
    const plan = planner.data.plans.find((item) => event.type === 'exam' && (item.calendarEventId === eventId || event.planId === item.id) && !item.archived && item.examDate > date && planTotal(item) > credited(planner.data, item.id));
    if (plan) selectFocusPlan(plan.id); else selectFocusEvent(eventId);
    setNotice(''); document.getElementById('inicio')?.focus();
  }
  function openPlanner(eventId?: string) {
    const linked = eventId ? planner.data.plans.find((plan) => plan.calendarEventId === eventId) : undefined;
    setPlanTarget(linked?.id ?? '');
    setExamTarget(linked ? '' : eventId ?? '');
    setActivePage('planner'); setNotice(''); document.getElementById('inicio')?.focus();
  }
  const wallet = useWallet();
  const [shopCategory, setShopCategory] = useState<ShopCategory>('coins');

  function openCoinShop() {
    setShopCategory('coins');
    setActivePage('shop');
    setNotice('');
    document.getElementById('inicio')?.focus();
  }

  const [profileState, setProfileState] = useState(readProfile);
  const profile = profileState.profile;

  useEffect(() => {
    const refresh = (event: StorageEvent) => {
      if (event.key === 'studonium.profile.v1' || event.key === null) setProfileState(readProfile());
    };
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);

  function saveLocalProfile(next: LocalProfile): boolean {
    if (readProfile().error) return false;
    try {
      writeProfile(next);
      setProfileState({ profile: next, error: '' });
      return true;
    } catch {
      return false;
    }
  }

  function openFocus() {
    setActivePage('focus');
    setNotice('');
    document.getElementById('inicio')?.focus();
  }

  function showUpcoming(label: string) {
    setNotice(
      `${label} llegará próximamente.`
    );
  }

  return (
    <div className={`app-shell ${activePage === 'home' ? 'is-home' : ''}`}>
      <aside className="sidebar">
        <a className="brand" href="#inicio" aria-label="Studonium, inicio">
          <span className="brand-symbol" aria-hidden="true">
            ✳
          </span>
          studonium<span className="brand-dot">.</span>
        </a>

        <p className="sidebar-label">TU PEQUEÑO UNIVERSO</p>

        <nav className="navigation" aria-label="Navegación principal">
          {navigation.map((item) => (
            <Fragment key={item.name}>
            <button
              key={item.name}
              type="button"
              className={`nav-item ${item.name === activePage ? 'active' : ''}`}
              aria-label={item.label}
              aria-current={item.name === activePage ? 'page' : undefined}
              onClick={() => {
                if (item.name === 'home' || item.name === 'calendar' || item.name === 'focus' || item.name === 'profile' || item.name === 'shop') {
                  if (item.name === 'calendar') setCalendarTarget(null);
                  setActivePage(item.name);
                  setNotice('');
                  document.getElementById('inicio')?.focus();
                } else {
                  showUpcoming(item.label);
                }
              }}
            >
              <Icon name={item.name} />
              <span>{item.label}</span>
              {item.name === 'social' && <span className="soon-dot" />}
            </button>
            {item.name === 'calendar' && <button type="button" className="nav-plan-link" aria-label="Plan personalizado para examen" aria-current={activePage === 'planner' ? 'page' : undefined} onClick={() => openPlanner()}><span aria-hidden="true">✧</span><span>Plan para examen</span></button>}
            </Fragment>
          ))}
        </nav>

        <div className="sidebar-note">
          <span aria-hidden="true">✧</span>
          <p>Los grandes sueños empiezan con pequeños pasos.</p>
          <span className="note-signature">A tu ritmo, siempre.</span>
        </div>

        <div className="sidebar-footer">
          <span className="little-flower" aria-hidden="true">
            ✿
          </span>
          Hecho para tu manera de estudiar
        </div>
      </aside>

      <main id="inicio" className="main-content" tabIndex={-1}>
        <header className="topbar">
          {activePage === 'home' ? <h1 className="studonium-home-greeting" title={`Hola, ${profile.displayName}`}>Hola, {profile.displayName}</h1> : <span className="page-label">{activePage === 'planner' ? 'Tu plan de examen' : activePage === 'calendar' ? 'Tu agenda personal' : activePage === 'profile' ? 'Tu pequeño universo' : activePage === 'shop' ? 'Tu tienda Studonium' : 'Tu espacio de concentración'}</span>}
          <div className="user-area">
            <div className="studonium-wallet">
              <StudoniumCoin size={26} />
              <span className="studonium-wallet-value" aria-label={wallet.balance === null ? 'Saldo no disponible' : `${wallet.balance} monedas`}>{wallet.balance === null ? '—' : formatCoins(wallet.balance)}</span>
              <button type="button" className="studonium-wallet-add" aria-label="Comprar monedas" title="Comprar monedas" onClick={openCoinShop}>＋</button>
            </div>
            {activePage !== 'home' && <span className="demo-tag">Modo local</span>}
            <button
              className="avatar studonium-profile-topbar-avatar"
              type="button"
              aria-label={`Abrir perfil de ${profile.displayName}`}
              onClick={() => { setActivePage('profile'); setNotice(''); document.getElementById('inicio')?.focus(); }}
            >
              <FramedAvatar src={profile.avatar} name={profile.displayName} decorative />
            </button>
          </div>
        </header>
        <CalendarReminders />
        {activePage === 'shop' && <Shop category={shopCategory} onCategoryChange={setShopCategory} wallet={wallet} onOpenFocus={openFocus} />}
        {activePage === 'profile' && <Profile profile={profile} storageWarning={profileState.error} onSave={saveLocalProfile} onOpenFocus={openFocus} wallet={wallet} />}
        {activePage === 'planner' && <ExamPlanner state={planner} onStudy={studyPlan} onOpenAgenda={() => openAgenda()} targetPlanId={planTarget} targetExamId={examTarget} focusRunning={focusSnapshot?.phase === 'running'} />}
        {activePage === 'calendar' && <Calendar planner={planner} onStudy={studyPlan} onStudyEvent={studyEvent} onOpenPlanner={openPlanner} target={calendarTarget} />}
        <div hidden={activePage !== 'focus'}>
          <Focus onSessionCompleted={setSessionToReview} planner={planner} selectedPlanId={selectedPlanId} onSelectPlan={selectFocusPlan} selectedEventId={selectedEventId} onSelectEvent={selectFocusEvent} onTargetChange={setActiveTargetId} onBusyChange={setFocusBusy} onTimerChange={setFocusSnapshot} planetId={wallet.equippedPlanetId} wallet={wallet} />
        </div>

        {activePage === 'home' && <Home planner={planner} focus={focusSnapshot} planetId={wallet.equippedPlanetId} onOpenFocus={openFocus} onStudy={studyPlan} onOpenAgenda={openAgenda} onOpenPlan={openPlan} wallet={wallet} />}

      </main>

      {sessionToReview && <SessionReview key={sessionToReview.id} session={sessionToReview} onFinished={(published) => {
        setSessionToReview(null);
        if (published) setActivePage('profile');
        setNotice(published ? 'Tu sesión ya aparece en la actividad de tu perfil.' : 'Sesión guardada sin publicar. Tu tiempo y tus estadísticas ya están actualizados.');
        window.requestAnimationFrame(() => document.getElementById('inicio')?.focus());
      }} />}

      {notice && (
        <div className="notice">
          <p role="status">{notice}</p>
          <button
            type="button"
            onClick={() => setNotice('')}
            aria-label="Cerrar aviso"
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}

