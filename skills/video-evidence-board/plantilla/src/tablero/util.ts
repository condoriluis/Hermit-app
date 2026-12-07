// Utilidades de animación del estilo: easings, azar con semilla (determinista por cuadro) y trampas de frames.

/** true dentro del tramo [a, b) de frames. */
export const enTramo = (f: number, a: number, b: number) => f >= a && f < b;

/** Progreso 0→1 de `f` dentro del tramo [a, b], con tope. */
export function tramo(f: number, a: number, b: number): number {
  if (f <= a) return 0;
  if (f >= b) return 1;
  return (f - a) / (b - a);
}

export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeInCubic = (t: number) => t * t * t;
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeInOutSine = (t: number) => -(Math.cos(Math.PI * t) - 1) / 2;
export const easeOutBack = (t: number) => {
  const c = 1.70158;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};

/** Azar determinista: mismo (semilla, índice) → mismo número en [0,1). */
export function azar(semilla: number, i: number): number {
  let x = (semilla * 2654435761 + i * 40503) >>> 0;
  x ^= x << 13;
  x >>>= 0;
  x ^= x >> 17;
  x ^= x << 5;
  x >>>= 0;
  return x / 4294967296;
}

/** Interpolación con ease elegible. */
export function interp(t: number, ease: (x: number) => number = easeInOutSine): number {
  return ease(Math.min(1, Math.max(0, t)));
}
