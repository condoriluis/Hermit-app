// Sets grandes: bóveda, calle, interior de nave, espacio exterior y sección de museo. Mismo lenguaje: mallas
// pintadas + lámparas prácticas. El espacio no tiene piso: es vacío con estrellas y la Tierra.
import { useMemo } from "react";
import * as THREE from "three";
import { Mallas, c, ci, es, pl, co, to, type Parte } from "../mundo/mallas";
import { LamparaTecho, Foco } from "./interiores";
import type { SetProps } from "./index";
import { azar } from "../mundo/util";

/* ==================== BÓVEDA ==================== */
export function Boveda({ opts }: SetProps) {
  return (
    <group>
      {/* piso metántico y paredes de bloque */}
      <Mallas partes={[
        pl(0, 0, -0.5, 9, 7.5, "#5a5248", { rot: [-Math.PI / 2, 0, 0], pintura: { base: "#5a5248", patron: "suelo", textura: 0.6 }, recibe: true, rep: [4, 3] }),
        pl(0, 1.9, -3.2, 9, 3.8, "#6a6258", { pintura: { base: "#6a6258", patron: "bloque", textura: 0.65 } }),
        pl(-4.4, 1.9, -0.5, 6.8, 3.8, "#625a50", { rot: [0, Math.PI / 2, 0], pintura: { base: "#625a50", patron: "bloque", textura: 0.65, semilla: 3 } }),
        pl(4.4, 1.9, -0.5, 6.8, 3.8, "#625a50", { rot: [0, -Math.PI / 2, 0], pintura: { base: "#625a50", patron: "bloque", textura: 0.65, semilla: 5 } }),
        // moldura dorada en la parte alta de las paredes
        c(0, 3.6, -3.18, "#8a6a2a", { escala: [9, 0.1, 0.06] }),
        c(-4.38, 3.6, -0.5, "#8a6a2a", { escala: [0.06, 0.1, 6.8] }),
        c(4.38, 3.6, -0.5, "#8a6a2a", { escala: [0.06, 0.1, 6.8] }),
      ]} />
      {/* la puerta de la bóveda, al centro del fondo */}
      <group position={[0, 0, -3.1]}>
        <Mallas partes={[
          c(0, 1.1, 0, "#5a6470", { escala: [1.8, 2.2, 0.35] }),
          es(0, 1.05, 0.2, 0.85, "#8a94a0", { escala: [1, 1, 0.4] }),
          es(0, 1.05, 0.24, 0.62, "#6a7480", { escala: [1, 1, 0.35] }),
          es(0, 1.05, 0.3, 0.18, "#d8b84a", { metal: 0.85, rough: 0.2 }),
          ci(0.62, 1.45, 0.32, 0.05, 0.05, 0.35, "#4a545e", { rot: [0, 0, 0.9] }),
          // bisagras
          ci(-0.95, 1.0, 0.25, 0.06, 0.06, 0.5, "#3a424c"),
          ci(-0.95, 1.5, 0.25, 0.06, 0.06, 0.5, "#3a424c"),
        ]} />
      </group>
      {/* paredes de cajas de depósito a los lados */}
      <group position={[-3.6, 0, -2.6]} rotation={[0, 0.5, 0]}>
        <Mallas partes={[
          c(0, 1.1, 0, "#3a4250", { escala: [2.4, 2.2, 0.4] }),
          ...Array.from({ length: 20 }, (_, i) => {
            const f = Math.floor(i / 5), cc = i % 5;
            return [
              c(-0.85 + cc * 0.42, 0.3 + f * 0.45, 0.22, "#2a323c", { escala: [0.38, 0.38, 0.04] }),
              es(-0.68 + cc * 0.42, 0.3 + f * 0.45, 0.25, 0.025, "#d8b84a", { metal: 0.7, rough: 0.3 }),
            ];
          }).flat(),
        ]} />
      </group>
      <group position={[3.6, 0, -2.6]} rotation={[0, -0.5, 0]}>
        <Mallas partes={[
          c(0, 1.1, 0, "#3a4250", { escala: [2.4, 2.2, 0.4] }),
          ...Array.from({ length: 20 }, (_, i) => {
            const f = Math.floor(i / 5), cc = i % 5;
            return [
              c(-0.85 + cc * 0.42, 0.3 + f * 0.45, 0.22, "#2a323c", { escala: [0.38, 0.38, 0.04] }),
              es(-0.68 + cc * 0.42, 0.3 + f * 0.45, 0.25, 0.025, "#d8b84a", { metal: 0.7, rough: 0.3 }),
            ];
          }).flat(),
        ]} />
      </group>
      {/* mesa de trabajo con lámpara */}
      <group position={[0, 0, -0.6]}>
        <Mallas partes={[
          c(0, 0.74, 0, "#3a4250", { escala: [1.6, 0.07, 0.9], metal: 0.4, rough: 0.5 }),
          c(-0.7, 0.36, 0, "#2a323c", { escala: [0.08, 0.72, 0.8] }),
          c(0.7, 0.36, 0, "#2a323c", { escala: [0.08, 0.72, 0.8] }),
          // lámpara de banco verde
          c(0.4, 0.85, -0.2, "#1a5a3a", { escala: [0.3, 0.4, 0.3] }),
          es(0.4, 1.1, -0.2, 0.14, "#f5e6c0", { emisivo: "#ffd84a", emisInt: 1.4 }),
          // dinero encima
          c(-0.3, 0.8, 0.1, "#3a6230", { escala: [0.4, 0.08, 0.3] }),
          c(-0.28, 0.87, 0.09, "#4a7a3a", { escala: [0.38, 0.07, 0.28], rot: [0, 0.3, 0] }),
        ]} />
        <pointLight position={[0.4, 1.2, -0.2]} color="#ffd84a" intensity={2.2} distance={3.5} decay={2} />
      </group>
      {/* dos focos cálidos sobre la puerta */}
      <Foco pos={[-1.8, 3.1, -1.6]} objetivo={[-0.5, 1.0, -3.0]} />
      <Foco pos={[1.8, 3.1, -1.6]} objetivo={[0.5, 1.0, -3.0]} />
    </group>
  );
}

