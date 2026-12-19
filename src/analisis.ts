// Cálculos de análisis: presupuestos, pagos recurrentes, previsión de saldo, avisos y series para gráficos.
import { norm } from "./text";
import type { Tx } from "./store";

/* ───────────── Presupuestos ───────────── */

/** Presupuesto sugerido por categoría: la media de los meses dados (solo categorías con ≥ `min` € de media), redondeada hacia arriba a múltiplos de 5. */
export function sugerirPresupuestos(meses: [string, number][][], min = 10): Record<string, number> {
  if (!meses.length) return {};
  const tot: Record<string, number> = {};
  for (const m of meses) for (const [c, v] of m) tot[c] = (tot[c] ?? 0) + v;
  const out: Record<string, number> = {};
  for (const [c, v] of Object.entries(tot)) { const med = v / meses.length; if (med >= min) out[c] = Math.ceil(med / 5) * 5; }
  return out;
}

export type EstadoPres = { pct: number; icon: "🟢" | "🟠" | "🔴"; resto: number };
export const estadoPresupuesto = (gastado: number, presupuesto: number): EstadoPres => {
  const pct = presupuesto > 0 ? gastado / presupuesto * 100 : 0;
  return { pct, icon: pct < 75 ? "🟢" : pct <= 100 ? "🟠" : "🔴", resto: presupuesto - gastado };
};

/* ───────────── Pagos recurrentes ───────────── */

export interface Recurrente { key: string; name: string; amount: number; every: "semanal" | "mensual" | "trimestral" | "anual"; days: number; last: string; next: string; count: number; accountId: number; category: string; ingreso: boolean; subida?: { de: number; a: number; fecha: string } }
/** Pago o ingreso periódico que apunta el usuario a mano (importe con signo: negativo = sale). `mes`: mes de referencia (1–12) para los trimestrales y anuales. */
export interface Manual { id: string; name: string; amount: number; day: number; every: 1 | 3 | 12; mes?: number }

const addDays = (s: string, n: number) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const diff = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
const med = (v: number[]) => { const s = [...v].sort((a, b) => a - b), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };

/** Concepto "limpio" para agrupar cargos de la misma empresa: sin cifras, fechas, referencias ni palabras genéricas. */
export function claveConcepto(c: string): string {
  return norm(c).replace(/\d+([.,/-]\d+)*/g, " ").replace(/\b(compra|tarjeta|tarj|pago|recibo|adeudo|domiciliacion|cargo|trf|transferencia|bizum|sepa|visa|mastercard|con|en|de|el|la|a)\b/g, " ").replace(/[^a-z\s]/g, " ").replace(/\s+/g, " ").trim();
}

