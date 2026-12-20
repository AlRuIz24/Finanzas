// Funciones para cuando la app va empaquetada como app de Android (Capacitor). En el navegador no hacen nada especial.
/** true si estamos dentro de la app de Android (no en el navegador). */
export const esNativo = (): boolean => { try { return !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.(); } catch { return false; } };

function aBase64(b: Uint8Array): string {
  let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Guarda el archivo en la carpeta temporal de la app y abre la hoja «Compartir / Guardar» de Android (Drive, Archivos, WhatsApp…). */
export async function guardarNativo(nombre: string, datos: Uint8Array | string, titulo = nombre): Promise<void> {
  const { Filesystem, Directory, Encoding } = await import("@capacitor/filesystem");
  const { Share } = await import("@capacitor/share");
  const r = typeof datos === "string"
    ? await Filesystem.writeFile({ path: nombre, data: datos, directory: Directory.Cache, encoding: Encoding.UTF8 })
    : await Filesystem.writeFile({ path: nombre, data: aBase64(datos), directory: Directory.Cache });
  try { await Share.share({ title: titulo, files: [r.uri], dialogTitle: "Guardar o enviar" }); }
  catch (e) { if (!/cancel/i.test(String((e as Error)?.message ?? e))) throw e; }
}
