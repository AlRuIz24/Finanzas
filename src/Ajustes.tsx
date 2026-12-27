// Pantalla de Ajustes y sus secciones.
import { escribirImporte, importe } from "./numeros";
import { useEffect, useMemo, useState } from "react";
import { KEEP_BACKUPS, type BackupInfo, type Store, type Tx, type Settings } from "./store";
import { eur } from "./model";
import { Fx, isCode } from "./fx";
import { allCategories, recategorize, cleanKw } from "./cats";
import { SIN_CAT } from "./text";
import { syncNow, exportEncrypted, importEncrypted, restoreReplace, restoreReplaceFrom, restoreReplacePush, pushLocal } from "./sync";
import { getPrefs, setPrefs } from "./autosync";
import { GOOGLE_CLIENT_ID } from "./config";
import { hashPin } from "./crypto";
import { marcarCopia } from "./recordatorios";
import { esNativo, guardarNativo } from "./nativo";
import { PAQUETES } from "./paquetes";
import { estadoAlmacen, protegerAlmacen, mb, type EstadoAlmacen } from "./almacen";
import { driveProvider, googleToken } from "./drive";
import { today, ago, num, CurInput, Sec, PIN_KEY, getPin, type Ctx } from "./ui";

export async function saveFile(name: string, text: string) {
  if (esNativo()) { await guardarNativo(name, text); return; }
  const file = new File([text], name, { type: "application/json" });
  try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: name }); return; } } catch (e) { if ((e as Error).name === "AbortError") return; }
  const u = URL.createObjectURL(file), el = document.createElement("a"); el.href = u; el.download = name; el.click(); setTimeout(() => URL.revokeObjectURL(u), 2000);
}

/** Cambios a mano (mandan sobre los automáticos del BCE): unidades de la moneda por 1 EUR. */
function FxSettings({ st, cfg, fx, reload }: { st: Store; cfg: Settings; fx: Fx; reload: () => Promise<void> }) {
  const [c, setC] = useState(""), [v, setV] = useState(""), man = Object.entries(cfg.fx ?? {});
  const save = async (m: Record<string, number>) => { await st.saveSettings({ ...cfg, fx: Object.keys(m).length ? m : undefined }); await reload(); };
  return <>
    <div className="cap">Se bajan solos del Banco Central Europeo, día a día, y se usa el de la fecha de cada movimiento. Si una moneda no está ahí o quieres fijar un cambio, ponlo a mano: vale para todas las fechas.</div>
    {man.map(([k, x]) => <div className="row" key={k}><span>1 EUR = {x} {k}</span><button className="ib" style={{ width: 30, height: 30 }} onClick={() => { const m = { ...(cfg.fx ?? {}) }; delete m[k]; save(m); }}>✕</button></div>)}
    <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>1 EUR = <input style={{ width: 90 }} inputMode="decimal" placeholder="0,86" value={v} onChange={e => setV(e.target.value)} /> <CurInput value={c} onChange={setC} w={84} />
      <button className="pri" disabled={!isCode(c) || c === "EUR" || !(num(v) > 0)} onClick={async () => { await save({ ...(cfg.fx ?? {}), [c]: num(v) }); setC(""); setV(""); }}>Fijar</button></div>
    <div className="cap">{["GBP", "USD", "CHF"].filter(k => fx.has(k) && !(cfg.fx ?? {})[k]).length ? "Cambios automáticos disponibles: " + ["GBP", "USD", "CHF"].filter(k => fx.has(k)).join(", ") + "…" : "Aún no hay cambios automáticos guardados (hace falta conexión una vez)."}</div></>;
}

