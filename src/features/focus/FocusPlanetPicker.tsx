import { useEffect, useRef, useState } from 'react';
import { STUDY_PLANETS, planetImageUrl } from '../planets/planets.catalog';
import type { WalletController } from '../shop/useWallet';
import './focus.planet-picker.css';

export default function FocusPlanetPicker({ wallet, onClose }: { wallet: WalletController; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState(wallet.equippedPlanetId);
  const owned = STUDY_PLANETS.filter((planet) => wallet.ownedPlanetIds.includes(planet.id));
  const selectedAvailable = owned.some((planet) => planet.id === selectedId);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
      dialog.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus();
    }
    return () => { if (dialog?.open) dialog.close(); };
  }, []);

  function accept() {
    if (!selectedAvailable || wallet.error) return;
    if (selectedId === wallet.equippedPlanetId) { onClose(); return; }
    try {
      wallet.equipPlanet(selectedId);
      onClose();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'No se ha podido cambiar el planeta. Tu selección anterior se conserva.');
    }
  }

  return <dialog ref={ref} className="studonium-focus-planet-picker" aria-labelledby="focus-planet-picker-title" aria-describedby="focus-planet-picker-description" onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header><h2 id="focus-planet-picker-title">Tus planetas</h2><button type="button" className="studonium-focus-planet-picker-close" aria-label="Cerrar selector de planetas" onClick={onClose}>×</button></header>
    <p id="focus-planet-picker-description">Selecciona un planeta y pulsa Aceptar para cambiarlo. Tu sesión mantiene su progreso.</p>
    {wallet.error && <p className="studonium-focus-planet-picker-error" role="alert">{wallet.error}</p>}
    {error && <p className="studonium-focus-planet-picker-error" role="alert">{error}</p>}
    <div className="studonium-focus-planet-options" role="group" aria-label="Planetas adquiridos">
      {owned.map((planet) => <button key={planet.id} type="button" aria-label={`Seleccionar ${planet.name}`} aria-pressed={selectedId === planet.id} disabled={Boolean(wallet.error)} onClick={() => { setSelectedId(planet.id); setError(''); }}>
        <img src={planetImageUrl(planet.stages[2].image)} alt="" width={90} height={90} decoding="async" />
        <strong>{planet.name}</strong><span>{selectedId === planet.id ? wallet.equippedPlanetId === planet.id ? 'Seleccionado · En uso' : 'Seleccionado' : wallet.equippedPlanetId === planet.id ? 'En uso' : 'Elegir'}</span>
      </button>)}
    </div>
    {!wallet.error && owned.length === 0 && <p>No tienes planetas disponibles en tu inventario.</p>}
    <footer className="studonium-focus-planet-picker-actions"><button type="button" onClick={onClose}>Cancelar</button><button type="button" className="studonium-focus-planet-picker-accept" disabled={!selectedAvailable || Boolean(wallet.error)} onClick={accept}>Aceptar</button></footer>
  </dialog>;
}
