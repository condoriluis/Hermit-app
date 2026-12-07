// Las mallas de los sets y del atrezo: una "parte" es una primitiva (caja, cilindro, esfera, plano, cono, toro)
// con color, transform y opcionalmente textura pintada. `Mallas` las dibuja todas; `conTinta` les pone el
// contorno de marcador del estilo.
import { useMemo } from "react";
import * as THREE from "three";
import { useLuz } from "../luces";
import { TINTA } from "../tema";
import { useMaterialPintado, type PinturaOpts } from "../materiales/pintado";

export type V3 = [number, number, number];

export interface Parte {
  geo: "caja" | "cil" | "esf" | "plano" | "cono" | "toro";
  pos: V3;
  args: number[];
  color: string;
  rot?: V3;
  escala?: V3;
  metal?: number;
  rough?: number;
  emisivo?: string;
  emisInt?: number;
  pintura?: PinturaOpts;
  rep?: [number, number];
  /** Recibe sombra de los personajes (suelos, mesas grandes). */
  recibe?: boolean;
}

export function useMatEstandar(color: string, opts: { metal?: number; rough?: number; emisivo?: string; emisInt?: number } = {}) {
  const luz = useLuz();
  return useMemo(() => {
    const c = new THREE.Color(color);
    c.r *= luz.tinte[0]; c.g *= luz.tinte[1]; c.b *= luz.tinte[2];
    return new THREE.MeshStandardMaterial({
      color: c,
      roughness: opts.rough ?? 0.85,
      metalness: opts.metal ?? 0.05,
      ...(opts.emisivo ? { emissive: new THREE.Color(opts.emisivo), emissiveIntensity: opts.emisInt ?? 1 } : {}),
    });
  }, [color, luz.tinte.join(","), opts.metal, opts.rough, opts.emisivo, opts.emisInt]);
}

export function useMatTinta() {
  const luz = useLuz();
  return useMemo(() => {
    const c = new THREE.Color(TINTA);
    c.r *= luz.tinte[0]; c.g *= luz.tinte[1]; c.b *= luz.tinte[2];
    return new THREE.MeshBasicMaterial({ color: c, side: THREE.BackSide });
  }, [luz.tinte.join(",")]);
}

function UnaParte({ p, tinta, tintaMat }: { p: Parte; tinta: boolean; tintaMat: THREE.Material }) {
  const mat = useMatEstandar(p.color, { metal: p.metal, rough: p.rough, emisivo: p.emisivo, emisInt: p.emisInt });
  const pmat = useMaterialPintado(p.pintura ?? { base: p.color, patron: "nada", textura: 0.4 }, p.rep ?? [1, 1]);
  const material = p.pintura ? pmat : mat;
  const geo =
    p.geo === "caja" ? <boxGeometry args={p.args as unknown as [number, number, number]} /> :
    p.geo === "cil" ? <cylinderGeometry args={p.args as unknown as [number, number, number, number]} /> :
    p.geo === "esf" ? <sphereGeometry args={p.args as unknown as [number, number, number]} /> :
    p.geo === "cono" ? <coneGeometry args={p.args as unknown as [number, number, number]} /> :
    p.geo === "toro" ? <torusGeometry args={p.args as unknown as [number, number, number, number, number]} /> :
    <planeGeometry args={p.args as unknown as [number, number]} />;
  return (
    <group position={p.pos} rotation={p.rot ?? [0, 0, 0]} scale={p.escala ?? [1, 1, 1]}>
      {tinta && (
        <mesh scale={1.055} material={tintaMat}>
          {geo}
        </mesh>
      )}
      <mesh material={material} castShadow={!p.recibe} receiveShadow={!!p.recibe || p.geo !== "plano"}>
        {geo}
      </mesh>
    </group>
  );
}

/** Dibuja una lista de partes; `tinta` es por parte si se pasa array, o global. */
export function Mallas({ partes, tinta = false }: { partes: Parte[]; tinta?: boolean | boolean[] }) {
  const tintaMat = useMatTinta();
  return (
    <>
      {partes.map((p, i) => (
        <UnaParte key={i} p={p} tinta={Array.isArray(tinta) ? tinta[i] === true : tinta} tintaMat={tintaMat} />
      ))}
    </>
  );
}

/* ---------- atajos para escribir sets ---------- */
export const c = (x: number, y: number, z: number, color: string, extra: Partial<Parte> = {}): Parte =>
  ({ geo: "caja", pos: [x, y, z], args: [1, 1, 1], color, ...extra });
export const ci = (x: number, y: number, z: number, rt: number, rb: number, h: number, color: string, extra: Partial<Parte> = {}): Parte =>
  ({ geo: "cil", pos: [x, y, z], args: [rt, rb, h, 14], color, ...extra });
export const es = (x: number, y: number, z: number, r: number, color: string, extra: Partial<Parte> = {}): Parte =>
  ({ geo: "esf", pos: [x, y, z], args: [r, 16, 12], color, ...extra });
export const pl = (x: number, y: number, z: number, w: number, h: number, color: string, extra: Partial<Parte> = {}): Parte =>
  ({ geo: "plano", pos: [x, y, z], args: [w, h], color, ...extra });
export const co = (x: number, y: number, z: number, r: number, h: number, color: string, extra: Partial<Parte> = {}): Parte =>
  ({ geo: "cono", pos: [x, y, z], args: [r, h, 14], color, ...extra });
export const to = (x: number, y: number, z: number, r: number, tube: number, color: string, extra: Partial<Parte> = {}): Parte =>
  ({ geo: "toro", pos: [x, y, z], args: [r, tube, 10, 20], color, ...extra });