/* ==================== CALLE ==================== */
export function Calle({ opts }: SetProps) {
  const dia = opts.noche !== true;
  return (
    <group>
      {/* suelo y aceras */}
      <Mallas partes={[
        pl(0, 0, 0, 14, 12, dia ? "#6a7078" : "#3a4048", { rot: [-Math.PI / 2, 0, 0], pintura: { base: dia ? "#6a7078" : "#3a4048", patron: "suelo", textura: 0.5 }, recibe: true, rep: [5, 4] }),
        pl(0, 0.02, -3.2, 14, 2.2, "#8a8f96", { rot: [-Math.PI / 2, 0, 0], pintura: { base: "#8a8f96", patron: "baldosa", textura: 0.5 }, rep: [5, 1] }),
        pl(0, 0.02, 3.4, 14, 2.4, "#8a8f96", { rot: [-Math.PI / 2, 0, 0], pintura: { base: "#8a8f96", patron: "baldosa", textura: 0.5, semilla: 3 }, rep: [5, 1] }),
      ]} />
      {/* fila de edificios al fondo */}
      {[
        { x: -3.4, w: 3.2, h: 3.6, c: "#9aa0ac" }, { x: 0.2, w: 3.6, h: 4.4, c: "#8a90a0" }, { x: 3.8, w: 2.8, h: 3.2, c: "#a0a4ae" },
      ].map((e, i) => (
        <group key={i} position={[e.x, 0, -4.2]}>
          <Mallas partes={[
            c(0, e.h / 2, 0, e.c, { escala: [e.w, e.h, 0.8], pintura: { base: e.c, patron: "bloque", textura: 0.7 } }),
            // ventanas: rejilla emisiva de noche, oscuras de día (patrón fijo por edificio y ventana)
            ...Array.from({ length: Math.floor(e.h / 0.7) * 3 }, (_, j) => {
              const f = Math.floor(j / 3), cc = j % 3;
              const encendida = dia ? false : (j * 7 + i * 3 + f * 11) % 5 === 0;
              return pl(-e.w / 2 + 0.5 + cc * ((e.w - 1) / 2), 0.8 + f * 0.75, 0.42, 0.42, 0.55,
                encendida ? "#ffd88a" : "#2a3440",
                { emisivo: encendida ? "#ffd88a" : "#16202e", emisInt: encendida ? 1.6 : 0.3 });
            }),
            // toldo del primer piso del edificio central
            ...(i === 1 ? [c(0, 2.2, 0.5, "#c85a4a", { escala: [e.w * 0.8, 0.08, 0.9] })] : []),
          ]} />
        </group>
      ))}
      {/* faroles encendidos */}
      {[[-2.6, -1.8], [2.4, -1.6]].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]}>
          <Mallas partes={[
            ci(0, 1.6, 0, 0.05, 0.07, 3.2, "#2a323c"),
            c(0.3, 3.1, 0, "#2a323c", { escala: [0.7, 0.06, 0.06] }),
            es(0.62, 2.95, 0, 0.18, "#f5e6c0", { emisivo: dia ? "#8a94a0" : "#ffd84a", emisInt: dia ? 0.3 : 1.8, escala: [1, 0.8, 1] }),
          ]} />
          {!dia && <pointLight position={[0.62, 2.9, 0]} color="#ffd88a" intensity={3} distance={6} decay={2} />}
        </group>
      ))}
      {/* contenedor como obstáculo */}
      <group position={[-1.8, 0, 1.8]} rotation={[0, 0.3, 0]}>
        <Mallas partes={[
          c(0, 1.3, 0, "#3a7ac8", { escala: [4.0, 2.6, 2.4], pintura: { base: "#3a7ac8", patron: "metal", textura: 0.6 } }),
          ...[-1.8, 0, 1.8].map((dx) => c(dx, 2.72, 0, "#2a5a98", { escala: [0.08, 0.12, 2.5] })),
        ]} />
      </group>
      {/* coche estacionado */}
      <group position={[2.4, 0, 2.2]} rotation={[0, -0.5, 0]}>
        <Mallas partes={[
          c(0, 0.55, 0, "#c84040", { escala: [1.8, 0.55, 0.9], pintura: { base: "#c84040", patron: "metal", textura: 0.4 } }),
          c(0, 1.0, -0.1, "#a83530", { escala: [1.0, 0.5, 0.85] }),
          pl(0.2, 1.02, 0.35, 0.5, 0.25, "#9ab4c8", { emisivo: "#6a9ac8", emisInt: 0.4, rot: [-0.4, 0, 0] }),
          ci(-0.6, 0.32, 0.45, 0.32, 0.32, 0.2, "#1a2028", { rot: [0, 0, Math.PI / 2] }),
          ci(0.6, 0.32, 0.45, 0.32, 0.32, 0.2, "#1a2028", { rot: [0, 0, Math.PI / 2] }),
          ci(-0.6, 0.32, -0.45, 0.32, 0.32, 0.2, "#1a2028", { rot: [0, 0, Math.PI / 2] }),
          ci(0.6, 0.32, -0.45, 0.32, 0.32, 0.2, "#1a2028", { rot: [0, 0, Math.PI / 2] }),
        ]} />
      </group>
      {/* letrero de la calle */}
      <group position={[3.4, 0, -2.8]}>
        <Mallas partes={[
          ci(0, 1.4, 0, 0.04, 0.06, 2.8, "#3a424c"),
          c(0.5, 2.6, 0, "#2a323c", { escala: [1.2, 0.45, 0.07] }),
          pl(0.5, 2.6, 0.04, 1.05, 0.32, dia ? "#3a7ac8" : "#f5c518", { emisivo: dia ? "#3a7ac8" : "#f5c518", emisInt: 0.9 }),
        ]} />
      </group>
      {/* bancos */}
      {[[-3.2, 0.8], [0.4, 2.8]].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]} rotation={[0, i ? 0.4 : -0.3, 0]}>
          <Mallas partes={[
            c(0, 0.45, 0, "#6a4a38", { escala: [1.4, 0.07, 0.45] }),
            c(0, 0.72, -0.2, "#6a4a38", { escala: [1.4, 0.45, 0.07] }),
            c(-0.6, 0.22, 0, "#4a3428", { escala: [0.08, 0.45, 0.4] }),
            c(0.6, 0.22, 0, "#4a3428", { escala: [0.08, 0.45, 0.4] }),
          ]} />
        </group>
      ))}
    </group>
  );
}

