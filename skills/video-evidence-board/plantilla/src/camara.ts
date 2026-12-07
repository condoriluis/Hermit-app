// La cámara virtual 2D sobre el tablero: vuela de punto en punto siguiendo los movimientos del momento
// (`camara` en momentos.json). Nunca se para del todo: dentro de cada tramo hay un empuje lento (+5 % de
// zoom), una deriva suave y una rotación mínima, como la mano de quien filma el tablero.
import { ANCHO, ALTO, ESCALA } from "./tema";
import type { CamKey, Movimiento } from "./director/plan";
import { easeInOutCubic, easeInOutSine, tramo } from "./tablero/util";

export interface VistaCamara {
  /** Punto del tablero centrado en el encuadre. */
  x: number;
  y: number;
  zoom: number;
  rot: number;
}

const DURA: Record<Movimiento, number> = {
  acercamiento: 26,
  alejamiento: 80,
  planeo: 34,
  latigo: 10,
};

const EASE: Record<Movimiento, (t: number) => number> = {
  acercamiento: easeInOutSine,
  alejamiento: easeInOutSine,
  planeo: easeInOutSine,
  latigo: easeInOutCubic,
};

export function camaraEn(keys: CamKey[], f: number): VistaCamara {
  if (!keys.length) return { x: 0, y: 0, zoom: 1, rot: 0 };
  // El tramo activo: de la clave anterior a la siguiente; el movimiento es el de la clave destino.
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1].f <= f) i++;
  const a = keys[i];
  const b = keys[i + 1];

  let x = a.x;
  let y = a.y;
  let zoom = a.zoom;
  if (b) {
    const dur = Math.min(Math.max(4, b.f - a.f), DURA[b.mov] * 3);
    const p = EASE[b.mov](tramo(f, a.f, a.f + dur));
    x = a.x + (b.x - a.x) * p;
    y = a.y + (b.y - a.y) * p;
    zoom = a.zoom + (b.zoom - a.zoom) * p;
  }

  // La vida del plano: empuje lento, deriva y balanceo mínimo (determinista por cuadro).
  const t = f / 30;
  const empuje = b ? tramo(f, a.f, (b?.f ?? f) + 1) : tramo(f, a.f, a.f + 90);
  zoom *= 1 + 0.05 * empuje;
  const vx = ANCHO / (zoom * ESCALA); // px de tablero visibles en horizontal
  const vy = ALTO / (zoom * ESCALA);
  x += Math.sin(t * 0.31) * vx * 0.006 + Math.sin(t * 0.83) * vx * 0.003;
  y += Math.cos(t * 0.27) * vy * 0.006;
  const rot = Math.sin(t * 0.19) * 0.35;
  return { x, y, zoom, rot };
}
