import React from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { SALAS, Sala, V3, ROT_SALA, clamp, hash, lienzo, mix, sale } from "./base";
import { Pose, Stickman, cabezaDe, vivo } from "./personaje";
import { InfoSujeto, PlanoCualquiera, Sujetos, camaraPorPlanos } from "./camara";
import { PALABRAS } from "./palabras";

/**
 * EL MUNDO DEL SHORT — aquí se escribe la película.
 *
 * Cada sala en coordenadas LOCALES (se abre hacia +z, el suelo en y = 0); `Mundo` las pone en fila
 * a lo largo de −z con `sala(nombre, <Sala/>)`. Todo depende solo de `t` (segundos): el mismo
 * fotograma siempre da la misma imagen.
 *
 * Para un video nuevo:
 *  1. Una sala por lugar (`SALAS` en src/base.ts tiene seis huecos: tuCocina, hangar, cocina,
 *     taller, calle, hospital — se pueden renombrar). Su componente pinta suelo, paredes y muebles.
 *  2. `estadoX(t)` devuelve la pose de cada personaje y la posición de cada objeto en el segundo t.
 *  3. `sujetos(sala, id, t)` dice a la cámara dónde está cada cosa que un plano puede mirar.
 *  4. `PLANOS` declara el rodaje por nombre: en qué segundo, qué sala, a quién, qué tipo de plano.
 *  5. `TT` lleva un tiempo por cada momento clave (sale de src/palabras.ts).
 *
 * La referencia completa de un short terminado está en `ejemplo/src/mundo.tsx` de esta skill.
 */

/* ═════════════ texturas ═════════════ */
let tex: ReturnType<typeof crearTex> | null = null;
const ruido = (c: CanvasRenderingContext2D, w: number, h: number, n: number, a: number, claro = false) => {
  for (let i = 0; i < n; i++) {
    c.fillStyle = claro ? `rgba(255,255,255,${a * hash(i * 1.7)})` : `rgba(0,0,0,${a * hash(i * 1.7)})`;
    c.fillRect(hash(i * 3.3) * w, hash(i * 5.1) * h, 1 + hash(i) * 3, 1 + hash(i * 9.2) * 3);
  }
};
const crearTex = () => ({
  hormigon: lienzo(512, 512, (c) => {
    c.fillStyle = "#8e9091"; c.fillRect(0, 0, 512, 512);
    ruido(c, 512, 512, 9000, 0.18); ruido(c, 512, 512, 4000, 0.12, true);
    for (let i = 0; i < 18; i++) { c.fillStyle = `rgba(40,40,40,${0.05 + 0.06 * hash(i)})`; c.beginPath(); c.ellipse(hash(i * 2) * 512, hash(i * 7) * 512, 30 + hash(i * 3) * 70, 20 + hash(i * 4) * 40, hash(i) * 3, 0, 7); c.fill(); }
    c.strokeStyle = "rgba(30,30,30,0.45)"; c.lineWidth = 3; c.strokeRect(0, 0, 512, 512);
  }, [6, 5]),
  tablas: lienzo(512, 512, (c) => {
    for (let i = 0; i < 8; i++) { const l = 0.75 + hash(i * 2.2) * 0.25; c.fillStyle = `rgb(${Math.round(120 * l)},${Math.round(84 * l)},${Math.round(52 * l)})`; c.fillRect(0, i * 64, 512, 64); }
    for (let i = 0; i < 260; i++) { c.strokeStyle = `rgba(40,25,10,${0.15 * hash(i)})`; c.beginPath(); const y = hash(i * 3) * 512; c.moveTo(0, y); c.bezierCurveTo(170, y + 4, 340, y - 4, 512, y + 2); c.stroke(); }
    c.fillStyle = "rgba(20,12,6,0.7)"; for (let i = 0; i <= 8; i++) c.fillRect(0, i * 64 - 1, 512, 2);
  }, [4, 4]),
  paredCocina: lienzo(512, 256, (c) => {
    c.fillStyle = "#efe3c4"; c.fillRect(0, 0, 512, 256);
    ruido(c, 512, 256, 2500, 0.05);
    c.fillStyle = "#cfe3d9"; c.fillRect(0, 165, 512, 91);
    c.strokeStyle = "#a9c2b6"; c.lineWidth = 2;
    for (let x = 0; x <= 512; x += 32) { c.beginPath(); c.moveTo(x, 165); c.lineTo(x, 256); c.stroke(); }
    for (let y = 165; y <= 256; y += 30) { c.beginPath(); c.moveTo(0, y); c.lineTo(512, y); c.stroke(); }
    c.fillStyle = "#7da393"; c.fillRect(0, 160, 512, 7);
  }, [3, 1]),
  paredEstudio: lienzo(512, 256, (c) => {
    c.fillStyle = "#4a5148"; c.fillRect(0, 0, 512, 256);
    ruido(c, 512, 256, 3500, 0.14);
    c.fillStyle = "rgba(0,0,0,0.18)"; c.fillRect(0, 200, 512, 56);
    // manchas de pintura seca en la pared
    for (let i = 0; i < 10; i++) {
      c.fillStyle = `rgba(${120 + hash(i * 3) * 100},${90 + hash(i * 7) * 80},40,${0.05 + hash(i) * 0.07})`;
      c.beginPath(); c.ellipse(hash(i * 11) * 512, hash(i * 13) * 200, 12 + hash(i * 5) * 34, 8 + hash(i * 9) * 22, hash(i) * 3, 0, 7); c.fill();
    }
  }, [3, 1]),
});
const T = () => (tex ??= crearTex());

