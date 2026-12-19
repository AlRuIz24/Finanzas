// Explicación corta de cómo hacer la copia de seguridad (se usa en la bienvenida y en el recordatorio).
import type { Ctx } from "./ui";

export function PasosCopia({ abrir }: { abrir?: Ctx["abrir"] }) {
  return <details style={{ marginTop: 6 }}><summary style={{ cursor: "pointer" }}><b>¿Cómo hago la copia? (2 minutos)</b></summary>
    <ol style={{ margin: "8px 0", paddingLeft: 20 }}>
      <li>Abre ⚙️ <b>Ajustes</b> y entra en «Copia de seguridad y sincronización».</li>
      <li>Escribe una <b>contraseña de cifrado</b> (mínimo 8 caracteres) y apúntala en un sitio seguro: si la olvidas, nadie puede recuperar la copia.</li>
      <li>Pulsa <b>«Guardar copia cifrada»</b> y guarda el archivo donde quieras: Google Drive, tu correo, la carpeta Descargas…</li>
      <li>Si cambias de móvil o pierdes los datos: instala la app, abre Ajustes y en «Añadir los datos de una copia» elige ese archivo con la misma contraseña.</li></ol>
    <div className="cap">Alternativa: activar Google Drive en esa misma pantalla para que se copie sola (hace falta configurar el ID de Google una vez).</div>
    {abrir && <button className="pri" onClick={() => abrir("ajustes")}>⚙️ Abrir Ajustes</button>}</details>;
}
