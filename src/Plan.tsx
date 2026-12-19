// Plan de bonificaciones: qué sueldo y qué saldos necesitas en cada banco.
import { useMemo, useState } from "react";
import { type Account, type Tx } from "./store";
import { norm } from "./text";
import { accountMonthReport, eur as eurM } from "./model";
import { today } from "./ui";
import { bonusPlan, evalBonuses, neededBalances, transferPlan, IRPF, type Item } from "./bonus";

export function Plan({ accs, txs, moneda, otras }: { accs: Account[]; txs: Tx[]; moneda: string; otras: string[] }) {
  const eur = (n: number) => eurM(n, moneda);
  const hoy = today(), ym = hoy.slice(0, 7);
  const cuentas = accs.filter(a => a.kind === "cuenta" && (a.bonuses?.length || a.tiers?.length));
  const rep = Object.fromEntries(cuentas.map(a => [a.name, accountMonthReport(a, txs, ym, hoy)]));
  const liquido = Object.values(rep).reduce((t, r) => t + r.saldoHoy, 0);
  const nom = txs.filter(t => t.amount > 0 && norm(t.concept).includes("nomina")), byM: Record<string, number> = {}; nom.forEach(t => (byM[t.date.slice(0, 7)] = (byM[t.date.slice(0, 7)] ?? 0) + t.amount));
  const ms = Object.values(byM).sort((a, b) => a - b), sug = ms.length ? (ms.length % 2 ? ms[(ms.length - 1) / 2] : (ms[ms.length / 2 - 1] + ms[ms.length / 2]) / 2) * 12 : 0;
  const [sueldo, setSueldo] = useState(Math.round(sug / 100) * 100), [disp, setDisp] = useState(Math.round(Math.max(liquido, 0) * 100) / 100);
  const items: Item[] = cuentas.map(a => ({ name: a.name, bonuses: a.bonuses ?? [], tiers: a.tiers ?? [], mode: a.tierMode }));
  const R = useMemo(() => (items.length ? bonusPlan(items, disp, sueldo) : null), [JSON.stringify(items), disp, sueldo]);
  if (!cuentas.length || !R) return <div className="info">Aquí te diré qué sueldo y qué saldos necesitas en cada banco para sacar el máximo. Primero apunta, en 🏦 → cada cuenta → «Bonificaciones y tramos», lo que te da cada banco (por ejemplo, 25 € si tienes un saldo medio de más de 10.000 €).</div>;
  const p = R.plan, targets = Object.fromEntries(cuentas.filter(a => a.name in p.saldos).map(a => [a.name, p.saldos[a.name]]));
  const cur = Object.fromEntries(Object.entries(rep).map(([n, r]) => [n, r.saldoHoy]));
  const need = neededBalances(targets, rep), esteMes = Object.values(need).reduce((a, b) => a + b, 0) <= disp + 1, T = transferPlan(cur, esteMes ? need : targets);
  const rows = cuentas.flatMap(a => evalBonuses(a, txs, ym, hoy).map(r => ({ ...r, cuenta: a.name }))), got = rows.reduce((t, r) => t + r.obtenido, 0), posible = rows.reduce((t, r) => t + r.amount, 0);
  const num = (v: string) => parseFloat(v.replace(",", ".")) || 0;
  return <>
    {otras.length > 0 && <div className="cap" style={{ marginBottom: 8 }}>El plan solo usa tus cuentas en {moneda} (la moneda base). Quedan fuera: {otras.join(", ")}.</div>}
    <div className="box"><b>🎯 Plan de bonificaciones: qué sueldo y qué saldos necesitas</b>
      <div className="grid g2" style={{ margin: "10px 0 0" }}>
        <div><label className="l">Tu sueldo anual (€)</label><input inputMode="decimal" defaultValue={sueldo} onBlur={e => setSueldo(num(e.target.value))} /></div>
        <div><label className="l">Dinero que repartes entre estas cuentas (€)</label><input inputMode="decimal" defaultValue={disp} onBlur={e => setDisp(num(e.target.value))} /></div></div>
      <div className="grid g3" style={{ margin: "14px 0 0" }}>
        <div><div className="lab">Podrías ganar al mes (bruto)</div><div className="val">{eur(p.bruto)}</div></div>
        <div><div className="lab">Neto de IRPF {Math.round(IRPF * 100)} %</div><div className="val">{eur(p.neto)}</div></div>
        <div><div className="lab">Bonificaciones + intereses</div><div className="val s">{eur(p.bonificaciones)} + {eur(p.intereses)}</div></div></div>
      {R.sueldo_para_maximo !== null && <div className="cap" style={{ marginTop: 8 }}>Para llevarte el máximo posible ({eur(R.max_posible)} brutos al mes) necesitas un sueldo anual de al menos <b>{eur(R.sueldo_para_maximo)}</b>.</div>}</div>
    <div className="box"><b>Qué hacer para sacar el máximo</b>
      {p.nomina && <div>• Domicilia la nómina en <b>{p.nomina}</b>.</div>}
      {T.moves.length > 0 && <div style={{ margin: "8px 0" }}>{T.moves.map(([o, d, x], i) => <div className="row" key={i}><span>{o} → {d}</span><b className="amt">{eur(x)}</b></div>)}</div>}
      {!T.moves.length && !Object.keys(T.falta).length && <div>• No necesitas hacer traspasos: tus saldos ya están como pide el plan.</div>}
      {Object.entries(T.falta).map(([n, x]) => <div key={n}>• Faltan <b>{eur(x)}</b> en <b>{n}</b> y no salen de tus otras cuentas del plan: tendrás que ingresarlos desde fuera.</div>)}
      {Object.entries(T.sobra).map(([n, x]) => <div key={n}>• Te sobran {eur(x)} en {n}: no aportan a ninguna bonificación; déjalos donde quieras.</div>)}
      {esteMes ? <div className="cap" style={{ marginTop: 8 }}>Hazlo cuanto antes: el saldo medio es la media de todos los días del periodo, así que estos saldos están calculados para llegar al objetivo en el periodo actual manteniéndolos hasta el final. Saldo estable a partir del siguiente periodo: {Object.entries(targets).filter(([, v]) => v > 0.5).map(([n, v]) => `${n} ${eur(v)}`).join(", ") || "—"}.</div>
        : <div className="warn" style={{ marginTop: 8 }}>Este periodo ya no te da tiempo a llegar a todos los saldos medios con tu dinero. Los traspasos de arriba llevan cada cuenta a su saldo estable objetivo para que funcione desde el siguiente periodo.</div>}</div>
    <div className="box"><b>Bonificaciones de {ym}</b>: {eur(got)} brutos conseguidos de {eur(posible)} posibles
      <div className="prog"><i style={{ width: (posible ? Math.min(100, got / posible * 100) : 0) + "%" }} /></div>
      {rows.map((r, i) => <div className="row" key={i} style={{ flexDirection: "column", gap: 0 }}><div style={{ display: "flex", justifyContent: "space-between" }}><span>{r.cumple ? "✅" : "⬜"} {r.cuenta} · {r.name}</span><b className="amt">{eur(r.obtenido)} <span className="cap">({eur(r.amount)})</span></b></div><div className="cap">{r.detalle}</div></div>)}
      <div className="cap" style={{ marginTop: 6 }}>Entre paréntesis, lo que cobrarías si cumplieras la condición.</div></div></>;
}