/* ═════════════ piezas de utilería (se reusan en todas las salas) ═════════════ */

/** Caja macisa. Por defecto es un MUEBLE: el revisor avisa si alguien la atraviesa. `decor` = solo adorno. */
const Caja: React.FC<{ p: V3; s: V3; color: number | string; rough?: number; metal?: number; mat?: THREE.Material; rot?: number; nombre?: string; decor?: boolean }> = ({ p, s, color, rough = 0.7, metal = 0, mat, rot = 0, nombre = "mueble", decor = false }) => (
  <mesh position={p} rotation={[0, rot, 0]} castShadow receiveShadow material={mat} userData={decor ? undefined : { solido: nombre }}>
    <boxGeometry args={s} />
    {mat ? null : <meshStandardMaterial color={color} roughness={rough} metalness={metal} />}
  </mesh>
);
const Suelo: React.FC<{ ancho: number; fondo: number; z?: number; map: THREE.Texture; rough?: number; color?: number }> = ({ ancho, fondo, z = 0, map, rough = 0.8, color = 0xffffff }) => (
  <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, z]} receiveShadow>
    <planeGeometry args={[ancho, fondo]} />
    <meshStandardMaterial map={map} roughness={rough} color={color} />
  </mesh>
);
const Pared: React.FC<{ ancho: number; alto: number; z: number; map?: THREE.Texture; color?: number }> = ({ ancho, alto, z, map, color = 0xffffff }) => (
  <mesh position={[0, alto / 2, z]} receiveShadow userData={{ pared: true }}>
    <planeGeometry args={[ancho, alto]} />
    <meshStandardMaterial map={map} color={color} roughness={0.9} />
  </mesh>
);
const Lampara: React.FC<{ p: V3; color?: number; fuerza?: number; dist?: number }> = ({ p, color = 0xffe2b0, fuerza = 22, dist = 14 }) => (
  <group position={p}>
    <Palo2 a={[0, 0, 0]} b={[0, 3, 0]} />
    <mesh castShadow>
      <coneGeometry args={[0.45, 0.35, 24, 1, true]} />
      <meshStandardMaterial color={0x2d3338} side={THREE.DoubleSide} roughness={0.5} metalness={0.5} />
    </mesh>
    <mesh position={[0, -0.1, 0]}>
      <sphereGeometry args={[0.14, 16, 10]} />
      <meshBasicMaterial color={new THREE.Color(color).multiplyScalar(2.5)} toneMapped={false} />
    </mesh>
    <pointLight color={color} intensity={fuerza} distance={dist} decay={1.6} position={[0, -0.4, 0]} />
  </group>
);
const Palo2: React.FC<{ a: V3; b: V3; r?: number }> = ({ a, b, r = 0.02 }) => {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const d = B.clone().sub(A);
  return (
    <mesh position={A.clone().add(B).multiplyScalar(0.5)} quaternion={new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())} castShadow>
      <cylinderGeometry args={[r, r, d.length(), 8]} />
      <meshStandardMaterial color={0x2b2b2b} roughness={0.5} metalness={0.6} />
    </mesh>
  );
};
/** destellos que giran alrededor de un punto (algo «nace») */
const Destellos: React.FC<{ c: V3; t: number; a: number; dur?: number; radio?: number }> = ({ c, t, a, dur = 1.4, radio = 0.7 }) => {
  const u = (t - a) / dur;
  if (u < 0 || u > 1) return null;
  return (
    <group position={c}>
      {Array.from({ length: 16 }, (_, i) => {
        const ang = i * 2.4 + u * 3;
        const r = radio * (0.4 + 0.8 * sale(u, 0, 0.5)) * (0.7 + 0.4 * hash(i));
        const y = (hash(i * 3) - 0.3) * 1.4 + u * 0.8;
        const s = 0.045 * Math.sin(Math.PI * u) * (0.6 + hash(i * 5));
        return (
          <mesh key={i} position={[Math.cos(ang) * r, y, Math.sin(ang) * r]} rotation={[u * 6 + i, u * 4, 0]} scale={s}>
            <octahedronGeometry args={[1, 0]} />
            <meshBasicMaterial color={new THREE.Color(i % 3 ? 0xc6f94d : 0xffffff).multiplyScalar(2.5)} toneMapped={false} />
          </mesh>
        );
      })}
    </group>
  );
};

