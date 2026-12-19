// Primera vez (aún sin movimientos): qué hacer, paso a paso, o probar con datos de ejemplo.
import type { Ctx } from "./ui";
import { PasosCopia } from "./PasosCopia";

export function Bienvenida({ accs, abrir, onDemo }: Ctx & { onDemo: () => void }) {
  const hayCuenta = accs.length > 0;
  const Paso = ({ n, ok, titulo, children }: { n: number; ok?: boolean; titulo: string; children?: React.ReactNode }) =>
    <div className="paso"><div className={"num" + (ok ? " ok" : "")}>{ok ? "✓" : n}</div><div style={{ flex: 1 }}><b>{titulo}</b>{children}</div></div>;
  return <div className="box">
    <h2 style={{ margin: "0 0 6px" }}>👋 Bienvenida a tu app de finanzas</h2>
    <p style={{ margin: "0 0 14px" }}>Junta todos tus bancos en un solo sitio <b>sin dar contraseñas</b>: tú descargas el archivo de cada banco y lo subes aquí. Tus datos se quedan en este dispositivo.</p>
    <div className="info"><b>💾 Importante:</b> tus datos se guardan <b>solo en este dispositivo</b>. Si lo pierdes, lo cambias o desinstalas la app, se pierden. Haz una copia de seguridad en cuanto tengas datos.<PasosCopia abrir={abrir} /></div>
    <Paso n={1} ok={hayCuenta} titulo="Crea tu primera cuenta">
      <div className="cap">Una por cada cuenta o tarjeta que quieras seguir (por ejemplo «Cuenta nómina»).</div>
      {hayCuenta ? <div className="cap">Ya tienes {accs.length} {accs.length === 1 ? "cuenta" : "cuentas"}. Puedes añadir más cuando quieras.</div> : <button className="pri" onClick={() => abrir?.("cuentas")}>🏦 Añadir cuenta</button>}</Paso>
    <Paso n={2} titulo="Descarga los movimientos de tu banco">
      <div className="cap">En la web o app de tu banco busca «Movimientos» y pulsa «Descargar» o «Exportar» (Excel o CSV). Sirve cualquier periodo, por ejemplo el último mes.</div></Paso>
    <Paso n={3} titulo="Súbelo aquí">
      <div className="cap">La app reconoce las columnas sola y las recuerda para la próxima vez.</div>
      <button className="pri" disabled={!hayCuenta} onClick={() => abrir?.("importar")}>📥 Importar archivo</button>{!hayCuenta && <span className="cap"> Primero crea la cuenta (paso 1).</span>}</Paso>
    <Paso n={4} titulo="Mira tu mes">
      <div className="cap">Verás en qué gastas, cuánto te queda, tus pagos fijos y si hay algo raro.</div></Paso>
    <div className="info" style={{ margin: "14px 0 10px" }}>👀 <b>¿Quieres verla antes con datos?</b> Entra en el modo ejemplo: son datos inventados, aparte de los tuyos, y se sale con un botón.</div>
    <button className="pri red" onClick={onDemo}>🧪 Probar con datos de ejemplo</button>{" "}
    <button className="pri" onClick={() => abrir?.("ajustes")}>📂 Ya tengo una copia de seguridad</button>
  </div>;
}
