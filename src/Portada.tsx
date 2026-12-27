// Piezas de la portada: el anillo con lo que te queda y las cuentas como tarjetas apiladas, con el color de cada banco.
import { useState, type ReactNode } from "react";
import type { Account } from "./store";
import { colorDe, tintaSobre, tipoDe } from "./bancos";
import { Icono } from "./iconos";

export interface DatosAnillo { arriba: string; numero: string; abajo?: string; parte: number; pasado?: boolean; leyenda: string }
export function Anillo({ d }: { d: DatosAnillo }) {
  const r = 92, L = 2 * Math.PI * r, p = Math.min(1, Math.max(0, d.parte)), largo = d.numero.length;
  return <div className="anillo"><svg role="img" aria-label={d.leyenda} viewBox="0 0 206 206"><circle cx="103" cy="103" r={r} fill="none" stroke="var(--hero2)" strokeWidth="18" />
    {p > 0 && <circle cx="103" cy="103" r={r} fill="none" stroke={d.pasado ? "#FFB27A" : "#fff"} strokeWidth="18" strokeLinecap="round" strokeDasharray={`${Math.max(1, p * L - (p < 1 ? 9 : 0))} ${L}`} transform="rotate(-90 103 103)" />}</svg>
    <div><span>{d.arriba}</span><b style={{ fontSize: largo > 11 ? 26 : largo > 8 ? 34 : largo > 6 ? 42 : 50 }}>{d.numero}</b>{d.abajo && <span>{d.abajo}</span>}</div></div>;
}

/** Cuadrito con el color del banco y el icono del tipo de cuenta. */
export function Distintivo({ a, t = 36 }: { a: Account; t?: number }) {
  const c = colorDe(a), k = tipoDe(a);
  return <span className="distintivo" title={k.texto} style={{ width: t, height: t, background: c, color: tintaSobre(c) }}><Icono n={k.icono} t={Math.round(t * .58)} /></span>;
}

export interface FilaCuenta { a: Account; saldo: string; detalle: ReactNode[] }
export function Pila({ filas }: { filas: FilaCuenta[] }) {
  const [frente, setFrente] = useState<number | null>(null), [todas, setTodas] = useState(false);
  const del = filas.find(f => f.a.id === frente) ?? filas[0], resto = filas.filter(f => f !== del), ver = todas || resto.length <= 4 ? resto : resto.slice(0, 3);
  if (!del) return null;
  const c = colorDe(del.a), k = tipoDe(del.a);
  return <div className="pila">
    {ver.map(f => { const col = colorDe(f.a), tp = tipoDe(f.a); return <button key={f.a.id} className="ficha" style={{ background: col, color: tintaSobre(col) }} onClick={() => setFrente(f.a.id)}>
      <Icono n={tp.icono} /><span className="nom"><b>{f.a.name}</b><small>{tp.texto}</small></span><b className="amt">{f.saldo}</b></button>; })}
    <div className="ficha delante" style={{ background: c, color: tintaSobre(c) }}>
      <div className="cab"><Icono n={k.icono} /><span className="nom"><b>{del.a.name}</b><small>{k.texto}</small></span>{del.a.kind === "tarjeta" && <svg aria-hidden="true" width="36" height="27" viewBox="0 0 40 30"><rect width="40" height="30" rx="7" fill="#FFCF3F" /><path d="M0 11h13M0 19h13M27 11h13M27 19h13M13 0v30M27 0v30" stroke="#0C1B3D" strokeWidth="1.5" opacity=".45" /></svg>}</div>
      <div className="saldo">{del.saldo}</div>{del.detalle.map((x, i) => <div key={i} className="det">{x}</div>)}</div>
    {resto.length > 4 && <button className="pri" style={{ marginTop: 12 }} onClick={() => setTodas(!todas)}>{todas ? "Ver menos" : `Ver todas (${filas.length})`}</button>}</div>;
}