/* ═════════════ tiempos ═════════════ */
/** Un tiempo por momento clave de la historia (segundos, sale de src/palabras.ts). FIN = fin de la voz + margen. */
export const TT: Record<string, number> = {
  FIN: (PALABRAS[PALABRAS.length - 1]?.[2] ?? 6) + 1.6,
};

/* ═════════════ LA SALA (ejemplo mínimo: cámbiala por las de la historia) ═════════════ */
const PROTA_POS: V3 = [0.3, 0, -3.0];
const MESA_TOP = 0.95;

/** la pose del personaje en el segundo t: posición, giro, cara y a dónde apuntan las manos */
export const estadoProta = (t: number): Pose =>
  vivo({ pos: PROTA_POS, giro: 0.15, inclina: 0.08, cara: "normal", cabeza: { giro: 0.05 } }, t, 1);

const Sala: React.FC<{ t: number }> = ({ t }) => {
  const tx = T();
  const e = estadoProta(t);
  return (
    <group>
      <Suelo ancho={24} fondo={20} z={-2} map={tx.hormigon} rough={0.6} />
      <Pared ancho={24} alto={6} z={-8.6} map={tx.paredCocina} />
      <Caja p={[0, 5.6, -8.55]} s={[24, 0.9, 0.1]} color={0x6e6257} decor />
      <Lampara p={[-5, 5.6, -2]} fuerza={10} dist={11} />
      <Lampara p={[5, 5.6, -2]} fuerza={10} dist={11} />
      {/* mesa de trabajo: el borde queda a ~0,3 m del personaje, sin tocarlo */}
      <Caja p={[0, MESA_TOP / 2 - 0.1, -2.2]} s={[4.6, MESA_TOP - 0.3, 1.1]} color={0x7a5c3e} nombre="mesa" />
      <Caja p={[0, MESA_TOP + 0.02, -2.2]} s={[4.7, 0.06, 1.25]} color={0x8a6a48} nombre="encimera" />
      <Stickman id="prota" tipo="ingeniero" pose={e} />
    </group>
  );
};

