// Inversión → Metas (cuánto ahorrar para llegar a un objetivo) y Reparto (a qué destino va cada euro).
import { useMemo, useState } from "react";
import type { Account, Settings, Valuation } from "./store";
import { balanceIn, curOf, eur, monthSummary, toView } from "./model";
import { kindsOf } from "./cats";
import { holidaySet } from "./finance";
import { cuotaMensual, insignia, mesesHasta, mesesParaLlegar, racha, repartir, valorFuturo, capitalFuturo, type Destino, type Meta } from "./goals";
import { ImporteEditable } from "./ImporteEditable";
import { importe, sueldoSegunNominas } from "./numeros";
import { num, today, type Ctx } from "./ui";

const mesAno = (hoy: string, n: number) => { const d = new Date(hoy + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + n); return d.toLocaleDateString("es-ES", { month: "long", year: "numeric", timeZone: "UTC" }); };
const plazo = (n: number) => (n === Infinity ? "nunca a este ritmo" : n === 0 ? "ya" : n < 24 ? `${n} meses` : `${(n / 12).toFixed(1).replace(".", ",")} años`);

/** Ahorro de cada mes con datos (ingresos − gasto, igual que en Resumen), en la moneda base. */
function useAhorros({ accs, txs, cfg, fx }: Ctx, base: string) {
  return useMemo(() => {
    const hoy = today(), y0 = Math.min(+hoy.slice(0, 4), ...txs.map(t => +t.date.slice(0, 4)));
    const hol = holidaySet(Array.from({ length: +hoy.slice(0, 4) - y0 + 2 }, (_, i) => y0 + i), cfg.festivos, cfg.festivosNac !== false);
    const vt = toView(txs, accs, base, fx), meses = [...new Set(txs.map(t => t.date.slice(0, 7)))].sort(), ahora = hoy.slice(0, 7);
    const ah = (ym: string) => monthSummary(vt, accs, ym, kindsOf(cfg), !!cfg.gastoBruto, { hol }).ahorro;
    const hist = meses.filter(m => m < ahora).map(ah), ult = hist.slice(-3);
    return { hist, media: ult.length ? ult.reduce((a, b) => a + b, 0) / ult.length : 0, esteMes: meses.includes(ahora) ? ah(ahora) : 0 };
  }, [accs, txs, cfg, fx, base]);
}

function MetaForm({ ini, accs, base, onSave, onCancel }: { ini: Meta; accs: Account[]; base: string; onSave: (m: Meta) => void; onCancel: () => void }) {
  const [f, setF] = useState({ name: ini.name, target: ini.target ? String(ini.target) : "", date: ini.date, saved: String(ini.saved || ""), acc: ini.accountId ?? -1, rate: ini.rate ? String(ini.rate) : "" });
  const ok = f.name.trim() && importe(f.target) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(f.date);
  return <div className="box">
    <label className="l">¿Qué quieres conseguir?</label><input placeholder="p. ej. Entrada del piso, viaje, fondo de emergencia" value={f.name} onChange={e => setF({ ...f, name: e.target.value })} />
    <div className="grid g2" style={{ margin: 0, gap: 8 }}>
      <div><label className="l">Cuánto ({base})</label><input inputMode="decimal" value={f.target} onChange={e => setF({ ...f, target: e.target.value })} /></div>
      <div><label className="l">Para cuándo</label><input type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></div></div>
    <label className="l">Lo que ya tienes para esto</label>
    <select value={f.acc} onChange={e => setF({ ...f, acc: +e.target.value })}><option value={-1}>Lo escribo yo</option>{accs.filter(a => a.kind !== "tarjeta").map(a => <option key={a.id} value={a.id}>Todo el saldo de «{a.name}»</option>)}</select>
    {f.acc < 0 && <input inputMode="decimal" placeholder={`Importe en ${base} (0 si empiezas de cero)`} value={f.saved} onChange={e => setF({ ...f, saved: e.target.value })} />}
    <label className="l">Rentabilidad anual esperada, % (opcional; 0 si lo guardas en una cuenta)</label><input inputMode="decimal" style={{ width: 120 }} value={f.rate} onChange={e => setF({ ...f, rate: e.target.value })} />
    <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
      <button className="pri red" disabled={!ok} onClick={() => onSave({ id: ini.id, name: f.name.trim(), target: importe(f.target), date: f.date, saved: f.acc < 0 ? importe(f.saved) : 0, ...(f.acc >= 0 ? { accountId: f.acc } : {}), ...(num(f.rate) ? { rate: num(f.rate) } : {}) })}>Guardar meta</button>
      <button className="pri" onClick={onCancel}>Cancelar</button></div></div>;
}

