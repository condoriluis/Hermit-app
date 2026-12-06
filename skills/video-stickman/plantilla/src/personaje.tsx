// El stickman: líneas y círculos, nada más. Cada pose es un juego de ángulos y cada acción le suma su movimiento encima
// (caminar, hablar, celebrar). El personaje es el mismo en todo el video y nunca se desfigura: no es una imagen, es
// matemática.
import React from "react";
import { spring, useVideoConfig } from "remotion";

export const ACCIONES = ["habla", "camina", "corre", "senala", "piensa", "celebra", "sorprende", "triste"] as const;
export type Accion = (typeof ACCIONES)[number];

type Pose = {
  /** Inclinación del torso en grados: + se inclina hacia donde mira. */
  inclina: number;
  /** Cabeza en grados: + mira hacia abajo. */
  cabeza: number;
  /** [muslo, pierna] de cada pierna y [brazo, antebrazo] de cada brazo. 0 = colgando, 90 = horizontal al frente,
      180 = arriba; negativo = hacia atrás. */
  piernaL: [number, number];
  piernaR: [number, number];
  brazoL: [number, number];
  brazoR: [number, number];
};

const POSES: Record<string, Pose> = {
  habla: {
    inclina: 3, cabeza: 0,
    piernaL: [6, 4], piernaR: [-4, 10],
    brazoL: [12, 18], brazoR: [20, 30],
  },
  senala: {
    inclina: 5, cabeza: -4,
    piernaL: [10, 6], piernaR: [-8, 12],
    brazoL: [12, 18], brazoR: [95, 8],
  },
  piensa: {
    inclina: -4, cabeza: 22,
    piernaL: [8, 6], piernaR: [-6, 10],
    brazoL: [-18, 95], brazoR: [55, 115],
  },
  celebra: {
    inclina: -3, cabeza: -8,
    piernaL: [12, 18], piernaR: [-10, 22],
    brazoL: [168, 25], brazoR: [172, 20],
  },
  sorprende: {
    inclina: -8, cabeza: -12,
    piernaL: [16, 10], piernaR: [-14, 14],
    brazoL: [125, 15], brazoR: [135, 10],
  },
  triste: {
    inclina: -7, cabeza: 28,
    piernaL: [10, 8], piernaR: [-8, 12],
    brazoL: [25, 35], brazoR: [18, 40],
  },
};

// Caminar y correr no tienen pose quieta: la ponen sus ciclos; el torso queda el de «habla».
const base = POSES.habla;

const rad = (g: number) => (g * Math.PI) / 180;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpPose = (a: Pose, b: Pose, t: number): Pose => ({
  inclina: lerp(a.inclina, b.inclina, t),
  cabeza: lerp(a.cabeza, b.cabeza, t),
  piernaL: [lerp(a.piernaL[0], b.piernaL[0], t), lerp(a.piernaL[1], b.piernaL[1], t)],
  piernaR: [lerp(a.piernaR[0], b.piernaR[0], t), lerp(a.piernaR[1], b.piernaR[1], t)],
  brazoL: [lerp(a.brazoL[0], b.brazoL[0], t), lerp(a.brazoL[1], b.brazoL[1], t)],
  brazoR: [lerp(a.brazoR[0], b.brazoR[0], t), lerp(a.brazoR[1], b.brazoR[1], t)],
});

/** Un punto a `largo` del origen, con `ang` grados desde la vertical hacia el frente (0 abajo, 90 frente, 180 arriba). */
const extremo = (x: number, y: number, largo: number, ang: number): [number, number] => [
  x + largo * Math.sin(rad(ang)),
  y + largo * Math.cos(rad(ang)),
];

// Cada trazo va dos veces: primero un blanco más grueso debajo (el contorno que lo despega del fondo, que a veces es
// oscuro) y encima el negro del stickman.
const TRAZO_FINO = { stroke: "#111", strokeWidth: 8, strokeLinecap: "round" as const, fill: "none" };
const TRAZO = { ...TRAZO_FINO, strokeWidth: 10 };

