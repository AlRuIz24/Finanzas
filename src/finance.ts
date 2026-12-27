// Ciclos de tarjeta, pagos de tarjeta e inversión (port de core.py)
import { norm } from "./text";
import type { Account, Tx, Valuation } from "./store";
import type { Fx } from "./fx";

export type CycleMode = "natural" | "habil";
const iso = (d: Date) => d.toISOString().slice(0, 10);
const utc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d));
const parse = (s: string) => { const [y, m, d] = s.split("-").map(Number); return utc(y, m, d); };

/** Festivos nacionales de España de un año: los fijos y el Viernes Santo (los autonómicos y locales se añaden a mano en Ajustes). */
export function esFestivos(y: number): string[] {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, mm = Math.floor((a + 11 * h + 22 * l) / 451),
    mes = Math.floor((h + l - 7 * mm + 114) / 31), dia = ((h + l - 7 * mm + 114) % 31) + 1;                    // Domingo de Pascua (Gauss/Meeus)
  const viernesSanto = iso(new Date(Date.UTC(y, mes - 1, dia - 2)));
  return [`${y}-01-01`, `${y}-01-06`, viernesSanto, `${y}-05-01`, `${y}-08-15`, `${y}-10-12`, `${y}-11-01`, `${y}-12-06`, `${y}-12-08`, `${y}-12-25`].sort();
}
/** Conjunto de festivos para los años dados: los nacionales (si `nacionales`) más los que añadas tú. */
export function holidaySet(years: number[], extra: string[] = [], nacionales = true): Set<string> {
  return new Set([...(nacionales ? years.flatMap(esFestivos) : []), ...extra]);
}

/** Días hábiles (lunes a viernes, sin los festivos indicados) del mes. */
function bdays(y: number, m: number, hol?: ReadonlySet<string>): string[] {
  const out: string[] = []; const n = utc(y, m + 1, 0).getUTCDate();
  for (let d = 1; d <= n; d++) { const w = utc(y, m, d).getUTCDay(), s = iso(utc(y, m, d)); if (w >= 1 && w <= 5 && !hol?.has(s)) out.push(s); }
  return out;
}

/** Ciclo que se liquida en el mes m: [corte anterior, corte de este mes). El día de corte pertenece al ciclo siguiente. */
export function cycleBounds(mode: CycleMode, y: number, m: number, hol?: ReadonlySet<string>): [string, string] {
  if (mode === "habil") {
    const [py, pm] = m === 1 ? [y - 1, 12] : [y, m - 1];
    const a = bdays(py, pm, hol), b = bdays(y, m, hol);
    return [a[a.length - 2], b[b.length - 2]];
  }
  return [iso(utc(y, m, 1)), iso(utc(y, m + 1, 1))];
}

const ym = (y: number, m: number) => `${y}-${String(m).padStart(2, "0")}`;
const addMonths = (y: number, m: number, k: number): [number, number] => { const t = y * 12 + (m - 1) + k; return [Math.floor(t / 12), (t % 12) + 1]; };

/** Ciclo (inicio, fin, 'AAAA-MM' de liquidación) que contiene la fecha d. */
export function cycleOf(mode: CycleMode, d: string, hol?: ReadonlySet<string>): [string, string, string] {
  const dt = parse(d), y0 = dt.getUTCFullYear(), m0 = dt.getUTCMonth() + 1;
  for (const off of [0, 1]) {
    const [y, m] = addMonths(y0, m0, off), [a, b] = cycleBounds(mode, y, m, hol);
    if (a <= d && d < b) return [a, b, ym(y, m)];
  }
  const [a, b] = cycleBounds(mode, y0, m0, hol);
  return [a, b, ym(y0, m0)];
}

