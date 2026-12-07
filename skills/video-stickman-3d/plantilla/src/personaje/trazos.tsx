// Los miembros de los personajes: cintas de tinta gruesas que siguen una bezier cuadrática (raíz → control → fin).
// Trazos redondos con extremos redondos, como dibujados a pincel — nunca cilindros 3D.
import { useMemo } from "react";
import * as THREE from "three";
import type { Miembro } from "./poses";

const PASOS = 16;

function bezier(p0: [number, number], p1: [number, number], p2: [number, number], t: number): [number, number] {
  const u = 1 - t;
  return [
    u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
    u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
  ];
}

/** La geometría de la cinta: una tira a lo largo de la curva con ancho constante. */
export function geometriaTrazo(raiz: [number, number], ctrl: [number, number], fin: [number, number], ancho: number): THREE.BufferGeometry {
  const pts: [number, number][] = [];
  for (let i = 0; i <= PASOS; i++) pts.push(bezier(raiz, ctrl, fin, i / PASOS));
  const verts: number[] = [];
  const idx: number[] = [];
  const mitades = ancho / 2;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    const [px, py] = pts[Math.min(i + 1, PASOS)];
    const [qx, qy] = pts[Math.max(i - 1, 0)];
    // perpendicular a la tangente
    let dx = px - qx, dy = py - qy;
    const l = Math.hypot(dx, dy) || 1;
    dx /= l; dy /= l;
    const nx = -dy * mitades, ny = dx * mitades;
    verts.push(x + nx, y + ny, 0.001, x - nx, y - ny, 0.001);
    if (i > 0) {
      const b = i * 2;
      idx.push(b - 2, b - 1, b, b - 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function Trazo({ raiz, m, ancho, material }: { raiz: [number, number]; m: Miembro; ancho: number; material: THREE.Material }) {
  const geo = useMemo(() => geometriaTrazo(raiz, m.ctrl, m.fin, ancho), [raiz[0], raiz[1], m.ctrl[0], m.ctrl[1], m.fin[0], m.fin[1], ancho]);
  return (
    <group>
      <mesh geometry={geo} material={material} />
      {/* extremos redondos */}
      <mesh material={material} position={[raiz[0], raiz[1], 0.001]}>
        <circleGeometry args={[ancho / 2, 12]} />
      </mesh>
      <mesh material={material} position={[m.fin[0], m.fin[1], 0.001]}>
        <circleGeometry args={[ancho / 2 + 0.008, 12]} />
      </mesh>
    </group>
  );
}
