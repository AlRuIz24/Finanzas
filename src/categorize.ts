import { norm, SIN_CAT, BIZUM_PEND } from "./text";
export interface Rule { keyword: string; category: string }

const hasWord = (text: string, kw: string) => !!kw && new RegExp("(?<![a-z0-9])" + kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(text);

/** rules: ya ordenadas por prioridad (la primera que coincide gana), igual que get_rules() de Python. */
export function autoCategory(concept: string, amount: number, rules: Rule[], owners: string[] = []): string {
  const n = norm(concept);
  if ((n.includes("trans") || n.includes("traspaso")) &&
      owners.some(o => norm(o).trim() && norm(o).split(/\s+/).filter(Boolean).every(w => hasWord(n, w)))) return "Transferencia interna";
  for (const r of rules) if (hasWord(n, norm(r.keyword).trim())) return r.category;
  if (n.includes("bizum") && amount > 0) return BIZUM_PEND;
  return SIN_CAT;
}
