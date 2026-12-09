import { encryptJson, decryptJson } from "./crypto";
import type { Store, Snapshot } from "./store";

/** Un «sitio» donde guardar la copia cifrada (Google Drive, un archivo de iCloud Drive, etc.). */
export interface CloudProvider { name: string; read(): Promise<string | null>; write(text: string): Promise<void> }

/** Descarga la copia, la descifra, la fusiona con los datos locales y sube el resultado.
 *  «Época»: cada «reemplazar todo» abre una época nueva. Si la copia de Drive es de una época más nueva, este dispositivo la adopta tal cual
 *  (así un borrado o una restauración hecha en otro dispositivo no se deshace al sincronizar); si es de una más vieja, se ignora y se sobrescribe. */
export async function syncNow(store: Store, cloud: CloudProvider, pass: string): Promise<{ fusionado: boolean; adoptada?: boolean }> {
  const remote = await cloud.read(); let merged = false, adopted = false;
  if (remote) {
    const snap = await decryptJson<Snapshot>(remote, pass), le = await store.epoch(), re = snap.epoch ?? 0;
    await store.backup("Copia diaria antes de sincronizar", 86400000);
    if (re > le) { await store.replaceAll(snap, { epoch: re }); adopted = true; }
    else if (re === le) { await store.merge(snap); merged = true; }
  }
  await cloud.write(await encryptJson(await store.snapshot(), pass));
  return { fusionado: merged || adopted, adoptada: adopted };
}

/** Copia en archivo (para guardar en iCloud Drive / Archivos / donde quieras) y restaurar. */
export const exportEncrypted = async (store: Store, pass: string) => encryptJson(await store.snapshot(), pass);
export async function importEncrypted(store: Store, text: string, pass: string) { await store.merge(await decryptJson<Snapshot>(text, pass)); }

/** Restaura reemplazando todo lo actual (para recuperar algo borrado). Valida la contraseña ANTES de tocar nada. */
export async function restoreReplace(store: Store, text: string, pass: string) { await store.replaceAll(await decryptJson<Snapshot>(text, pass)); }
/** Restaura el archivo Y sustituye la copia de Drive por él (si no, otro dispositivo podría devolver lo que acabas de quitar). */
export async function restoreReplacePush(store: Store, text: string, cloud: CloudProvider, pass: string) { await restoreReplace(store, text, pass); await pushLocal(store, cloud, pass); }
/** Sube lo de este dispositivo a Drive sin fusionar con lo que hubiera allí. */
export async function pushLocal(store: Store, cloud: CloudProvider, pass: string) { await cloud.write(await encryptJson(await store.snapshot(), pass)); }
export async function restoreReplaceFrom(store: Store, cloud: CloudProvider, pass: string) {
  const t = await cloud.read(); if (!t) throw new Error("No hay ninguna copia en Google Drive."); const snap = await decryptJson<Snapshot>(t, pass); await store.replaceAll(snap, { epoch: snap.epoch ?? 0 });
}
