import { useEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { COIN_PACKAGES, formatCoins, formatPrice, SHOP_CATEGORIES } from './shop.catalog';
import type { ShopCategory } from './shop.catalog';
import FrameStore from '../frames/FrameStore';
import PlanetStore from '../planets/PlanetStore';
import type { LocalProfile } from '../profile/profile.storage';
import type { WalletController } from './useWallet';
import StudoniumCoin from '../../shared/StudoniumCoin';
import './shop.css';

interface ShopProps {
  category: ShopCategory;
  onCategoryChange: (category: ShopCategory) => void;
  wallet: WalletController;
  profile: LocalProfile;
  onOpenInventory: () => void;
  onOpenFocus: () => void;
}

function PackageNotice({ coins, onClose }: { coins: number; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, []);

  return (
    <dialog ref={ref} className="studonium-shop-notice" aria-labelledby="shop-notice-title" onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <StudoniumCoin size={64} className="studonium-shop-notice-star" />
      <h2 id="shop-notice-title">Un poquito más adelante</h2>
      <p>El paquete de {formatCoins(coins)} monedas estará disponible cuando abramos las compras.</p>
      <p>Por ahora no se realizan cobros ni se añaden monedas a tu saldo.</p>
      <button type="button" className="studonium-shop-primary" onClick={onClose}>Entendido</button>
    </dialog>
  );
}

export default function Shop({ category, onCategoryChange, wallet, profile, onOpenInventory, onOpenFocus }: ShopProps) {
  const [selectedPackage, setSelectedPackage] = useState<number | null>(null);

  function handleTabKey(event: KeyboardEvent<HTMLButtonElement>) {
    let next: ShopCategory;
    const index = SHOP_CATEGORIES.findIndex((item) => item.id === category);
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') next = SHOP_CATEGORIES[(index + (event.key === 'ArrowRight' ? 1 : -1) + SHOP_CATEGORIES.length) % SHOP_CATEGORIES.length].id;
    else if (event.key === 'Home') next = SHOP_CATEGORIES[0].id;
    else if (event.key === 'End') next = SHOP_CATEGORIES[SHOP_CATEGORIES.length - 1].id;
    else return;
    event.preventDefault();
    onCategoryChange(next);
    document.getElementById(`shop-tab-${next}`)?.focus();
  }

  return (
    <section className="studonium-shop" aria-labelledby="shop-title">
      <header className="studonium-shop-heading">
        <div><p className="studonium-shop-eyebrow">PEQUEÑOS DETALLES, MUCHO DE TI</p><h1 id="shop-title">Tu tienda<span> ✧</span></h1><p>Un universo que pronto podrás hacer todavía más tuyo.</p></div>
        <span className="studonium-shop-sticker">a little bit of magic ♡</span>
      </header>

      {wallet.error && <p className="studonium-shop-error" role="alert">{wallet.error}</p>}

      <div className="studonium-shop-tabs" role="tablist" aria-label="Categorías de la tienda">
        {SHOP_CATEGORIES.map((item) => <button key={item.id} id={`shop-tab-${item.id}`} type="button" role="tab" aria-selected={category === item.id} aria-controls="shop-panel" tabIndex={category === item.id ? 0 : -1} onClick={() => onCategoryChange(item.id)} onKeyDown={handleTabKey}>{item.label}</button>)}
      </div>

      <section id="shop-panel" role="tabpanel" aria-labelledby={`shop-tab-${category}`} tabIndex={0} className="studonium-shop-panel">
        {category === 'coins' ? (
          <>
            <div className="studonium-shop-section-heading"><div><h2>Un extra de posibilidades</h2><p>Elige tu paquete de monedas Studonium.</p></div><span>COMPRAS PRÓXIMAMENTE</span></div>
            <div className="studonium-shop-packages">
              {COIN_PACKAGES.map((pack, index) => (
                <article key={pack.coins} className={`studonium-shop-package package-${index}`}>
                  <div className="studonium-shop-coin-art" aria-hidden="true">
                    <span className="studonium-shop-package-spark">✧</span>
                    {Array.from({ length: index + 1 }, (_, coinIndex) => <StudoniumCoin key={coinIndex} size={68} className={`studonium-shop-coin coin-${coinIndex}`} />)}
                  </div>
                  <h3>{formatCoins(pack.coins)} <span>monedas</span></h3>
                  <p className="studonium-shop-price">{formatPrice(pack.priceCents)}</p>
                  <button type="button" className="studonium-shop-primary" aria-label={`Comprar ${pack.coins} monedas por ${formatPrice(pack.priceCents)}, próximamente`} onClick={() => setSelectedPackage(pack.coins)}>Comprar</button>
                </article>
              ))}
            </div>
            <p className="studonium-shop-footnote">Catálogo de muestra. Las monedas de prueba no tienen valor monetario. Las compras de monedas con dinero real aún no están activadas.</p>
          </>
        ) : category === 'frames' ? (
          <FrameStore wallet={wallet} profile={profile} onOpenInventory={onOpenInventory} />
        ) : (
          <PlanetStore wallet={wallet} onOpenFocus={onOpenFocus} />
        )}
      </section>

      {selectedPackage !== null && <PackageNotice coins={selectedPackage} onClose={() => setSelectedPackage(null)} />}
    </section>
  );
}
