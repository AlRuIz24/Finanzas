// Cuentas: ficha de cada una, bonificaciones y alta de cuentas nuevas.
import { importe } from "./numeros";
import { useState } from "react";
import { type Store, type Account, type Bonus, type Tier, type BonusKind } from "./store";
import { curOf } from "./model";
import { isCode } from "./fx";
import { num, CurInput, Sec, type Ctx } from "./ui";
import { BONUS_KINDS, BONUS_SHORT } from "./bonus";
import { Tope } from "./Candado";
import { Distintivo } from "./Portada";
import { bancoDe, colorDe, tipoDe } from "./bancos";
import { MAX_CUENTAS, puedeAnadirCuenta } from "./premium";

function CuentaEditor({ a, st, reload, pagas }: { a: Account; st: Store; reload: () => Promise<void>; pagas: number }) {
  const [tiers, setTiers] = useState<Tier[]>(a.tiers ?? []), [bon, setBon] = useState<Bonus[]>(a.bonuses ?? []), [mode, setMode] = useState(a.tierMode ?? "total");
  const [ok, setOk] = useState("");
  const inp = (v: number | undefined, f: (n: number) => void, w = 90, leer = importe) => <input style={{ width: w }} inputMode="decimal" defaultValue={v ?? ""} onBlur={e => f(leer(e.target.value))} />;
  return <div>
    <div className="lab" style={{ marginTop: 12 }}><b>Tramos de interés</b> (saldo medio desde X € → tipo anual %)</div>
    {tiers.map((t, i) => <div key={i} style={{ display: "flex", gap: 6, alignItems: "center" }}>desde {inp(t.minAvg, n => setTiers(tiers.map((x, j) => (j === i ? { ...x, minAvg: n } : x))))} € → {inp(t.rate, n => setTiers(tiers.map((x, j) => (j === i ? { ...x, rate: n } : x))), 70, num)} %
      <button className="ib" style={{ width: 30, height: 30 }} onClick={() => setTiers(tiers.filter((_, j) => j !== i))}>✕</button></div>)}
    <button className="pri" onClick={() => setTiers([...tiers, { minAvg: 0, rate: 0 }])}>＋ Añadir tramo</button>
    {tiers.length > 1 && <select value={mode} onChange={e => setMode(e.target.value as "total" | "marginal")}><option value="total">El tipo del tramo alcanzado se aplica a todo el saldo</option><option value="marginal">Cada tramo se aplica solo a su parte del saldo</option></select>}
    <div className="lab" style={{ marginTop: 12 }}><b>Bonificaciones</b> (€ brutos al mes si se cumple)</div>
    {bon.map((b, i) => <div className="box" key={i} style={{ padding: 10, margin: "6px 0" }}>
      <select value={b.kind} onChange={e => setBon(bon.map((x, j) => (j === i ? { ...x, kind: e.target.value as BonusKind, name: BONUS_SHORT[e.target.value] } : x)))}>{Object.entries(BONUS_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>Importe exigido {inp(b.threshold, n => setBon(bon.map((x, j) => (j === i ? { ...x, threshold: n } : x))))} € · Te dan {inp(b.amount, n => setBon(bon.map((x, j) => (j === i ? { ...x, amount: n } : x))), 80)} €
        {b.kind === "sueldo" && <>· pagas {inp(b.pagas ?? pagas, n => setBon(bon.map((x, j) => (j === i ? { ...x, pagas: !n || n === pagas ? undefined : n } : x))), 60)}</>}
        <button className="ib" style={{ width: 30, height: 30 }} onClick={() => setBon(bon.filter((_, j) => j !== i))}>✕</button></div></div>)}
    <button className="pri" onClick={() => setBon([...bon, { name: BONUS_SHORT.saldo_medio, kind: "saldo_medio", threshold: 0, amount: 0 }])}>＋ Añadir bonificación</button>
    <div><button className="pri red" onClick={async () => { 
      await st.saveAccount({ ...a, tiers: tiers.filter(t => t.rate >= 0), tierMode: mode, bonuses: bon.map(b => ({ ...b, name: b.name || BONUS_SHORT[b.kind] })) }); await reload(); setOk("Guardado ✔"); }}>Guardar</button> {ok}</div></div>;
}


/** Todo lo de una cuenta en un solo sitio: datos, importación, bonificaciones y borrado. */
function Ficha({ a, accs, n, st, reload, premium, pagas }: { pagas: number; a: Account; accs: Account[]; n: number; st: Store; reload: () => Promise<void>; premium: boolean }) {
  const [name, setName] = useState(a.name), [sure, setSure] = useState(false), [day, setDay] = useState(String(a.avgStartDay ?? ""));
  const cards = accs.filter(x => x.kind === "tarjeta" && !x.debito), save = async (p: Partial<Account>) => { await st.saveAccount({ ...a, ...p }); await reload(); };
  const cm = a.csvMap, colName = (i: number | null | undefined) => (i === null || i === undefined ? "—" : cm?.names[i] || `columna ${i + 1}`);
  return <>
    <div className="lab"><b>Datos</b></div>
    <div style={{ display: "flex", gap: 6 }}><input value={name} onChange={e => setName(e.target.value)} />
      <button className="pri" disabled={!name.trim() || name.trim() === a.name} onClick={() => save({ name: name.trim() })}>Renombrar</button></div>
    <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "center", margin: "8px 0" }}>
      <span className="cap">Moneda {premium ? <CurInput value={a.currency || "EUR"} w={84} onChange={c => { if (isCode(c)) save({ currency: c === "EUR" ? undefined : c }); }} /> : <b>{a.currency || "EUR"} 🔒</b>}</span>
      {a.kind === "cuenta" && <label className="cap" style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" style={{ width: "auto", minHeight: 0 }} checked={a.liquid} onChange={e => save({ liquid: e.target.checked })} />Dinero líquido (cuenta en el capital disponible)</label>}</div>
    <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", margin: "8px 0" }}><label className="cap" style={{ display: "flex", gap: 8, alignItems: "center" }}>Color <input type="color" style={{ width: 52, padding: 4 }} defaultValue={colorDe(a)} key={colorDe(a)} onBlur={e => { const v = e.target.value.toUpperCase(); if (v !== colorDe(a).toUpperCase()) save({ color: v }); }} /></label>
      <span className="cap">{a.color ? <button className="lnk" onClick={() => save({ color: undefined })}>Volver al automático</button> : bancoDe(a.name) ? `Es el de ${bancoDe(a.name)!.nombre}, por el nombre de la cuenta.` : "Si pones el nombre del banco en la cuenta, uso su color."}</span></div>
    {a.kind === "tarjeta" && <><label className="l">Tipo de tarjeta</label><select value={a.debito ? "d" : "c"} onChange={e => save({ debito: e.target.value === "d" || undefined })}><option value="c">Crédito: lo que gastas se paga más tarde</option><option value="d">Débito: sale al momento de la cuenta</option></select>
      {a.debito && <div className="cap">Las compras con débito ya vienen en el extracto de tu cuenta. Si importas también las de la tarjeta, aquí no se suman, para no contarlas dos veces.</div>}</>}
    {a.kind === "tarjeta" && !a.debito && <><label className="l">Cuándo se liquida</label><select value={a.cardCycle ?? "natural"} onChange={e => save({ cardCycle: e.target.value as "natural" | "habil" })}><option value="natural">Mes natural</option><option value="habil">Del penúltimo día hábil al penúltimo día hábil (Santander; sin sábados, domingos ni festivos)</option></select></>}
    {a.kind === "cuenta" && cards.length > 0 && <><label className="l">Tarjeta que se paga desde esta cuenta</label><select value={a.cardId ?? -1} onChange={e => { const v = +e.target.value; save({ cardId: v < 0 ? undefined : v }); }}><option value={-1}>Automática (por el nombre)</option><option value={0}>Ninguna</option>{cards.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></>}
    {a.kind === "cuenta" && <><label className="l">Periodo del saldo medio</label>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>empieza el día <input style={{ width: 70 }} inputMode="numeric" placeholder="1" value={day} onChange={e => setDay(e.target.value.replace(/\D/g, ""))}
        onBlur={() => { const d = parseInt(day, 10), v = d > 1 && d <= 28 ? d : undefined; if (v !== a.avgStartDay) save({ avgStartDay: v }); }} /> de cada mes</div>
      <div className="cap">Vacío o 1 = mes natural. Algunos bancos (Bankinter, por ejemplo) calculan el saldo medio de otro día al mismo día del mes siguiente; pon aquí el día en que empieza su periodo.</div></>}

    <div className="lab" style={{ marginTop: 14 }}><b>Importación</b></div>
    {cm ? <div className="cap">Columnas recordadas: fecha = <b>{colName(cm.map.date)}</b>, importe = <b>{colName(cm.map.amount ?? cm.map.credit)}</b>, texto = <b>{cm.map.concept.map(colName).join(" + ") || "—"}</b>.
      <button className="pri" style={{ marginLeft: 8 }} onClick={() => save({ csvMap: undefined })}>Olvidar</button></div>
      : <div className="cap">Aún no hay columnas recordadas: se elegirán en la primera importación.</div>}

    {a.kind === "cuenta" && <><div className="lab" style={{ marginTop: 14 }}><b>Intereses y bonificaciones</b></div>{premium ? <CuentaEditor a={a} st={st} reload={reload} pagas={pagas} /> : <Tope f="ganar">Apunta los tramos de interés y las bonificaciones de tu banco, y te digo qué saldo mantener para cobrarlas.{(a.tiers?.length || a.bonuses?.length) ? " Lo que ya tenías apuntado sigue guardado." : ""}</Tope>}</>}

    <div style={{ marginTop: 14 }}><button className="pri" style={{ color: "var(--bad)" }} onClick={async () => { if (!sure) return setSure(true); await st.deleteAccount(a.id); await reload(); }}>
      {sure ? `¿Seguro? Se borrarán también sus ${n} movimientos (queda una copia automática). Pulsa otra vez` : "Eliminar cuenta"}</button></div></>;
}

export function Cuentas({ st, accs, txs, cfg, reload, premium = true }: Ctx) {
  const [open, setOpen] = useState(""), [name, setName] = useState(""), [ncur, setNcur] = useState(cfg.baseCurrency || "EUR"); const [kind, setKind] = useState<Account["kind"] | "debito">("cuenta"); const [cyc, setCyc] = useState<"natural" | "habil">("natural");
  const sorted = [...accs].sort((x, y) => x.name.localeCompare(y.name));
  return <><h3 style={{ marginTop: 0 }}>Cuentas</h3>
    <div className="cap" style={{ marginBottom: 10 }}>Toca una cuenta para ver y cambiar todo lo suyo. Las columnas del archivo del banco se eligen al importar.</div>
    {accs.length === 0 && <div className="info">Aún no tienes cuentas. Añade la primera abajo.</div>}
    {sorted.map(a => { const n = txs.filter(t => t.accountId === a.id).length, cu = curOf(a);
      return <Sec key={a.id} id={"a" + a.id} icon={<Distintivo a={a} />} title={a.name} open={open} set={setOpen}
        sub={`${tipoDe(a).texto} · ${cu} · ${n} movimientos${a.kind === "cuenta" && !a.liquid ? " · 🔒 no líquida" : ""}`}><Ficha a={a} accs={accs} n={n} st={st} reload={reload} premium={premium} pagas={cfg.pagas ?? 12} /></Sec>; })}
    {!puedeAnadirCuenta(premium, accs.length) ? <Tope f="cuentas">La versión gratuita incluye {MAX_CUENTAS} cuentas o tarjetas{accs.length > MAX_CUENTAS ? ". Las que ya tenías siguen funcionando igual." : "."}</Tope> : <div className="box"><b>Añadir cuenta</b>
      <input placeholder="Nombre (p. ej. BBVA)" value={name} onChange={e => setName(e.target.value)} />
      <select value={kind} onChange={e => setKind(e.target.value as typeof kind)}><option value="cuenta">Cuenta</option><option value="debito">Tarjeta de débito</option><option value="tarjeta">Tarjeta de crédito</option><option value="inversion" disabled={!premium}>Inversión{premium ? "" : " 🔒 Premium"}</option></select>
      {kind === "tarjeta" && <select value={cyc} onChange={e => setCyc(e.target.value as "natural" | "habil")}><option value="natural">Se liquida por mes natural</option><option value="habil">Del penúltimo día hábil al penúltimo día hábil (Santander)</option></select>}
      <div className="cap">Moneda de la cuenta: {premium ? <CurInput value={ncur} onChange={setNcur} /> : <b>{ncur}</b>}</div>
      <button className="pri red" disabled={!name.trim() || !isCode(ncur)} onClick={async () => { await st.saveAccount({ name: name.trim(), kind: kind === "debito" ? "tarjeta" : kind, ...(kind === "debito" ? { debito: true } : {}), liquid: kind === "cuenta", ...(ncur !== "EUR" ? { currency: ncur } : {}), ...(kind === "tarjeta" ? { cardCycle: cyc } : {}) }); setName(""); await reload(); }}>Añadir cuenta</button></div>}</>;
}