export function Metas(ctx: Ctx & { vals: Record<number, Valuation[]> }) {
  const { st, accs, txs, cfg, fx, reload, vals } = ctx, base = cfg.baseCurrency || "EUR", hoy = today(), E = (n: number) => eur(n, base);
  const A = useAhorros(ctx, base), metas = cfg.metas ?? [];
  const [edit, setEdit] = useState<string | null>(null), [sure, setSure] = useState("");
  const save = async (m: Meta[]) => { await st.saveSettings({ ...cfg, metas: m }); await reload(); setEdit(null); };
  const actual = (m: Meta) => {
    const a = accs.find(x => x.id === m.accountId); if (!a) return m.saved;
    if (a.kind === "inversion") { const v = vals[a.id] ?? [], last = v.length ? [...v].sort((x, y) => x.date.localeCompare(y.date))[v.length - 1].value : 0; return fx.conv(last, curOf(a), base, hoy) ?? last; }
    return balanceIn(a, txs, base, fx) ?? 0;
  };
  const filas = metas.map(m => { const cur = actual(m), n = mesesHasta(m.date, hoy), p = Math.min(100, Math.max(0, cur / m.target * 100)), hecha = cur >= m.target;
    return { m, cur, n, p, hecha, cuota: cuotaMensual(m.target, cur, n, m.rate) }; });
  const necesario = filas.reduce((s, f) => s + f.cuota, 0), rac = racha(A.hist, necesario), simula = cfg.ahorroMes ?? Math.max(0, Math.round(A.media));
  const pctMes = necesario ? Math.min(100, Math.max(0, A.esteMes / necesario * 100)) : 0, cubre = necesario ? A.media / necesario * 100 : 0;
  return <>
    {!metas.length && edit === null && <div className="info">Pon una meta (una entrada, un viaje, un colchón…) y te diré <b>cuánto tienes que ahorrar al mes</b> para llegar a tiempo y cómo vas.</div>}
    {metas.length > 0 && <div className="box"><b>Tu reto de este mes</b>
      <div className="cap">Para llegar a todas tus metas a tiempo necesitas ahorrar <b>{E(necesario)}</b> al mes. Ahorro = ingresos − gasto del mes, como en Resumen.</div>
      <div className="prog"><i style={{ width: pctMes + "%" }} /></div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}><span>Este mes llevas <b>{E(A.esteMes)}</b> {necesario > 0 && <>({pctMes.toFixed(0)} %)</>}</span>
        <span>{rac > 0 ? `Racha: ${rac} ${rac === 1 ? "mes" : "meses"} cumpliendo` : necesario > 0 ? "Racha: 0 meses (empieza este)" : ""}</span></div>
      {A.hist.length > 0 && necesario > 0 && <div className="cap" style={{ marginTop: 6 }}>Tu ahorro medio de los últimos {Math.min(3, A.hist.length)} meses es {E(A.media)}: {cubre >= 100 ? "🟢 cubres todas tus metas." : `🟠 cubres el ${Math.max(0, cubre).toFixed(0)} % de lo necesario.`}</div>}</div>}
    {filas.map(({ m, cur, n, p, hecha, cuota }) => edit === m.id ? <MetaForm key={m.id} ini={m} accs={accs} base={base} onCancel={() => setEdit(null)} onSave={x => save(metas.map(y => (y.id === m.id ? x : y)))} /> : <div className="box" key={m.id}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><b>{insignia(p)} {m.name}</b><b className="amt">{E(m.target)}</b></div>
      <div className="prog"><i style={{ width: p + "%" }} /></div>
      <div className="cap">{E(cur)} de {E(m.target)} ({p.toFixed(0)} %) · para el {m.date.split("-").reverse().join("/")}{m.rate ? ` · rentabilidad ${m.rate} %` : ""}{m.accountId !== undefined ? ` · saldo de «${accs.find(a => a.id === m.accountId)?.name ?? "cuenta borrada"}»` : ""}</div>
      {hecha ? <div style={{ marginTop: 6 }}><b>¡Meta conseguida!</b></div> : n === 0 ? <div className="warn" style={{ marginTop: 6 }}>El plazo ya ha pasado y faltan {E(m.target - cur)}. Cambia la fecha para recalcular.</div>
        : <div style={{ marginTop: 6 }}>Ahorra <b>{E(cuota)}</b> al mes durante {n} {n === 1 ? "mes" : "meses"}{cuota === 0 ? " (la rentabilidad ya te lleva sola)" : ""}.</div>}
      {!hecha && simula > 0 && (() => { const k = mesesParaLlegar(m.target, cur, simula, m.rate); return <div className="cap" style={{ marginTop: 4 }}>Apartando {E(simula)} al mes llegarías en {plazo(k)}{k !== Infinity ? ` (${mesAno(hoy, k)})` : ""}{k !== Infinity && n > 0 ? (k <= n ? " ✅ a tiempo" : " ⚠️ tarde") : ""}.</div>; })()}
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}><button className="pri" onClick={() => setEdit(m.id)}>Editar</button>
        <button className="pri" style={{ color: "var(--bad)" }} onClick={() => { if (sure !== m.id) return setSure(m.id); setSure(""); save(metas.filter(y => y.id !== m.id)); }}>{sure === m.id ? "¿Seguro? Pulsa otra vez" : "Borrar"}</button></div></div>)}
    {edit === "nueva" ? <MetaForm ini={{ id: Date.now().toString(36), name: "", target: 0, date: "", saved: 0 }} accs={accs} base={base} onCancel={() => setEdit(null)} onSave={x => save([...metas, x])} />
      : <button className="pri red" onClick={() => setEdit("nueva")}>Nueva meta</button>}
    <div className="cap" style={{ marginTop: 10 }}>Es un cálculo orientativo: supone una aportación fija a final de cada mes y una rentabilidad constante, que en la realidad no está garantizada.</div></>;
}