export interface CycleRow { liquidacion: string; desde: string; hasta: string; compras: number; n: number; abierto: boolean }
export function cycleTable(txs: { date: string; amount: number }[], mode: CycleMode, n = 6, today = iso(new Date()), hol?: ReadonlySet<string>): CycleRow[] {
  const cur = cycleOf(mode, today, hol)[2]; let [y, m] = cur.split("-").map(Number); const rows: CycleRow[] = [];
  for (let k = 0; k < n; k++) {
    const [a, b] = cycleBounds(mode, y, m, hol);
    const g = txs.filter(t => t.date >= a && t.date < b && t.amount < 0);
    rows.push({ liquidacion: ym(y, m), desde: a, hasta: b, compras: Math.round(Math.abs(g.reduce((s, t) => s + t.amount, 0)) * 100) / 100, n: g.length, abierto: a <= today && today < b });
    [y, m] = addMonths(y, m, -1);
  }
  return rows;
}

/** Compras del ciclo que se liquida en el mes `ymSel` (en negativo, como en la app de Python). */
export function cardCycleTotal(a: Account, txs: Tx[], ymSel: string, hol?: ReadonlySet<string>): { total: number; desde: string; hasta: string } {
  const [y, m] = ymSel.split("-").map(Number), [d0, d1] = cycleBounds(a.cardCycle ?? "natural", y, m, hol);
  const total = txs.filter(t => t.accountId === a.id && t.date >= d0 && t.date < d1 && t.amount < 0).reduce((s, t) => s + t.amount, 0);
  return { total: Math.round(total * 100) / 100, desde: d0, hasta: d1 };
}

