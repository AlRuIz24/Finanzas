// Gastos compartidos: quién pagó, cómo se reparte y quién debe a quién. Los datos viajan en un archivo que cada persona puede importar.

export interface Gasto { id: string; date: string; concept: string; amount: number; pagador: string; reparto: "igual" | "pct" | "importes"; participantes: string[]; partes?: Record<string, number>; txKey?: string; borrado?: boolean; u: number }
export interface Pago { id: string; date: string; de: string; a: string; amount: number; borrado?: boolean; u: number }
export interface Casa { personas: string[]; yo?: string; gastos: Gasto[]; pagos: Pago[] }
export const casaVacia = (): Casa => ({ personas: [], gastos: [], pagos: [] });

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Lo que le toca pagar a cada persona de un gasto (suma exactamente el importe; el redondeo lo absorbe quien pagó o, si no participa, el último). */
export function partesDe(g: Gasto): Record<string, number> {
  const out: Record<string, number> = {};
  if (g.reparto === "igual") { const ps = g.participantes.length ? g.participantes : [g.pagador]; for (const p of ps) out[p] = r2(g.amount / ps.length); }
  else if (g.reparto === "pct") { const tot = Object.values(g.partes ?? {}).reduce((s, v) => s + v, 0) || 100; for (const [p, v] of Object.entries(g.partes ?? {})) out[p] = r2(g.amount * v / tot); }
  else for (const [p, v] of Object.entries(g.partes ?? {})) out[p] = r2(v);
  const dif = r2(g.amount - Object.values(out).reduce((s, v) => s + v, 0)), quien = g.pagador in out ? g.pagador : Object.keys(out).pop();
  if (quien && Math.abs(dif) > 0.0001) out[quien] = r2(out[quien] + dif);
  return out;
}

/** Saldo de cada persona: positivo = le deben; negativo = debe. */
export function saldos(c: Casa): Record<string, number> {
  const net: Record<string, number> = Object.fromEntries(c.personas.map(p => [p, 0]));
  const add = (p: string, v: number) => { net[p] = r2((net[p] ?? 0) + v); };
  for (const g of c.gastos) { if (g.borrado) continue; add(g.pagador, g.amount); for (const [p, v] of Object.entries(partesDe(g))) add(p, -v); }
  for (const x of c.pagos) { if (x.borrado) continue; add(x.de, x.amount); add(x.a, -x.amount); }
  return net;
}

/** Pagos que dejan a todos a cero con el menor número de transferencias. */
export function sugerirPagos(net: Record<string, number>): { de: string; a: string; amount: number }[] {
  const deb = Object.entries(net).filter(([, v]) => v < -0.005).map(([p, v]) => [p, -v] as [string, number]).sort((a, b) => b[1] - a[1]);
  const acr = Object.entries(net).filter(([, v]) => v > 0.005).map(([p, v]) => [p, v] as [string, number]).sort((a, b) => b[1] - a[1]), out: { de: string; a: string; amount: number }[] = [];
  let i = 0, j = 0;
  while (i < deb.length && j < acr.length) { const m = r2(Math.min(deb[i][1], acr[j][1])); if (m > 0) out.push({ de: deb[i][0], a: acr[j][0], amount: m }); deb[i][1] = r2(deb[i][1] - m); acr[j][1] = r2(acr[j][1] - m); if (deb[i][1] <= 0.005) i++; if (acr[j][1] <= 0.005) j++; }
  return out;
}

/** Une dos copias de la casa: personas sin repetir y cada gasto/pago por su id, quedándose con el más reciente. Devuelve también cuántos elementos son nuevos o cambian. */
export function fusionar(a: Casa, b: Casa): { casa: Casa; nuevos: number; cambiados: number } {
  let nuevos = 0, cambiados = 0;
  const mezcla = <T extends { id: string; u: number }>(x: T[], y: T[]) => { const m = new Map(x.map(e => [e.id, e])); for (const e of y) { const cur = m.get(e.id); if (!cur) { m.set(e.id, e); nuevos++; } else if (e.u > cur.u) { m.set(e.id, e); cambiados++; } } return [...m.values()]; };
  const gastos = mezcla(a.gastos, b.gastos), pagos = mezcla(a.pagos, b.pagos);
  return { casa: { personas: [...new Set([...a.personas, ...b.personas])], yo: a.yo, gastos, pagos }, nuevos, cambiados };
}

/** Lee y valida un archivo de casa (devuelve null si no lo es). */
export function leerCasa(txt: string): Casa | null {
  try {
    const j = JSON.parse(txt); if (j?.tipo !== "casa" || !j.casa || !Array.isArray(j.casa.personas) || !Array.isArray(j.casa.gastos) || !Array.isArray(j.casa.pagos)) return null;
    const c = j.casa as Casa, ok = (x: { id?: unknown; u?: unknown }) => typeof x?.id === "string" && typeof x?.u === "number";
    return { personas: c.personas.filter(p => typeof p === "string"), gastos: c.gastos.filter(g => ok(g) && typeof g.amount === "number" && typeof g.pagador === "string"), pagos: c.pagos.filter(p => ok(p) && typeof p.amount === "number") };
  } catch { return null; }
}
export const escribirCasa = (c: Casa) => JSON.stringify({ tipo: "casa", v: 1, casa: { personas: c.personas, gastos: c.gastos, pagos: c.pagos } });

/** Lo gastado en común en un mes, y cuánto puso cada uno. */
export function resumenMes(c: Casa, ym: string): { total: number; pagado: Record<string, number>; parte: Record<string, number> } {
  const pagado: Record<string, number> = {}, parte: Record<string, number> = {}; let total = 0;
  for (const g of c.gastos) { if (g.borrado || !g.date.startsWith(ym)) continue; total += g.amount; pagado[g.pagador] = r2((pagado[g.pagador] ?? 0) + g.amount); for (const [p, v] of Object.entries(partesDe(g))) parte[p] = r2((parte[p] ?? 0) + v); }
  return { total: r2(total), pagado, parte };
}
