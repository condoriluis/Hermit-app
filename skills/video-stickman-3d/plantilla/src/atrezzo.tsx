// El kit de atrezo: los objetos del mundo, todos hechos de primitivas pintadas con la receta del estilo.
// Cada prop nace en su centro, mira a +z y se coloca con pos/giro/escala. Los props "héroe" (inodoro, bóveda,
// pala…) llevan contorno de tinta alrededor; el resto va limpio. `anim` les da una acción al entrar el plano y
// `texto` pinta letras en su pantalla o letrero (monitor, pantalla, tv, letrero, poster…).
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useCurrentFrame, useVideoConfig } from "remotion";
import type { PropPlan } from "./director/plan";
import { Mallas, c, ci, es, pl, type Parte } from "./mundo/mallas";
import { rebote } from "./mundo/util";

/** Animaciones de entrada: duran ~1 s desde el inicio del plano. */
function useAnimRef(anim: string | null | undefined) {
  const ref = useRef<THREE.Group>(null);
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  useFrame(() => {
    if (!ref.current) return;
    const k = Math.min(1, t / 0.9);
    let sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0, y = 0;
    switch (anim) {
      case "descarga": rz = Math.sin(t * 30) * 0.02 * (1 - k); break;
      case "late": rx = Math.sin(t * 55) * 0.12 * (1 - k); y = Math.abs(Math.sin(t * 30)) * 0.02 * (1 - k); break;
      case "brilla": sy = 1 + Math.sin(t * 8) * 0.06; break;
      case "cae": if (t < 0.5) { y = (0.5 - t) * 3; ry = t * 6; } break;
      case "aparece": {
        const b = rebote(Math.min(1, t / 0.45));
        sx = sy = sz = Math.max(0.01, b);
        break;
      }
      default: break;
    }
    ref.current.scale.set(sx, sy, sz);
    ref.current.rotation.set(rx, ry, rz);
    ref.current.position.y = y;
  });
  return ref;
}

