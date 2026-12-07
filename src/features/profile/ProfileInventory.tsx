import { useState } from 'react';
import PlanetsInventory from '../planets/PlanetsInventory';
import { PlanetDetails } from '../planets/PlanetStore';
import { STUDY_PLANETS } from '../planets/planets.catalog';
import type { StudyPlanet } from '../planets/planets.catalog';
import type { WalletController } from '../shop/useWallet';
import './profile.inventory.css';

export default function ProfileInventory({ wallet, onOpenFocus }: {
  wallet: WalletController;
  onOpenFocus: () => void;
}) {
  const [preview, setPreview] = useState<StudyPlanet | null>(null);
  const planets = STUDY_PLANETS.filter((planet) => wallet.ownedPlanetIds.includes(planet.id));

  return <>
    <details id="profile-inventory" className="studonium-profile-inventory" tabIndex={-1}>
      <summary>
        <span className="studonium-profile-inventory-mark" aria-hidden="true"><svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M4 8h16l-1 13H5ZM8 8V6a4 4 0 0 1 8 0v2" /><path d="m12 11 1.2 2.8L16 15l-2.8 1.2L12 19l-1.2-2.8L8 15l2.8-1.2Z" /></svg></span>
        <div><h2>Inventario</h2><span>{planets.length} {planets.length === 1 ? 'planeta disponible' : 'planetas disponibles'}</span></div>
        <svg className="studonium-profile-inventory-chevron" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </summary>
      <div className="studonium-profile-inventory-content">
        <PlanetsInventory wallet={wallet} onPreview={setPreview} onOpenFocus={onOpenFocus} embedded />
      </div>
    </details>
    {preview && <PlanetDetails planet={preview} wallet={wallet} onClose={() => setPreview(null)} onOpenFocus={onOpenFocus} />}
  </>;
}
