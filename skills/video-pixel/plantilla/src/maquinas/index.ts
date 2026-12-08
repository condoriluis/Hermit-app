// El registro de máquinas del estilo: cada módulo exporta un `crear<Nombre>(): Maquina`.
// Para añadir una máquina nueva se crea `maquinas/<id>.ts` con el contrato de tipos.ts y se registra aquí.
import type { Maquina } from "./tipos";
import { crearTaladro } from "./taladro";

const CATALOGO: Record<string, () => Maquina> = {
  taladro: crearTaladro,
};

export function maquinaDe(id: string): Maquina | null {
  const crear = CATALOGO[id];
  return crear ? crear() : null;
}

/** Las máquinas disponibles para la card (id → datos cortos). */
export const MAQUINAS: { id: string; nombre: string; stat: string }[] = [
  { id: "taladro", nombre: "DRILL", stat: "15,360 MOTOR RPM" },
];
