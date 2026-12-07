// La cámara del estilo: nunca quieta del todo. Cada plano tiene un tipo de plano (distancia y encuadre), un
// movimiento (acercarse, arco, grúa, travelling, látigo, sacudida, órbita) y un punto de interés. La matemática
// es pura: dado el cuadro local del plano sale posición, mirada y fov. Todo en coordenadas de mundo.
import type { Shot } from "./director/plan";
import { suave, expo } from "./mundo/util";

export interface CamaraFrame {
  pos: [number, number, number];
  look: [number, number, number];
  fov: number;
}

/** Distancia base por tipo de plano (metros) y fov vertical. */
const PLANOS: Record<string, { dist: number; fov: number; alto: number }> = {
  general: { dist: 4.8, fov: 44, alto: 1.35 },
  medio: { dist: 3.0, fov: 38, alto: 1.3 },
  detalle: { dist: 1.8, fov: 32, alto: 1.15 },
  macro: { dist: 1.0, fov: 27, alto: 1.0 },
};

const planoDe = (id: string) => PLANOS[id] ?? PLANOS.medio;

/**
 * La cámara de un plano en un cuadro local. `frame` puede pasar del final del plano (cola de fundido): los
 * movimientos se clavan pero la deriva lenta sigue, así las dos escenas siguen vivas durante el fundido.
 */
export function camaraDe(shot: Shot, frame: number): CamaraFrame {
  const dur = Math.max(1, shot.t1 - shot.t0);
  const t = frame / dur; // 0→1 dentro del plano; >1 en la cola del fundido
  const tMov = Math.min(1, Math.max(0, t)); // los movimientos se clavan al salir
  const p = planoDe(shot.camara.plano);
  const S = shot.camara.hacia;
  // La transición "latigo" fuerza el barrido de cámara al entrar, diga lo que diga el movimiento.
  const movimiento = shot.transicion === "latigo" ? "latigo" : shot.camara.movimiento;

  // Distancia: el tipo de plano menos el acercamiento de rigor (la cámara nunca está del todo quieta).
  let dist = p.dist * (1 - 0.05 * tMov);
  let angulo = 0; // grados de órbita alrededor del sujeto
  let dx = 0, dy = 0, dz = 0;
  let fov = p.fov;

  switch (movimiento) {
    case "fija":
      // deriva mínima: 2 % de acercamiento extra
      dist *= 1 - 0.02 * tMov;
      break;
    case "aleja":
      dist *= 1 + 0.1 * suave(tMov);
      break;
    case "arco":
      angulo = 7 * suave(tMov);
      dist *= 1 - 0.03 * tMov;
      break;
    case "orbita":
      angulo = 14 * tMov;
      break;
    case "grua-arriba":
      dy += 0.55 * suave(tMov);
      dist *= 1 + 0.04 * tMov;
      break;
    case "grua-abajo":
      dy -= 0.4 * suave(tMov);
      dist *= 1 + 0.04 * tMov;
      break;
    case "cinta":
      dx += 0.55 * suave(tMov);
      break;
    case "latigo":
      // barrido rápido al entrar que se asienta: easeOutExpo sobre el primer 35 %
      angulo = 26 * (1 - expo(Math.min(1, tMov / 0.35)));
      dist *= 1 - 0.06 * expo(Math.min(1, tMov / 0.5));
      break;
    case "sacudida":
      // cámara en mano: ruido suave de dos senos
      angulo += Math.sin(t * 9.1) * 1.1 + Math.sin(t * 23.7) * 0.5;
      dy += Math.sin(t * 7.3) * 0.03;
      break;
    case "acerca":
    default:
      dist *= 1 - 0.09 * suave(tMov);
      break;
  }

  // Macro/detalle: el fov baja un poco más al acercar (como un zoom lento).
  if (shot.camara.plano === "detalle" || shot.camara.plano === "macro") fov -= 3 * tMov;

  // Posición base: frente al sujeto (+z), a la altura de plano; el ángulo lo rodea.
  const rad = (angulo * Math.PI) / 180;
  const px = S[0] + Math.sin(rad) * dist + dx;
  const pz = S[2] + Math.cos(rad) * dist;
  const py = p.alto + dy + S[1] * 0.15;

  // La mirada: al sujeto con una deriva lenta hacia arriba (nunca completamente fija).
  const look: [number, number, number] = [
    S[0] + dx * 0.4,
    S[1] + 0.12 + 0.1 * t,
    S[2],
  ];

  return { pos: [px, py, pz], look, fov };
}
