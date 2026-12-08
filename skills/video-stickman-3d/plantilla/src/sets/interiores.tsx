// Sets de interior: baño, celda de prisión y sala genérica. Cada uno es un decorado pintado — piso, paredes,
// ventana u opening, atrezo fijo y lámparas prácticas (punto de luz + material emisivo).
import { useMemo } from "react";
import * as THREE from "three";
import { Mallas, c, ci, es, pl, to, type Parte } from "../mundo/mallas";
import type { PinturaOpts } from "../materiales/pintado";
import type { SetProps } from "./index";

type Patron = NonNullable<PinturaOpts["patron"]>;

/** Pared de fondo con ventana opcional (`opts.ventana`: color de lo que se ve fuera). */
function Pared({ ancho = 7, alto = 3.4, z = -2.6, base = "#c8c0b0", patron = "empapelado" as Patron, ventana }: {
  ancho?: number; alto?: number; z?: number; base?: string; patron?: Patron;
  ventana?: string;
}) {
  const partes: Parte[] = [];
  if (ventana) {
    // dos paños + dintel, dejando el hueco de la ventana
    const vw = 1.1, vh = 1.5, vy = 1.7;
    partes.push(pl(-ancho / 2 + (ancho - vw) / 4, alto / 2, z, (ancho - vw) / 2, alto, base, { pintura: { base, patron, textura: 0.55 } }));
    partes.push(pl(ancho / 2 - (ancho - vw) / 4, alto / 2, z, (ancho - vw) / 2, alto, base, { pintura: { base, patron, textura: 0.55, semilla: 3 } }));
    partes.push(pl(0, vy + vh / 2 + (alto - vy - vh) / 2, z, vw, alto - vy - vh, base, { pintura: { base, patron, textura: 0.55, semilla: 5 } }));
    partes.push(pl(0, vy - vh / 2, z, vw, 0.08, base, { pintura: { base, patron, textura: 0.55, semilla: 7 } }));
    // marco y lo que se ve fuera
    partes.push(pl(0, vy, z + 0.02, vw + 0.12, vh + 0.12, "#f0f0ea"));
    partes.push(pl(0, vy, z + 0.05, vw, vh, ventana, { emisivo: ventana, emisInt: 0.9 }));
    partes.push(c(0, vy, z + 0.07, "#f0f0ea", { escala: [0.05, vh, 0.04] }));
    partes.push(c(0, vy, z + 0.07, "#f0f0ea", { escala: [vw, 0.05, 0.04] }));
  } else {
    partes.push(pl(0, alto / 2, z, ancho, alto, base, { pintura: { base, patron, textura: 0.55 } }));
  }
  return <Mallas partes={partes} />;
}

function Piso({ w = 8, d = 6, color = "#9a948a", patron = "baldosa" as Patron, z0 = -2.6 }: {
  w?: number; d?: number; color?: string; patron?: Patron; z0?: number;
}) {
  return (
    <Mallas partes={[
      pl(0, 0, z0 / 2 + 0.4, w, -z0 + 1.2, color, { rot: [-Math.PI / 2, 0, 0], pintura: { base: color, patron, textura: 0.6 }, recibe: true, rep: [w / 1.4, (Math.abs(z0) + 1.2) / 1.4] }),
    ]} />
  );
}

/** Lápara práctica de techo: cordón + pantalla emisiva + punto de luz. */
export function LamparaTecho({ pos = [0, 3.1, 0] as [number, number, number], color = "#ffd84a", intensidad = 1.2 }: {
  pos?: [number, number, number]; color?: string; intensidad?: number;
}) {
  return (
    <group position={pos}>
      <Mallas partes={[ci(0, 0.15, 0, 0.012, 0.012, 0.3, "#2a2a2a"), es(0, -0.05, 0, 0.2, color, { emisivo: color, emisInt: 1.5, escala: [1, 0.7, 1] })]} />
      <pointLight color={color} intensity={intensidad} distance={7} decay={2} position={[0, -0.3, 0]} />
    </group>
  );
}

/**
 * El rayo de luz que entra por la ventana: un cono aditivo que va del hueco al piso, como los haces
 * volumétricos de la referencia. `desde` es el centro de la ventana, `hacia` donde cae en el suelo.
 */