/* ==================== NAVE ==================== */
export function Nave({ opts }: SetProps) {
  const alerta = opts.alerta === true;
  return (
    <group>
      {/* piso y paredes metálicas curvadas (aprox con paneles) */}
      <Mallas partes={[
        pl(0, 0, -0.5, 10, 8, "#4a545e", { rot: [-Math.PI / 2, 0, 0], pintura: { base: "#4a545e", patron: "metal", textura: 0.6 }, recibe: true, rep: [4, 3] }),
        pl(0, 1.8, -3.4, 10, 3.6, "#5a6470", { pintura: { base: "#5a6470", patron: "metal", textura: 0.6 } }),
        pl(-4.8, 1.8, -0.5, 7.6, 3.6, "#525c66", { rot: [0, Math.PI / 2, 0], pintura: { base: "#525c66", patron: "metal", textura: 0.6, semilla: 3 } }),
        pl(4.8, 1.8, -0.5, 7.6, 3.6, "#525c66", { rot: [0, -Math.PI / 2, 0], pintura: { base: "#525c66", patron: "metal", textura: 0.6, semilla: 5 } }),
        // techo con vigas
        pl(0, 3.4, -0.5, 10, 8, "#3a424c", { rot: [Math.PI / 2, 0, 0], pintura: { base: "#3a424c", patron: "panel", textura: 0.6 } }),
        ...[-3, -1.5, 0, 1.5, 3].map((x) => c(x, 3.3, -0.5, "#2a323c", { escala: [0.15, 0.2, 7.5] })),
        // tuberías a lo largo del techo
        ci(0, 3.15, -2.9, 0.05, 0.05, 9, "#7a8894", { rot: [0, 0, Math.PI / 2] }),
        ci(0.3, 3.05, -2.9, 0.04, 0.04, 9, "#8a94a0", { rot: [0, 0, Math.PI / 2] }),
      ]} />
      {/* portillos con el espacio fuera */}
      {[[-2.2, 1.6, -3.37], [2.2, 1.6, -3.37]].map(([x, y, z], i) => (
        <group key={i} position={[x, y, z]}>
          <Mallas partes={[
            es(0, 0, 0.02, 0.55, "#8a94a0", { escala: [1, 1, 0.25] }),
            es(0, 0, 0.06, 0.42, "#0a1030", { escala: [1, 1, 0.3], emisivo: "#1a3a6a", emisInt: 0.5 }),
            es(0.18, 0.18, 0.08, 0.08, "#c8d4e0"),
          ]} />
        </group>
      ))}
      {/* literas */}
      <group position={[-3.2, 0, -2.2]} rotation={[0, Math.PI / 2, 0]}>
        <Mallas partes={[
          c(0, 0.4, 0, "#3a4250", { escala: [0.9, 0.08, 2.0] }),
          c(-0.42, 0.75, 0, "#3a4250", { escala: [0.06, 0.8, 2.0] }),
          c(0.42, 0.75, 0, "#3a4250", { escala: [0.06, 0.8, 2.0] }),
          c(0, 0.5, 0, "#c8b088", { escala: [0.8, 0.14, 1.9], rough: 0.95 }),
          c(0, 0.72, -0.8, "#8a8078", { escala: [0.75, 0.4, 0.1] }),
        ]} />
      </group>
      {/* mesa de navegación con pantallas */}
      <group position={[1.2, 0, -2.8]}>
        <Mallas partes={[
          c(0, 0.74, 0, "#3a4250", { escala: [2.2, 0.07, 0.8], metal: 0.3, rough: 0.6 }),
          c(-0.95, 0.36, 0, "#2a323c", { escala: [0.1, 0.72, 0.7] }),
          c(0.95, 0.36, 0, "#2a323c", { escala: [0.1, 0.72, 0.7] }),
          // consolas inclinadas
          pl(-0.5, 1.05, -0.1, 0.7, 0.45, alerta ? "#5a1a1a" : "#16202e", { emisivo: alerta ? "#c84040" : "#3a6aa8", emisInt: alerta ? 1.6 : 0.9, rot: [-0.3, 0, 0] }),
          pl(0.3, 1.05, -0.1, 0.7, 0.45, alerta ? "#5a1a1a" : "#16202e", { emisivo: alerta ? "#c84040" : "#3a6aa8", emisInt: alerta ? 1.6 : 0.9, rot: [-0.3, 0, 0] }),
          pl(0, 1.0, 0.15, 1.6, 0.4, "#101820", { emisivo: alerta ? "#8a2a2a" : "#2a4a7a", emisInt: 0.6, rot: [-0.2, 0, 0] }),
        ]} />
        <pointLight position={[0, 1.6, -0.5]} color={alerta ? "#ff6050" : "#5a9ae0"} intensity={1.6} distance={4} decay={2} />
      </group>
      {/* tubo de oxígeno y extintor */}
      <group position={[4.2, 0, -2.5]}>
        <Mallas partes={[
          ci(0, 0.8, 0, 0.12, 0.12, 1.6, "#c8d4e0"),
          ci(0, 1.7, 0, 0.14, 0.14, 0.08, "#8a94a0"),
          pl(0, 0.8, 0.13, 0.2, 0.3, "#3a7ac8"),
        ]} />
      </group>
      <group position={[-4.2, 0, -1.0]}>
        <Mallas partes={[
          ci(0, 0.3, 0, 0.12, 0.12, 0.6, "#c84040"),
          ci(0, 0.66, 0, 0.05, 0.05, 0.12, "#2a323c"),
          pl(0, 0.45, 0.13, 0.12, 0.2, "#f0f0ea"),
        ]} />
      </group>
      <LamparaTecho pos={[0, 3.2, -1]} color={alerta ? "#ffb0a0" : "#dfeaff"} intensidad={0.9} />
    </group>
  );
}

