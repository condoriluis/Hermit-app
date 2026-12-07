// La biblioteca de poses del estilo, en unidades de cabeza (el diámetro de la cabeza es 1). El esqueleto se
// define relativo al centro del cuerpo: hombros en [±0,48, 0,35], caderas en [±0,2, −0,45], cabeza a 1,05 arriba.
// Cada pose son los destinos de los cuatro miembros (fin = mano/pie, ctrl = codo/rodilla) más el offset, la
// inclinación y el squash del cuerpo y la posición de la cabeza. Las poses con `ciclo` se animan solas.

export interface Miembro {
  fin: [number, number];
  ctrl: [number, number];
}

export interface PoseParams {
  /** Offset del cuerpo respecto a su sitio [x, y] en H. */
  cx: number;
  cy: number;
  /** Inclinación del cuerpo en radianes (positivo = cae a la derecha). */
  ct: number;
  /** Compresión vertical del cuerpo entero (1 = normal; <1 = agachado). */
  sq: number;
  /** Posición de la cabeza relativa al cuerpo [x, y] y su inclinación. */
  hx: number;
  hy: number;
  ht: number;
  bL: Miembro;
  bR: Miembro;
  pL: Miembro;
  pR: Miembro;
}

export interface PoseDef {
  params: PoseParams;
  /** "camina": balanceo cíclico de piernas y brazos. "cava": alterna dos golpes de pala. "flota": deriva en z. */
  ciclo?: "camina" | "cava" | "flota";
}

const M = (fx: number, fy: number, cx: number, cy: number): Miembro => ({ fin: [fx, fy], ctrl: [cx, cy] });

/** De pie: brazos a los lados, piernas rectas ligeramente abiertas. */
const DE_PIE: PoseParams = {
  cx: 0, cy: 0, ct: 0, sq: 1, hx: 0, hy: 0, ht: 0,
  bL: M(-0.68, -0.32, -0.74, 0.02),
  bR: M(0.68, -0.32, 0.74, 0.02),
  pL: M(-0.2, -1.42, -0.26, -0.92),
  pR: M(0.2, -1.42, 0.26, -0.92),
};

