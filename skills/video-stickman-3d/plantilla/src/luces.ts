// Recetas de iluminación del estilo, medidas en la referencia: cada una es una "escena de luz" completa — luz
// principal, relleno, ambiente, niebla, bloom, gradación y el tinte que reciben los personajes (los trazos de
// tinta nunca son negros puros: toman el color de la escena). Las lámparas prácticas las pone cada set (son
// emisivas y dan punto de luz real); esto es la luz general.
import { createContext, useContext } from "react";

export interface RecetaLuz {
  /** Luz principal (key): posición en el mundo, color e intensidad. */
  key: { pos: [number, number, number]; color: string; intensidad: number };
  /** Relleno contrario, para que la otra cara no muera en negro. */
  relleno: { pos: [number, number, number]; color: string; intensidad: number };
  /** Luz de cielo/suelo general (hemisférica). */
  hemi: { cielo: string; suelo: string; intensidad: number };
  /** Niebla: color y distancias (cerca, lejos). null = sin niebla. */
  niebla: { color: string; cerca: number; lejos: number } | null;
  /** Fuerza del bloom en las zonas emisivas (0 = apagado). */
  bloom: number;
  /** Gradación: saturación y contraste globales (1 = neutro). */
  saturacion: number;
  contraste: number;
  /** Tinte multiplicador de los personajes y la tinta (RGB 0-1). */
  tinte: [number, number, number];
  /** Lado de la cara de los personajes que queda en sombra (−1 izquierda, +1 derecha), para la medialuna. */
  sombraLado: 1 | -1;
}

