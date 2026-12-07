import { useEffect, useId, useRef, useState } from 'react';
import { DEFAULT_PLANET_ID, STUDY_PLANETS, planetImageUrl } from './planets.catalog';
import type { StudyPlanet } from './planets.catalog';
import type { WalletController } from '../shop/useWallet';
import { formatCoins } from '../shop/shop.catalog';
import PlanetsInventory from './PlanetsInventory';
import './planets.css';

function CoinIcon() {
  return <svg className="studonium-planet-coin" width="23" height="23" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#ffe5a6" stroke="#d7b266" strokeWidth="1.7" /><circle cx="12" cy="12" r="7.2" stroke="#f5cb78" /><path d="m12 6 1.6 4.4L18 12l-4.4 1.6L12 18l-1.6-4.4L6 12l4.4-1.6Z" fill="#b58a3d" /></svg>;
}

export function PlanetDetails({ planet, wallet, onClose, onOpenFocus }: { planet: StudyPlanet; wallet: WalletController; onClose: () => void; onOpenFocus: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const owned = wallet.ownedPlanetIds.includes(planet.id);
  const equipped = wallet.equippedPlanetId === planet.id;
  const affordable = wallet.balance !== null && wallet.balance >= planet.price;

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);

  function purchase() {
    try { wallet.buyPlanet(planet.id); setMessage('Planeta adquirido. Sus tres evoluciones ya son tuyas.'); setError(''); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'No se ha podido guardar la compra.'); }
  }
  function equip() {
    try { wallet.equipPlanet(equipped ? DEFAULT_PLANET_ID : planet.id); setMessage(equipped ? 'Planeta quitado. Focus vuelve a Jardín sereno.' : 'Planeta equipado. Te acompañará en Focus.'); setError(''); }
    catch (caught) { setError(caught instanceof Error ? caught.message : 'No se ha podido equipar el planeta.'); }
  }

  return <dialog ref={ref} className={`studonium-planet-dialog tone-${planet.tone}`} aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`} onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <button type="button" className="studonium-planet-close" aria-label="Cerrar evoluciones del planeta" onClick={onClose}>×</button>
    <p className="studonium-planet-eyebrow">UN MUNDO QUE CRECE CONTIGO</p>
    <h2 id={`${id}-title`}>{planet.name}</h2>
    <p id={`${id}-description`}>{planet.description} Así evoluciona con el avance de cada sesión.</p>
    <div className="studonium-planet-evolutions" aria-label={`Las tres evoluciones de ${planet.name}`}>
      {planet.stages.map((stage, index) => <figure key={stage.image} className={`stage-${index}`}>
        <div className="studonium-planet-evolution-art"><img src={planetImageUrl(stage.image)} alt={stage.description} width={1024} height={1024} decoding="async" /></div>
        <figcaption><span>{index === 0 ? 'Inicio' : index === 1 ? 'Crecimiento' : 'Evolución final'}</span><small>{stage.label}</small></figcaption>
      </figure>)}
    </div>
    {wallet.error && <p className="studonium-shop-error" role="alert">{wallet.error}</p>}
    {error && <p className="studonium-shop-error" role="alert">{error}</p>}
    <p className="studonium-planet-message" role="status">{message}</p>
    <div className="studonium-planet-dialog-actions">
      {owned ? <button type="button" className="studonium-shop-primary" disabled={(equipped && planet.id === DEFAULT_PLANET_ID) || Boolean(wallet.error)} onClick={equip} aria-label={`${equipped ? 'Desequipar' : 'Usar'} ${planet.name} en Focus`}>{equipped ? planet.id === DEFAULT_PLANET_ID ? 'Predeterminado' : 'Quitar planeta' : 'Usar en Focus'}</button>
        : <button type="button" className="studonium-planet-buy" disabled={!affordable || Boolean(wallet.error)} onClick={purchase} aria-label={`Comprar ${planet.name} por ${planet.price} monedas`}><CoinIcon /><span>{formatCoins(planet.price)}</span></button>}
      {equipped && owned && <button type="button" className="studonium-planet-secondary" onClick={() => { onClose(); onOpenFocus(); }}>Ir a Focus</button>}
    </div>
    {!owned && <p className="studonium-planet-price-note">Incluye las tres evoluciones.{!affordable && wallet.balance !== null ? ` Te faltan ${formatCoins(Math.max(0, planet.price - wallet.balance))} monedas.` : ' Se descontarán de tu saldo al comprar.'}</p>}
  </dialog>;
}

export default function PlanetStore({ wallet, onOpenFocus }: { wallet: WalletController; onOpenFocus: () => void }) {
  const [selected, setSelected] = useState<StudyPlanet | null>(null);

  return <div className="studonium-planet-store">
    <div className="studonium-shop-section-heading"><div><h2>Un universo para tus ratitos focus</h2><p>Toca un planeta y descubre sus tres evoluciones.</p></div><span>3 EVOLUCIONES POR PLANETA</span></div>
    <div className="studonium-planet-catalog">
      {STUDY_PLANETS.filter((planet) => planet.price > 0).map((planet) => <article key={planet.id} className={`studonium-planet-product tone-${planet.tone}`}>
        <button type="button" className="studonium-planet-preview-button" onClick={() => setSelected(planet)} aria-label={`Ver evoluciones de ${planet.name}`}>
          <div className="studonium-planet-product-art"><img src={planetImageUrl(planet.stages[2].image)} alt="" width={1024} height={1024} decoding="async" /></div>
          <span className="studonium-planet-owned-label">{wallet.ownedPlanetIds.includes(planet.id) ? 'ADQUIRIDO' : 'PLANETA DE ESTUDIO'}</span>
          <h3>{planet.name}</h3><p>{planet.description}</p>
          <span className="studonium-planet-product-footer"><span>Ver evoluciones <span aria-hidden="true">›</span></span><span className="studonium-planet-price"><CoinIcon />{formatCoins(planet.price)}</span></span>
        </button>
      </article>)}
    </div>

    <PlanetsInventory wallet={wallet} onPreview={setSelected} onOpenFocus={onOpenFocus} />
    <p className="studonium-shop-footnote">Cada planeta se compra una sola vez con las monedas virtuales de Studonium e incluye sus tres evoluciones. Puedes cambiar el planeta equipado cuando quieras.</p>
    {selected && <PlanetDetails key={selected.id} planet={selected} wallet={wallet} onClose={() => setSelected(null)} onOpenFocus={onOpenFocus} />}
  </div>;
}