export function RayoVentana({ desde = [0, 1.75, -2.52] as [number, number, number], hacia = [0, 0, -0.7] as [number, number, number], color = "#fff2d8", opacidad = 0.1 }: {
  desde?: [number, number, number]; hacia?: [number, number, number]; color?: string; opacidad?: number;
}) {
  const { pos, quat, alto } = useMemo(() => {
    const a = new THREE.Vector3(...desde);
    const b = new THREE.Vector3(...hacia);
    const dir = a.clone().sub(b).normalize(); // del piso hacia la ventana: el eje +y del cono
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const medio = a.clone().add(b).multiplyScalar(0.5);
    return { pos: medio.toArray() as [number, number, number], quat: q, alto: a.distanceTo(b) };
  }, [desde.join(","), hacia.join(",")]);
  return (
    <group position={pos} quaternion={quat}>
      <mesh renderOrder={5}>
        <coneGeometry args={[1.05, alto, 20, 1, true]} />
        <meshBasicMaterial color={color} transparent opacity={opacidad} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

/** Spot de interrogationorio: una lámpara baja que deja caer un cono de luz. */
export function Foco({ pos = [0, 3.0, 0.6] as [number, number, number], objetivo = [0, 0.8, 0] as [number, number, number] }: {
  pos?: [number, number, number]; objetivo?: [number, number, number];
}) {
  const objetivoObj = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(...objetivo);
    return o;
  }, [objetivo.join(",")]);
  return (
    <group>
      <Mallas partes={[ci(pos[0], pos[1] + 0.1, pos[2], 0.05, 0.08, 0.3, "#1a2028"), es(pos[0], pos[1] - 0.08, pos[2], 0.14, "#f5e6c0", { emisivo: "#ffe9b8", emisInt: 2.2, escala: [1, 0.8, 1] })]} />
      <primitive object={objetivoObj} />
      <spotLight
        position={pos}
        target={objetivoObj}
        color="#ffe9b8"
        intensity={30}
        angle={0.5}
        penumbra={0.6}
        distance={9}
        decay={2}
      />
    </group>
  );
}

/* ==================== BAÑO ==================== */
export function Bano({ opts }: SetProps) {
  const ventana = typeof opts.ventana === "string" ? opts.ventana : "#8ab8e0";
  return (
    <group>
      <Piso color="#b8c4c8" patron="baldosa" />
      <Pared base="#c8d4d8" patron="baldosa" ventana={ventana} />
      {/* paredes laterales, más oscuras */}
      <Mallas partes={[
        pl(-3.4, 1.7, -0.4, 6.4, 3.4, "#a8bcc4", { rot: [0, Math.PI / 2, 0], pintura: { base: "#a8bcc4", patron: "baldosa", textura: 0.5 } }),
        pl(3.4, 1.7, -0.4, 6.4, 3.4, "#a8bcc4", { rot: [0, -Math.PI / 2, 0], pintura: { base: "#a8bcc4", patron: "baldosa", textura: 0.5, semilla: 4 } }),
        // zócalo
        c(0, 0.12, -2.58, "#8a989e", { escala: [7, 0.24, 0.06] }),
        // tubería vertical junto a la ducha
        ci(2.9, 1.5, -2.3, 0.04, 0.04, 3.0, "#7a8894"),
        ci(2.9, 2.9, -2.3, 0.07, 0.07, 0.2, "#5a6470"),
      ]} />
      {/* atrezo fijo del baño */}
      <group position={[-1.4, 0, -1.4]} rotation={[0, 0.35, 0]}>
        <Mallas partes={[
          c(0, 0.42, 0.05, "#f4f4f0", { escala: [0.42, 0.5, 0.55] }),
          c(0, 0.78, -0.18, "#f4f4f0", { escala: [0.46, 0.16, 0.6], rot: [-0.35, 0, 0] }),
          ci(0, 0.12, 0.32, 0.2, 0.24, 0.24, "#e8e8e2"),
          c(0, 0.02, 0.3, "#d8d8d2", { escala: [0.55, 0.04, 0.65] }),
        ]} />
      </group>
      <group position={[1.5, 0, -2.2]}>
        <Mallas partes={[
          c(0, 0.78, 0, "#f4f4f0", { escala: [0.55, 0.14, 0.45] }),
          c(0, 0.4, 0, "#e0e0da", { escala: [0.3, 0.72, 0.32] }),
          ci(0, 1.0, -0.05, 0.025, 0.025, 0.3, "#c8c8c2"),
          c(0, 1.16, -0.08, "#f4f4f0", { escala: [0.16, 0.1, 0.12] }),
          // espejo sobre el lavabo
          pl(0, 1.7, -0.05, 0.7, 0.9, "#9ab4c8", { emisivo: "#4a6a8a", emisInt: 0.25 }),
        ]} />
      </group>
      {/* toalla */}
      <group position={[-2.6, 1.3, -2.55]}>
        <Mallas partes={[c(0, 0, 0, "#7ab8d8", { escala: [0.5, 0.7, 0.03] }), c(0, -0.4, 0.01, "#7ab8d8", { escala: [0.44, 0.1, 0.03] })]} />
      </group>
      <RayoVentana />
      <LamparaTecho pos={[0, 3.15, 0.4]} color="#fff2dd" intensidad={0.9} />
    </group>
  );
}