/** Detecta lo que se repite con regularidad (semanal, mensual, trimestral, anual) y de importe parecido. `ignoradas`: claves que el usuario descartó. */
export function detectarRecurrentes(txs: Tx[], hoy: string, ignoradas: string[] = [], excluir: (t: Tx) => boolean = () => false): Recurrente[] {
  const grupos = new Map<string, Tx[]>(), ign = new Set(ignoradas);
  for (const t of txs) {
    if (t.key.startsWith("mirror-") || t.category === "Transferencia interna" || excluir(t)) continue;
    const k = claveConcepto(t.concept); if (k.length < 3 || ign.has(k)) continue;
    const g = `${t.amount > 0 ? "+" : "-"}|${t.accountId}|${k}`; (grupos.get(g) ?? grupos.set(g, []).get(g)!).push(t);
  }
  const out: Recurrente[] = [];
  for (const [g, list] of grupos) {
    const ts = [...list].sort((a, b) => a.date.localeCompare(b.date)); if (ts.length < 2) continue;
    const gaps = ts.slice(1).map((t, i) => diff(ts[i].date, t.date)).filter(d => d > 0); if (!gaps.length) continue;
    const g50 = med(gaps), cuota = (lo: number, hi: number) => gaps.filter(d => d >= lo && d <= hi).length / gaps.length >= 0.7;
    const every = g50 >= 6 && g50 <= 8 && cuota(5, 9) && ts.length >= 4 ? "semanal" as const : g50 >= 26 && g50 <= 35 && cuota(24, 38) && ts.length >= 3 ? "mensual" as const
      : g50 >= 80 && g50 <= 100 && cuota(76, 104) && ts.length >= 3 ? "trimestral" as const : g50 >= 350 && g50 <= 380 && cuota(340, 390) && ts.length >= 2 ? "anual" as const : null;
    if (!every) continue;
    const amounts = ts.map(t => Math.abs(t.amount)), m = med(amounts), tol = every === "mensual" ? 0.35 : 0.15;
    if (amounts.filter(x => Math.abs(x - m) <= Math.max(1, m * tol)).length / amounts.length < 0.6) continue;
    const days = { semanal: 7, mensual: 30.4375, trimestral: 91.3125, anual: 365.25 }[every], last = ts[ts.length - 1];
    if (diff(last.date, hoy) > days * 2.2 + 10) continue; // hace tiempo que no llega: ya no es vigente
    const next = proxima(last.date, every, hoy);
    // Subida de precio: un importe fijo durante al menos 2 cargos que de pronto sube y se mantiene en el nuevo valor.
    let subida: Recurrente["subida"];
    for (let j = amounts.length - 1; j >= 2 && !subida; j--) { const antes = amounts.slice(0, j), desp = amounts.slice(j), pm = med(antes);
      if (Math.max(...antes) - Math.min(...antes) <= Math.max(0.5, pm * 0.02) && amounts[j] > pm * 1.03 && amounts[j] - pm >= 0.5 && Math.max(...desp) - Math.min(...desp) <= Math.max(0.5, amounts[j] * 0.02)) subida = { de: Math.round(pm * 100) / 100, a: amounts[j], fecha: ts[j].date }; }
    const a = amounts[amounts.length - 1];
    out.push({ key: g.split("|").slice(2).join("|"), name: last.concept.trim(), amount: Math.round(a * 100) / 100, every, days, last: last.date, next, count: ts.length, accountId: last.accountId, category: last.category, ingreso: last.amount > 0,
      ...(subida ? { subida } : {}) });
  }
  return out.sort((a, b) => costeAnual(b) - costeAnual(a));
}
// `amount` guarda siempre el importe en positivo; `ingreso` dice si entra o sale.
export const costeAnual = (r: Pick<Recurrente, "amount" | "days">) => Math.abs(r.amount) * 365.25 / r.days;
export const costeMensual = (r: Pick<Recurrente, "amount" | "days">) => costeAnual(r) / 12;

/* ───────────── Fechas ───────────── */

/** Suma `n` meses a una fecha conservando el día (o el último del mes si no existe). */
export function addMonths(date: string, n: number, dia?: number): string {
  const [y, m, d] = date.split("-").map(Number), t = (y * 12 + m - 1) + n, yy = Math.floor(t / 12), mm = t % 12;
  const dim = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
  return `${yy}-${String(mm + 1).padStart(2, "0")}-${String(Math.min(dia ?? d, dim)).padStart(2, "0")}`;
}
const PASO = { semanal: 0, mensual: 1, trimestral: 3, anual: 12 } as const;
/** Fecha estimada del próximo cargo: la primera, contando desde el último, que no esté ya vencida hace más de 3 días (si lleva un par de días de retraso, se da por hoy). */
export function proxima(last: string, every: Recurrente["every"], hoy: string): string {
  const lim = addDays(hoy, -3), paso = PASO[every], dia = +last.slice(8);
  for (let k = 1; k < 2000; k++) { const d = paso ? addMonths(last, k * paso, dia) : addDays(last, 7 * k); if (d >= lim) return d < hoy ? hoy : d; }
  return hoy;
}

/* ───────────── Previsión de saldo ───────────── */

export interface Evento { date: string; name: string; amount: number; manual?: boolean }