/* ═════════════ A QUIÉN MIRA LA CÁMARA ═════════════ */
const actor = (pose: Pose): InfoSujeto => ({ p: cabezaDe(pose), mira: pose.giro + (pose.cabeza?.giro ?? 0) * 0.6, actor: true });
const cosa = (p: V3, tam: number, mira = 0): InfoSujeto => ({ p, tam, mira });
export const sujetos: Sujetos = (sala, id, t) => {
  if (sala === "cocina") {
    if (id === "prota") return actor(estadoProta(t));
    if (id === "mesa") return cosa([0, MESA_TOP + 0.05, -2.2], 1.4, 0);
    if (id === "sala") return cosa([0, 1.6, -4], 5.5, 0);
  }
  throw new Error(`No conozco el sujeto «${id}» en la sala «${sala}»`);
};

/* ═════════════ EL RODAJE ═════════════ */
export const PLANOS: PlanoCualquiera[] = [
  // un plano por frase o sustantivo: cuando la voz dice «mesa», hay plano de la mesa
  { t: 0, sala: "cocina", sujeto: "sala", tipo: "general", mov: "acercar" },
  { t: TT.FIN * 0.35, sala: "cocina", sujeto: "prota", tipo: "medio", angulo: "dcha", mov: "acercar" },
  { t: TT.FIN * 0.7, sala: "cocina", sujeto: "prota", tipo: "primer", angulo: "izq", mov: "quieto" },
];
export const camara = (t: number) => camaraPorPlanos(PLANOS, t, sujetos);

/* ═════════════ luz y entorno ═════════════ */
type Ambiente = { fondo: number; sol: number; solColor: number; hemi: number; niebla: [number, number] };
const AMB: Record<Sala, Ambiente> = {
  tuCocina: { fondo: 0x3c3a36, sol: 2.4, solColor: 0xfff1de, hemi: 0.6, niebla: [18, 45] },
  hangar: { fondo: 0x3b2f25, sol: 2.4, solColor: 0xffe2b8, hemi: 0.55, niebla: [20, 48] },
  cocina: { fondo: 0x35322e, sol: 2.0, solColor: 0xfff0dc, hemi: 0.5, niebla: [20, 48] },
  taller: { fondo: 0x22261f, sol: 0.5, solColor: 0xcfe0ff, hemi: 0.28, niebla: [14, 36] },
  calle: { fondo: 0x0b1330, sol: 0.55, solColor: 0x9aaaff, hemi: 0.22, niebla: [26, 60] },
  hospital: { fondo: 0x8ea3a6, sol: 1.4, solColor: 0xf6fbff, hemi: 0.4, niebla: [20, 50] },
};
/** mezcla del ambiente según dónde mira la cámara */
const ambiente = (z: number, alto: boolean) => {
  const orden = (Object.keys(SALAS) as Sala[]);
  let i = 0;
  while (i < orden.length - 1 && z < SALAS[orden[i + 1]]) i++;
  const a = orden[i], b = orden[Math.min(orden.length - 1, i + 1)];
  const k = a === b ? 0 : clamp((SALAS[a] - z) / (SALAS[a] - SALAS[b]));
  const kk = clamp((k - 0.3) / 0.4);
  const A = AMB[a], B = AMB[b];
  const col = (x: number, y: number) => new THREE.Color(x).lerp(new THREE.Color(y), kk);
  const r = { fondo: col(A.fondo, B.fondo), sol: mix(A.sol, B.sol, kk), solColor: col(A.solColor, B.solColor), hemi: mix(A.hemi, B.hemi, kk), niebla: [mix(A.niebla[0], B.niebla[0], kk), mix(A.niebla[1], B.niebla[1], kk)] as [number, number] };
  if (alto) { r.fondo = new THREE.Color(0x15120f); r.sol = 2.2; r.solColor = new THREE.Color(0xfff0dc); r.hemi = 0.6; r.niebla = [400, 900]; }
  return r;
};

