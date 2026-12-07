// Los efectos del estilo: polvo en el aire, chispas, billetes que caen, escombros, humo y hojas. Todo es
// determinista: cada partícula tiene semilla y su movimiento es una función del cuadro — nada de azar en vivo.
import { useMemo, type ReactElement } from "react";
import * as THREE from "three";
import { useCurrentFrame, useVideoConfig } from "remotion";
import { azar } from "./mundo/util";

interface Part {
  semilla: number;
  x: number; y: number; z: number;
  vx: number; vy: number; vz: number;
  tam: number; giro: number; velGiro: number;
}

function partida(tipo: string, n: number, semilla: number): Part[] {
  const rand = azar(semilla);
  const out: Part[] = [];
  for (let i = 0; i < n; i++) {
    out.push({
      semilla: rand(),
      x: (rand() - 0.5) * 3,
      y: rand() * 2.2,
      z: (rand() - 0.5) * 1.5,
      vx: (rand() - 0.5) * (tipo === "chispas" ? 1.6 : 0.3),
      vy: rand() * (tipo === "chispas" ? 2.4 : 0.4) + 0.1,
      vz: (rand() - 0.5) * 0.5,
      tam: 0.02 + rand() * (tipo === "dinero" ? 0.09 : 0.06),
      giro: rand() * Math.PI * 2,
      velGiro: (rand() - 0.5) * 6,
    });
  }
  return out;
}

/** Polvo: motas lentas a la deriva en un volumen delante de la escena. */
export function Polvo({ semilla = 1 }: { semilla?: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const pts = useMemo(() => partida("polvo", 90, semilla), [semilla]);
  const pos = useMemo(() => {
    const a = new Float32Array(pts.length * 3);
    pts.forEach((p, i) => {
      a[i * 3] = p.x + Math.sin(t * 0.4 + p.semilla * 9) * 0.25;
      a[i * 3 + 1] = p.y + Math.sin(t * 0.3 + p.semilla * 7) * 0.2 + t * 0.02;
      a[i * 3 + 2] = p.z + Math.cos(t * 0.35 + p.semilla * 5) * 0.2;
    });
    return a;
  }, [pts, t]);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, [pos]);
  return (
    <points geometry={geo}>
      <pointsMaterial size={0.035} color="#e8dcc8" transparent opacity={0.5} sizeAttenuation depthWrite={false} />
    </points>
  );
}

/** Chispas: puntos brillantes que suben y se apagan. */
export function Chispas({ semilla = 1, color = "#ffd84a" }: { semilla?: number; color?: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const pts = useMemo(() => partida("chispas", 42, semilla), [semilla]);
  const pos = useMemo(() => {
    const a = new Float32Array(pts.length * 3);
    pts.forEach((p, i) => {
      const vida = (t * (0.7 + p.semilla * 0.6) + p.semilla * 3) % 1.4;
      a[i * 3] = p.x + p.vx * vida * 2;
      a[i * 3 + 1] = p.y + p.vy * vida - 1.4 * vida * vida;
      a[i * 3 + 2] = p.z + p.vz * vida;
    });
    return a;
  }, [pts, t]);
  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    return g;
  }, [pos]);
  return (
    <points geometry={geo}>
      <pointsMaterial size={0.05} color={color} transparent opacity={0.95} sizeAttenuation depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

/** Dinero: billetes verdes que caen ondeando. */
export function Dinero({ semilla = 1 }: { semilla?: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const pts = useMemo(() => partida("dinero", 14, semilla), [semilla]);
  return (
    <group>
      {pts.map((p, i) => {
        const caída = (t * (0.5 + p.semilla * 0.4) + p.semilla * 2) % 2.4;
        const x = p.x + Math.sin(t * 1.4 + p.semilla * 8) * 0.3 + caída * p.vx;
        const y = Math.max(0.03, p.y + 1.8 - caída * 0.9);
        const z = p.z + Math.cos(t * 1.1 + p.semilla * 6) * 0.25;
        return (
          <mesh key={i} position={[x, y, z]} rotation={[Math.sin(t * 3 + i) * 0.6, p.giro + t * p.velGiro, Math.cos(t * 2.4 + i) * 0.5]}>
            <planeGeometry args={[p.tam * 2.2, p.tam]} />
            <meshBasicMaterial color="#4a9a3a" side={THREE.DoubleSide} />
          </mesh>
        );
      })}
    </group>
  );
}

/** Escombros: esquirlas que salen volando con gravedad. */
export function Escombros({ semilla = 1, color = "#8a7a68" }: { semilla?: number; color?: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const pts = useMemo(() => partida("escombros", 16, semilla), [semilla]);
  return (
    <group>
      {pts.map((p, i) => {
        const tt = Math.min(t, 1.6);
        const x = p.x + p.vx * tt * 3;
        const y = Math.max(0.02, p.y + p.vy * tt * 1.6 - 2.2 * tt * tt);
        const z = p.z + p.vz * tt * 2;
        return (
          <mesh key={i} position={[x, y, z]} rotation={[t * p.velGiro, p.giro + t * 3, 0]}>
            <boxGeometry args={[p.tam, p.tam * 0.6, p.tam * 0.8]} />
            <meshStandardMaterial color={color} roughness={0.9} />
          </mesh>
        );
      })}
    </group>
  );
}

/** Humo: bocanadas grises que suben y se desvanecen. */
export function Humo({ semilla = 1, color = "#9aa0a8" }: { semilla?: number; color?: string }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const pts = useMemo(() => partida("humo", 12, semilla), [semilla]);
  return (
    <group>
      {pts.map((p, i) => {
        const ciclo = (t * 0.4 + p.semilla * 2) % 2.2;
        const alpha = Math.max(0, 0.4 * (1 - ciclo / 2.2));
        return (
          <mesh key={i} position={[p.x + ciclo * 0.3 * p.vx * 3, p.y + ciclo * 0.8, p.z]}>
            <circleGeometry args={[0.15 + ciclo * 0.3, 10]} />
            <meshBasicMaterial color={color} transparent opacity={alpha} depthWrite={false} />
          </mesh>
        );
      })}
    </group>
  );
}

/** Hojas: hojas secas que caen en remolino (exteriores). */
export function Hojas({ semilla = 1 }: { semilla?: number }) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const pts = useMemo(() => partida("hojas", 16, semilla), [semilla]);
  const colores = ["#c8a03a", "#b07830", "#a06828", "#d8b050"];
  return (
    <group>
      {pts.map((p, i) => {
        const caída = (t * (0.4 + p.semilla * 0.35) + p.semilla * 3) % 3;
        const x = p.x * 2 + Math.sin(t * 1.8 + p.semilla * 9) * 0.5 + caída * 0.3;
        const y = Math.max(0.05, 2.6 - caída * 0.85);
        const z = p.z * 2 + Math.cos(t * 1.4 + p.semilla * 7) * 0.4;
        return (
          <mesh key={i} position={[x, y, z]} rotation={[Math.sin(t * 4 + i) * 0.8, p.giro + t * p.velGiro, Math.cos(t * 3 + i) * 0.7]}>
            <planeGeometry args={[p.tam * 1.6, p.tam]} />
            <meshBasicMaterial color={colores[i % colores.length]} side={THREE.DoubleSide} />
          </mesh>
        );
      })}
    </group>
  );
}

export const FX: Record<string, (p: { semilla: number }) => ReactElement> = {
  polvo: Polvo,
  chispas: Chispas,
  dinero: Dinero,
  escombros: Escombros,
  humo: Humo,
  hojas: Hojas,
};
