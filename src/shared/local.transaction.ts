export interface StorageWrite { key: string; value: string | null }
export const STORAGE_CONFLICT = 'Los datos han cambiado en otra pestaña. Revisa la versión actual y vuelve a intentarlo; no se han sobrescrito sus cambios.';
export function stableSnapshot(value: unknown): string {
  return JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);
}
// Guard each key and roll back only values this operation still owns if a later write fails.
export function guardedStorageWrite(writes: StorageWrite[], expected?: Record<string, string | null>): void {
  const before = Object.fromEntries(writes.map(({ key }) => [key, localStorage.getItem(key)]));
  if (expected && Object.entries(expected).some(([key, value]) => localStorage.getItem(key) !== value)) throw new Error(STORAGE_CONFLICT);
  const written: StorageWrite[] = [];
  try {
    for (const write of writes) {
      for (const candidate of writes) {
        const owned = written.find((item) => item.key === candidate.key);
        if (localStorage.getItem(candidate.key) !== (owned ? owned.value : before[candidate.key])) throw new Error(STORAGE_CONFLICT);
      }
      if (write.value === null) localStorage.removeItem(write.key); else localStorage.setItem(write.key, write.value);
      written.push(write);
      if (localStorage.getItem(write.key) !== write.value) throw new Error(STORAGE_CONFLICT);
    }
    if (writes.some((write) => localStorage.getItem(write.key) !== write.value)) throw new Error(STORAGE_CONFLICT);
  } catch (caught) {
    let restored = true;
    for (const write of [...written].reverse()) {
      if (localStorage.getItem(write.key) !== write.value) continue;
      try { if (before[write.key] === null) localStorage.removeItem(write.key); else localStorage.setItem(write.key, before[write.key]); }
      catch { restored = false; }
    }
    if (!restored) throw new Error('El navegador no ha permitido terminar ni restaurar todo el cambio. Conserva esta pestaña abierta y revisa Agenda y el plan antes de continuar.');
    throw caught;
  }
}
