// Almacenamiento «protegido»: le pide al navegador que no borre los datos por su cuenta cuando falta espacio.
export type EstadoAlmacen = { protegido: boolean | null; usado?: number; cuota?: number };

export async function estadoAlmacen(): Promise<EstadoAlmacen> {
  try {
    const s = navigator.storage; if (!s?.persisted) return { protegido: null };
    const e = await s.estimate?.().catch(() => undefined);
    return { protegido: await s.persisted(), usado: e?.usage, cuota: e?.quota };
  } catch { return { protegido: null }; }
}

/** Devuelve true si queda protegido, false si el navegador lo ha denegado, null si no se puede. */
export async function protegerAlmacen(): Promise<boolean | null> {
  try {
    const s = navigator.storage; if (!s?.persist) return null;
    return (await s.persisted()) || (await s.persist());
  } catch { return null; }
}

export const mb = (n?: number) => n === undefined ? "?" : n < 1048576 ? "menos de 1 MB" : `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0)} MB`;
