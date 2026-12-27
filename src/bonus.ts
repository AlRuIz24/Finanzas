// Bonificaciones, intereses por tramos y optimizador de saldos/traspasos (port de core.py)
import { norm } from "./text";
import { nominaTipica } from "./numeros";
import { accountMonthReport, periodBounds } from "./model";
import type { Account, Bonus, Tier, Tx } from "./store";

export const IRPF = 0.19;
export const BONUS_KINDS: Record<string, string> = {
  saldo_medio: "Saldo medio del mes ≥ importe", bizum: "Algún Bizum de más de importe", tarjeta: "Gasto con tarjeta en el mes ≥ importe",
  nomina: "Tener nómina domiciliada", sueldo: "Sueldo anual ≥ importe (nómina × pagas)", recibos: "Recibos de suministros (luz, gas, agua…)" };
export const BONUS_SHORT: Record<string, string> = { saldo_medio: "Saldo medio", bizum: "Bizum", tarjeta: "Tarjeta", nomina: "Nómina", sueldo: "Sueldo", recibos: "Suministros" };
const BONUS_KW: Record<string, string> = { bizum: "bizum", tarjeta: "pago con tarjeta, compra con tarjeta, compra tarjeta", nomina: "nomina", sueldo: "nomina",
  recibos: "luz, gas, electric, agua, naturgy, endesa, iberdrola, suministro, telefonica, movistar, vodafone, orange, digi" };

/** Interés del periodo y tipo aplicado. interés = saldo medio × tipo × días/365 (sin días: 1/12 de año). */
export function tierInterest(avg: number, tiers: Tier[], mode: "total" | "marginal" = "total", days?: number | null): [number, number] {
  const t = tiers.slice().sort((a, b) => a.minAvg - b.minAvg);
  if (!t.length || avg <= 0) return [0, 0];
  const f = days ? days / 365 : 1 / 12;
  if (mode === "marginal") {
    let tot = 0;
    t.forEach((x, i) => { const hi = i + 1 < t.length ? t[i + 1].minAvg : Infinity; if (avg > x.minAvg) tot += (Math.min(avg, hi) - x.minAvg) * x.rate / 100 * f; });
    return [tot, tot / f / avg * 100];
  }
  const ok = t.filter(x => x.minAvg <= avg), r = ok.length ? ok[ok.length - 1].rate : 0;
  return [avg * r / 100 * f, r];
}

// formatos como en Python (_n y {:g})
export const nfmt = (x: number, d = 0) => { const [i, f] = Math.abs(x).toFixed(d).split("."); return (x < 0 ? "-" : "") + i.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + (f ? "," + f : ""); };
const g = (x: number) => String(Number(x.toPrecision(6)));
const kws = (b: Bonus) => (b.keywords?.trim() ? b.keywords : BONUS_KW[b.kind] ?? "").split(",").map(x => norm(x).trim()).filter(Boolean);
/** Pagas al año: las de la bonificación si se han puesto a mano; si no, las de «Tus números». */
const pagasOf = (b: Bonus, pagas = 12) => (b.pagas && b.pagas > 0 ? b.pagas : pagas);

export interface BonusResult { name: string; kind: string; cumple: boolean; detalle: string; amount: number; obtenido: number }