/* ==================== ESPACIO ==================== */
function Estrellas() {
  const puntos = useMemo(() => {
    const rand = azar(42);
    const pos = new Float32Array(600 * 3);
    for (let i = 0; i < 600; i++) {
      // esfera lejana alrededor del origen
      const th = rand() * Math.PI * 2, ph = Math.acos(rand() * 2 - 1), r = 40;
      pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
      pos[i * 3 + 1] = r * Math.cos(ph);
      pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);
  return (
    <points geometry={puntos}>
      <pointsMaterial size={0.14} color="#cfe0ff" sizeAttenuation={false} transparent opacity={0.9} />
    </points>
  );
}

export function Espacio({ opts }: SetProps) {
  const conTierra = opts.tierra !== false;
  return (
    <group>
      <color attach="background" args={["#05070f"]} />
      <Estrellas />
      {/* la Tierra, grande y abajo-izquierda */}
      {conTierra && (
        <group position={[-6, -3.5, -14]}>
          <mesh>
            <sphereGeometry args={[4.5, 32, 24]} />
            <meshStandardMaterial color="#2a6ab8" roughness={0.7} emissive="#0a1a3a" emissiveIntensity={0.3} />
          </mesh>
          <mesh>
            <sphereGeometry args={[4.52, 32, 24]} />
            <meshBasicMaterial color="#7ab8e8" transparent opacity={0.12} side={THREE.BackSide} />
          </mesh>
          {/* continentes: manchas verdes */}
          {[[-1.5, 1.5, 3.9], [1.8, 0.5, 3.85], [-0.5, -2.0, 3.9], [2.5, -1.5, 3.8]].map(([x, y, z], i) => (
            <mesh key={i} position={[x, y, z]}>
              <sphereGeometry args={[0.9 - i * 0.15, 10, 8]} />
              <meshStandardMaterial color="#3a7a4a" roughness={0.9} />
            </mesh>
          ))}
        </group>
      )}
      {/* plataforma de atraque flotante */}
      <group position={[0, -0.4, 0]}>
        <Mallas partes={[
          c(0, 0, 0, "#5a6470", { escala: [5, 0.25, 4], pintura: { base: "#5a6470", patron: "metal", textura: 0.6 } }),
          c(0, -0.35, 0, "#3a4250", { escala: [4.4, 0.5, 3.4] }),
          // barandilla
          ...[-2.2, -1.1, 0, 1.1, 2.2].map((x) => c(x, 0.55, 1.95, "#8a94a0", { escala: [0.05, 0.7, 0.05] })),
          c(0, 0.9, 1.95, "#8a94a0", { escala: [4.6, 0.05, 0.05] }),
          // panel solar desplegado
          c(-1.5, 0.9, -0.5, "#1a3a6a", { escala: [1.4, 0.04, 0.9], rot: [0, 0.4, 0] }),
          pl(-1.5, 0.93, -0.5, 1.3, 0.8, "#2a5aa8", { rot: [-Math.PI / 2, 0, 0.4] }),
          ci(-1.5, 0.45, -0.5, 0.03, 0.03, 0.9, "#8a94a0", { rot: [0, 0, 0.4] }),
          // antena
          ci(1.8, 0.9, -1.2, 0.02, 0.04, 1.8, "#8a94a0"),
          es(1.8, 1.85, -1.2, 0.08, "#c84040"),
          // tanque de oxígeno
          ci(2.2, 0.5, 0.8, 0.18, 0.18, 1.0, "#c8d4e0"),
          ci(2.2, 1.05, 0.8, 0.2, 0.2, 0.06, "#8a94a0"),
        ]} />
      </group>
      {/* sol: punto de luz fuerte + disco visible */}
      <mesh position={[8, 6, -10]}>
        <sphereGeometry args={[1.4, 20, 16]} />
        <meshBasicMaterial color="#fff4d8" />
      </mesh>
      <directionalLight position={[8, 6, -6]} color="#fff4d8" intensity={2.6} />
      <ambientLight color="#1a2440" intensity={0.4} />
    </group>
  );
}

/* ==================== SECCIÓN (diorama de museo) ==================== */
export function Seccion({ opts }: SetProps) {
  return (
    <group>
      {/* pedestal del diorama */}
      <Mallas partes={[
        pl(0, 0, 0.5, 9, 6, "#3a4250", { rot: [-Math.PI / 2, 0, 0], pintura: { base: "#3a4250", patron: "suelo", textura: 0.5 }, recibe: true, rep: [4, 2.5] }),
        // caja de la sección: fondo + dos lados + borde superior
        pl(0, 1.5, -2.0, 8.4, 3.0, "#6a6258", { pintura: { base: "#6a6258", patron: "bloque", textura: 0.6 } }),
        pl(-4.0, 1.5, -0.5, 4.6, 3.0, "#625a50", { rot: [0, Math.PI / 2, 0], pintura: { base: "#625a50", patron: "bloque", textura: 0.6, semilla: 3 } }),
        pl(4.0, 1.5, -0.5, 4.6, 3.0, "#625a50", { rot: [0, -Math.PI / 2, 0], pintura: { base: "#625a50", patron: "bloque", textura: 0.6, semilla: 5 } }),
        // marco superior
        c(0, 3.02, -0.5, "#8a6248", { escala: [8.4, 0.12, 4.6] }),
        c(-4.0, 3.02, -0.5, "#8a6248", { escala: [0.12, 0.12, 4.6] }),
        c(4.0, 3.02, -0.5, "#8a6248", { escala: [0.12, 0.12, 4.6] }),
      ]} />
      {/* la sección es una lámina pintada que llena la caja (corte de tierra visto de frente) */}
      <Mallas partes={[
        pl(0, 1.45, 1.32, 7.9, 2.7, "#8a7a5a", { pintura: { base: "#8a7a5a", patron: "tierra", textura: 0.8, mugre: 0.3, grietas: true } }),
        // etiqueta del museo
        c(0, 2.6, 1.36, "#f0ead8", { escala: [1.6, 0.4, 0.04] }),
        pl(0, 2.6, 1.39, 1.4, 0.3, "#3a3230"),
        // flecha que señala el túnel
        co(0.9, 1.9, 1.38, 0.12, 0.3, "#c84040", { rot: [0, 0, -Math.PI / 2] }),
        // el túnel cavado en el frente, a la derecha
        es(1.6, 0.7, 1.34, 0.5, "#141a24", { escala: [1.3, 0.8, 0.3] }),
        pl(1.6, 0.7, 1.42, 0.55, 0.42, "#0a1420", { emisivo: "#2a5a9a", emisInt: 0.7 }),
        // rocas y raíces en los estratos
        es(-2.2, 0.5, 0.8, 0.25, "#5a4a3a"),
        es(2.8, 1.4, 0.6, 0.3, "#6a5a48"),
        es(-1.0, 1.9, 0.9, 0.2, "#4a3a2a"),
        es(2.4, 2.3, 0.7, 0.22, "#5a4a3a"),
        // raíces colgando del techo de la sección
        ci(-3.0, 2.4, 0.5, 0.02, 0.02, 0.8, "#4a3a2a", { rot: [0.2, 0, 0.3] }),
        ci(3.2, 2.5, 0.6, 0.02, 0.02, 0.7, "#4a3a2a", { rot: [-0.15, 0, -0.2] }),
        // focos de museo
        ci(-2.5, 3.0, 1.0, 0.03, 0.05, 0.5, "#2a323c", { rot: [0.5, 0, 0] }),
        es(-2.5, 2.85, 1.05, 0.07, "#f5e6c0", { emisivo: "#ffe9b8", emisInt: 2.0 }),
        ci(2.5, 3.0, 1.0, 0.03, 0.05, 0.5, "#2a323c", { rot: [0.5, 0, 0] }),
        es(2.5, 2.85, 1.05, 0.07, "#f5e6c0", { emisivo: "#ffe9b8", emisInt: 2.0 }),
      ]} />
      <FocosSeccion />
    </group>
  );
}

/** Los dos focos de museo de la sección, con sus objetivos declarados. */
function FocosSeccion() {
  const t1 = useMemo(() => { const o = new THREE.Object3D(); o.position.set(-1.5, 1.2, 1.3); return o; }, []);
  const t2 = useMemo(() => { const o = new THREE.Object3D(); o.position.set(1.8, 1.2, 1.3); return o; }, []);
  return (
    <>
      <primitive object={t1} /><primitive object={t2} />
      <spotLight position={[-2.5, 2.9, 1.2]} target={t1} color="#ffe9b8" intensity={14} angle={0.5} penumbra={0.7} distance={7} decay={2} />
      <spotLight position={[2.5, 2.9, 1.2]} target={t2} color="#ffe9b8" intensity={14} angle={0.5} penumbra={0.7} distance={7} decay={2} />
    </>
  );
}
