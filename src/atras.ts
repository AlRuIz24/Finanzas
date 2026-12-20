// Botón/gesto «Atrás» del móvil: cierra la ventana abierta o vuelve al Resumen, en lugar de salirse de la app.
// Cada «cosa abierta» (ventana, pestaña distinta de Resumen…) añade una entrada al historial del navegador; al volver atrás se cierra la de arriba.
import { useEffect, useRef } from "react";

const pila: { cerrar: () => void }[] = [];
let ignorar = 0;
if (typeof window !== "undefined") window.addEventListener("popstate", () => {
  if (ignorar > 0) { ignorar--; return; }          // retroceso que hemos hecho nosotros al cerrar con un botón
  pila.pop()?.cerrar();
});

/** Registra algo «abierto». Devuelve la función que hay que llamar cuando se cierra con un botón de la app. */
export function abrirAtras(cerrar: () => void): () => void {
  const e = { cerrar };
  pila.push(e);
  try { history.pushState({ finanzasAtras: pila.length }, ""); } catch { /* sin historial: no pasa nada */ }
  return () => { const i = pila.lastIndexOf(e); if (i < 0) return; pila.splice(i, 1); ignorar++; try { history.back(); } catch { ignorar--; } };
}

/** Mientras `abierto` sea true, «Atrás» llama a `cerrar`. */
export function useAtras(abierto: boolean, cerrar: () => void) {
  const ref = useRef(cerrar); ref.current = cerrar;
  useEffect(() => { if (!abierto) return; return abrirAtras(() => ref.current()); }, [abierto]);
}