export const Entorno: React.FC = () => {
  const { gl, scene } = useThree();
  React.useMemo(() => {
    const estudio = new THREE.Scene();
    estudio.add(new THREE.Mesh(new THREE.BoxGeometry(24, 14, 24), new THREE.MeshBasicMaterial({ color: 0x4a4540, side: THREE.BackSide })));
    const ventana = (w: number, h: number, p: [number, number, number], f: number, color: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(f), side: THREE.DoubleSide }));
      m.position.set(...p); m.lookAt(0, 0, 0); estudio.add(m);
    };
    ventana(9, 6, [-11, 3, 6], 6, 0xfff1dc);
    ventana(14, 3, [0, 6.8, 0], 1.6, 0xf4f8ff);
    ventana(6, 2, [0, -6.5, 8], 0.5, 0xd9b48a);
    const pm = new THREE.PMREMGenerator(gl);
    scene.environment = pm.fromScene(estudio, 0.02).texture;
    scene.environmentIntensity = 0.5;
    scene.fog = new THREE.Fog(0x000000, 20, 50);
    gl.shadowMap.enabled = true;
    gl.shadowMap.type = THREE.PCFShadowMap;
    gl.toneMapping = THREE.AgXToneMapping;
    gl.toneMappingExposure = 1.2;
  }, [gl, scene]);
  return null;
};

const Luces: React.FC<{ look: THREE.Vector3; amb: ReturnType<typeof ambiente>; alto: boolean }> = ({ look, amb, alto }) => {
  const { scene } = useThree();
  const sol = React.useMemo(() => {
    const l = new THREE.DirectionalLight(0xffffff, 2);
    l.castShadow = true;
    l.shadow.mapSize.set(2048, 2048);
    l.shadow.bias = -0.0004;
    l.shadow.normalBias = 0.02;
    l.shadow.radius = 4;
    return l;
  }, []);
  const hemi = React.useMemo(() => new THREE.HemisphereLight(0xfff1dc, 0x3a2c22, 0.5), []);
  const c = sol.shadow.camera as THREE.OrthographicCamera;
  const ext = alto ? 95 : 9;
  if (c.right !== ext) { c.left = -ext; c.right = ext; c.top = ext; c.bottom = -ext; c.near = 0.5; c.far = alto ? 400 : 45; c.updateProjectionMatrix(); }
  sol.position.set(look.x + (alto ? 60 : 7), look.y + (alto ? 120 : 10), look.z + (alto ? 40 : 4));
  sol.target.position.copy(look);
  sol.target.updateMatrixWorld();
  sol.intensity = amb.sol;
  sol.color.copy(amb.solColor);
  hemi.intensity = amb.hemi;
  scene.background = amb.fondo;
  if (scene.fog instanceof THREE.Fog) { scene.fog.color.copy(amb.fondo); scene.fog.near = amb.niebla[0]; scene.fog.far = amb.niebla[1]; }
  return (
    <>
      <primitive object={sol} />
      <primitive object={sol.target} />
      <primitive object={hemi} />
    </>
  );
};

/* ═════════════ escena completa ═════════════ */
export const Mundo: React.FC<{ t: number; pos: THREE.Vector3; look: THREE.Vector3 }> = ({ t, pos, look }) => {
  const alto = pos.y > 25;
  const amb = ambiente(look.z, alto);
  const cerca = (s: Sala) => alto || Math.abs(SALAS[s] - look.z) < 24 || Math.abs(SALAS[s] - pos.z) < 18;
  return (
    <>
      <Luces look={look} amb={amb} alto={alto} />
      {/* mesa enorme bajo los decorados */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, -30]} receiveShadow>
        <planeGeometry args={[700, 700]} />
        <meshStandardMaterial color={0x221d19} roughness={0.92} />
      </mesh>
      <group position={[0, 0, SALAS.cocina]} rotation={[0, ROT_SALA, 0]} visible={cerca("cocina")}>
        <Sala t={t} />
      </group>
    </>
  );
};
void Destellos; // utilería para cuando algo «nazca» en la historia
