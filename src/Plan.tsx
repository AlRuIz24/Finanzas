// Plan de bonificaciones: qué sueldo y qué saldos necesitas en cada banco.
import { useMemo } from "react";
import { type Account, type Tx, type Settings } from "./store";
import { ImporteEditable } from "./ImporteEditable";
import { planBancos } from "./planBancos";
import { eur as eurM } from "./model";
import { today } from "./ui";
import { evalBonuses, IRPF } from "./bonus";

export function Plan({ accs, txs, moneda, otras, cfg, guardar }: { accs: Account[]; txs: Tx[]; moneda: string; otras: string[]; cfg: Settings; guardar: (p: Partial<Settings>) => Promise<void> }) {
  const eur = (n: number) => eurM(n, moneda);
  const hoy = today(), ym = hoy.slice(0, 7);
  const P = useMemo(() => planBancos(accs, txs, cfg, hoy), [accs, txs, cfg, hoy]);
  if (!P) return <div className="info">Aquí te diré qué sueldo y qué saldos necesitas en cada banco para sacar el máximo. Primero apunta, en Cuentas (icono del banco, arriba) → cada cuenta → «Intereses y bonificaciones», lo que te da cada banco (por ejemplo, 25 € si tienes un saldo medio de más de 10.000 €).</div>;
  const { cuentas, R, targets, esteMes, T, sueldo, autoDisp } = P, p = R.plan;
  const rows = cuentas.flatMap(a => evalBonuses(a, txs, ym, hoy, cfg.pagas).map(r => ({ ...r, cuenta: a.name }))), got = rows.reduce((t, r) => t + r.obtenido, 0), posible = rows.reduce((t, r) => t + r.amount, 0);
  return <>
    {otras.length > 0 && <div className="cap" style={{ marginBottom: 8 }}>El plan solo usa tus cuentas en {moneda} (la moneda base). Quedan fuera: {otras.join(", ")}.</div>}
    <div className="box"><b>Lo máximo que puedes sacar a tus bancos</b><div className="cap">Con lo que ganas al año ({eur(sueldo)}, arriba en «Tus números») y este dinero:</div>
      <div className="grid g2" style={{ margin: "10px 0 0" }}>
        <ImporteEditable label="Dinero que repartes entre estas cuentas" moneda={moneda} valor={cfg.planDinero} auto={autoDisp} origen="Lo que hay ahora en ellas." onSave={n => guardar({ planDinero: n })} /></div>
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