/* ==================== CELDA ==================== */
export function Celda({ opts }: SetProps) {
  const noche = opts.noche === true;
  return (
    <group>
      <Piso color="#8a8478" patron="suelo" />
      <Pared base={noche ? "#6a6a72" : "#9aa0a8"} patron="bloque" ventana={noche ? "#1a2438" : "#b8d0e8"} />
      {/* rejas en la ventana: barras verticales */}
      <Mallas partes={[
        pl(-3.4, 1.7, -0.4, 6.4, 3.4, "#78828c", { rot: [0, Math.PI / 2, 0], pintura: { base: "#78828c", patron: "bloque", textura: 0.5 } }),
        pl(3.4, 1.7, -0.4, 6.4, 3.4, "#78828c", { rot: [0, -Math.PI / 2, 0], pintura: { base: "#78828c", patron: "bloque", textura: 0.5, semilla: 4 } }),
        // rejas de la ventana (en el hueco, z apenas al frente)
        ...[-0.4, -0.2, 0, 0.2, 0.4].map((dx) => c(dx, 1.7, -1.06, "#3a424c", { escala: [0.05, 1.6, 0.05] })),
        c(0, 2.35, -1.06, "#3a424c", { escala: [1.2, 0.05, 0.05] }),
        c(0, 1.0, -1.06, "#3a424c", { escala: [1.2, 0.05, 0.05] }),
        // litera fija a la izquierda
        c(-2.2, 0.35, -1.8, "#5a6470", { escala: [1.0, 0.08, 2.0] }),
        c(-2.2, 1.35, -1.8, "#5a6470", { escala: [1.0, 0.08, 2.0] }),
        c(-2.68, 0.85, -1.8, "#4a545e", { escala: [0.06, 1.0, 2.0] }),
        c(-1.72, 0.85, -1.8, "#4a545e", { escala: [0.06, 1.0, 2.0] }),
        c(-2.2, 0.42, -1.8, "#8a94a0", { escala: [0.9, 0.12, 1.9], rough: 0.95 }),
        c(-2.2, 1.42, -1.8, "#8a94a0", { escala: [0.9, 0.12, 1.9], rough: 0.95 }),
        c(-2.2, 0.62, -2.65, "#a8b0ba", { escala: [0.8, 0.5, 0.08] }),
        c(-2.2, 1.62, -2.65, "#a8b0ba", { escala: [0.8, 0.5, 0.08] }),
        // pequeño lavabo junto a la puerta
        c(2.6, 0.75, -2.3, "#c8c8c2", { escala: [0.5, 0.1, 0.4] }),
        c(2.6, 0.4, -2.3, "#b0b0aa", { escala: [0.25, 0.7, 0.3] }),
        // poster rasgado
        pl(1.6, 1.9, -2.57, 0.6, 0.85, noche ? "#3a4a6a" : "#d8b84a"),
        // tubo y válvula
        ci(3.1, 1.5, -2.2, 0.05, 0.05, 3.0, "#7a8894"),
        es(2.9, 2.5, -2.2, 0.06, "#c84040"),
      ]} />
      <Foco pos={[0.4, 3.0, 1.2]} objetivo={[0, 0.9, -0.5]} />
      <RayoVentana desde={[0, 1.7, -2.52]} hacia={[0, 0, -0.9]} opacidad={0.07} />
      {/* rendija de luz bajo la puerta, a la derecha */}
      <Mallas partes={[pl(2.4, 0.06, -1.2, 0.9, 0.05, "#ffe9b8", { emisivo: "#ffe9b8", emisInt: 1.8 })]} />
    </group>
  );
}

