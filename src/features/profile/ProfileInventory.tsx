import { useEffect, useRef, useState } from 'react';
import FramesInventory from '../frames/FramesInventory';
import { AVATAR_FRAMES } from '../frames/frames.catalog';
import PlanetsInventory from '../planets/PlanetsInventory';
import { PlanetDetails } from '../planets/PlanetStore';
import { STUDY_PLANETS, planetImageUrl } from '../planets/planets.catalog';
import type { StudyPlanet } from '../planets/planets.catalog';
import type { LocalProfile } from './profile.storage';
import type { WalletController } from '../shop/useWallet';
import './profile.inventory.css';

export default function ProfileInventory({ profile, wallet, onOpenFocus, framesRequest }: {
  profile: LocalProfile;
  wallet: WalletController;
  onOpenFocus: () => void;
  framesRequest: number;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const [category, setCategory] = useState<'planets' | 'frames' | null>(null);
  const [preview, setPreview] = useState<StudyPlanet | null>(null);
  const planets = STUDY_PLANETS.filter((planet) => wallet.ownedPlanetIds.includes(planet.id));
  const frames = AVATAR_FRAMES.filter((frame) => wallet.ownedFrameIds.includes(frame.id));

  useEffect(() => {
    if (framesRequest > 0) {
      setCategory('frames');
      if (ref.current) ref.current.open = true;
    }
  }, [framesRequest]);

  return <>
    <details ref={ref} id="profile-inventory" className="studonium-profile-inventory" tabIndex={-1}>
      <summary>
        <span className="studonium-profile-inventory-mark" aria-hidden="true"><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M4 8h16l-1 13H5ZM8 8V6a4 4 0 0 1 8 0v2" /><path d="m12 11 1.2 2.8L16 15l-2.8 1.2L12 19l-1.2-2.8L8 15l2.8-1.2Z" /></svg></span>
        <div><h2>Inventario</h2><span>Planetas y marcos · {planets.length + frames.length} disponibles</span></div>
        <svg className="studonium-profile-inventory-chevron" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </summary>
      <div className="studonium-profile-inventory-content">
        <div className="studonium-profile-inventory-categories" role="group" aria-label="Categorías del inventario">
          <button type="button" aria-pressed={category === 'planets'} aria-controls="profile-inventory-panel" onClick={() => setCategory('planets')}>
            <img src={planetImageUrl(STUDY_PLANETS[0].stages[0].image)} width="48" height="48" alt="" />
            <span><strong>Planetas</strong><small>{planets.length} disponibles</small></span>
          </button>
          <button type="button" aria-pressed={category === 'frames'} aria-controls="profile-inventory-panel" onClick={() => setCategory('frames')}>
            <span className="studonium-profile-inventory-frame" aria-hidden="true">✧</span>
            <span><strong>Marcos</strong><small>{frames.length} disponibles</small></span>
          </button>
        </div>
        <div id="profile-inventory-panel">
          {category === 'planets' && <PlanetsInventory wallet={wallet} onPreview={setPreview} onOpenFocus={onOpenFocus} embedded />}
          {category === 'frames' && <FramesInventory profile={profile} wallet={wallet} embedded />}
        </div>
      </div>
    </details>
    {preview && <PlanetDetails planet={preview} wallet={wallet} onClose={() => setPreview(null)} onOpenFocus={onOpenFocus} />}
  </>;
}