const DEFAULTS: Destino[] = [{ name: "Fondo indexado", pct: 60, rate: 7 }, { name: "Cuenta remunerada", pct: 30, rate: 2.5 }, { name: "Colchón de emergencia", pct: 10, rate: 0 }];

/** Los tres importes de los que sale todo lo de Ahorro. Plegado enseña el resumen; al tocarlo se cambian. */
export function TusNumeros(ctx: Ctx) {
  const { st, txs, cfg, reload } = ctx, base = cfg.baseCurrency || "EUR", E = (n: number) => eur(n, base), pagas = cfg.pagas ?? 12, autoG = sueldoSegunNominas(txs, pagas), autoM = Math.max(0, Math.round(useAhorros(ctx, base).media));
  const gano = cfg.sueldoAnual ?? autoG, mes = cfg.ahorroMes ?? autoM, tengo = cfg.paraInvertir ?? 0;
  const guardar = async (p: Partial<Settings>) => { await st.saveSettings({ ...(await st.settings()), ...p }); await reload(); };
  return <details className="box numeros"><summary><span><b>Tus números</b><span className="cap" style={{ display: "block" }}>Ganas {E(gano)} al año en {pagas} pagas · apartas {E(mes)} al mes · {tengo ? `${E(tengo)} para invertir` : "sin dinero para invertir apuntado"}</span></span><span className="lnk">Cambiar</span></summary>
    <div className="grid g2" style={{ margin: 0, gap: 8 }}>
      <div><label className="l" htmlFor="pagas">En cuántas pagas cobras</label>
        <select id="pagas" value={pagas} onChange={e => guardar({ pagas: +e.target.value })}><option value={12}>12 pagas (extras prorrateadas)</option><option value={13}>13 pagas</option><option value={14}>14 pagas (dos extras)</option><option value={15}>15 pagas</option><option value={16}>16 pagas</option></select>
        <div className="cap">Sirve para calcular lo que ganas al año y si llegas al sueldo que pide cada banco.</div></div>
      <ImporteEditable label="Lo que ganas al año" moneda={base} valor={cfg.sueldoAnual} auto={autoG} origen={`Calculado con tu nómina normal × ${pagas} pagas.`} onSave={n => guardar({ sueldoAnual: n })} />
      <ImporteEditable label="Cuánto apartas al mes" moneda={base} valor={cfg.ahorroMes} auto={autoM} origen="Tu ahorro medio reciente." onSave={n => guardar({ ahorroMes: n })} />
      <ImporteEditable label="Dinero que tienes para invertir" moneda={base} valor={cfg.paraInvertir} auto={0} origen="" onSave={n => guardar({ paraInvertir: n })} /></div></details>;
}

