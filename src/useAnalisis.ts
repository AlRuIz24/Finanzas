// Pagos recurrentes y avisos calculados una vez y compartidos por Resumen y Análisis.
import { useMemo } from "react";
import { detectarAvisos, detectarRecurrentes } from "./analisis";
import { today, type Ctx } from "./ui";

export function useAnalisis({ accs, txs, cfg }: Pick<Ctx, "accs" | "txs" | "cfg">) {
  return useMemo(() => {
    const hoy = today(), kind = new Map(accs.map(a => [a.id, a.kind])), sinInv = txs.filter(t => kind.get(t.accountId) !== "inversion");
    const recs = detectarRecurrentes(sinInv, hoy, cfg.subsIgnoradas ?? []), avisos = detectarAvisos(sinInv, hoy, recs, cfg.avisosOcultos ?? []);
    return { hoy, recs, avisos };
  }, [accs, txs, cfg.subsIgnoradas, cfg.avisosOcultos]);
}