/* ==================== SALA GENÉRICA ==================== */
export function Sala({ opts }: SetProps) {
  const tono = typeof opts.tono === "string" ? opts.tono : "#d8cfc0";
  return (
    <group>
      <Piso color="#a89078" patron="madera" />
      <Pared base={tono} patron="panel" ventana={opts.sinVentana ? undefined : "#b8d8f0"} />
      <Mallas partes={[
        pl(-3.4, 1.7, -0.4, 6.4, 3.4, "#c8b8a4", { rot: [0, Math.PI / 2, 0], pintura: { base: "#c8b8a4", patron: "panel", textura: 0.5 } }),
        pl(3.4, 1.7, -0.4, 6.4, 3.4, "#c8b8a4", { rot: [0, -Math.PI / 2, 0], pintura: { base: "#c8b8a4", patron: "panel", textura: 0.5, semilla: 4 } }),
        // zócalo
        c(0, 0.1, -2.58, "#8a7a68", { escala: [7, 0.2, 0.06] }),
        // escritorio con monitor y laptop
        c(-1.6, 0.74, -1.9, "#7a5a44", { escala: [1.5, 0.07, 0.75], pintura: { base: "#7a5a44", patron: "madera", textura: 0.6 } }),
        c(-2.25, 0.36, -1.9, "#5a4234", { escala: [0.45, 0.72, 0.65] }),
        c(-0.95, 0.36, -1.9, "#5a4234", { escala: [0.45, 0.72, 0.65] }),
        // monitor
        c(-1.6, 1.15, -2.15, "#2a323c", { escala: [0.85, 0.55, 0.06] }),
        pl(-1.6, 1.15, -2.11, 0.72, 0.4, "#1a2a3a", { emisivo: "#4a8ac8", emisInt: 0.9 }),
        c(-1.6, 0.82, -2.15, "#1a2028", { escala: [0.1, 0.3, 0.08] }),
        // silla
        c(-1.6, 0.46, -1.2, "#7a5a44", { escala: [0.45, 0.06, 0.45] }),
        c(-1.6, 0.75, -1.42, "#7a5a44", { escala: [0.45, 0.55, 0.06] }),
        // estantería a la derecha
        c(2.6, 1.0, -2.3, "#6a4a38", { escala: [0.08, 2.0, 0.4] }),
        c(3.3, 1.0, -2.3, "#6a4a38", { escala: [0.08, 2.0, 0.4] }),
        ...[0, 1, 2, 3].map((f) => c(2.95, 0.25 + f * 0.5, -2.3, "#8a6248", { escala: [1.5, 0.06, 0.42] })),
        // libros de colores
        ...[0, 1, 2, 3, 4, 5].map((i) => c(2.6 + (i % 3) * 0.35, 0.42 + Math.floor(i / 3) * 0.5, -2.3, ["#c84040", "#3a7ac8", "#d8a83a", "#4a9a5a", "#8a5ac8", "#c87a3a"][i], { escala: [0.12, 0.3, 0.3] })),
        // planta
        ci(3.0, 0.18, -0.6, 0.22, 0.17, 0.36, "#a85a3a"),
        es(3.0, 0.62, -0.6, 0.34, "#3a7a3a", { escala: [1, 0.85, 1] }),
        es(3.22, 0.85, -0.55, 0.24, "#4a8a4a", { escala: [1, 0.8, 1] }),
        // cuadro en la pared
        c(-0.2, 2.2, -2.57, "#8a6248", { escala: [0.9, 0.7, 0.05] }),
        pl(-0.2, 2.2, -2.53, 0.76, 0.56, "#c8b8a0"),
        // puerta a la derecha
        c(2.9, 1.05, -2.5, "#6a4a38", { escala: [0.95, 2.1, 0.08], pintura: { base: "#6a4a38", patron: "madera", textura: 0.6 } }),
        es(3.2, 1.0, -2.45, 0.045, "#d8b84a", { metal: 0.7, rough: 0.3 }),
        // reloj de pared
        to(-1.6, 2.45, -2.56, 0.22, 0.03, "#f0ece2"),
        c(-1.6, 2.45, -2.53, "#2a2620", { escala: [0.02, 0.14, 0.01], rot: [0, 0, -0.5] }),
        c(-1.6, 2.45, -2.53, "#2a2620", { escala: [0.1, 0.02, 0.01], rot: [0, 0, 0.9] }),
        // papeles sobre el escritorio
        pl(-1.35, 0.775, -1.85, 0.3, 0.22, "#f2efe8", { rot: [-Math.PI / 2, 0, 0.3] }),
        pl(-1.75, 0.775, -1.95, 0.26, 0.2, "#e8e2d4", { rot: [-Math.PI / 2, 0, -0.2] }),
        // taza junto al teclado
        ci(-1.05, 0.86, -1.75, 0.05, 0.045, 0.12, "#c84040"),
        // cables que bajan del monitor
        ci(-1.15, 1.0, -2.1, 0.015, 0.015, 0.5, "#22262c", { rot: [0.1, 0, 0.15] }),
        // cuadro de aviso junto a la puerta
        pl(1.6, 2.0, -2.57, 0.55, 0.4, "#d8b84a"),
        // alfombra bajo la zona de estar
        es(0.4, 0.012, 0.6, 1.0, "#a85848", { escala: [1.3, 0.02, 0.8], rough: 0.95 }),
        // ventilación de techo
        c(1.4, 3.32, -0.8, "#d8d4c8", { escala: [0.7, 0.04, 0.7] }),
        c(1.4, 3.3, -0.8, "#9a968c", { escala: [0.6, 0.03, 0.6] }),
      ]} />
      <RayoVentana desde={[0, 1.7, -2.52]} hacia={[0.3, 0, -0.6]} />
      <LamparaTecho pos={[0, 3.15, -0.5]} color="#fff2dd" intensidad={1.0} />
      <LamparaTecho pos={[0, 3.15, 1.5]} color="#fff2dd" intensidad={0.8} />
    </group>
  );
}
