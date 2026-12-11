import { V3 } from "./base";
import { Cara, Tipo } from "./personaje";
import { PlanoCualquiera } from "./camara";

/**
 * FICHA · la escena declarada, sin código 3D.
 *
 * El agente escribe ESTO (el lugar del catálogo, los actores con sus claves de tiempo,
 * los puntos de cámara, los planos y los destellos) y el motor (src/motor.tsx) arma la escena
 * con las piezas ya depuradas de src/catalogo/. No se escribe ni una medida de mobiliario.
 *
 * Clave = un estado del actor que se cumple EN `t`; `mezcla` = segundos de fundido ANTES de t
 * (0 = corte seco). Lo que no se declara en una clave se hereda de la anterior.
 * `pose` es un nombre del catálogo de movimientos del motor:
 *   humano: parado · camina · acostado · acostadoLado · acostadoFetal · sentado · agachado · deRodillas · firma · senala
 *   animal: parado · camina · acostado · sentado · echa
 *
 * pos = posición en coordenadas LOCALES de la sala (suelo y = 0). OJO con las superficies
 * elevadas (camas, mesas, camitas): las poses de reposo están pensadas para el suelo; sobre
 * una superficie suma su altura a pos.y (en el dormitorio: colchón ≈ +0,82 para acostadoAnimal
 * y ≈ +0,6 para acostado humano; camita del gato ≈ +0,46).
 *
 * Un lugar nuevo NO se inventa aquí: se crea una vez como pieza en src/catalogo/ con sus
 * medidas verificadas por el revisor, se registra en LUGARES (motor.tsx) y se usa en la ficha.
 */

export type PoseHumano = "parado" | "camina" | "acostado" | "acostadoLado" | "acostadoFetal" | "sentado" | "agachado" | "deRodillas" | "firma" | "senala";
export type PoseBestia = "parado" | "camina" | "acostado" | "sentado" | "echa";

export type Clave = {
  t: number;
  mezcla?: number;
  pose?: PoseHumano | PoseBestia;
  pos?: V3;
  giro?: number;
  cara?: Cara;
  escala?: number;
  cabeza?: { giro?: number; cabeceo?: number; ladeo?: number };
};

export type ActorFicha = {
  id: string;
  tipo: Tipo;
  animal?: boolean;
  semilla?: number;
  claves: Clave[];
};

/** punto de cámara que no es actor (una zona de la sala, un objeto) */
export type Punto = { p: V3; tam?: number; mira?: number };

/** destello en `c`, `antes` segundos antes del tiempo de voz `en` (una clave de TT) */
export type DestelloFicha = { c: V3; en: string; antes?: number; dur?: number; radio?: number };

export type Ficha = {
  /** lugar del catálogo (src/catalogo/ + LUGARES en motor.tsx). Por ahora: "dormitorio" */
  lugar: string;
  actores: ActorFicha[];
  puntos: Record<string, Punto>;
  planos: PlanoCualquiera[];
  destellos?: DestelloFicha[];
  /** estilo del vídeo: subtítulos palabra a palabra (colores hex; sin declarar, los de siempre) */
  estilo?: { subtitulos?: { activa?: string; resto?: string; inactiva?: string } };
};

/* ═════════════ ejemplo mínimo (reemplázalo por la ficha del video) ═════════════ */
export const FICHA: Ficha = {
  lugar: "dormitorio",
  actores: [
    {
      id: "protagonista",
      tipo: "nino",
      semilla: 3,
      claves: [
        // de pie junto a la cama; luego se sienta en el borde y al final se levanta
        { t: 0, pose: "parado", pos: [1.6, 0, -5.6], giro: -0.5, cara: "normal", mezcla: 0 },
        { t: 2.0, pose: "sentado", pos: [1.6, 0.3, -5.6], giro: -0.4, mezcla: 0.4 },
        { t: 4.0, pose: "parado", pos: [1.6, 0, -5.6], giro: -0.4, cara: "sorpresa", mezcla: 0.3 },
      ],
    },
  ],
  puntos: {
    sala: { p: [0, 1.7, -4.5], tam: 7, mira: 0 },
    cama: { p: [-0.4, 0.8, -6.4], tam: 3.6, mira: 0 },
  },
  planos: [
    { t: 0, sala: "dormitorio", sujeto: "sala", tipo: "general", angulo: "frente", mov: "acercar" },
    { t: 1.0, sala: "dormitorio", sujeto: "protagonista", tipo: "medio", angulo: "dcha", mov: "quieto" },
    { t: 2.5, sala: "dormitorio", sujeto: "protagonista", tipo: "primer", angulo: "frente", mov: "acercar" },
    { t: 4.0, sala: "dormitorio", sujeto: "cama", tipo: "medio", angulo: "dcha", altura: "alto", mov: "quieto" },
  ],
};