// ── Pagos de tarjeta: lo que sale de la cuenta se suma a la tarjeta ──
const CARD_WORDS = ["liquidacion de las tarjetas", "liquidacion de tarjeta", "liquidacion tarjeta", "ingreso en tarjeta", "pago de tarjeta", "pago tarjeta"];
const hasWord = (t: string, kw: string) => new RegExp("(?<![a-z0-9])" + kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(t);
const first = (s: string) => norm(s).split(/\s+/).filter(Boolean)[0] ?? "";

/** Cuenta ↔ tarjeta: enlace explícito (cardId; 0 = ninguna) o primera palabra común si es única. */
export function linkedCard(a: Account, cards: Account[]): Account | undefined {
  if (a.cardId === 0) return undefined;
  if (a.cardId) return cards.find(c => c.id === a.cardId);
  const cand = cards.filter(c => first(c.name) === first(a.name));
  return cand.length === 1 ? cand[0] : undefined;
}

/** Devuelve los apuntes espejo a crear y las claves de apuntes espejo que ya no hacen falta. Repetible (idempotente). */
export function cardMirrors(accs: Account[], txs: Tx[], windowDays = 5): { add: Tx[]; remove: string[] } {
  const cards = accs.filter(a => a.kind === "tarjeta" && !a.debito), add: Tx[] = [], remove: string[] = [];
  if (!cards.length) return { add, remove };
  const allKeys = new Set(txs.map(t => t.key));
  for (const a of accs.filter(x => x.kind !== "tarjeta")) {
    const card = linkedCard(a, cards); if (!card) continue;
    const src = txs.filter(t => t.accountId === a.id && t.amount < 0 && CARD_WORDS.some(w => hasWord(norm(t.concept), w)));
    const cardTx = txs.filter(t => t.accountId === card.id), mirrors = cardTx.filter(t => t.key.startsWith("mirror-")), real = cardTx.filter(t => !t.key.startsWith("mirror-"));
    const have = new Set(mirrors.map(t => t.key)), used = new Set<string>(), keep = new Set<string>();
    for (const s of src) {
      const cand = real.find(r => Math.abs(r.amount - Math.abs(s.amount)) < 0.005 && !used.has(r.key) &&
        Math.abs(Date.parse(r.date) - Date.parse(s.date)) <= windowDays * 86400000);
      if (cand) { used.add(cand.key); continue; }
      const key = `mirror-${s.key}`; keep.add(key);
      if (!have.has(key)) add.push({ key, accountId: card.id, date: s.date, concept: `Pago desde ${a.name}: ${s.concept}`, amount: Math.abs(s.amount), category: "Transferencia interna" });
    }
    const own = new Set(txs.filter(t => t.accountId === a.id).map(t => t.key));
    for (const m of mirrors) { const sid = m.key.slice(7); if ((own.has(sid) && !keep.has(m.key)) || !allKeys.has(sid)) remove.push(m.key); }
  }
  return { add, remove };
}

// ── Inversión ──
type Flow = { date: string; amount: number; category: string };
const flowsOf = (f: Flow[]) => f.filter(x => x.category !== "Compra de fondos");
export const invested = (f: Flow[]) => flowsOf(f).reduce((s, x) => s + x.amount, 0);

/** Saldo a efectos de ahorro: el MENOR entre lo invertido y su valor actual. [saldo, invertido, valor|null] */
export function investBalance(vals: Valuation[], flows: Flow[], hasta?: string): [number, number, number | null] {
  const fl = hasta ? flows.filter(f => f.date <= hasta) : flows, inv = invested(fl);
  const v = (hasta ? vals.filter(x => x.date <= hasta) : vals).slice().sort((a, b) => a.date.localeCompare(b.date));
  const valor = v.length ? v[v.length - 1].value : null;
  return [valor !== null ? Math.min(inv, valor) : inv, inv, valor];
}

export function investSummary(vals: Valuation[], flows: Flow[]) {
  const ap = flowsOf(flows).slice().sort((a, b) => a.date.localeCompare(b.date));
  const aportado = ap.reduce((s, x) => s + x.amount, 0);
  const out = { aportado, n: ap.length, primera_aport: ap[0]?.date ?? null, ultima_aport: ap.length ? ap[ap.length - 1].date : null,
    valor: null as number | null, fecha_valor: null as string | null, v0: null as number | null, fecha_v0: null as string | null,
    ganancia_total: null as number | null, rent_total: null as number | null, ganancia_conocida: null as number | null, rent_conocida: null as number | null,
    serie: [] as { fecha: string; Valor: number | null; Aportado: number }[] };
  const v = vals.slice().sort((a, b) => a.date.localeCompare(b.date));
  if (!v.length) return out;
  const last = v[v.length - 1], f0 = v[0];
  out.valor = last.value; out.fecha_valor = last.date; out.v0 = f0.value; out.fecha_v0 = f0.date;
  const sum = (p: (x: Flow) => boolean) => ap.filter(p).reduce((s, x) => s + x.amount, 0);
  const apHasta = sum(x => x.date <= last.date);
  out.ganancia_total = last.value - apHasta; out.rent_total = apHasta > 0 ? out.ganancia_total / apHasta * 100 : null;
  const post = sum(x => x.date > f0.date && x.date <= last.date);
  out.ganancia_conocida = last.value - f0.value - post;
  const base = f0.value + post; out.rent_conocida = base > 0 ? out.ganancia_conocida / base * 100 : null;
  const dates = [...new Set([...v.map(x => x.date), ...ap.map(x => x.date)])].sort();
  let cur: number | null = null; const byDate = new Map(v.map(x => [x.date, x.value]));
  out.serie = dates.map(d => { if (byDate.has(d)) cur = byDate.get(d)!; return { fecha: d, Valor: cur, Aportado: sum(x => x.date <= d) }; });
  return out;
}

// ── Traspasos entre mis cuentas ──
/** Empareja una salida y una entrada del mismo importe en cuentas distintas (≤ 3 días) aún «Sin categoría».
 *  Devuelve las categorías a aplicar ({clave: categoría}). */
export function detectTransfers(accs: Account[], txs: Tx[], windowDays = 3, fx?: Fx): Record<string, string> {
  const SIN = "Sin categoría", internas = ["Transferencia interna", "Inversión (aportación)"], kind = new Map(accs.map(a => [a.id, a.kind]));
  const pool = txs.filter(t => t.category === SIN || internas.includes(t.category)).slice().sort((a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key));
  const used = new Set<string>(), out: Record<string, string> = {}, cat = new Map(pool.map(t => [t.key, t.category]));
  const day = (d: string) => Date.parse(d) / 86400000, cur = new Map(accs.map(a => [a.id, a.currency || "EUR"]));
  // Misma moneda: importes opuestos exactos. Monedas distintas: opuestos al cambio de cada día (±3 % + 0,5 € por comisiones) y hasta 5 días.
  const gap = (o: Tx, p: Tx): { win: number; diff: number } | null => {
    const co = cur.get(o.accountId) ?? "EUR", cp = cur.get(p.accountId) ?? "EUR";
    if (co === cp) return Math.abs(p.amount + o.amount) < 0.005 ? { win: windowDays, diff: 0 } : null;
    if (!fx) return null;
    const a = fx.conv(o.amount, co, "EUR", o.date), b = fx.conv(p.amount, cp, "EUR", p.date); if (a === null || b === null) return null;
    const d = Math.abs(a + b); return d <= 0.03 * Math.max(Math.abs(a), Math.abs(b)) + 0.5 ? { win: Math.max(windowDays, 5), diff: d } : null;
  };
  for (const o of pool.filter(t => t.category === SIN)) {
    if (used.has(o.key)) continue;
    const cand = pool.filter(p => p.accountId !== o.accountId && !used.has(p.key) && Math.sign(p.amount) === -Math.sign(o.amount)).map(p => ({ p, g: gap(o, p), dist: Math.abs(day(p.date) - day(o.date)) }))
      .filter(c => c.g && c.dist <= c.g.win).sort((a, b) => a.dist - b.dist || a.g!.diff - b.g!.diff);
    if (!cand.length) continue;
    const i = cand[0].p; used.add(o.key); used.add(i.key);
    const ic = cat.get(i.key)!, c = ic !== SIN ? ic : (kind.get(o.accountId) === "inversion" || kind.get(i.accountId) === "inversion" ? "Inversión (aportación)" : "Transferencia interna");
    out[o.key] = c; if (ic === SIN) out[i.key] = c;
  }
  return out;
}

// ── Avisar de posibles duplicados al importar ──
/** Movimientos nuevos que se parecen a otros que YA tienes en la misma cuenta: mismo importe y fecha distinta (hasta `days` días)
 *  o misma fecha con otro concepto. Se ignoran los ya presentes (misma clave) y los que el propio archivo ya explica. */
export function similarExisting(news: Tx[], existing: Tx[], days = 6): { i: number; e: Tx }[] {
  const have = new Set(existing.map(t => t.key)), inFile = new Set(news.map(t => t.key)), used = new Set<string>(), out: { i: number; e: Tx }[] = [];
  const day = (d: string) => Date.parse(d) / 86400000, cents = (n: number) => Math.round(n * 100);
  news.forEach((n, i) => {
    if (have.has(n.key)) return;
    const cand = existing.filter(e => e.accountId === n.accountId && !e.key.startsWith("mirror-") && !inFile.has(e.key) && !used.has(e.key) && cents(e.amount) === cents(n.amount) && Math.abs(day(e.date) - day(n.date)) <= days)
      .sort((a, b) => Math.abs(day(a.date) - day(n.date)) - Math.abs(day(b.date) - day(n.date)));
    if (cand.length) { used.add(cand[0].key); out.push({ i, e: cand[0] }); }
  });
  return out;
}

/** Ganancia entre valoraciones consecutivas: valor nuevo − valor anterior − aportaciones hechas entre medias. */
export function invPeriods(vals: Valuation[], flows: Flow[]): { fecha: string; g: number; r: number | null }[] {
  const v = vals.slice().sort((a, b) => a.date.localeCompare(b.date)), fl = flowsOf(flows);
  return v.slice(1).map((x, i) => { const ap = fl.filter(f => f.date > v[i].date && f.date <= x.date).reduce((s, f) => s + f.amount, 0), g = x.value - v[i].value - ap; return { fecha: x.date, g, r: v[i].value ? g / v[i].value * 100 : null }; });
}
/** Ganancia de las valoraciones anotadas dentro del mes `ym` ('AAAA-MM'); null si no hay ninguna (hacen falta al menos dos valoraciones en total). */
export function invMonthGain(vals: Valuation[], flows: Flow[], ym: string): number | null {
  const P = invPeriods(vals, flows).filter(p => p.fecha.startsWith(ym)); return P.length ? P.reduce((s, p) => s + p.g, 0) : null;
}
