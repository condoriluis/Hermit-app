// Ayudas del motor: suavizado, azar con semilla (nada de Math.random suelto: el mismo cuadro siempre dibuja igual),
// y lectura del cuadro actual a 30 fps.
import { useCurrentFrame, useVideoConfig } from "remotion";

/** Azar determinista: misma semilla, misma secuencia (para motas de pintura, partículas, parpadeos). */
export function azar(semilla: number): () => number {
  let s = semilla >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const suave = (t: number) => t * t * (3 - 2 * t);
export const rebote = (t: number) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2); // easeOutBack aprox
export const fuera = (t: number) => 1 - Math.pow(1 - t, 3); // easeOutCubic
export const dentro = (t: number) => t * t * t;
export const expo = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
export const signo = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Progreso 0→1 de un intervalo de cuadros [a, b], con suavizado. */
export const tramo = (f: number, a: number, b: number) => suave(Math.min(1, Math.max(0, (f - a) / Math.max(1, b - a))));

/** El cuadro actual del video en segundos. */
export function useSegundos(): number {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  return f / fps;
}

/** Interpola entre dos números con suavizado. */
export const mezcla = (a: number, b: number, t: number) => a + (b - a) * suave(Math.min(1, Math.max(0, t)));

/** Parpadeo de un punto de luz práctico: 0.85–1 con respiración lenta y distinta por índice. */
export function respiracion(f: number, i = 0): number {
  const t = f / 30;
  return 0.9 + 0.08 * Math.sin(t * 2.1 + i * 1.7) + 0.04 * Math.sin(t * 5.3 + i * 0.9);
}
