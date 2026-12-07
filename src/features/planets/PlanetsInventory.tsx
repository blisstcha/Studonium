import { useId, useState } from 'react';
import { DEFAULT_PLANET_ID, STUDY_PLANETS, planetImageUrl } from './planets.catalog';
import type { StudyPlanet } from './planets.catalog';
import type { WalletController } from '../shop/useWallet';
import './planets.css';

export default function PlanetsInventory({ wallet, onPreview, onOpenFocus, embedded = false }: {
  wallet: WalletController;
  onPreview: (planet: StudyPlanet) => void;
  onOpenFocus: () => void;
  embedded?: boolean;
}) {
  const titleId = useId();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const owned = STUDY_PLANETS.filter((planet) => wallet.ownedPlanetIds.includes(planet.id));
  const Heading = embedded ? 'h3' : 'h2';
  const ItemHeading = embedded ? 'h4' : 'h3';

  function toggle(planet: StudyPlanet) {
    const removing = wallet.equippedPlanetId === planet.id;
    try {
      wallet.equipPlanet(removing ? DEFAULT_PLANET_ID : planet.id);
      setMessage(removing ? 'Planeta quitado. Focus vuelve a Jardín sereno; tu planeta sigue en el inventario.' : `${planet.name} está en uso en Focus.`);
      setError('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se ha podido guardar la selección.');
    }
  }

  return <section className={`studonium-planet-inventory${embedded ? ' is-embedded' : ''}`} aria-labelledby={titleId}>
    <div className="studonium-shop-section-heading"><div><Heading id={titleId}>{embedded ? 'Planetas' : 'Tus planetas'}</Heading><p>El que equipes aparecerá en Focus. Al quitarlo, volverás a Jardín sereno.</p></div><button type="button" className="studonium-planet-secondary" onClick={onOpenFocus}>Ir a Focus</button></div>
    {wallet.error && <p className="studonium-shop-error" role="alert">{wallet.error}</p>}
    {error && <p className="studonium-shop-error" role="alert">{error}</p>}
    <p className="studonium-planet-message" role="status">{message}</p>
    <div className="studonium-planet-inventory-grid">
      {owned.map((planet) => {
        const equipped = wallet.equippedPlanetId === planet.id;
        const isDefault = planet.id === DEFAULT_PLANET_ID;
        return <article key={planet.id} className={`studonium-planet-inventory-card ${equipped ? 'is-equipped' : ''}`}>
          <button type="button" className="studonium-planet-inventory-art" onClick={() => onPreview(planet)} aria-label={`Ver evoluciones de tu planeta ${planet.name}`}><img src={planetImageUrl(planet.stages[2].image)} alt="" width={1024} height={1024} loading="lazy" /></button>
          <div><span className="studonium-planet-owned-label">{equipped ? 'EN USO' : isDefault ? 'INCLUIDO' : 'ADQUIRIDO'}</span><ItemHeading>{planet.name}</ItemHeading><button type="button" className="studonium-planet-equip" aria-label={`${equipped && !isDefault ? 'Desequipar' : 'Equipar'} ${planet.name}`} aria-pressed={equipped} disabled={Boolean(wallet.error) || (equipped && isDefault)} onClick={() => toggle(planet)}>{equipped ? isDefault ? 'Predeterminado' : 'Quitar planeta' : 'Usar en Focus'}</button></div>
        </article>;
      })}
    </div>
    {!wallet.error && owned.length === 0 && <p className="studonium-planet-message">Los planetas que adquieras aparecerán aquí.</p>}
  </section>;
}