/**
 * El personaje en el cuadro `f` (cuadro global del video). `accion` es la de la escena que manda; `anterior` la que se
 * va yendo, para que el cambio de pose entre en 12 cuadros en vez de cortar en seco. `entrada` es el cuadro en que
 * llega caminando a su sitio.
 */
export const Personaje: React.FC<{ f: number; accion: Accion; anterior: Accion; entrada: number }> = ({ f, accion, anterior, entrada }) => {
  const { fps } = useVideoConfig();
  const llega = spring({ frame: f - entrada, fps, config: { damping: 16, stiffness: 90 } });

  // Transición de pose: 12 cuadros entre la anterior y la de ahora.
  const mezcla = Math.min(1, Math.max(0, (f - entrada) / 12));
  const quieta = lerpPose(POSES[anterior] ?? base, POSES[accion] ?? base, mezcla * mezcla * (3 - 2 * mezcla));

  // El movimiento propio de cada acción, encima de la pose.
  const paso = f / (accion === "corre" ? 9 : 13); // cuadros por cada media zancada
  const onda = Math.sin(paso * Math.PI * 2);
  const onda2 = Math.sin(paso * Math.PI * 2 + Math.PI);
  let salto = 0;
  let pose: Pose = quieta;

  if (accion === "camina" || accion === "corre") {
    const amp = accion === "corre" ? 42 : 30;
    pose = {
      ...quieta,
      inclina: quieta.inclina + (accion === "corre" ? 10 : 5),
      piernaL: [onda * amp * 0.55, Math.max(0, -onda) * (accion === "corre" ? 55 : 40)],
      piernaR: [onda2 * amp * 0.55, Math.max(0, -onda2) * (accion === "corre" ? 55 : 40)],
      brazoL: [onda2 * amp * 0.4, 20],
      brazoR: [onda * amp * 0.4, 20],
    };
    salto = Math.abs(Math.sin(paso * Math.PI * 2)) * (accion === "corre" ? 10 : 5);
  } else if (accion === "celebra") {
    salto = Math.abs(Math.sin(f * 0.28)) * 34;
    pose = {
      ...quieta,
      piernaL: [10 + onda * 6, 22], piernaR: [-8 - onda2 * 6, 24],
      brazoL: [165 + Math.sin(f * 0.2) * 8, 22], brazoR: [170 - Math.sin(f * 0.2) * 8, 18],
      inclina: quieta.inclina - 4,
    };
  } else if (accion === "habla") {
    // Al hablar: respira, cabecea un poco y el brazo de explicar sube y baja en gestos (~cada segundo y medio).
    const gesto = Math.max(0, Math.sin(f * 0.42)) ** 6 * 46;
    pose = {
      ...quieta,
      inclina: quieta.inclina + Math.sin(f * 0.18) * 1.5,
      cabeza: quieta.cabeza + Math.sin(f * 0.3) * 2.5,
      brazoR: [quieta.brazoR[0] + gesto + Math.sin(f * 0.4) * 3, quieta.brazoR[1]],
      piernaL: [quieta.piernaL[0], quieta.piernaL[1] + Math.sin(f * 0.18) * 2],
    };
  } else if (accion === "sorprende") {
    salto = Math.max(0, 1 - (f - entrada) / 14) * 6; // un brinco hacia arriba al entrar en la escena
  } else if (accion === "triste") {
    pose = { ...quieta, cabeza: quieta.cabeza + Math.sin(f * 0.12) * 2 };
  }

  // Geometría: la cadera en (0,0), el torso sube TORSO con la inclinación, la cabeza encima.
  const TORSO = 76;
  const incl = rad(pose.inclina);
  const cuello: [number, number] = [Math.sin(incl) * TORSO, -Math.cos(incl) * TORSO];
  const cabezaAng = rad(pose.cabeza);
  const cabeza: [number, number] = [
    cuello[0] + Math.sin(incl + cabezaAng * 0.4) * 22,
    cuello[1] - Math.cos(incl + cabezaAng * 0.4) * 22,
  ];
  const hombroL: [number, number] = [cuello[0] - 15 * Math.cos(incl), cuello[1] + 15 * Math.sin(incl)];
  const hombroR: [number, number] = [cuello[0] + 15 * Math.cos(incl), cuello[1] - 15 * Math.sin(incl)];

  const pierna = (caderaX: number, ang: [number, number], largo1 = 40, largo2 = 40) => {
    const rodilla = extremo(caderaX, 0, largo1, ang[0]);
    const pie = extremo(rodilla[0], rodilla[1], largo2, ang[0] + ang[1]);
    return { rodilla, pie };
  };
  const brazo = (hombro: [number, number], ang: [number, number]) => {
    const codo = extremo(hombro[0], hombro[1], 34, ang[0]);
    const mano = extremo(codo[0], codo[1], 30, ang[0] + ang[1]);
    return { codo, mano };
  };

  const pL = pierna(-7, pose.piernaL);
  const pR = pierna(7, pose.piernaR);
  const bL = brazo(hombroL, pose.brazoL);
  const bR = brazo(hombroR, pose.brazoR);

  // Lienzo propio de 200×340: la cadera en (100,190), el suelo en y=332.
  const X = 100, CADERA = 190;
  const px = (p: [number, number]): [number, number] => [p[0] + X, p[1] + CADERA - salto];
  const linea = (k: string, a: [number, number], b: [number, number], fino = false) => {
    const [ax, ay] = px(a), [bx, by] = px(b);
    const w = fino ? 8 : 10;
    return (
      <g key={k}>
        <line x1={ax} y1={ay} x2={bx} y2={by} stroke="#f5f2e8" strokeWidth={w + 6} strokeLinecap="round" opacity={0.9} />
        <line x1={ax} y1={ay} x2={bx} y2={by} stroke="#111" strokeWidth={w} strokeLinecap="round" />
      </g>
    );
  };
  const [cx, cy] = px(cabeza);
  const [nx, ny] = px(cuello);

  const sombra = Math.max(0.35, 1 - Math.min(34, Math.abs(salto)) / 34);
  return (
    <svg viewBox="0 0 200 340" style={{ width: "100%", height: "100%" }}>
      <ellipse cx={X} cy={332} rx={30 * sombra + 12} ry={7} fill="#000" opacity={0.2 * sombra + 0.06} />
      <g opacity={Math.min(1, llega * 1.4)}>
        {/* detrás: pierna y brazo izquierdos */}
        {linea("pL1", [-7, 0], pL.rodilla, true)}
        {linea("pL2", pL.rodilla, pL.pie, true)}
        {linea("bL1", hombroL, bL.codo, true)}
        {linea("bL2", bL.codo, bL.mano, true)}
        {/* torso */}
        <g>
          <line x1={X} y1={CADERA - salto} x2={nx} y2={ny} stroke="#f5f2e8" strokeWidth={16} strokeLinecap="round" opacity={0.9} />
          <line x1={X} y1={CADERA - salto} x2={nx} y2={ny} {...TRAZO} />
        </g>
        {/* delante: pierna y brazo derechos */}
        {linea("pR1", [7, 0], pR.rodilla)}
        {linea("pR2", pR.rodilla, pR.pie)}
        {linea("bR1", hombroR, bR.codo)}
        {linea("bR2", bR.codo, bR.mano)}
        {/* cabeza con dos ojos al frente: también con su contorno claro */}
        <circle cx={cx} cy={cy} r={20} fill="#f5f2e8" opacity={0.9} />
        <circle cx={cx} cy={cy} r={15} fill="#111" />
        <circle cx={cx + 5} cy={cy - 3} r={2.4} fill="#fff" />
        <circle cx={cx + 10} cy={cy - 3} r={2.4} fill="#fff" />
      </g>
    </svg>
  );
};
