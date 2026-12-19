// Avisos de gasto raro: cargos duplicados, importes inusuales, comisiones nuevas y subidas de precio.
import type { Aviso } from "./analisis";
import type { Ctx } from "./ui";

const ICONO: Record<Aviso["tipo"], string> = { duplicado: "👯", inusual: "📈", comision: "🏷️", subida: "⬆️" };

export function AvisosPanel({ st, cfg, reload, avisos }: Ctx & { avisos: Aviso[] }) {
  const ocultos = cfg.avisosOcultos ?? [], save = async (v: string[]) => { await st.saveSettings({ ...cfg, avisosOcultos: v }); await reload(); };
  if (!avisos.length) return <div className="info">🟢 <b>Todo normal.</b> En los últimos 45 días no veo cargos duplicados, gastos fuera de lo habitual, comisiones nuevas ni subidas de precio.{ocultos.length > 0 && <> <button className="pri" onClick={() => save([])}>Volver a ver los {ocultos.length} que descartaste</button></>}</div>;
  return <>
    <div className="cap" style={{ marginBottom: 8 }}>Esto es lo que me llama la atención de los últimos 45 días. Si es normal, pulsa «Es normal» y no volveré a avisarte de ello.</div>
    {avisos.map(a => <div className="box" key={a.id} style={{ margin: "8px 0" }}>
      <b>{ICONO[a.tipo]} {a.titulo}</b><div className="cap" style={{ margin: "4px 0 8px" }}>{a.fecha.split("-").reverse().join("/")} · {a.detalle}</div>
      <button className="pri" onClick={() => save([...ocultos, a.id])}>Es normal</button></div>)}
    <button className="pri" style={{ marginTop: 6 }} onClick={() => save([...ocultos, ...avisos.map(a => a.id)])}>Marcar todos como normales</button>
    {ocultos.length > 0 && <div className="cap" style={{ marginTop: 8 }}>Has descartado {ocultos.length}. <button className="pri" onClick={() => save([])}>Volver a mostrarlos</button></div>}
</>;
}