export function evalBonuses(a: Account, txs: Tx[], ym: string, today?: string, pagas = 12): BonusResult[] {
  const [p0, p1] = periodBounds(a.avgStartDay, ym), m = txs.filter(t => t.accountId === a.id && t.date >= p0 && t.date <= p1);
  const norms = m.map(t => norm(t.concept)); let avg: number | null = null; const out: BonusResult[] = [];
  for (const b of a.bonuses ?? []) {
    const k = kws(b), th = b.threshold || 0, hit = norms.map(t => k.some(w => t.includes(w)));
    const pick = (f: (t: Tx, h: boolean) => boolean) => m.filter((t, i) => f(t, hit[i]));
    let ok = false, det = "";
    if (b.kind === "saldo_medio") { avg ??= accountMonthReport(a, txs, ym, today).mediaProyectada; ok = avg >= th; det = `saldo medio ${nfmt(avg)} € (pide ${nfmt(th)} €)`; }
    else if (b.kind === "bizum") { const r = pick((t, h) => h && Math.abs(t.amount) > th); ok = r.length > 0; det = ok ? `${r.length} Bizum(s) de más de ${g(th)} €` : `ningún Bizum de más de ${g(th)} €`; }
    else if (b.kind === "tarjeta") { const tot = -pick((t, h) => h && t.amount < 0).reduce((s, t) => s + t.amount, 0) || 0; ok = tot >= th && tot > 0; det = `gasto con tarjeta ${nfmt(tot, 2)} € (pide ${g(th)} €)`; }
    else if (b.kind === "nomina" || b.kind === "sueldo") {
      const r = pick((t, h) => h && t.amount > 0), tot = r.reduce((s, t) => s + t.amount, 0);
      if (b.kind === "nomina") { ok = r.length > 0; det = r.length ? `nómina de ${nfmt(tot, 2)} €` : "sin nómina este mes"; }
      else { const tip = nominaTipica(txs.filter(t => t.accountId === a.id)), mes = tip > 0 && tot > tip * 1.5 ? tip : tot;      // mes con paga extra: cuenta la nómina normal
        const anual = mes * pagasOf(b, pagas); ok = anual >= th && tot > 0; det = `nómina ${nfmt(mes)} € × ${g(pagasOf(b, pagas))} = ${nfmt(anual)} €/año (pide ${nfmt(th)} €)`; }
    } else if (b.kind === "recibos") { const r = pick((t, h) => t.amount < 0 && (h || t.category === "Vivienda y suministros")); ok = r.length > 0; det = r.length ? `${r.length} recibo(s) de suministros` : "ningún recibo de suministros"; }
    out.push({ name: b.name, kind: b.kind, cumple: ok, detalle: det, amount: b.amount || 0, obtenido: ok ? b.amount || 0 : 0 });
  }
  return out;
}

export interface Item { name: string; bonuses: Bonus[]; tiers: Tier[]; mode?: "total" | "marginal" }
export interface Plan { bruto: number; bonificaciones: number; intereses: number; neto: number; nomina: string | null; saldos: Record<string, number> }

/** Mejor reparto de nómina y saldos entre cuentas (fuerza bruta). Supuestos: la nómina va a UNA cuenta; Bizum, tarjeta y recibos se
 *  cumplen en todas; lo que sobra tras llegar a los saldos exigidos va a la cuenta donde más rinde. */
