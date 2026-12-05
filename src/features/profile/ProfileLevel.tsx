import { useId } from 'react';
import './profile.level.css';

// Visual de prueba. El progreso real y las reglas de experiencia se añadirán después.
export const PREVIEW_LEVEL = 50;
const MAX_LEVEL = 50;

export default function ProfileLevel() {
  const id = useId();
  const crystal = `${id}-crystal`;
  const rim = `${id}-rim`;
  const gold = `${id}-gold`;

  return (
    <section className="studonium-profile-level" aria-labelledby={`${id}-title`}>
      <div className="studonium-level-medallion" aria-hidden="true">
        <svg viewBox="0 0 120 120" fill="none">
          <defs>
            <linearGradient id={crystal} x1="20" y1="10" x2="103" y2="112" gradientUnits="userSpaceOnUse"><stop stopColor="#dc8df1" /><stop offset=".3" stopColor="#9b3ec3" /><stop offset=".58" stopColor="#501473" /><stop offset="1" stopColor="#b566e5" /></linearGradient>
            <linearGradient id={rim} x1="12" y1="10" x2="110" y2="113" gradientUnits="userSpaceOnUse"><stop stopColor="#f8d8ff" /><stop offset=".3" stopColor="#bc68dc" /><stop offset=".65" stopColor="#5e207f" /><stop offset="1" stopColor="#d991ec" /></linearGradient>
            <linearGradient id={gold} x1="25" y1="5" x2="94" y2="116" gradientUnits="userSpaceOnUse"><stop stopColor="#fff5cf" /><stop offset=".5" stopColor="#d6a957" /><stop offset="1" stopColor="#fff0c1" /></linearGradient>
          </defs>
          <circle cx="60" cy="60" r="57" fill={`url(#${rim})`} stroke="#a65bc7" />
          <circle cx="60" cy="60" r="51" fill={`url(#${crystal})`} stroke={`url(#${gold})`} strokeWidth="1.7" />
          <path d="m28 22 33-11 24 11-27 21Zm-17 36 17-36 30 21-26 24Zm21 9 26-24 34 12-10 37-30 17Zm26-24 27-21 25 36-18-3Zm24 49 28-34-10 33-28 18Z" fill="#f2a4ff" fillOpacity=".17" />
          <path d="m28 22 4 45 26-24 27-21M32 67l20 42M58 43l24 49 28-34" stroke="#e8b3ff" strokeOpacity=".24" strokeWidth=".8" />
          <path d="m23 32 10-10 27-8-20 13Z" fill="#fff8ea" fillOpacity=".55" />
          <circle cx="60" cy="60" r="55" stroke="#f7d8ff" strokeOpacity=".6" strokeWidth=".8" />
          <g fill={`url(#${gold})`} stroke="#fff0c6" strokeWidth=".5">
            <path d="m60 5 2.8 8.2L71 16l-8.2 2.8L60 27l-2.8-8.2L49 16l8.2-2.8Z" />
            <path d="m10 51 2.3 6.7L19 60l-6.7 2.3L10 69l-2.3-6.7L1 60l6.7-2.3Z" />
            <path d="m110 51 2.3 6.7L119 60l-6.7 2.3L110 69l-2.3-6.7L101 60l6.7-2.3Z" />
            <path d="m60 96 2.3 6.7L69 105l-6.7 2.3L60 114l-2.3-6.7L51 105l6.7-2.3Z" />
          </g>
        </svg>
        <strong>{PREVIEW_LEVEL}</strong>
      </div>

      <div className="studonium-level-details">
        <div className="studonium-level-heading">
          <h3 id={`${id}-title`}>Nivel {PREVIEW_LEVEL}</h3>
          <span className="studonium-level-max">Máximo</span>
        </div>
        <div className="studonium-level-experience-label"><span id={`${id}-experience`}>Experiencia</span><span>MAX</span></div>
        <div className="studonium-level-track" role="progressbar" aria-labelledby={`${id}-experience`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={100} aria-valuetext={`Experiencia al máximo. Nivel ${PREVIEW_LEVEL} de ${MAX_LEVEL}.`}>
          <span className="studonium-level-fill" />
        </div>
        <p>Nivel máximo alcanzado <span aria-hidden="true">✦</span></p>
      </div>
    </section>
  );
}
