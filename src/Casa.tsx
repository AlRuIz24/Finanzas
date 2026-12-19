// Casa: gastos compartidos con otras personas y préstamos / hipoteca.
import { useState } from "react";
import { Compartidos } from "./Compartidos";
import { Prestamos } from "./PrestamosPantalla";
import type { Ctx } from "./ui";

export function Casa(ctx: Ctx) {
  const [sub, setSub] = useState<"comp" | "prest">("comp");
  return <><div className="tabs sub"><button className={sub === "comp" ? "on" : ""} onClick={() => setSub("comp")}>👥 Compartidos</button><button className={sub === "prest" ? "on" : ""} onClick={() => setSub("prest")}>🏠 Préstamos</button></div>
    {sub === "comp" && <Compartidos {...ctx} />}{sub === "prest" && <Prestamos {...ctx} />}</>;
}
