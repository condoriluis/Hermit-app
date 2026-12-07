// Los sets del estilo: los mundos donde pasan los planos. Cada uno es un decorado pintado completo — arquitectura,
// atrezo fijo y lámparas prácticas— con su luz por defecto (el `luz` del momento puede cambiarla). Se eligen por
// nombre en cada momento de momentos.json: `set`.
import type { ComponentType } from "react";
import { Bano, Celda, Sala } from "./interiores";
import { Boveda, Calle, Nave, Espacio, Seccion } from "./grandes";

export interface SetProps {
  opts: Record<string, unknown>;
}

export interface SetDef {
  Comp: ComponentType<SetProps>;
  /** Luz por defecto del set (id de LUCES); el momento puede pisarla con `luz`. */
  luz: string;
}

export const SETS: Record<string, SetDef> = {
  bano: { Comp: Bano, luz: "dia-ventana" },
  celda: { Comp: Celda, luz: "foco" },
  sala: { Comp: Sala, luz: "institucional" },
  boveda: { Comp: Boveda, luz: "boveda" },
  calle: { Comp: Calle, luz: "exterior" },
  nave: { Comp: Nave, luz: "control" },
  espacio: { Comp: Espacio, luz: "espacio" },
  seccion: { Comp: Seccion, luz: "foco" },
};

export function setDe(id: string): SetDef {
  return SETS[id] ?? SETS.sala;
}
