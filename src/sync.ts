import { encryptJson, decryptJson } from "./crypto";
import type { Store, Snapshot } from "./store";

/** Un «sitio» donde guardar la copia cifrada (Google Drive, un archivo de iCloud Drive, etc.). */
export interface CloudProvider { name: string; read(): Promise<string | null>; write(text: string): Promise<void> }

/** Descarga la copia, la descifra, la fusiona con los datos locales y sube el resultado. */
export async function syncNow(store: Store, cloud: CloudProvider, pass: string): Promise<{ fusionado: boolean }> {
  const remote = await cloud.read(); let merged = false;
  if (remote) { await store.merge(await decryptJson<Snapshot>(remote, pass)); merged = true; }
  await cloud.write(await encryptJson(await store.snapshot(), pass));
  return { fusionado: merged };
}

/** Copia en archivo (para guardar en iCloud Drive / Archivos / donde quieras) y restaurar. */
export const exportEncrypted = async (store: Store, pass: string) => encryptJson(await store.snapshot(), pass);
export async function importEncrypted(store: Store, text: string, pass: string) { await store.merge(await decryptJson<Snapshot>(text, pass)); }

/** Restaura reemplazando todo lo actual (para recuperar algo borrado). Valida la contraseña ANTES de tocar nada. */
export async function restoreReplace(store: Store, text: string, pass: string) { await store.replaceAll(await decryptJson<Snapshot>(text, pass)); }
export async function restoreReplaceFrom(store: Store, cloud: CloudProvider, pass: string) {
  const t = await cloud.read(); if (!t) throw new Error("No hay ninguna copia en Google Drive."); await restoreReplace(store, t, pass);
}