/** Copias que la app hace sola en este dispositivo antes de borrar cosas, reemplazar todo o sincronizar (las últimas 8). */
function BackupList({ st, reload }: { st: Store; reload: () => Promise<void> }) {
  const [list, setList] = useState<BackupInfo[] | null>(null), [msg, setMsg] = useState("");
  const load = () => st.backups().then(setList);
  useEffect(() => { load(); }, []);
  const when = (t: number) => new Date(t).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return <>
    <div className="cap">La app guarda sola una copia en este dispositivo antes de eliminar una cuenta o varios movimientos, antes de «reemplazar todo» y una vez al día al sincronizar. Se conservan las últimas {KEEP_BACKUPS}. Si borras algo sin querer, restaura la copia de justo antes.</div>
    {list === null ? <div className="cap">Cargando…</div> : list.length === 0 ? <div className="cap">Todavía no hay copias automáticas.</div> : list.map(b => <div className="row" key={b.at} style={{ flexDirection: "column", gap: 2 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}><span><b>{when(b.at)}</b> · {b.reason}<span className="cap" style={{ display: "block" }}>{b.accounts} cuentas · {b.txs} movimientos</span></span>
        <button className="pri" onClick={async () => { if (!window.confirm(`Se reemplazará TODO lo de este dispositivo por la copia del ${when(b.at)}. Antes se guardará otra copia de lo actual. ¿Continuar?`)) return; try { await st.restoreBackup(b.at); await reload(); await load(); setMsg("Restaurada. Si usas Google Drive, se subirá en unos segundos."); } catch (e) { setMsg("⚠️ " + (e as Error).message); } }}>Restaurar</button></div></div>)}
    {msg && <p>{msg}</p>}</>;
}

/** Festivos para los ciclos de tarjeta «penúltimo día hábil»: los nacionales de España + los tuyos (autonómicos o locales). Se guardan al momento. */
function Festivos({ st, cfg, reload }: { st: Store; cfg: Settings; reload: () => Promise<void> }) {
  const [d, setD] = useState(""), extra = [...(cfg.festivos ?? [])].sort(), save = async (p: Partial<Settings>) => { await st.saveSettings({ ...cfg, ...p }); await reload(); };
  return <><label className="l">Festivos para las tarjetas (penúltimo día hábil)</label>
    <label className="cap" style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" style={{ width: "auto", minHeight: 0 }} checked={cfg.festivosNac !== false} onChange={e => save({ festivosNac: e.target.checked })} />Contar los festivos nacionales de España (1 ene, 6 ene, Viernes Santo, 1 may, 15 ago, 12 oct, 1 nov, 6 dic, 8 dic, 25 dic)</label>
    {extra.map(x => <div className="row" key={x}><span>{x}</span><button className="ib" style={{ width: 30, height: 30 }} title="Quitar" onClick={() => save({ festivos: extra.filter(y => y !== x) })}>✕</button></div>)}
    <div style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="date" style={{ flex: 1 }} value={d} onChange={e => setD(e.target.value)} />
      <button className="pri" disabled={!d || extra.includes(d)} onClick={async () => { await save({ festivos: [...extra, d] }); setD(""); }}>Añadir festivo</button></div>
    <div className="cap">Añade aquí los de tu comunidad o ciudad (p. ej. el Jueves Santo o el día de tu patrón) si tu banco los cuenta como no hábiles.</div></>;
}

/** Categorías y reglas propias. Tus reglas mandan sobre las de la app. */
function CatSettings({ st, cfg, txs, reload }: { st: Store; cfg: Settings; txs: Tx[]; reload: () => Promise<void> }) {
  const [nc, setNc] = useState(""), [nk, setNk] = useState<"gasto" | "ingreso" | "excluida">("gasto"), [kw, setKw] = useState(""), [kc, setKc] = useState(""), [todos, setTodos] = useState(false), [msg, setMsg] = useState("");
  const cats = allCategories(cfg), mine = cfg.cats ?? [], rules = cfg.rules ?? [], cat = kc || cats[0]?.[0] || SIN_CAT;
  const save = async (p: Partial<Settings>) => { await st.saveSettings({ ...cfg, ...p }); await reload(); };
  const cambios = useMemo(() => recategorize(txs, cfg, cfg.owners, todos), [txs, cfg, todos]);
  const KIND = { gasto: "gasto", ingreso: "ingreso", excluida: "no cuenta (traspasos, inversión…)" };
  const paises = cfg.paises ?? [];
  return <>
    <div className="lab"><b>Comercios por país</b></div>
    <div className="cap">La app reconoce de serie los comercios, transportes y suministros de España. Activa otro país para que también reconozca los suyos. Luego podrás aplicarlo a lo ya importado que esté «Sin categoría» (más abajo).</div>
    <div className="row"><span>🇪🇸 España</span><span className="cap">siempre activo</span></div>
    {PAQUETES.map(p => <label className="row" key={p.id}><span>{p.bandera} {p.nombre}</span><input type="checkbox" style={{ width: "auto", minHeight: 0 }} checked={paises.includes(p.id)} onChange={e => save({ paises: e.target.checked ? [...paises, p.id] : paises.filter(x => x !== p.id) })} /></label>)}
    <div className="cap">Próximamente: resto de Europa (Francia, Alemania, Portugal, Italia…).</div>

    <div className="lab" style={{ marginTop: 16 }}><b>Tus reglas</b></div>
    <div className="cap">Si el concepto de un movimiento contiene la palabra, va a esa categoría. Se ignoran mayúsculas y tildes. Tus reglas tienen prioridad sobre las de la app; si varias coinciden, gana la primera de la lista.</div>
    {rules.map((r, i) => <div className="row" key={i}><span>«{r.keyword}» → <b>{r.category}</b></span><button className="ib" style={{ width: 30, height: 30 }} title="Quitar" onClick={() => save({ rules: rules.filter((_, j) => j !== i) })}>✕</button></div>)}
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
      <input style={{ flex: "1 1 130px" }} placeholder="Palabra (p. ej. gimnasio)" value={kw} onChange={e => setKw(e.target.value)} />
      <select style={{ flex: "1 1 150px" }} value={cat} onChange={e => setKc(e.target.value)}>{cats.map(([c]) => <option key={c}>{c}</option>)}</select>
      <button className="pri" disabled={!cleanKw(kw)} onClick={async () => { await save({ rules: [...rules.filter(r => cleanKw(r.keyword) !== cleanKw(kw)), { keyword: kw.trim(), category: cat }] }); setKw(""); }}>Añadir</button></div>

    <div className="lab" style={{ marginTop: 16 }}><b>Tus categorías</b></div>
    <div className="cap">Además de las de la app ({allCategories({}).length}). «Gasto» e «ingreso» cuentan en el resumen; «no cuenta» sirve para cosas como traspasos o aportaciones.</div>
    {mine.map(([n, k], i) => <div className="row" key={n}><span>{n} <span className="cap">({KIND[k]})</span></span><button className="ib" style={{ width: 30, height: 30 }} title="Quitar" onClick={() => save({ cats: mine.filter((_, j) => j !== i) })}>✕</button></div>)}
    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
      <input style={{ flex: "1 1 130px" }} placeholder="Nombre (p. ej. Mascotas)" value={nc} onChange={e => setNc(e.target.value)} />
      <select style={{ flex: "1 1 120px" }} value={nk} onChange={e => setNk(e.target.value as typeof nk)}><option value="gasto">Gasto</option><option value="ingreso">Ingreso</option><option value="excluida">No cuenta</option></select>
      <button className="pri" disabled={!nc.trim() || cats.some(([c]) => c.toLowerCase() === nc.trim().toLowerCase())} onClick={async () => { await save({ cats: [...mine, [nc.trim(), nk]] }); setNc(""); }}>Añadir</button></div>

    <div className="lab" style={{ marginTop: 16 }}><b>Aplicar a lo ya importado</b></div>
    <label className="cap" style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" style={{ width: "auto", minHeight: 0 }} checked={todos} onChange={e => setTodos(e.target.checked)} />También cambiar movimientos que ya tienen categoría si coincide una regla tuya (pisa lo que hubieras puesto a mano)</label>
    <div className="cap">{cambios.length ? `${cambios.length} movimientos cambiarían de categoría.` : "Ningún movimiento cambiaría."}</div>
    {cambios.length > 0 && <details><summary>Ver los cambios</summary>{cambios.slice(0, 40).map(c => <div className="row" key={c.key} style={{ flexDirection: "column", gap: 0 }}><span>{c.concept || "—"}</span><span className="cap">{c.from} → <b>{c.to}</b></span></div>)}{cambios.length > 40 && <div className="cap">…y {cambios.length - 40} más.</div>}</details>}
    <button className="pri red" disabled={!cambios.length} onClick={async () => { for (const c of cambios) await st.updateTx(c.key, { category: c.to }); await reload(); setMsg(`${cambios.length} movimientos recategorizados.`); }}>Aplicar a {cambios.length} movimientos</button>
    {msg && <p>{msg}</p>}</>;
}

export function Ajustes({ st, cfg, fx, txs, reload, sync, auto }: Ctx) {
  const [open, setOpen] = useState(""), [alm, setAlm] = useState<EstadoAlmacen>({ protegido: null });
  useEffect(() => { estadoAlmacen().then(setAlm); }, []);
  const [b, setB] = useState(cfg.budget ? escribirImporte(cfg.budget) : ""), [bc, setBc] = useState(cfg.baseCurrency || "EUR"), [gb, setGb] = useState(!!cfg.gastoBruto); const [o, setO] = useState(cfg.owners.join(", "));
  const prefs0 = getPrefs(); const [pass, setPass] = useState(prefs0.pass), [autoOn, setAutoOn] = useState(prefs0.auto); const [cid0, setCid] = useState(cfg.driveClientId ?? ""); const cid = cid0.trim() || GOOGLE_CLIENT_ID; const [msg, setMsg] = useState(""), [msgG, setMsgG] = useState(""), [msgS, setMsgS] = useState(""); const [pin, setPin] = useState("");
  const run = async (f: () => Promise<string>) => { setMsg("Un momento…"); try { setMsg(await f()); } catch (e) { setMsg("⚠️ " + (e as Error).message); } };
  const needPass = () => { if (pass.length < 8) throw new Error("La contraseña de cifrado debe tener al menos 8 caracteres."); };
  const base = cfg.baseCurrency || "EUR", nFx = Object.keys(cfg.fx ?? {}).length, drive = cfg.mode === "drive" && !esNativo();
  return <><h3 style={{ marginTop: 0 }}>Ajustes</h3>
    <div className="cap" style={{ marginBottom: 10 }}>Toca una sección para abrirla. Las cuentas (nombre, moneda, tarjetas, bonificaciones) están en Cuentas.</div>

    <Sec id="general" icon="ajustes" title="General" sub={`Moneda base ${base} · ${cfg.budget ? `límite de gasto ${eur(cfg.budget, base)}` : "sin límite de gasto"} · gasto ${cfg.gastoBruto ? "bruto" : "neto"}`} open={open} set={setOpen}>
      <label className="l">Moneda base</label><CurInput value={bc} onChange={setBc} />
      <div className="cap">Es la moneda en la que se ve el resumen por defecto y en la que escribes el límite de gasto.</div>
      <label className="l">Límite de gasto mensual ({bc || "EUR"})</label><input inputMode="decimal" placeholder="Sin límite" value={b} onChange={e => setB(e.target.value)} />
      <label className="l">Tu nombre en las transferencias (separa varios con coma)</label><input value={o} onChange={e => setO(e.target.value)} />
      <div className="cap">Sirve para reconocer los Bizum y transferencias entre tú y tú.</div>
      <Festivos st={st} cfg={cfg} reload={reload} />
      <label className="l">Cómo contar el gasto</label>
      <select value={gb ? "bruto" : "neto"} onChange={e => setGb(e.target.value === "bruto")}><option value="neto">Neto: resta devoluciones y Bizums que te devuelven</option><option value="bruto">Bruto: solo lo que pagas, sin restar nada</option></select>
      <div className="cap">Ejemplo: pagas una cena de 80 € y tres amigos te hacen Bizum de 20 € cada uno. Neto: gastaste 20 €. Bruto: gastaste 80 €.</div>
      <button className="pri red" onClick={async () => { await st.saveSettings({ ...cfg, gastoBruto: gb, ...(isCode(bc) ? { baseCurrency: bc, viewCurrency: cfg.viewCurrency && cfg.baseCurrency === cfg.viewCurrency ? bc : cfg.viewCurrency } : {}), budget: b.trim() ? importe(b) || cfg.budget : 0, owners: o.split(",").map(x => x.trim()).filter(Boolean) }); await reload(); setMsgG("Guardado ✔"); }}>Guardar</button>
      {msgG && <span style={{ marginLeft: 10 }}>{msgG}</span>}</Sec>

    <Sec id="pest" icon="pestanas" title="Pestañas" sub={cfg.avanzado === undefined ? "Automático" : cfg.avanzado ? "Todas visibles" : "Solo lo básico"} open={open} set={setOpen}>
      <div className="cap">Para que la app sea más sencilla, Ahorro (metas, bonificaciones e inversiones) y Casa (gastos compartidos y préstamos) se muestran cuando las necesitas. Elige qué prefieres:</div>
      <select value={cfg.avanzado === undefined ? "auto" : cfg.avanzado ? "si" : "no"} onChange={async e => { const v = e.target.value; await st.saveSettings({ ...cfg, avanzado: v === "auto" ? undefined : v === "si" }); await reload(); }}>
        <option value="auto">Automático (aparecen cuando las usas)</option><option value="si">Mostrar siempre todas las pestañas</option><option value="no">Mostrar solo lo básico</option></select></Sec>

    <Sec id="cats" icon="etiqueta" title="Categorías y reglas" sub={`${(cfg.rules ?? []).length} reglas · ${(cfg.cats ?? []).length} categorías propias`} open={open} set={setOpen}>
      <CatSettings st={st} cfg={cfg} txs={txs} reload={reload} /></Sec>

    <Sec id="cambio" icon="moneda" title="Tipos de cambio" sub={nFx ? `${nFx} fijado${nFx > 1 ? "s" : ""} a mano · el resto, automáticos` : "Automáticos (Banco Central Europeo)"} open={open} set={setOpen}>
      <FxSettings st={st} cfg={cfg} fx={fx} reload={reload} /></Sec>

    <Sec id="copia" icon="nube" title="Copia de seguridad y sincronización" sub={drive ? "Sincronizado con Google Drive" : "Solo en este dispositivo"} open={open} set={setOpen}>
      <div className={alm.protegido || esNativo() ? "info" : "warn"} style={{ marginBottom: 12 }}>{esNativo() ? <><b>Datos en la propia app:</b> se guardan en el almacenamiento privado de esta app, no en el navegador. Se pierden si desinstalas la app o borras sus datos: guarda copias cifradas de vez en cuando.</> : alm.protegido === null ? "Tus datos están guardados en este dispositivo, dentro del almacenamiento del navegador." : alm.protegido
        ? <>🔒 <b>Almacenamiento protegido:</b> el navegador no borrará tus datos por su cuenta si se queda sin espacio. Solo se perderían si borras los datos del sitio o desinstalas la app.</>
        : <>⚠️ <b>Almacenamiento sin proteger:</b> tus datos están en este dispositivo, pero el navegador podría borrarlos si se queda sin espacio. Haz copias de seguridad{" "}<button className="pri" onClick={async () => { await protegerAlmacen(); setAlm(await estadoAlmacen()); }}>Pedir protección</button></>}
        {alm.usado !== undefined && <div className="cap">Ocupan {mb(alm.usado)}.</div>}</div>
      <div className="lab"><b>1 · Contraseña de cifrado</b></div>
      <div className="cap">Cifra tus copias. La necesitas en cada dispositivo; si la olvidas, nadie puede recuperar la copia. No se guarda: escríbela aquí cada vez que vayas a copiar, sincronizar o restaurar.</div>
      <input type="password" autoComplete="new-password" value={pass} onChange={e => { setPass(e.target.value); if (autoOn && e.target.value.length >= 8) setPrefs({ auto: true, pass: e.target.value }); }} />

      <div className="lab" style={{ marginTop: 16 }}><b>2 · Dónde se guardan tus datos</b></div>
      <select value={cfg.mode} onChange={async e => { await st.saveSettings({ ...cfg, mode: e.target.value as Settings["mode"] }); await reload(); }}>
        <option value="local">Solo en este dispositivo</option>{!esNativo() && <option value="drive">Sincronizar con Google Drive</option>}</select>
      {!drive && <div className="warn" style={{ marginTop: 8 }}>Si pierdes el dispositivo o desinstalas la app, perderás tus datos. Haz copias en archivo (punto 3){esNativo() ? "." : " o activa Google Drive."}</div>}
      {drive && <>
        {GOOGLE_CLIENT_ID ? <div className="info" style={{ marginTop: 8 }}>Esta app ya trae el acceso a Google configurado: solo tendrás que elegir tu cuenta de Google.</div> : <>
          <div className="info" style={{ marginTop: 8 }}>Para usar Google Drive necesitas crear una vez un «ID de cliente» gratis (guía paso a paso en el archivo GUIA-GOOGLE.md). Cuando Google te pida el <b>origen autorizado</b>, escribe exactamente esto:<br /><code style={{ userSelect: "all", wordBreak: "break-all" }}>{location.origin}</code></div>
          <label className="l">ID de cliente de Google (termina en .apps.googleusercontent.com)</label>
          <input value={cid0} onChange={e => setCid(e.target.value)} onBlur={async () => { if ((cfg.driveClientId ?? "") !== cid0.trim()) { await st.saveSettings({ ...cfg, driveClientId: cid0.trim() }); await reload(); } }} placeholder="xxxx.apps.googleusercontent.com" /></>}
        <button className="pri red" onClick={() => run(async () => { needPass(); if (!cid) throw new Error("Falta el ID de cliente de Google.");
          const r = await syncNow(st, driveProvider(await googleToken(cid)), pass); await reload(); return r.adoptada ? "Sincronizado: en otro dispositivo se restauró o reemplazó todo, y aquí se ha adoptado esa versión." : r.fusionado ? "Sincronizado con Google Drive (datos de otros dispositivos incluidos)." : "Primera copia subida a Google Drive."; })}>Sincronizar ahora</button>
        <label className="cap" style={{ display: "flex", gap: 8, alignItems: "flex-start", marginTop: 10 }}><input type="checkbox" style={{ width: "auto", minHeight: 0, marginTop: 3 }} checked={autoOn} onChange={e => { const on = e.target.checked; if (on && pass.length < 8) { setMsg("⚠️ Escribe primero la contraseña de cifrado (punto 1): la app la recordará en este dispositivo."); return; } setAutoOn(on); setPrefs({ auto: on, pass }); if (on) { setMsg("Sincronización automática activada. Pulsa «Sincronizar ahora» una vez para dar permiso a Google."); auto?.trigger(500); } else setMsg("Sincronización automática desactivada en este dispositivo."); }} />
          <span><b>Sincronizar automáticamente</b> al abrir la app, al volver a ella y unos segundos después de cada cambio. La contraseña se recuerda en este dispositivo (los datos ya están guardados aquí sin cifrar, así que no añade riesgo salvo que alguien use tu móvil desbloqueado; el PIN de abajo lo protege).</span></label>
        {autoOn && sync && <div className="cap">Estado: {sync.kind === "ok" ? "sincronizado " + ago(sync.at) : sync.kind === "busy" ? "sincronizando…" : sync.kind === "auth" ? "Google pide permiso otra vez: pulsa «Sincronizar ahora» o el botón de la nube, arriba" : sync.kind === "error" ? "⚠️ " + sync.msg : "pendiente"}</div>}
        <div className="cap">Tus datos se cifran aquí antes de subirlos; Google solo guarda un archivo ilegible en una carpeta privada de la app.</div></>}

      <div className="lab" style={{ marginTop: 16 }}><b>3 · Copia en archivo</b> (iCloud Drive, Archivos…)</div>
      <div className="cap">Genera un archivo cifrado y guárdalo donde quieras. Sirve también para pasar tus datos a otro dispositivo.</div>
      <button className="pri" onClick={() => run(async () => { needPass(); await saveFile(`finanzas-${today()}.finanzas`, await exportEncrypted(st, pass)); marcarCopia(); return "Copia creada."; })}>Guardar copia cifrada</button>
      <label className="l">Añadir los datos de una copia a los que ya tienes</label>
      <input type="file" onChange={e => { const f = e.target.files?.[0]; if (f) run(async () => { needPass(); await importEncrypted(st, await f.text(), pass); await reload(); return "Copia restaurada y fusionada con tus datos."; }); }} />
      <div className="cap">Solo añade o actualiza; no deshace borrados.</div>

      <div className="warn" style={{ marginTop: 16 }}><b>¿Has borrado algo sin querer?</b> Estas opciones <b>sustituyen todo</b> lo de este dispositivo (así sí se deshacen los borrados). {drive ? "Como usas Google Drive, también sustituyen la copia de Drive, y los demás dispositivos adoptarán esta versión la próxima vez que sincronicen. Antes se guarda una copia automática de lo que hay ahora." : "Antes se guarda una copia automática de lo que hay ahora."}
        <label className="l">Reemplazar con un archivo de copia</label>
        <input type="file" onChange={e => { const f = e.target.files?.[0]; if (f) run(async () => { needPass(); if (!window.confirm(drive ? "Se reemplazará TODO lo de este dispositivo Y la copia de Google Drive por el contenido del archivo. ¿Continuar?" : "Se reemplazará TODO lo de este dispositivo por el contenido del archivo. ¿Continuar?")) return "Cancelado.";
          const txt = await f.text(); if (drive && cid) await restoreReplacePush(st, txt, driveProvider(await googleToken(cid)), pass); else await restoreReplace(st, txt, pass); await reload(); return drive && cid ? "Restaurado aquí y en Google Drive: ahora tienes exactamente lo que había en la copia." : "Restaurado: ahora tienes exactamente lo que había en la copia."; }); }} />
        {drive && <><label className="l">O traer la copia que hay en Google Drive (por ejemplo, en el móvil)</label>
          <button className="pri" onClick={() => run(async () => { needPass(); if (!cid) throw new Error("Falta el ID de cliente de Google."); if (!window.confirm("Se reemplazará TODO lo de este dispositivo por la copia de Google Drive. ¿Continuar?")) return "Cancelado."; await restoreReplaceFrom(st, driveProvider(await googleToken(cid)), pass); await reload(); return "Restaurado desde Google Drive."; })}>Reemplazar todo con la copia de Google Drive</button>
          <label className="l">O subir lo de este dispositivo a Drive, sustituyendo su copia</label>
          <button className="pri" onClick={() => run(async () => { needPass(); if (!cid) throw new Error("Falta el ID de cliente de Google."); if (!window.confirm("La copia de Google Drive se sustituirá por lo que hay en este dispositivo. ¿Continuar?")) return "Cancelado."; await st.replaceAll(await st.snapshot()); await pushLocal(st, driveProvider(await googleToken(cid)), pass); await reload(); return "Hecho: Drive tiene ahora lo de este dispositivo y los demás lo adoptarán al sincronizar."; })}>Subir esto a Google Drive y sustituir</button></>}</div>
      {msg && <p>{msg}</p>}
      <details style={{ marginTop: 12 }}><summary>Copias que la app hace sola antes de borrar o reemplazar</summary><BackupList st={st} reload={reload} /></details></Sec>

    <Sec id="seg" icon="candado" title="Bloqueo de la app" sub={getPin() ? "PIN activo" : "Sin PIN"} open={open} set={setOpen}>
      <div className="cap">{getPin() ? "La app pide PIN al abrirse." : "Sin PIN: cualquiera con tu móvil desbloqueado puede abrirla."}</div>
      <input inputMode="numeric" type="password" placeholder="PIN de 4 a 8 cifras" value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, ""))} />
      <button className="pri" disabled={pin.length < 4} onClick={async () => { try { localStorage.setItem(PIN_KEY, JSON.stringify(await hashPin(pin))); setPin(""); setMsgS("PIN guardado."); } catch { setMsgS("⚠️ No se pudo guardar el PIN."); } }}>Guardar PIN</button>
      {getPin() && <button className="pri red" onClick={() => { try { localStorage.removeItem(PIN_KEY); } catch {} setMsgS("PIN eliminado."); }}>Quitar PIN</button>}
      {msgS && <p>{msgS}</p>}</Sec></>;
}
