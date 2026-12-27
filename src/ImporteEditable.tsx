// Casilla de importe que se guarda: si la escribes tú, manda lo tuyo; si la dejas vacía, vuelve al valor automático.
import { useState } from "react";
import { escribirImporte, leerImporte } from "./numeros";
import { eur } from "./model";

export function ImporteEditable({ label, valor, auto, origen, moneda, onSave }: { label: string; valor: number | undefined; auto: number; origen: string; moneda: string; onSave: (n: number | undefined) => void | Promise<void> }) {
  const [mal, setMal] = useState(false), ver = valor ?? auto;
  const guardar = (txt: string) => {
    if (!txt.trim()) { setMal(false); if (valor !== undefined) onSave(undefined); return; }
    const n = leerImporte(txt); setMal(n === null);
    if (n !== null && n !== ver) onSave(n);
  };
  return <div><label className="l">{label} ({moneda})</label>
    <input inputMode="decimal" aria-label={label} placeholder="Escribe un importe" key={`${valor}|${auto}`} defaultValue={ver || valor === 0 ? escribirImporte(ver) : ""} onBlur={e => guardar(e.target.value)} onKeyDown={e => { if (e.key === "Enter") e.currentTarget.blur(); }} />
    {mal ? <div className="cap bad">No entiendo ese importe. Escríbelo así: 33.500 o 33500,50.</div>
      : valor !== undefined ? <div className="cap">✏️ Puesto por ti{auto > 0 && auto !== valor ? <> · <button className="lnk" onClick={() => onSave(undefined)}>usar el automático ({eur(auto, moneda)})</button></> : ""}</div>
        : <div className="cap">{auto > 0 ? origen + " Tócalo para cambiarlo." : "Sin rellenar. Tócalo para escribirlo."}</div>}</div>;
}
