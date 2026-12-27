// «Tu mes de un vistazo»: el resumen en frases normales, antes de los números.
import { eur } from "./model";
import { proximosPagos, type Recurrente, type Manual } from "./analisis";

const addDays = (s: string, n: number) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const enDias = (a: string, b: string) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);

/** Frases del mes. Pura (sin React) para poder probarla. */
export function frasesMes(o: { ym: string; esActual: boolean; gasto: number; ingresos: number; limite: number; diasQuedan: number; porCategoria: [string, number][]; moneda: string;
  recs: Recurrente[]; manuales: Manual[]; hoy: string; sinTotales?: boolean }): string[] {
  const { gasto, limite, moneda: V } = o, out: string[] = [];
  if (o.esActual && limite > 0) {
    const resto = limite - gasto, pc = gasto / limite * 100;
    out.push(resto >= 0 ? `${pc < 75 ? "🟢" : "🟠"} Llevas gastado ${eur(gasto, V)} de tu límite de ${eur(limite, V)}. Te quedan ${eur(resto, V)}: unos ${eur(resto / Math.max(o.diasQuedan, 1), V)} al día hasta fin de mes.`
      : `🔴 Te has pasado ${eur(-resto, V)} de tu límite de ${eur(limite, V)} este mes.`);
  } else if (!o.sinTotales && (gasto > 0 || o.ingresos > 0)) out.push(`En ${o.ym} entraron ${eur(o.ingresos, V)} y gastaste ${eur(gasto, V)}: ${o.ingresos - gasto >= 0 ? "ahorraste" : "gastaste de más"} ${eur(Math.abs(o.ingresos - gasto), V)}.`);
  const top = o.porCategoria[0]; if (top && gasto > 0) out.push(`🛒 Lo que más pesa: ${top[0]} (${eur(top[1], V)}, el ${Math.round(top[1] / gasto * 100)} % de lo que gastas).`);
  if (o.esActual) { const p = proximosPagos(o.recs, o.manuales, o.hoy, addDays(o.hoy, 14)).filter(e => e.amount < 0).sort((a, b) => a.date.localeCompare(b.date))[0];
    if (p) { const d = enDias(o.hoy, p.date); out.push(`📅 Próximo pago fijo: ${p.name} ${eur(-p.amount, V)} ${d <= 0 ? "(hoy)" : d === 1 ? "(mañana)" : `(en ${d} días)`}.`); } }
  return out;
}

export function TuMes(p: Parameters<typeof frasesMes>[0]) {
  const f = frasesMes(p); if (!f.length) return null;
  return <div className="box" style={{ marginTop: 14 }}><b>📌 Tu mes de un vistazo</b>{f.map((x, i) => <div key={i} style={{ marginTop: 6 }}>{x}</div>)}</div>;
}
