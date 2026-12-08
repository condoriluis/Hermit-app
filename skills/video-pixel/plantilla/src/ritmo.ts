// El reloj del estilo: TODO el tiempo se mide en negras (beats) sobre la parrilla del tema, nunca en segundos.
// `ritmo.json` lo escribe musica.py al generar o detectar la pista: bpm, compases y la duración en cuadros.
// beat b → cuadro redondo(b × 3600 / bpm) a 60 fps; una negra = 4 tiempos, un compás = 4 negras.
import ritmo from "./datos/ritmo.json";
import escena from "./datos/escena.json";
import { FPS } from "./tema";

export interface Ritmo {
  bpm: number;
  compases: number;
  duracion: number; // segundos de la pista
}

export const RITMO = ritmo as Ritmo;
export const ESCENA = escena as Escena;
export const NEGRAS_POR_COMPAS = 4;

/** Cuadros por negra (a 60 fps). */
export const CUADROS_NEGRAS = (60 * FPS) / RITMO.bpm;
/** Cuadros por compás. */
export const CUADROS_COMPAS = CUADROS_NEGRAS * NEGRAS_POR_COMPAS;
/** Cuadros totales del video: compases × 4 negras. */
export const CUADROS = Math.round(CUADROS_COMPAS * RITMO.compases);

/** El cuadro del beat `b` (puede ser fraccionario: 5.1 = compás 5, negra 1). */
export function cuadroDeBeat(b: number): number {
  return Math.round(b * CUADROS_NEGRAS);
}
/** El beat (en negras) del cuadro `f`. */
export function beatDeCuadro(f: number): number {
  return f / CUADROS_NEGRAS;
}
/** El compás y negra de un beat absoluto (para la hoja de ritmo). */
export function posicion(b: number): { compas: number; negra: number } {
  const c = Math.floor(b / NEGRAS_POR_COMPAS) + 1;
  const n = Math.floor(b % NEGRAS_POR_COMPAS) + 1;
  return { compas: c, negra: n };
}

/** 0→1 dentro de un tramo de cuadros, con suavizado. */
export function tramo(f: number, a: number, b: number): number {
  if (b <= a) return f >= b ? 1 : 0;
  const t = (f - a) / (b - a);
  return t <= 0 ? 0 : t >= 1 ? 1 : t;
}
export function suave(t: number): number {
  return t * t * (3 - 2 * t);
}
/** easeOutBack para pops de UI y piezas. */
export function back(t: number): number {
  const c = 1.70158;
  const u = t - 1;
  return 1 + (c + 1) * u * u * u + c * u * u;
}
/** Hash determinista para variaciones por cuadro/índice (polvo, destellos). */
export function azar(i: number, k: number): number {
  let h = (i * 374761393 + k * 668265263) | 0;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

// ---- El esquema de la hoja de escena (datos/escena.json) ----

export interface EtiquetaSpec {
  texto: string;
  ancla: string; // nombre del ancla 3D que sigue la etiqueta
  en: number; // beat en que aparece
}
export interface ChipSpec {
  pasos: string[]; // las etiquetas de los chips (SUCK · SQUEEZE · BANG · BLOW, o 1 3 4 2…)
  orden: number[]; // en qué chip cae la luz en cada negra del capítulo (índice en pasos, -1 = ninguno)
}
export interface CapituloSpec {
  n: number; // 1..4 (el badge ①②③④)
  pregunta: string;
  respuesta: string;
  etiquetas: EtiquetaSpec[];
  lento?: number; // factor de cámara lenta de este capítulo (potencia de 2); por omisión: lentoMax >> (n-1)
  chips?: ChipSpec;
}
export interface Escena {
  maquina: string;
  tema: "taller" | "synthwave";
  compases: number;
  bpm?: number; // preferencia 115–130; si hay `pista`, manda la detección
  pista?: string; // ruta a la música del usuario (se copia a fuentes/ antes)
  lentoMax?: number; // tope de la escalera de cámara lenta (por omisión lo da la máquina)
  gancho: { titulo: string[]; sub?: string; apunta?: string };
  capitulos: CapituloSpec[];
  juntos?: { etiquetas?: EtiquetaSpec[] };
  pago?: { texto?: string; sticker?: string };
  cierre?: { lineas: string[] };
  seguimiento?: boolean; // tarjeta de follow de 1 compás antes del regreso al inicio
}
