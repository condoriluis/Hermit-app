// El contrato de una máquina del estilo: cada una es un módulo three.js procedural que sabe dibujarse,
// animarse con el tiempo de máquina y declarar sus poses de cámara y anclas para las etiquetas.
import * as THREE from "three";

export interface PoseCam {
  pos: [number, number, number];
  look: [number, number, number];
  fov: number;
}

/** Lo que el director le pasa a la máquina en cada cuadro. */
export interface EstadoMaquina {
  seccion: string; // "gancho" | "buzo" | "capitulo" | "juntos" | "pago" | "rampa" | "real" | "stat" | "loop"
  capitulo: number; // 1..n (0 fuera de capítulos)
  avance: number; // 0..1 dentro de la sección actual
  lento: number; // factor de cámara lenta (1 = velocidad real)
  blur: number; // 0..1: cuánto smear/speed-ring mostrar
  vidrio: number; // objetivo de translúcido de las cáscaras (rayos X)
  chapa: number; // 0..1 flash de la máquina al volver a velocidad real
}

export interface Maquina {
  id: string;
  nombre: string; // "A DRILL" — el sustantivo del título
  statEtiqueta: string; // "MOTOR RPM"
  statValor: string; // "15,360" — se divide entre el factor de lentitud para el LCD
  lentoMax: number; // tope de la escalera (potencia de 2)
  periodo: number; // unidades de tiempo de máquina por ciclo base (para cerrar el loop sin salto):
  // TODA rotación o fase animada con `mt` debe ser un múltiplo entero de la frecuencia base, o el
  // último cuadro no coincidirá con el primero
  /** Construye el grupo 3D dentro de `padre` (usa los materiales del estilo). */
  construir(padre: THREE.Group): void;
  /** Actualiza la pose de cada pieza con `mt` (tiempo de máquina) y el estado del director. */
  animar(mt: number, est: EstadoMaquina): void;
  /** Las anclas de las etiquetas: nombre → Object3D cuyo mundo se proyecta a pantalla. */
  anclas(): Record<string, THREE.Object3D>;
  /** La pose de cámara de cada sección; `cap` = número de capítulo cuando seccion==="capitulo". */
  poses(cap: number): Record<string, PoseCam | ((t: number) => PoseCam)>;
}