export function bonusPlan(items: Item[], disponible: number, sueldoAnual: number, pagas = 12) {
  const accs = items.filter(i => i.bonuses.length || i.tiers.length).map(i => ({
    name: i.name, b: i.bonuses, tiers: i.tiers, mode: i.mode ?? "total",
    levels: [...new Set([0, ...i.bonuses.filter(x => x.kind === "saldo_medio").map(x => x.threshold || 0), ...i.tiers.map(t => t.minAvg).filter(v => v > 0)])].sort((a, b) => a - b),
    fixed: i.bonuses.filter(x => ["bizum", "tarjeta", "recibos"].includes(x.kind)).reduce((s, x) => s + (x.amount || 0), 0),
    nom: i.bonuses.filter(x => x.kind === "nomina" || x.kind === "sueldo"), cache: new Map<number, number>() }));
  if (!accs.length) return null;
  type A = (typeof accs)[number];
  const inter = (a: A, B: number) => { const k = Math.round(B * 100) / 100; if (!a.cache.has(k)) a.cache.set(k, a.tiers.length ? tierInterest(B, a.tiers, a.mode, 365 / 12)[0] : 0); return a.cache.get(k)!; };
  const salValue = (a: A, B: number) => a.b.filter(x => x.kind === "saldo_medio" && (x.threshold || 0) <= B + 1e-9).reduce((s, x) => s + (x.amount || 0), 0);
  const nomValue = (a: A, S: number) => S <= 0 ? 0 : a.nom.filter(x => x.kind === "nomina" || S >= (x.threshold || 0)).reduce((s, x) => s + (x.amount || 0), 0);
  const product = (ls: number[][]): number[][] => ls.reduce<number[][]>((acc, l) => acc.flatMap(p => l.map(v => [...p, v])), [[]]);
  const combos = product(accs.map(a => a.levels));
  const best = (S: number): Plan => {
    let top: Plan | null = null;
    for (const nomAcc of [null, ...accs.map((a, i) => (a.nom.length ? i : -1)).filter(i => i >= 0)]) for (const lv of combos) {
      const sobra = disponible - lv.reduce((s, x) => s + x, 0); if (sobra < -1e-9) continue;
      for (const j of sobra > 1e-9 ? [null, ...accs.map((_, i) => i)] : [null]) {
        const B = lv.map((L, k) => L + (k === j ? sobra : 0));
        let bon = accs.reduce((s, a, k) => s + a.fixed + salValue(a, B[k]), 0); if (nomAcc !== null) bon += nomValue(accs[nomAcc], S);
        const it = accs.reduce((s, a, k) => s + inter(a, B[k]), 0), tot = bon + it;
        if (!top || tot > top.bruto + 1e-9) top = { bruto: tot, bonificaciones: bon, intereses: it, neto: tot * (1 - IRPF), nomina: nomAcc !== null ? accs[nomAcc].name : null, saldos: Object.fromEntries(accs.map((a, k) => [a.name, B[k]])) };
      }
    }
    return top!;
  };
  const plan = best(sueldoAnual), cand = [...new Set(accs.flatMap(a => a.nom.filter(x => x.kind === "sueldo").map(x => x.threshold || 0)))].sort((a, b) => a - b);
  const maxv = best(Infinity).bruto, need = cand.find(S => best(Math.max(S, 0.01)).bruto >= maxv - 1e-9) ?? null;
  const requisitos = accs.map(a => { const sl = a.nom.filter(x => x.kind === "sueldo").map(x => [x.threshold || 0, pagasOf(x, pagas)] as [number, number]);
    const S = Math.max(0, ...sl.map(x => x[0])), p = (sl.find(x => x[0] === S) ?? [0, 12])[1];
    return { cuenta: a.name, saldo_medio: Math.max(...a.levels), sueldo_anual: sl.length ? S : null, nomina_mensual: sl.length ? S / p : null, tiene_nomina: a.nom.length > 0, max_mes: a.b.reduce((s, x) => s + (x.amount || 0), 0) }; });
  return { plan, sueldo_para_maximo: need, max_posible: maxv, requisitos };
}

/** Traspasos para pasar de los saldos actuales a los necesarios (emparejamiento voraz). */
export function transferPlan(cur: Record<string, number>, need: Record<string, number>, tol = 1.0) {
  const sob: Record<string, number> = {}, fal: Record<string, number> = {}, moves: [string, string, number][] = [];
  for (const n of Object.keys(need)) { const d = need[n] - (cur[n] ?? 0); if (d < -tol) sob[n] = -d; else if (d > tol) fal[n] = d; }
  const argmax = (o: Record<string, number>) => Object.keys(o).reduce((a, k) => (o[k] > o[a] ? k : a));
  while (Object.keys(sob).length && Object.keys(fal).length) {
    const o = argmax(sob), d = argmax(fal), x = Math.round(Math.min(sob[o], fal[d]) * 100) / 100;
    moves.push([o, d, x]); sob[o] -= x; fal[d] -= x; if (sob[o] <= tol) delete sob[o]; if (fal[d] <= tol) delete fal[d];
  }
  const r2 = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v * 100) / 100]));
  return { moves, falta: r2(fal), sobra: r2(sob) };
}

/** Saldo que hay que tener YA (y mantener) para que la media del periodo en curso llegue al objetivo. */
export function neededBalances(targets: Record<string, number>, reports: Record<string, { desde: string; hasta: string; diasRestantes: number; mediaActual: number }>) {
  const need: Record<string, number> = {};
  for (const [n, tgt] of Object.entries(targets)) { const r = reports[n], dim = Math.round((Date.parse(r.hasta) - Date.parse(r.desde)) / 86400000) + 1;
    need[n] = r.diasRestantes > 0 && tgt > 0 ? Math.max(0, (tgt * dim - r.mediaActual * (dim - r.diasRestantes)) / r.diasRestantes) : tgt; }
  return need;
}