export const POSES: Record<string, PoseDef> = {
  "de-pie": { params: DE_PIE },

  "mano-cadera": {
    params: {
      ...DE_PIE,
      bR: M(0.52, 0.28, 0.72, 0.42),
      bL: M(-0.66, -0.3, -0.76, 0.0),
      ht: -0.08,
    },
  },

  "brazos-cruzados": {
    params: {
      ...DE_PIE,
      bL: M(0.22, 0.18, -0.15, 0.5),
      bR: M(-0.22, 0.1, 0.15, 0.55),
      hx: 0.05, ht: 0.06,
    },
  },

  senala: {
    params: {
      ...DE_PIE,
      bR: M(0.85, 0.75, 0.95, 0.2),
      pL: M(-0.28, -1.42, -0.34, -0.9),
      hx: -0.08, ht: -0.1,
    },
  },

  encoge: {
    params: {
      ...DE_PIE,
      cy: 0.08, sq: 0.97,
      bL: M(-0.95, 0.15, -1.0, -0.35),
      bR: M(0.95, 0.15, 1.0, -0.35),
      hx: 0.1, hy: 0.08, ht: 0.18,
    },
  },

  saluda: {
    params: {
      ...DE_PIE,
      bR: M(0.8, 0.8, 0.85, 0.25),
      bL: M(-0.66, -0.32, -0.74, 0.02),
      hx: -0.06, ht: -0.12,
    },
  },

  "tapa-cara": {
    params: {
      ...DE_PIE,
      bR: M(0.18, 0.72, 0.5, 0.55),
      cx: 0.06, ct: 0.1, ht: 0.22,
    },
  },

  apoya: {
    params: {
      ...DE_PIE,
      cx: 0.18, ct: 0.16, sq: 0.94,
      bL: M(0.55, -0.5, 0.8, -0.1),
      bR: M(0.62, -0.45, 0.85, -0.05),
      pL: M(-0.4, -1.4, -0.45, -0.85),
      ht: 0.1,
    },
  },

  sentado: {
    params: {
      cx: 0, cy: -0.5, ct: 0, sq: 0.95, hx: 0, hy: 0.1, ht: 0,
      bL: M(-0.48, -0.3, -0.6, 0.05),
      bR: M(0.48, -0.3, 0.6, 0.05),
      pL: M(-0.26, -0.95, -0.45, -0.45),
      pR: M(0.26, -0.95, 0.45, -0.45),
    },
  },

  gatea: {
    params: {
      cx: -0.15, cy: -0.85, ct: -1.25, sq: 0.9, hx: 0.15, hy: 0.1, ht: 0.15,
      bL: M(-0.55, -0.55, -0.75, -0.2),
      bR: M(-0.5, -0.5, -0.7, -0.15),
      pL: M(0.6, 0.35, 0.7, 0.0),
      pR: M(0.55, 0.4, 0.65, 0.05),
    },
  },

  cava: {
    params: {
      cx: 0.1, cy: -0.5, ct: 0.35, sq: 0.85, hx: 0.1, hy: -0.05, ht: 0.1,
      bL: M(0.6, 0.1, 0.5, -0.4),
      bR: M(0.85, 0.55, 0.6, -0.1),
      pL: M(-0.35, -0.95, -0.4, -0.5),
      pR: M(0.3, -0.95, 0.4, -0.5),
    },
    ciclo: "cava",
  },

  carga: {
    params: {
      cx: 0, cy: -0.15, ct: 0.08, sq: 0.9, hx: 0, hy: 0.1, ht: 0,
      bL: M(-0.2, 0.45, -0.1, 0.1),
      bR: M(0.2, 0.45, 0.1, 0.1),
      pL: M(-0.3, -1.3, -0.38, -0.75),
      pR: M(0.3, -1.3, 0.38, -0.75),
    },
  },

  celular: {
    params: {
      ...DE_PIE,
      bL: M(-0.15, 0.6, -0.1, 0.35),
      bR: M(0.15, 0.6, 0.1, 0.35),
      hx: 0.08, hy: 0.15, ht: 0.06,
    },
  },

  bebe: {
    params: {
      ...DE_PIE,
      bR: M(0.12, 0.68, 0.35, 0.45),
      bL: M(-0.66, -0.32, -0.74, 0.02),
      ht: -0.12,
    },
  },

  "duerme-flota": {
    params: {
      cx: 0, cy: 0.55, ct: -1.45, sq: 0.95, hx: 0.1, hy: 0.05, ht: 0.1,
      bL: M(-0.4, 0.3, -0.6, 0.1),
      bR: M(0.45, 0.25, 0.6, 0.05),
      pL: M(-0.1, 0.5, -0.2, 0.1),
      pR: M(0.15, 0.45, 0.25, 0.05),
    },
    ciclo: "flota",
  },

  salta: {
    params: {
      ...DE_PIE,
      cy: 0.25, sq: 1.05,
      bL: M(-0.85, 0.5, -0.9, 0.0),
      bR: M(0.85, 0.5, 0.9, 0.0),
      pL: M(-0.3, -1.1, -0.35, -0.6),
      pR: M(0.3, -1.1, 0.35, -0.6),
    },
  },

  zambulle: {
    params: {
      cx: 0.1, cy: 0.4, ct: 1.3, sq: 0.95, hx: -0.15, hy: 0.1, ht: -0.1,
      bL: M(-0.7, 0.6, -0.8, 0.2),
      bR: M(0.75, 0.55, 0.85, 0.15),
      pL: M(0.2, 0.4, 0.3, 0.0),
      pR: M(0.3, 0.35, 0.4, -0.05),
    },
  },

  grita: {
    params: {
      ...DE_PIE,
      cy: 0.05,
      bR: M(0.7, 0.85, 0.8, 0.3),
      bL: M(-0.7, 0.85, -0.8, 0.3),
      ht: -0.15,
    },
  },

  espiar: {
    params: {
      cx: -0.1, cy: -0.35, ct: 0.15, sq: 0.88, hx: 0.25, hy: 0.05, ht: 0.1,
      bL: M(-0.7, -0.3, -0.78, 0.0),
      bR: M(0.55, -0.4, 0.65, -0.05),
      pL: M(-0.32, -1.1, -0.38, -0.55),
      pR: M(0.25, -1.1, 0.33, -0.55),
    },
  },

  camina: {
    params: {
      ...DE_PIE,
      bL: M(-0.7, -0.3, -0.78, 0.0),
      bR: M(0.7, -0.3, 0.78, 0.0),
      pL: M(-0.22, -1.4, -0.3, -0.85),
      pR: M(0.22, -1.4, 0.3, -0.85),
    },
    ciclo: "camina",
  },
};

/** La pose de respaldo si el nombre no existe. */
export function poseDe(nombre: string): PoseDef {
  return POSES[nombre] ?? POSES["de-pie"];
}

/** Copia profunda de params para interpolar. */
export function copiaParams(p: PoseParams): PoseParams {
  return {
    ...p,
    bL: { ...p.bL, fin: [...p.bL.fin], ctrl: [...p.bL.ctrl] },
    bR: { ...p.bR, fin: [...p.bR.fin], ctrl: [...p.bR.ctrl] },
    pL: { ...p.pL, fin: [...p.pL.fin], ctrl: [...p.pL.ctrl] },
    pR: { ...p.pR, fin: [...p.pR.fin], ctrl: [...p.pR.ctrl] },
  };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpM = (a: Miembro, b: Miembro, t: number): Miembro => ({
  fin: [lerp(a.fin[0], b.fin[0], t), lerp(a.fin[1], b.fin[1], t)],
  ctrl: [lerp(a.ctrl[0], b.ctrl[0], t), lerp(a.ctrl[1], b.ctrl[1], t)],
});

/** Mezcla dos poses: t=0 es a, t=1 es b. */
export function mezclaPose(a: PoseParams, b: PoseParams, t: number): PoseParams {
  return {
    cx: lerp(a.cx, b.cx, t), cy: lerp(a.cy, b.cy, t), ct: lerp(a.ct, b.ct, t), sq: lerp(a.sq, b.sq, t),
    hx: lerp(a.hx, b.hx, t), hy: lerp(a.hy, b.hy, t), ht: lerp(a.ht, b.ht, t),
    bL: lerpM(a.bL, b.bL, t), bR: lerpM(a.bR, b.bR, t),
    pL: lerpM(a.pL, b.pL, t), pR: lerpM(a.pR, b.pR, t),
  };
}