export const LUCES: Record<string, RecetaLuz> = {
  "dia-ventana": {
    key: { pos: [2.5, 3.2, 2.2], color: "#fff4e0", intensidad: 2.4 },
    relleno: { pos: [-3, 1.6, 1.5], color: "#cfe4ff", intensidad: 0.5 },
    hemi: { cielo: "#dfeaff", suelo: "#8a7f6a", intensidad: 0.55 },
    niebla: { color: "#e8eef4", cerca: 6, lejos: 14 },
    bloom: 0.15,
    saturacion: 1.05,
    contraste: 1.02,
    tinte: [1, 0.98, 0.94],
    sombraLado: 1,
  },
  "noche-luna": {
    key: { pos: [-2, 3.4, 1.8], color: "#9db8e8", intensidad: 1.5 },
    relleno: { pos: [2.5, 1.4, 2], color: "#3a4a6a", intensidad: 0.4 },
    hemi: { cielo: "#2c3a55", suelo: "#1c2030", intensidad: 0.5 },
    niebla: { color: "#141a2c", cerca: 4, lejos: 11 },
    bloom: 0.35,
    saturacion: 0.95,
    contraste: 1.06,
    tinte: [0.82, 0.88, 1.05],
    sombraLado: -1,
  },
  boveda: {
    key: { pos: [0, 3.6, 2.4], color: "#ffe9c4", intensidad: 1.9 },
    relleno: { pos: [-2.5, 1.8, 1.8], color: "#7a5a30", intensidad: 0.35 },
    hemi: { cielo: "#4a3a22", suelo: "#241a10", intensidad: 0.42 },
    niebla: { color: "#241a10", cerca: 5, lejos: 13 },
    bloom: 0.3,
    saturacion: 1.08,
    contraste: 1.08,
    tinte: [1.04, 0.95, 0.8],
    sombraLado: 1,
  },
  foco: {
    key: { pos: [0.6, 3.8, 1.6], color: "#fff8e8", intensidad: 3.2 },
    relleno: { pos: [-2, 1.2, 2.4], color: "#223048", intensidad: 0.18 },
    hemi: { cielo: "#1a2436", suelo: "#0c0f16", intensidad: 0.28 },
    niebla: { color: "#0a0d14", cerca: 3.5, lejos: 10 },
    bloom: 0.55,
    saturacion: 0.9,
    contraste: 1.1,
    tinte: [0.9, 0.95, 1.08],
    sombraLado: 1,
  },
  institucional: {
    key: { pos: [2.2, 3.0, 2.0], color: "#f4f8ff", intensidad: 2.0 },
    relleno: { pos: [-2.2, 1.5, 1.6], color: "#d8ecff", intensidad: 0.6 },
    hemi: { cielo: "#eaf3ff", suelo: "#9aa8b8", intensidad: 0.65 },
    niebla: { color: "#dfe8f2", cerca: 7, lejos: 15 },
    bloom: 0.1,
    saturacion: 1.0,
    contraste: 1.0,
    tinte: [1, 1, 1],
    sombraLado: 1,
  },
  espacio: {
    key: { pos: [3, 4, 2], color: "#fff2dd", intensidad: 3.4 },
    relleno: { pos: [-3, 1, -1], color: "#5a7ac8", intensidad: 0.5 },
    hemi: { cielo: "#0a1030", suelo: "#000000", intensidad: 0.35 },
    niebla: null,
    bloom: 0.5,
    saturacion: 1.1,
    contraste: 1.08,
    tinte: [1, 0.98, 0.95],
    sombraLado: 1,
  },
  control: {
    key: { pos: [0, 3.4, 2.2], color: "#dfeaff", intensidad: 1.6 },
    relleno: { pos: [-2.5, 1.4, 1.5], color: "#4a6a9a", intensidad: 0.4 },
    hemi: { cielo: "#28405e", suelo: "#101826", intensidad: 0.5 },
    niebla: { color: "#0d1626", cerca: 5, lejos: 13 },
    bloom: 0.45,
    saturacion: 0.95,
    contraste: 1.05,
    tinte: [0.88, 0.94, 1.08],
    sombraLado: -1,
  },
  exterior: {
    key: { pos: [2.5, 4.5, 2.5], color: "#fff6e8", intensidad: 2.6 },
    relleno: { pos: [-3, 2.5, 1.5], color: "#bcd8ff", intensidad: 0.55 },
    hemi: { cielo: "#cfe4ff", suelo: "#6a7a55", intensidad: 0.6 },
    niebla: { color: "#dfe9f5", cerca: 8, lejos: 22 },
    bloom: 0.15,
    saturacion: 1.08,
    contraste: 1.04,
    tinte: [1, 1, 0.97],
    sombraLado: 1,
  },
  tungsteno: {
    key: { pos: [1.5, 3.0, 2.0], color: "#ffca8a", intensidad: 2.2 },
    relleno: { pos: [-2, 1.4, 1.5], color: "#7a5a40", intensidad: 0.35 },
    hemi: { cielo: "#5a4030", suelo: "#201812", intensidad: 0.45 },
    niebla: { color: "#1c1410", cerca: 4, lejos: 11 },
    bloom: 0.3,
    saturacion: 1.06,
    contraste: 1.06,
    tinte: [1.06, 0.94, 0.82],
    sombraLado: 1,
  },
  frio: {
    key: { pos: [2, 3.2, 2], color: "#e8f4ff", intensidad: 2.3 },
    relleno: { pos: [-2.5, 1.6, 1.5], color: "#9ab8d8", intensidad: 0.5 },
    hemi: { cielo: "#cfe0f0", suelo: "#5a6a78", intensidad: 0.55 },
    niebla: { color: "#d8e4ee", cerca: 6, lejos: 14 },
    bloom: 0.15,
    saturacion: 0.92,
    contraste: 1.03,
    tinte: [0.92, 0.97, 1.05],
    sombraLado: 1,
  },
};

export const LUZ_POR_DEFECTO = "institucional";

/** La receta de un set: el `luz` del momento gana; si no, la del set; si no, institucional. */
export function receta(luzId: string | null | undefined): RecetaLuz {
  return LUCES[luzId ?? ""] ?? LUCES[LUZ_POR_DEFECTO];
}

/** Contexto con la receta activa: los personajes la leen para tintar trazos y poner la medialuna. */
export const LuzCtx = createContext<RecetaLuz>(LUCES[LUZ_POR_DEFECTO]);
export const useLuz = () => useContext(LuzCtx);

export function tinteCss(t: [number, number, number], a = 1): string {
  return `rgba(${Math.round(t[0] * 255)},${Math.round(t[1] * 255)},${Math.round(t[2] * 255)},${a})`;
}