/** Cargos e ingresos esperados entre hoy y `hasta` (ambos incluidos): los detectados y los que el usuario ha añadido a mano. */
export function proximosPagos(recs: Recurrente[], manuales: Manual[], hoy: string, hasta: string): Evento[] {
  const out: Evento[] = [];
  for (const r of recs) {
    const paso = PASO[r.every], dia = +r.last.slice(8); let d = r.next, k = 1;
    // r.next ya es la primera fecha vigente; seguimos a partir de ahí
    while (d <= hasta && out.length < 5000) { if (d >= hoy) out.push({ date: d, name: r.name, amount: r.ingreso ? r.amount : -r.amount }); d = paso ? addMonths(d, paso, dia) : addDays(d, 7); if (++k > 400) break; }
  }
  for (const m of manuales) {
    for (let mes = addMonths(hoy, 0, 1), i = 0; mes <= hasta && i < 400; mes = addMonths(mes, 1, 1), i++) {
      const [, mm] = mes.split("-").map(Number); if (m.every !== 1 && ((mm - 1) % m.every) !== ((m.mes ?? 1) - 1) % m.every) continue;
      const d = addMonths(mes, 0, m.day); if (d >= hoy && d <= hasta) out.push({ date: d, name: m.name, amount: m.amount, manual: true });
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/** Saldo previsto día a día (desde hoy, día 0, hasta `dias` días después), restando además un gasto diario "normal". */
export function prever(saldo0: number, hoy: string, dias: number, eventos: Evento[], gastoDiario: number): { fecha: string; saldo: number }[] {
  const porDia = new Map<string, number>(); for (const e of eventos) porDia.set(e.date, (porDia.get(e.date) ?? 0) + e.amount);
  const out: { fecha: string; saldo: number }[] = []; let s = saldo0;
  for (let i = 0; i <= dias; i++) { const f = addDays(hoy, i); s += (porDia.get(f) ?? 0) - (i > 0 ? gastoDiario : 0); out.push({ fecha: f, saldo: Math.round(s * 100) / 100 }); }
  return out;
}

/** Gasto diario "de vida normal": lo gastado en los últimos `dias` días sin contar lo recurrente, traspasos ni inversión. */
export function gastoVariableDiario(txs: Tx[], hoy: string, recs: Recurrente[], esGasto: (t: Tx) => boolean, dias = 90): number {
  const desde = addDays(hoy, -dias), rec = new Set(recs.filter(r => !r.ingreso).map(r => r.key));
  const mias = txs.filter(t => t.date >= desde && t.date <= hoy); if (!mias.length) return 0;
  const primero = txs.reduce((m, t) => (t.date < m ? t.date : m), hoy), span = Math.max(14, Math.min(dias, diff(primero, hoy) + 1));
  const tot = mias.filter(t => t.amount < 0 && esGasto(t) && !rec.has(claveConcepto(t.concept))).reduce((s, t) => s - t.amount, 0);
  return Math.round(tot / span * 100) / 100;
}

/* ───────────── Avisos de gasto raro ───────────── */

export interface Aviso { id: string; tipo: "duplicado" | "inusual" | "comision" | "subida"; fecha: string; titulo: string; detalle: string; txKey?: string }
const SIN_AVISO = new Set(["Transferencia interna", "Inversión (aportación)", "Compra de fondos"]);
const COMISION = /comision|mantenimiento|descubierto|demora|penalizacion|cuota anual|gastos de gestion/;
const quant = (v: number[], q: number) => { const s = [...v].sort((a, b) => a - b), p = (s.length - 1) * q, lo = Math.floor(p), hi = Math.ceil(p); return s[lo] + (s[hi] - s[lo]) * (p - lo); };
const fmt = (n: number) => n.toFixed(2).replace(".", ",") + " €", dmy = (d: string) => d.split("-").reverse().join("/");

export function detectarAvisos(txs: Tx[], hoy: string, recs: Recurrente[], ocultos: string[] = [], ventana = 45): Aviso[] {
  const desde = addDays(hoy, -ventana), oc = new Set(ocultos), out: Aviso[] = [];
  const reales = txs.filter(t => !t.key.startsWith("mirror-") && !SIN_AVISO.has(t.category)), gastos = reales.filter(t => t.amount < 0).sort((a, b) => a.date.localeCompare(b.date));
  const recientes = gastos.filter(t => t.date >= desde && t.date <= hoy);
  // 1) Posible cargo duplicado: mismo importe, misma cuenta y mismo comercio con 0–2 días de diferencia.
  const vistos = new Set<string>();
  for (const t of recientes) { if (-t.amount < 1) continue; const k = claveConcepto(t.concept); if (k.length < 3) continue;
    for (const u of gastos) { if (u.key === t.key || u.accountId !== t.accountId || u.amount !== t.amount || claveConcepto(u.concept) !== k || Math.abs(diff(u.date, t.date)) > 2) continue;
      const [a, b] = [t, u].sort((x, y) => x.date.localeCompare(y.date) || x.key.localeCompare(y.key)), id = `dup|${a.key}|${b.key}`; if (vistos.has(id)) continue; vistos.add(id);
      out.push({ id, tipo: "duplicado", fecha: b.date, titulo: `Posible cargo duplicado: ${t.concept.trim()}`, detalle: `Dos cargos de ${fmt(-t.amount)} el ${dmy(a.date)} y el ${dmy(b.date)}. Si fue una sola compra, reclámalo al banco.`, txKey: b.key }); } }
  // 2) Importe inusual: mucho mayor que lo habitual en ese comercio o en esa categoría.
  const recKeys = new Set(recs.map(r => r.key));
  for (const t of recientes) { const k = claveConcepto(t.concept), a = -t.amount; if (recKeys.has(k)) continue;
    const antes = gastos.filter(u => u.date < t.date && u.key !== t.key), mismo = k.length >= 3 ? antes.filter(u => claveConcepto(u.concept) === k).map(u => -u.amount) : [];
    if (mismo.length >= 3) { const m = med(mismo); if (a > m * 1.5 && a - m >= 15) { out.push({ id: `inu|${t.key}`, tipo: "inusual", fecha: t.date, titulo: `${t.concept.trim()}: más caro de lo habitual`, detalle: `${fmt(a)} frente a unos ${fmt(m)} las veces anteriores.`, txKey: t.key }); continue; } }
    const cat = antes.filter(u => u.category === t.category && u.date >= addDays(t.date, -365)).map(u => -u.amount);
    if (cat.length >= 8 && a >= 50) { const q1 = quant(cat, .25), q3 = quant(cat, .75); if (a > q3 + 3 * (q3 - q1) && a > med(cat) * 2.5) out.push({ id: `inu|${t.key}`, tipo: "inusual", fecha: t.date, titulo: `Gasto grande en ${t.category}`, detalle: `${t.concept.trim()}: ${fmt(a)}. Lo normal en esta categoría ronda los ${fmt(med(cat))}.`, txKey: t.key }); } }
  // 3) Comisiones: la primera vez que te cobran algo así.
  for (const t of recientes) { if (!(t.category === "Comisiones" || COMISION.test(norm(t.concept)))) continue; const k = claveConcepto(t.concept);
    if (gastos.some(u => u.key !== t.key && u.date < t.date && u.date >= addDays(t.date, -400) && (claveConcepto(u.concept) === k))) continue;
    out.push({ id: `com|${t.key}`, tipo: "comision", fecha: t.date, titulo: `Nueva comisión: ${t.concept.trim()}`, detalle: `${fmt(-t.amount)} el ${dmy(t.date)}. No te habían cobrado nada igual en el último año.`, txKey: t.key }); }
  // 4) Suscripciones que suben de precio.
  for (const r of recs) if (r.subida && !r.ingreso && r.subida.fecha >= desde) out.push({ id: `sub|${r.key}|${r.subida.fecha}`, tipo: "subida", fecha: r.subida.fecha, titulo: `${r.name}: ha subido de precio`, detalle: `De ${fmt(r.subida.de)} a ${fmt(r.subida.a)} (+${fmt(r.subida.a - r.subida.de)} cada vez).` });
  return out.filter(x => !oc.has(x.id)).sort((a, b) => b.fecha.localeCompare(a.fecha));
}
