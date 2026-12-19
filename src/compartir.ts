// Archivos que llegan desde «Compartir» de otra app (por ejemplo, el Excel que acabas de descargar de tu banco).
// El service worker los deja un momento en la caché del propio navegador de este dispositivo; aquí se leen y se borran. No salen del móvil.
export const CACHE_COMPARTIDO = "finanzas-compartido";

/** Nombre del archivo a partir de la dirección con la que lo guardó el service worker (…/compartido/0/Movimientos%20enero.xlsx). */
export function nombreDeClave(url: string): string {
  const ultimo = new URL(url, "http://x").pathname.split("/").pop() ?? "";
  try { return decodeURIComponent(ultimo) || "archivo"; } catch { return ultimo || "archivo"; }
}

export async function leerCompartidos(): Promise<File[]> {
  if (typeof caches === "undefined") return [];
  try {
    const c = await caches.open(CACHE_COMPARTIDO), claves = await c.keys(), out: File[] = [];
    for (const k of claves) {
      const r = await c.match(k); if (!r) continue;
      out.push(new File([await r.blob()], nombreDeClave(k.url), { type: r.headers.get("content-type") ?? "" }));
      await c.delete(k);
    }
    return out;
  } catch { return []; }
}
