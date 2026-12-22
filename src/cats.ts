// Categorías y reglas: las de serie (defaults.ts) más las tuyas (guardadas en Ajustes y sincronizadas).
import { CATEGORIES, RULES, type CatKind } from "./defaults";
import { autoCategory, type Rule } from "./categorize";
import { ES_PRIORIDAD, ES_AMPLIADA, reglasPaquetes } from "./paquetes";
import { norm, SIN_CAT, BIZUM_PEND } from "./text";
import type { Settings, Tx } from "./store";

type Cfg = Pick<Settings, "cats" | "rules" | "paises">;
export const allCategories = (c: Cfg): [string, CatKind][] => { const have = new Set(CATEGORIES.map(x => x[0])); return [...CATEGORIES, ...(c.cats ?? []).filter(([n]) => n && !have.has(n))]; };
export const kindsOf = (c: Cfg): Record<string, string> => Object.fromEntries(allCategories(c));
/** Tus reglas van PRIMERO. Luego las de la app: casos especiales, las de serie, España ampliada y los paquetes de país que hayas activado. */
export const allRules = (c: Cfg): Rule[] => [...(c.rules ?? []), ...ES_PRIORIDAD, ...RULES, ...ES_AMPLIADA, ...reglasPaquetes(c.paises)];

/** Movimientos ya importados que cambiarían de categoría con tus reglas. `todos`: también los que ya tienen categoría (si una regla tuya coincide). */
export function recategorize(txs: Tx[], c: Cfg, owners: string[], todos: boolean): { key: string; from: string; to: string; concept: string }[] {
  const rules = allRules(c), out: { key: string; from: string; to: string; concept: string }[] = [];
  for (const t of txs) {
    if (t.key.startsWith("mirror-")) continue;
    const pend = t.category === SIN_CAT || t.category === BIZUM_PEND;
    if (!pend && !todos) continue;
    const mine = autoCategory(t.concept, t.amount, c.rules ?? [], []);                 // ¿coincide alguna regla TUYA?
    const to = pend ? autoCategory(t.concept, t.amount, rules, owners) : mine;
    if (to !== t.category && to !== SIN_CAT && (pend || (mine !== SIN_CAT && mine !== BIZUM_PEND))) out.push({ key: t.key, from: t.category, to, concept: t.concept });
  }
  return out;
}
export const cleanKw = (k: string) => norm(k).trim();