/** Texto pintado sobre la última parte "plano" del prop (su pantalla o letrero). */
function TextoProp({ parte, texto }: { parte: Parte; texto: string }) {
  const [w, h] = parte.args;
  const tex = useMemo(() => {
    const cv = document.createElement("canvas");
    cv.width = 512;
    cv.height = Math.max(64, Math.round((512 * h) / Math.max(0.01, w)));
    const ctx = cv.getContext("2d")!;
    ctx.fillStyle = "#101820"; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = "#d8ecff";
    ctx.font = `800 ${Math.round(cv.height * 0.4)}px sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    // texto largo: baja el cuerpo o lo parte en dos líneas
    let t = texto.slice(0, 28);
    if (ctx.measureText(t).width > cv.width * 0.9) {
      ctx.font = `800 ${Math.round(cv.height * 0.26)}px sans-serif`;
      t = texto.slice(0, 40);
    }
    ctx.fillText(t, cv.width / 2, cv.height / 2);
    const tx = new THREE.CanvasTexture(cv);
    tx.colorSpace = THREE.SRGBColorSpace;
    return tx;
  }, [texto, w, h]);
  return (
    <group position={parte.pos} rotation={parte.rot ?? [0, 0, 0]} scale={parte.escala ?? [1, 1, 1]}>
      <mesh position={[0, 0, 0.008]}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial map={tex} transparent />
      </mesh>
    </group>
  );
}

/* ---------- el catálogo ---------- */

export const PROPS: Record<string, { tinta: boolean; partes: () => Parte[] }> = {
  // —— baño ——
  inodoro: {
    tinta: true,
    partes: () => [
      c(0, 0.42, 0.05, "#f4f4f0", { escala: [0.42, 0.5, 0.55] }),
      c(0, 0.78, -0.18, "#f4f4f0", { escala: [0.46, 0.16, 0.6], rot: [-0.35, 0, 0] }),
      ci(0, 0.12, 0.32, 0.2, 0.24, 0.24, "#e8e8e2"),
      c(0, 0.02, 0.3, "#d8d8d2", { escala: [0.55, 0.04, 0.65] }),
      pl(0, 0.95, 0.16, 0.34, 0.1, "#8a949e", { rot: [-0.2, 0, 0] }),
    ],
  },
  lavabo: {
    tinta: true,
    partes: () => [
      c(0, 0.78, 0, "#f4f4f0", { escala: [0.55, 0.14, 0.45] }),
      c(0, 0.4, 0, "#e0e0da", { escala: [0.3, 0.72, 0.32] }),
      ci(0, 1.0, -0.05, 0.025, 0.025, 0.3, "#c8c8c2"),
      c(0, 1.16, -0.08, "#f4f4f0", { escala: [0.16, 0.1, 0.12] }),
    ],
  },
  espejo: {
    tinta: false,
    partes: () => [
      pl(0, 0, 0, 0.7, 0.9, "#9ab4c8", { emisivo: "#4a6a8a", emisInt: 0.25 }),
      c(0, -0.52, -0.02, "#8a8a84", { escala: [0.78, 0.06, 0.05] }),
    ],
  },
  ducha: {
    tinta: false,
    partes: () => [
      ci(0, 1.1, -0.3, 0.02, 0.02, 1.4, "#b8bcc2", { rot: [0, 0, 0.4] }),
      ci(0.28, 1.78, -0.3, 0.16, 0.2, 0.08, "#d8dce2"),
      pl(0, 0, -0.55, 0.9, 1.8, "#c8d4dc", { pintura: { base: "#b8c8d4", patron: "baldosa", textura: 0.5 } }),
    ],
  },
  ventana: {
    tinta: false,
    partes: () => [
      c(0, 0, -0.03, "#f0f0ea", { escala: [1.1, 1.3, 0.08] }),
      pl(0, 0, 0.02, 0.86, 1.06, "#8ab8d8", { emisivo: "#8ab8d8", emisInt: 0.7 }),
      c(0, 0, 0.05, "#f0f0ea", { escala: [0.06, 1.1, 0.04] }),
      c(0, 0, 0.05, "#f0f0ea", { escala: [0.9, 0.06, 0.04] }),
    ],
  },
  puerta: {
    tinta: false,
    partes: () => [
      c(0, 1.05, 0, "#7a6248", { escala: [0.95, 2.1, 0.09], pintura: { base: "#7a6248", patron: "madera", textura: 0.6 } }),
      es(0.32, 1.0, 0.08, 0.045, "#d8b84a", { metal: 0.7, rough: 0.3 }),
    ],
  },

  // —— celda / prisión ——
  litera: {
    tinta: true,
    partes: () => [
      c(0, 0.35, 0, "#5a6470", { escala: [1.0, 0.08, 2.0] }),
      c(0, 1.35, 0, "#5a6470", { escala: [1.0, 0.08, 2.0] }),
      c(-0.48, 0.85, 0, "#4a545e", { escala: [0.06, 1.0, 2.0] }),
      c(0.48, 0.85, 0, "#4a545e", { escala: [0.06, 1.0, 2.0] }),
      c(0, 0.42, 0, "#8a94a0", { escala: [0.9, 0.12, 1.9], rough: 0.95 }),
      c(0, 1.42, 0, "#8a94a0", { escala: [0.9, 0.12, 1.9], rough: 0.95 }),
      c(0, 0.62, -0.85, "#a8b0ba", { escala: [0.8, 0.5, 0.08] }),
      c(0, 1.62, -0.85, "#a8b0ba", { escala: [0.8, 0.5, 0.08] }),
    ],
  },
  camastro: {
    tinta: true,
    partes: () => [
      c(0, 0.4, 0, "#3a4250", { escala: [0.9, 0.08, 2.0] }),
      c(-0.42, 0.75, 0, "#3a4250", { escala: [0.06, 0.8, 2.0] }),
      c(0.42, 0.75, 0, "#3a4250", { escala: [0.06, 0.8, 2.0] }),
      c(0, 0.5, 0, "#c8b088", { escala: [0.8, 0.14, 1.9], rough: 0.95 }),
      c(0, 0.72, -0.8, "#8a8078", { escala: [0.75, 0.4, 0.1] }),
    ],
  },
  casillero: {
    tinta: true,
    partes: () => {
      const ps: Parte[] = [c(0, 1.0, 0, "#4a7a9a", { escala: [1.6, 2.0, 0.5] })];
      for (let f = 0; f < 4; f++) for (let c2 = 0; c2 < 3; c2++) {
        ps.push(c(-0.5 + c2 * 0.5, 0.35 + f * 0.45, 0.26, "#3a6a8a", { escala: [0.44, 0.38, 0.03] }));
        ps.push(es(-0.32 + c2 * 0.5, 0.35 + f * 0.45, 0.3, 0.02, "#d8dce2", { metal: 0.6, rough: 0.4 }));
      }
      return ps;
    },
  },
  taquilla: {
    tinta: true,
    partes: () => [
      c(0, 0.9, 0, "#5a7a6a", { escala: [0.6, 1.8, 0.55] }),
      c(0, 1.55, 0.29, "#4a6a5a", { escala: [0.5, 0.06, 0.03] }),
      es(0, 0.95, 0.29, 0.03, "#d8dce2", { metal: 0.6, rough: 0.4 }),
      c(0, 0.25, 0.29, "#3a5a4a", { escala: [0.4, 0.3, 0.02] }),
    ],
  },
  tubo: {
    tinta: false,
    partes: () => [
      ci(0, 1.4, 0, 0.05, 0.05, 2.8, "#7a8894", { rot: [0, 0, Math.PI / 2] }),
      ci(-1.4, 1.4, 0, 0.07, 0.07, 0.3, "#5a6470", { rot: [0, 0, Math.PI / 2] }),
      ci(1.4, 1.4, 0, 0.07, 0.07, 0.3, "#5a6470", { rot: [0, 0, Math.PI / 2] }),
      ci(0, 2.2, 0, 0.04, 0.04, 0.5, "#7a8894"),
      es(0, 2.5, 0, 0.06, "#c84040"),
    ],
  },
  valvula: {
    tinta: true,
    partes: () => [
      ci(0, 0, 0, 0.16, 0.16, 0.1, "#8a5a3a", { rot: [Math.PI / 2, 0, 0] }),
      ci(0, 0, 0.08, 0.05, 0.05, 0.3, "#6a4a2a", { rot: [Math.PI / 2, 0, 0] }),
      c(0, 0.14, 0.08, "#a02828", { escala: [0.3, 0.06, 0.05] }),
    ],
  },

  // —— bóveda / dinero ——
  boveda: {
    tinta: true,
    partes: () => [
      c(0, 1.05, 0, "#5a6470", { escala: [1.5, 2.1, 0.3] }),
      es(0, 1.0, 0.18, 0.75, "#8a94a0", { escala: [1, 1, 0.35] }),
      es(0, 1.0, 0.2, 0.55, "#6a7480", { escala: [1, 1, 0.3] }),
      es(0, 1.0, 0.24, 0.16, "#d8b84a", { metal: 0.8, rough: 0.25 }),
      ci(0.5, 1.35, 0.26, 0.05, 0.05, 0.3, "#4a545e", { rot: [0, 0, 0.8] }),
    ],
  },
  "barras-deposito": {
    tinta: false,
    partes: () => {
      const ps: Parte[] = [c(0, 1.1, 0, "#3a4250", { escala: [2.4, 2.2, 0.4] })];
      for (let f = 0; f < 5; f++) for (let c2 = 0; c2 < 6; c2++) {
        ps.push(c(-0.95 + c2 * 0.38, 0.3 + f * 0.4, 0.22, "#2a323c", { escala: [0.34, 0.34, 0.04] }));
        ps.push(es(-0.78 + c2 * 0.38, 0.3 + f * 0.4, 0.25, 0.025, "#d8b84a", { metal: 0.7, rough: 0.3 }));
      }
      return ps;
    },
  },
  "dinero-bolsa": {
    tinta: true,
    partes: () => [
      es(0, 0.22, 0, 0.24, "#4a7a3a", { escala: [1, 0.9, 0.8] }),
      c(0, 0.48, 0, "#3a6230", { escala: [0.2, 0.1, 0.16] }),
      c(0, 0.3, 0.18, "#d8b84a", { escala: [0.22, 0.14, 0.02], rot: [0, 0, 0.3] }),
    ],
  },
  "dinero-pila": {
    tinta: true,
    partes: () => [
      c(0, 0.04, 0, "#3a6230", { escala: [0.4, 0.08, 0.3] }),
      c(0.02, 0.1, -0.01, "#4a7a3a", { escala: [0.38, 0.07, 0.28], rot: [0, 0.2, 0] }),
      c(-0.01, 0.16, 0.01, "#3a6230", { escala: [0.36, 0.07, 0.26], rot: [0, -0.15, 0] }),
    ],
  },
  mesa: {
    tinta: true,
    partes: () => [
      c(0, 0.74, 0, "#8a6248", { escala: [1.4, 0.07, 0.8], pintura: { base: "#8a6248", patron: "madera", textura: 0.6 } }),
      c(-0.6, 0.36, 0, "#6a4a38", { escala: [0.08, 0.72, 0.7] }),
      c(0.6, 0.36, 0, "#6a4a38", { escala: [0.08, 0.72, 0.7] }),
      c(0, 0.2, -0.3, "#6a4a38", { escala: [1.2, 0.4, 0.06] }),
    ],
  },
  escritorio: {
    tinta: true,
    partes: () => [
      c(0, 0.74, 0, "#7a5a44", { escala: [1.5, 0.07, 0.75], pintura: { base: "#7a5a44", patron: "madera", textura: 0.6 } }),
      c(-0.65, 0.36, 0, "#5a4234", { escala: [0.45, 0.72, 0.65] }),
      c(0.65, 0.36, 0, "#5a4234", { escala: [0.45, 0.72, 0.65] }),
      c(0, 0.36, 0, "#6a503e", { escala: [0.5, 0.6, 0.6] }),
      es(0.3, 0.82, -0.1, 0.09, "#3a4250"),
      pl(-0.3, 1.05, -0.15, 0.5, 0.32, "#2a3440", { emisivo: "#4a7ab8", emisInt: 0.5, rot: [-0.15, 0, 0] }),
    ],
  },
  silla: {
    tinta: true,
    partes: () => [
      c(0, 0.46, 0, "#7a5a44", { escala: [0.45, 0.06, 0.45] }),
      c(0, 0.75, -0.2, "#7a5a44", { escala: [0.45, 0.55, 0.06] }),
      c(-0.18, 0.22, 0.18, "#5a4234", { rot: [0.3, 0, 0.2] }),
      c(0.18, 0.22, 0.18, "#5a4234", { rot: [0.3, 0, -0.2] }),
      c(-0.18, 0.22, -0.18, "#5a4234", { rot: [-0.3, 0, 0.2] }),
      c(0.18, 0.22, -0.18, "#5a4234", { rot: [-0.3, 0, -0.2] }),
    ],
  },
  cama: {
    tinta: true,
    partes: () => [
      c(0, 0.25, 0, "#6a4a38", { escala: [1.0, 0.3, 2.1] }),
      c(0, 0.48, 0, "#e8e4da", { escala: [0.92, 0.18, 2.0], rough: 0.95 }),
      c(0, 0.55, -0.85, "#4a7a9a", { escala: [0.9, 0.1, 0.5], rough: 0.95 }),
      c(0, 0.62, 0.75, "#f4f0e6", { escala: [0.55, 0.12, 0.35], rough: 0.95 }),
      c(0, 0.5, -1.05, "#6a4a38", { escala: [1.0, 0.7, 0.08] }),
      c(-0.48, 0.35, -1.0, "#5a4234", { escala: [0.06, 0.5, 0.08] }),
      c(0.48, 0.35, -1.0, "#5a4234", { escala: [0.06, 0.5, 0.08] }),
    ],
  },
  estanteria: {
    tinta: true,
    partes: () => {
      const ps: Parte[] = [
        c(-0.7, 1.0, 0, "#6a4a38", { escala: [0.08, 2.0, 0.4] }),
        c(0.7, 1.0, 0, "#6a4a38", { escala: [0.08, 2.0, 0.4] }),
      ];
      for (let f = 0; f < 4; f++) ps.push(c(0, 0.25 + f * 0.5, 0, "#8a6248", { escala: [1.5, 0.06, 0.42], pintura: { base: "#8a6248", patron: "madera", textura: 0.5 } }));
      const colores = ["#c84040", "#3a7ac8", "#d8a83a", "#4a9a5a", "#8a5ac8", "#c87a3a", "#3aa8a0", "#b84a7a"];
      for (let i = 0; i < 8; i++) {
        const f = i % 4;
        ps.push(c(-0.55 + (i % 4) * 0.36, 0.42 + f * 0.5, 0, colores[i], { escala: [0.12, 0.3, 0.3] }));
      }
      return ps;
    },
  },
  archivo: {
    tinta: true,
    partes: () => {
      const ps: Parte[] = [c(0, 0.75, 0, "#5a6470", { escala: [0.9, 1.5, 0.5] })];
      for (let f = 0; f < 4; f++) for (let c2 = 0; c2 < 2; c2++) {
        ps.push(c(-0.22 + c2 * 0.44, 0.35 + f * 0.32, 0.26, "#4a545e", { escala: [0.4, 0.28, 0.03] }));
        ps.push(es(-0.05 + c2 * 0.44, 0.35 + f * 0.32, 0.29, 0.02, "#d8dce2", { metal: 0.6, rough: 0.4 }));
      }
      return ps;
    },
  },
  planta: {
    tinta: false,
    partes: () => [
      ci(0, 0.18, 0, 0.22, 0.17, 0.36, "#a85a3a"),
      es(0, 0.62, 0, 0.34, "#3a7a3a", { escala: [1, 0.85, 1] }),
      es(0.22, 0.85, 0.05, 0.24, "#4a8a4a", { escala: [1, 0.8, 1] }),
      es(-0.2, 0.8, -0.05, 0.22, "#2f6a32", { escala: [1, 0.85, 1] }),
    ],
  },
  cuadro: {
    tinta: true,
    partes: () => [
      c(0, 0, 0, "#8a6248", { escala: [0.9, 0.7, 0.05] }),
      pl(0, 0, 0.03, 0.76, 0.56, "#c8d4e0"),
    ],
  },
  poster: {
    tinta: false,
    partes: () => [
      pl(0, 0, 0, 0.7, 1.0, "#d84a3a"),
      c(0, -0.56, -0.01, "#f0e8d8", { escala: [0.8, 0.06, 0.02] }),
    ],
  },
  "reloj-pared": {
    tinta: true,
    partes: () => [
      es(0, 0, 0.02, 0.28, "#f4f4f0"),
      c(0, 0.1, 0.06, "#231a17", { escala: [0.02, 0.14, 0.02], rot: [0, 0, -0.6] }),
      c(0.12, 0, 0.06, "#231a17", { escala: [0.12, 0.02, 0.02], rot: [0, 0, 0.3] }),
    ],
  },
  "lampara-techo": {
    tinta: false,
    partes: () => [
      ci(0, 0.3, 0, 0.015, 0.015, 0.6, "#3a3a3a"),
      es(0, -0.05, 0, 0.22, "#f5e6c0", { emisivo: "#ffd84a", emisInt: 1.4, escala: [1, 0.75, 1] }),
    ],
  },
  monitor: {
    tinta: true,
    partes: () => [
      c(0, 0.55, 0, "#2a323c", { escala: [0.85, 0.55, 0.06] }),
      pl(0, 0.55, 0.035, 0.72, 0.4, "#1a2a3a", { emisivo: "#4a8ac8", emisInt: 0.9 }),
      c(0, 0.22, 0, "#1a2028", { escala: [0.1, 0.3, 0.08] }),
      c(0, 0.05, 0, "#1a2028", { escala: [0.4, 0.04, 0.3] }),
    ],
  },
  pantalla: {
    tinta: true,
    partes: () => [
      c(0, 1.6, 0, "#2a323c", { escala: [2.2, 1.3, 0.08] }),
      pl(0, 1.6, 0.05, 2.0, 1.1, "#16202e", { emisivo: "#3a6aa8", emisInt: 0.8 }),
      c(0, 0.85, 0, "#4a545e", { escala: [0.15, 0.5, 0.12] }),
      c(0, 0.35, 0, "#4a545e", { escala: [0.8, 0.5, 0.4] }),
    ],
  },
  tv: {
    tinta: true,
    partes: () => [
      c(0, 0.5, 0, "#3a3230", { escala: [0.9, 0.6, 0.4] }),
      pl(0, 0.5, 0.21, 0.7, 0.42, "#203040", { emisivo: "#5a8ac8", emisInt: 0.7 }),
      ci(0, 0.1, 0, 0.03, 0.05, 0.15, "#2a2422"),
      ci(0, 0.1, 0, 0.16, 0.16, 0.04, "#2a2422"),
    ],
  },
  radio: {
    tinta: true,
    partes: () => [
      c(0, 0.2, 0, "#7a4a3a", { escala: [0.5, 0.4, 0.25] }),
      es(0, 0.28, 0.14, 0.08, "#d8b84a", { escala: [1, 1, 0.4] }),
      ci(0.15, 0.3, 0.14, 0.03, 0.03, 0.02, "#3a2a20", { rot: [Math.PI / 2, 0, 0] }),
    ],
  },
  telefono: {
    tinta: true,
    partes: () => [
      c(0, 0.02, 0, "#2a323c", { escala: [0.3, 0.03, 0.2] }),
      c(0, 0.14, 0, "#1a2028", { escala: [0.08, 0.22, 0.08] }),
      pl(0, 0.16, 0.05, 0.16, 0.26, "#0a1420", { emisivo: "#3a6aa8", emisInt: 0.9, rot: [-0.2, 0, 0] }),
    ],
  },
  laptop: {
    tinta: true,
    partes: () => [
      pl(0, 0.3, 0.1, 0.55, 0.36, "#101820", { emisivo: "#3a6aa8", emisInt: 0.8, rot: [-0.25, 0, 0] }),
      c(0, 0.02, 0.02, "#3a4250", { escala: [0.58, 0.03, 0.4] }),
      c(0, -0.01, 0.22, "#2a323c", { escala: [0.58, 0.06, 0.03], rot: [0.25, 0, 0] }),
    ],
  },
  libro: {
    tinta: true,
    partes: () => [
      c(0, 0.05, 0, "#3a5a8a", { escala: [0.4, 0.1, 0.3] }),
      c(0.01, 0.12, 0, "#e8e4da", { escala: [0.38, 0.04, 0.28] }),
      c(0.02, 0.16, 0, "#c84040", { escala: [0.36, 0.04, 0.26] }),
    ],
  },
  taza: {
    tinta: false,
    partes: () => [
      ci(0, 0.07, 0, 0.07, 0.06, 0.14, "#e8e4da"),
      ci(0.09, 0.07, 0, 0.035, 0.035, 0.08, "#e8e4da", { rot: [0, 0, Math.PI / 2] }),
    ],
  },
  papel: {
    tinta: false,
    partes: () => [
      pl(0, 0, 0, 0.3, 0.4, "#f4f0e6", { rot: [-Math.PI / 2, 0, 0.2] }),
      pl(0.02, 0.005, 0.01, 0.28, 0.36, "#e8e4da", { rot: [-Math.PI / 2, 0, -0.1] }),
    ],
  },
  caja: {
    tinta: true,
    partes: () => [
      c(0, 0.25, 0, "#a87a4a", { escala: [0.5, 0.5, 0.5] }),
      c(0, 0.52, 0, "#8a6238", { escala: [0.52, 0.04, 0.52] }),
      c(0, 0.25, 0.26, "#8a6238", { escala: [0.2, 0.3, 0.02] }),
    ],
  },
  maletin: {
    tinta: true,
    partes: () => [
      c(0, 0.16, 0, "#3a3230", { escala: [0.5, 0.3, 0.18] }),
      c(0, 0.34, 0, "#2a2422", { escala: [0.52, 0.05, 0.19] }),
      ci(0, 0.42, 0, 0.02, 0.02, 0.14, "#2a2422", { rot: [0, 0, Math.PI / 2] }),
    ],
  },

  // —— herramientas y objetos de historia ——
  pala: {
    tinta: true,
    partes: () => [
      ci(0, 0.55, 0, 0.025, 0.025, 1.1, "#8a6238", { rot: [0, 0, 0.5] }),
      c(0.42, 0.05, 0, "#5a6470", { escala: [0.3, 0.4, 0.04], rot: [0, 0, 0.5] }),
    ],
  },
  pico: {
    tinta: true,
    partes: () => [
      ci(0, 0.5, 0, 0.025, 0.025, 1.0, "#8a6238", { rot: [0, 0, 0.4] }),
      c(0.4, 0.95, 0, "#5a6470", { escala: [0.34, 0.12, 0.05], rot: [0, 0, 0.4] }),
    ],
  },
  martillo: {
    tinta: true,
    partes: () => [
      ci(0, 0.4, 0, 0.02, 0.02, 0.8, "#8a6238", { rot: [0, 0, 0.3] }),
      c(0.24, 0.78, 0, "#5a6470", { escala: [0.22, 0.14, 0.14], rot: [0, 0, 0.3] }),
    ],
  },
  destornillador: {
    tinta: true,
    partes: () => [
      ci(0, 0.3, 0, 0.018, 0.018, 0.3, "#c84040", { rot: [0, 0, 0.2] }),
      ci(0, 0.62, 0, 0.008, 0.008, 0.45, "#b8bcc2", { metal: 0.7, rough: 0.3, rot: [0, 0, 0.2] }),
    ],
  },
  camara: {
    tinta: true,
    partes: () => [
      c(0, 0.15, 0, "#2a323c", { escala: [0.3, 0.22, 0.2] }),
      ci(0, 0.15, 0.14, 0.09, 0.11, 0.1, "#1a2028", { rot: [Math.PI / 2, 0, 0] }),
      pl(0, 0.15, 0.2, 0.14, 0.14, "#3a6aa8", { emisivo: "#5a9ae0", emisInt: 0.8 }),
    ],
  },
  cctv: {
    tinta: true,
    partes: () => [
      c(0, 0.1, 0, "#f0f0ea", { escala: [0.16, 0.3, 0.16] }),
      c(0, -0.08, 0.1, "#2a323c", { escala: [0.14, 0.12, 0.12] }),
      pl(0, -0.08, 0.17, 0.09, 0.07, "#3a6aa8", { emisivo: "#5a9ae0", emisInt: 1.0 }),
    ],
  },

  // —— calle / exterior ——
  edificio: {
    tinta: false,
    partes: () => [
      c(0, 1.5, 0, "#8a94a8", { escala: [3.0, 3.0, 0.6], pintura: { base: "#8a94a8", patron: "bloque", textura: 0.7 } }),
    ],
  },
  letrero: {
    tinta: true,
    partes: () => [
      c(0, 0, 0, "#2a323c", { escala: [1.4, 0.5, 0.08] }),
      pl(0, 0, 0.05, 1.2, 0.36, "#f5c518", { emisivo: "#f5c518", emisInt: 0.8 }),
      ci(-0.6, -0.45, 0, 0.03, 0.03, 0.9, "#4a545e"),
      ci(0.6, -0.45, 0, 0.03, 0.03, 0.9, "#4a545e"),
    ],
  },
  banco: {
    tinta: true,
    partes: () => [
      c(0, 0.45, 0, "#6a4a38", { escala: [1.6, 0.07, 0.5] }),
      c(0, 0.75, -0.22, "#6a4a38", { escala: [1.6, 0.5, 0.07] }),
      c(-0.7, 0.22, 0, "#4a3428", { escala: [0.08, 0.45, 0.45] }),
      c(0.7, 0.22, 0, "#4a3428", { escala: [0.08, 0.45, 0.45] }),
    ],
  },
  farol: {
    tinta: true,
    partes: () => [
      ci(0, 1.6, 0, 0.05, 0.07, 3.2, "#2a323c"),
      c(0.3, 3.1, 0, "#2a323c", { escala: [0.7, 0.06, 0.06] }),
      es(0.62, 2.95, 0, 0.18, "#f5e6c0", { emisivo: "#ffd84a", emisInt: 1.6, escala: [1, 0.8, 1] }),
      c(0.62, 3.15, 0, "#2a323c", { escala: [0.3, 0.05, 0.3] }),
    ],
  },
  coche: {
    tinta: true,
    partes: () => [
      c(0, 0.55, 0, "#c84040", { escala: [1.8, 0.55, 0.9], pintura: { base: "#c84040", patron: "metal", textura: 0.4 } }),
      c(0, 1.0, -0.1, "#a83530", { escala: [1.0, 0.5, 0.85] }),
      pl(0.2, 1.02, 0.35, 0.5, 0.25, "#9ab4c8", { emisivo: "#6a9ac8", emisInt: 0.3, rot: [-0.4, 0, 0] }),
      ci(-0.6, 0.32, 0.45, 0.32, 0.32, 0.2, "#1a2028", { rot: [0, 0, Math.PI / 2] }),
      ci(0.6, 0.32, 0.45, 0.32, 0.32, 0.2, "#1a2028", { rot: [0, 0, Math.PI / 2] }),
      ci(-0.6, 0.32, -0.45, 0.32, 0.32, 0.2, "#1a2028", { rot: [0, 0, Math.PI / 2] }),
      ci(0.6, 0.32, -0.45, 0.32, 0.32, 0.2, "#1a2028", { rot: [0, 0, Math.PI / 2] }),
    ],
  },
  contenedor: {
    tinta: true,
    partes: () => [
      c(0, 1.3, 0, "#3a7ac8", { escala: [6.0, 2.6, 2.4], pintura: { base: "#3a7ac8", patron: "metal", textura: 0.6 } }),
      c(-2.8, 1.3, 0, "#2a5a98", { escala: [0.1, 2.7, 2.5] }),
      c(2.8, 1.3, 0, "#2a5a98", { escala: [0.1, 2.7, 2.5] }),
    ],
  },

  // —— nave / espacio ——
  portillo: {
    tinta: true,
    partes: () => [
      es(0, 0, 0.05, 0.7, "#8a94a0", { escala: [1, 1, 0.3] }),
      es(0, 0, 0.12, 0.55, "#1a2436", { escala: [1, 1, 0.3], emisivo: "#0a1030", emisInt: 0.4 }),
      es(0.3, 0.3, 0.15, 0.12, "#c8d4e0"),
    ],
  },
  escotilla: {
    tinta: true,
    partes: () => [
      es(0, 0, 0, 0.6, "#8a94a0", { escala: [1, 1, 0.25] }),
      es(0, 0, 0.05, 0.45, "#4a545e", { escala: [1, 1, 0.3] }),
      c(0, 0, 0.1, "#d8b84a", { escala: [0.1, 0.1, 0.06] }),
    ],
  },
  "panel-solar": {
    tinta: true,
    partes: () => [
      c(0, 1.0, 0, "#1a3a6a", { escala: [1.6, 0.05, 1.0] }),
      pl(0, 1.03, 0, 1.5, 0.9, "#2a5aa8", { rot: [-Math.PI / 2, 0, 0] }),
      ci(-0.6, 0.5, 0, 0.04, 0.04, 1.0, "#8a94a0"),
      ci(0.6, 0.5, 0, 0.04, 0.04, 1.0, "#8a94a0"),
    ],
  },
  antena: {
    tinta: true,
    partes: () => [
      ci(0, 0.5, 0, 0.03, 0.05, 1.0, "#8a94a0"),
      es(0, 1.05, 0, 0.12, "#c84040"),
      c(0, 0.85, 0, "#8a94a0", { escala: [0.5, 0.04, 0.04] }),
    ],
  },
  "tubo-oxigeno": {
    tinta: true,
    partes: () => [
      ci(0, 0.8, 0, 0.12, 0.12, 1.6, "#c8d4e0"),
      ci(0, 1.7, 0, 0.14, 0.14, 0.08, "#8a94a0"),
      ci(0, -0.02, 0, 0.14, 0.14, 0.08, "#8a94a0"),
      pl(0, 0.8, 0.13, 0.2, 0.3, "#3a7ac8"),
    ],
  },

  // —— sección / museo ——
  tunel: {
    tinta: true,
    partes: () => [
      c(0, 0.5, 0, "#5a6470", { escala: [1.2, 1.0, 1.5], pintura: { base: "#6a7480", patron: "bloque", textura: 0.6 } }),
      es(0, 0.5, 0.4, 0.5, "#141a24", { escala: [1.2, 1, 0.4] }),
      pl(0, 0.5, 0.62, 0.5, 0.6, "#0a1420", { emisivo: "#2a5a9a", emisInt: 0.5 }),
    ],
  },
};

/** El dispatcher: coloca el prop en el mundo con su animación y su texto en pantalla. */
export function Prop({ p }: { p: PropPlan }) {
  const def = PROPS[p.tipo] ?? PROPS.caja;
  const tinta = p.tinta ?? def.tinta;
  const partes = def.partes();
  const pantalla = p.texto ? [...partes].reverse().find((x) => x.geo === "plano") : undefined;
  const ref = useAnimRef(p.anim);
  return (
    <group position={p.pos} rotation={[0, p.giro, 0]} scale={p.escala}>
      <group ref={ref}>
        <Mallas partes={partes} tinta={partes.map(() => tinta)} />
        {pantalla && p.texto && <TextoProp parte={pantalla} texto={p.texto} />}
      </group>
    </group>
  );
}
