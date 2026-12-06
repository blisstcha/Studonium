import { findFrame, PREVIEW_FRAME_IDS, STARTER_FRAME_ID } from '../frames/frames.catalog';
import { DEFAULT_PLANET_ID, findPlanet } from '../planets/planets.catalog';

export const WALLET_KEY = 'studonium.wallet.v1';

export interface WalletData {
  balance: number;
  ownedFrameIds: string[];
  equippedFrameId: string | null;
  grantedFrameIds: string[];
  ownedPlanetIds: string[];
  equippedPlanetId: string;
  planetDemoGrantApplied: boolean;
}

export interface WalletState {
  data: WalletData | null;
  needsSave: boolean;
  error: string;
}

export function readWallet(): WalletState {
  try {
    const raw = localStorage.getItem(WALLET_KEY);
    if (raw === null) return { data: { balance: 6000, ownedFrameIds: [STARTER_FRAME_ID, ...PREVIEW_FRAME_IDS], equippedFrameId: null, grantedFrameIds: [...PREVIEW_FRAME_IDS], ownedPlanetIds: [DEFAULT_PLANET_ID], equippedPlanetId: DEFAULT_PLANET_ID, planetDemoGrantApplied: true }, needsSave: true, error: '' };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') throw new Error('Invalid wallet');
    const value = parsed as Record<string, unknown>;
    if (typeof value.balance !== 'number' || !Number.isSafeInteger(value.balance) || value.balance < 0) throw new Error('Invalid balance');

    // Migrate frame ownership without replacing the existing inventory or selection.
    const owned = value.ownedFrameIds === undefined ? [STARTER_FRAME_ID] : value.ownedFrameIds;
    if (!Array.isArray(owned) || !owned.every((id) => typeof id === 'string' && id.length > 0) || new Set(owned).size !== owned.length) throw new Error('Invalid inventory');
    const equipped = value.equippedFrameId === undefined ? null : value.equippedFrameId;
    if (equipped !== null && (typeof equipped !== 'string' || !owned.includes(equipped))) throw new Error('Invalid equipped frame');

    const granted = value.grantedFrameIds === undefined ? [] : value.grantedFrameIds;
    if (!Array.isArray(granted) || !granted.every((id) => typeof id === 'string' && id.length > 0) || new Set(granted).size !== granted.length) throw new Error('Invalid frame grants');
    const newGifts = PREVIEW_FRAME_IDS.filter((id) => !granted.includes(id));
    const nextOwned = [...owned];
    for (const id of newGifts) {
      if (!nextOwned.includes(id)) nextOwned.push(id);
    }

    const planetOwned = value.ownedPlanetIds === undefined ? [DEFAULT_PLANET_ID] : value.ownedPlanetIds;
    if (!Array.isArray(planetOwned) || !planetOwned.every((id) => typeof id === 'string' && id.length > 0) || new Set(planetOwned).size !== planetOwned.length) throw new Error('Invalid planet inventory');
    const baseMissing = !planetOwned.includes(DEFAULT_PLANET_ID);
    const nextPlanets = baseMissing ? [...planetOwned, DEFAULT_PLANET_ID] : [...planetOwned];
    const planetEquipped = value.equippedPlanetId === undefined ? DEFAULT_PLANET_ID : value.equippedPlanetId;
    if (typeof planetEquipped !== 'string' || !nextPlanets.includes(planetEquipped)) throw new Error('Invalid equipped planet');
    if (value.planetDemoGrantApplied !== undefined && typeof value.planetDemoGrantApplied !== 'boolean') throw new Error('Invalid demo grant');
    // Saldo de prueba solicitado: se ajusta una sola vez y no se repone al gastar.
    const grantPending = value.planetDemoGrantApplied !== true;

    return { data: { balance: grantPending ? 6000 : value.balance, ownedFrameIds: nextOwned, equippedFrameId: typeof equipped === 'string' ? equipped : null, grantedFrameIds: [...granted, ...newGifts], ownedPlanetIds: nextPlanets, equippedPlanetId: planetEquipped, planetDemoGrantApplied: true }, needsSave: value.ownedFrameIds === undefined || value.equippedFrameId === undefined || value.grantedFrameIds === undefined || newGifts.length > 0 || value.ownedPlanetIds === undefined || value.equippedPlanetId === undefined || baseMissing || grantPending, error: '' };
  } catch {
    return { data: null, needsSave: false, error: 'No se ha podido recuperar el saldo o el inventario local. No se ha sobrescrito. Comprueba el almacenamiento del navegador y recarga.' };
  }
}

export function writeWallet(data: WalletData): void {
  try {
    localStorage.setItem(WALLET_KEY, JSON.stringify(data));
  } catch {
    throw new Error('No se ha podido guardar el cambio. Tu saldo, inventario y selección anteriores se conservan.');
  }
  window.dispatchEvent(new Event('studonium:wallet-changed'));
}

export function buyFrame(id: string): void {
  const frame = findFrame(id);
  if (!frame) throw new Error('Este marco no está disponible.');
  const stored = readWallet();
  if (!stored.data || stored.error) throw new Error(stored.error);
  if (stored.data.ownedFrameIds.includes(id)) return;
  if (stored.data.balance < frame.price) throw new Error('Todavía no tienes suficientes monedas para este marco.');
  // Balance and ownership are saved in one operation, with no partial debit.
  writeWallet({ ...stored.data, balance: stored.data.balance - frame.price, ownedFrameIds: [...stored.data.ownedFrameIds, id] });
}

export function equipFrame(id: string | null): void {
  const stored = readWallet();
  if (!stored.data || stored.error) throw new Error(stored.error);
  if (id !== null && (!findFrame(id) || !stored.data.ownedFrameIds.includes(id))) throw new Error('Este marco todavía no está en tu inventario.');
  writeWallet({ ...stored.data, equippedFrameId: id });
}

export function buyPlanet(id: string): void {
  const planet = findPlanet(id);
  if (!planet) throw new Error('Este planeta no está disponible.');
  const stored = readWallet();
  if (!stored.data || stored.error) throw new Error(stored.error);
  if (stored.data.ownedPlanetIds.includes(id)) return;
  if (stored.data.balance < planet.price) throw new Error('Todavía no tienes suficientes monedas para este planeta.');
  writeWallet({ ...stored.data, balance: stored.data.balance - planet.price, ownedPlanetIds: [...stored.data.ownedPlanetIds, id] });
}

export function equipPlanet(id: string): void {
  const stored = readWallet();
  if (!stored.data || stored.error) throw new Error(stored.error);
  if (!findPlanet(id) || !stored.data.ownedPlanetIds.includes(id)) throw new Error('Este planeta todavía no está en tu inventario.');
  writeWallet({ ...stored.data, equippedPlanetId: id });
}
