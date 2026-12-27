// Lo que puedes ganar con las bonificaciones e intereses de tus bancos y qué dinero mover. Lo usan la portada y Ahorro → Bonificaciones.
import type { Account, Settings, Tx } from "./store";
import { accountMonthReport } from "./model";
import { sueldoSegunNominas } from "./numeros";
import { bonusPlan, neededBalances, transferPlan, type Item } from "./bonus";

export function planBancos(accs: Account[], txs: Tx[], cfg: Settings, hoy: string) {
  const cuentas = accs.filter(a => a.kind === "cuenta" && (a.bonuses?.length || a.tiers?.length)), ym = hoy.slice(0, 7);
  const rep = Object.fromEntries(cuentas.map(a => [a.name, accountMonthReport(a, txs, ym, hoy)]));
  const autoDisp = Math.round(Math.max(Object.values(rep).reduce((t, r) => t + r.saldoHoy, 0), 0) * 100) / 100;
  const sueldo = cfg.sueldoAnual ?? sueldoSegunNominas(txs, cfg.pagas), disp = cfg.planDinero ?? autoDisp;
  const items: Item[] = cuentas.map(a => ({ name: a.name, bonuses: a.bonuses ?? [], tiers: a.tiers ?? [], mode: a.tierMode }));
  const R = items.length ? bonusPlan(items, disp, sueldo, cfg.pagas) : null;
  if (!R) return null;
  const targets = Object.fromEntries(cuentas.filter(a => a.name in R.plan.saldos).map(a => [a.name, R.plan.saldos[a.name]]));
  const cur = Object.fromEntries(Object.entries(rep).map(([n, r]) => [n, r.saldoHoy]));
  const need = neededBalances(targets, rep), esteMes = Object.values(need).reduce((a, b) => a + b, 0) <= disp + 1;
  return { cuentas, R, targets, esteMes, T: transferPlan(cur, esteMes ? need : targets), sueldo, autoDisp };
}
