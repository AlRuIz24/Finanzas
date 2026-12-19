// Avisos sencillos arriba de la pantalla: importar lo último del banco y hacer copia de seguridad.
import { useState } from "react";
import { recordatorios, leerCopia, leerPospuestos, posponer } from "./recordatorios";
import { today, type Ctx } from "./ui";
import { PasosCopia } from "./PasosCopia";

export function Recordatorios({ accs, txs, cfg, abrir }: Ctx) {
  const [, tick] = useState(0);
  const lista = recordatorios({ hoy: today(), txs, accs, modo: cfg.mode, ultimaCopia: leerCopia(), pospuestos: leerPospuestos() });
  return <>{lista.map(r => <div className="info" key={r.id} style={{ display: "flex", gap: 8, justifyContent: "space-between", alignItems: "center", flexWrap: "wrap" }}>
    <span style={{ flex: "1 1 240px" }}>{r.id === "importar" ? "📥" : "💾"} {r.texto}{r.id === "copia" && <PasosCopia />}</span>
    <span style={{ display: "flex", gap: 6 }}><button className="pri" onClick={() => abrir?.(r.accion)}>{r.boton}</button><button className="pri" onClick={() => { posponer(r.id); tick(n => n + 1); }}>Más tarde</button></span></div>)}</>;
}