export function Reparto(ctx: Ctx) {
  const { st, cfg, reload } = ctx, base = cfg.baseCurrency || "EUR", E = (n: number) => eur(n, base), A = useAhorros(ctx, base);
  const ds = cfg.reparto ?? DEFAULTS, [anos, setAnos] = useState("10");
  const auto = Math.max(0, Math.round(A.media)), mes = cfg.ahorroMes ?? auto, tengo = cfg.paraInvertir ?? 0, ya = repartir(tengo, ds), suma = ds.reduce((s, d) => s + d.pct, 0), eurs = repartir(mes, ds), n = Math.max(1, Math.round(num(anos) * 12));
  const save = async (x: Destino[]) => { await st.saveSettings({ ...cfg, reparto: x }); await reload(); };
  const set = (i: number, p: Partial<Destino>) => save(ds.map((d, j) => (j === i ? { ...d, ...p } : d)));
  const fut = ds.map((d, i) => valorFuturo(eurs[i], n, d.rate ?? 0) + capitalFuturo(ya[i], n, d.rate ?? 0)), totFut = fut.reduce((a, b) => a + b, 0), aport = tengo + mes * n;
  return <>
    <div className="box"><b>¿A qué sitio va cada euro?</b>
      <div className="cap">Reparto lo que tienes para invertir{tengo ? ` (${E(tengo)})` : ""} y lo que apartas cada mes ({E(mes)}) según los porcentajes, y te digo cuánto tendrías a la larga.</div></div>
    <div className="box">
      {ds.map((d, i) => <div key={i + d.name} style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
        <div style={{ display: "flex", gap: 6 }}><input defaultValue={d.name} onBlur={e => set(i, { name: e.target.value.trim() || d.name })} />
          <button className="ib" style={{ width: 34, height: 34 }} title="Quitar" onClick={() => save(ds.filter((_, j) => j !== i))}>✕</button></div>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 4 }}>
          <span className="cap"><input inputMode="decimal" style={{ width: 70 }} defaultValue={String(d.pct).replace(".", ",")} key={d.pct} onBlur={e => set(i, { pct: Math.max(0, num(e.target.value)) })} /> %</span>
          <span className="cap">rentab. <input inputMode="decimal" style={{ width: 70 }} defaultValue={String(d.rate ?? 0).replace(".", ",")} onBlur={e => set(i, { rate: num(e.target.value) })} /> % anual</span>
          <b className="amt" style={{ marginLeft: "auto", textAlign: "right" }}>{tengo > 0 && <>{E(ya[i])} ahora<br /></>}{E(eurs[i])} / mes</b></div></div>)}
      <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}><button className="pri" onClick={() => save([...ds, { name: "Nuevo destino", pct: Math.max(0, 100 - suma), rate: 0 }])}>＋ Añadir destino</button>
        {Math.abs(suma - 100) > 0.005 && suma > 0 && <button className="pri" onClick={() => save(ds.map(d => ({ ...d, pct: Math.round(d.pct / suma * 10000) / 100 })))}>Ajustar a 100 %</button>}</div>
      {Math.abs(suma - 100) > 0.005 && <div className="warn" style={{ marginTop: 8 }}>{suma < 100 ? `Te queda por repartir un ${(100 - suma).toFixed(1).replace(".", ",")} %` : `Te pasas un ${(suma - 100).toFixed(1).replace(".", ",")} %`}: ahora mismo reparto proporcionalmente.</div>}</div>
    <div className="box"><b>Dentro de <input inputMode="numeric" style={{ width: 60, display: "inline-block" }} value={anos} onChange={e => setAnos(e.target.value.replace(/\D/g, ""))} /> años</b>
      <div className="grid g3" style={{ margin: "10px 0 0" }}>
        <div><div className="lab">Habrás aportado</div><div className="val s">{E(aport)}</div></div>
        <div><div className="lab">Tendrías (estimado)</div><div className="val s">{E(totFut)}</div></div>
        <div><div className="lab">De rentabilidad</div><div className="val s">{E(totFut - aport)}</div></div></div>
      {ds.map((d, i) => <div className="row" key={i}><span>{d.name}</span><span className="amt">{E(fut[i])}</span></div>)}
      <div className="cap" style={{ marginTop: 6 }}>Estimación con {tengo > 0 ? "lo que tienes para invertir puesto hoy, " : ""}aportación fija a final de cada mes y rentabilidad constante; no es una promesa de resultados.</div></div></>;
}
