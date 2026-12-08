// El personaje del estilo: figura de tinta 2D (trazos, cabeza hueso, cara pintada) plantada en un mundo 3D.
// Siempre de cara a cámara (billboard en Y), con poses interpoladas, respiración, parpadeos, medias lunas de
// sombra según la luz y props de un vistazo (am-polleta, audífonos, mochila, casco).
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { useCurrentFrame, useVideoConfig } from "remotion";
import type { ActorPlan } from "../director/plan";
import { mezclaPose, copiaParams, poseDe, type PoseParams } from "./poses";
import { caraTextura, cabezaTextura, peloTextura, cuerpoTextura, tintaTinteada } from "./caras";
import { Trazo } from "./trazos";
import { useLuz } from "../luces";
import { TINTA, HUESO } from "../tema";
import { rebote } from "../mundo/util";

/** Centro del cuerpo en unidades de cabeza (pies en y=0, altura total ≈ 3). */
const CUERPO_Y = 1.45;
const ESCALA_H = 0.55; // unidades de cabeza → metros de mundo
const HOMBROS: [number, number][] = [[-0.48, 0.35], [0.48, 0.35]];
const CADERAS: [number, number][] = [[-0.2, -0.45], [0.2, -0.45]];

const EXTRAS_CARA = new Set(["sudor", "rubor", "rayas-estres", "gafas", "bigote", "barba", "antifaz"]);

function formaCuerpo(tipo: string): THREE.Shape {
  const s = new THREE.Shape();
  switch (tipo) {
    case "capsula":
      s.moveTo(-0.34, 0.5);
      s.lineTo(0.34, 0.5);
      s.absarc(0.34, 0, 0.34, -Math.PI / 2, Math.PI / 2, false);
      s.lineTo(-0.34, -0.5);
      s.absarc(-0.34, 0, 0.34, Math.PI / 2, Math.PI * 1.5, false);
      break;
    case "pera":
      s.moveTo(0, 0.52);
      s.bezierCurveTo(0.4, 0.5, 0.56, 0.15, 0.55, -0.15);
      s.bezierCurveTo(0.54, -0.45, 0.3, -0.54, 0, -0.54);
      s.bezierCurveTo(-0.3, -0.54, -0.54, -0.45, -0.55, -0.15);
      s.bezierCurveTo(-0.56, 0.15, -0.4, 0.5, 0, 0.52);
      break;
    case "redondo":
      s.absellipse(0, 0, 0.52, 0.55, 0, Math.PI * 2, false, 0);
      break;
    case "bean":
    default:
      s.moveTo(0, 0.55);
      s.bezierCurveTo(0.4, 0.55, 0.52, 0.32, 0.48, 0.05);
      s.bezierCurveTo(0.45, -0.28, 0.28, -0.52, 0, -0.52);
      s.bezierCurveTo(-0.28, -0.52, -0.45, -0.28, -0.48, 0.05);
      s.bezierCurveTo(-0.52, 0.32, -0.4, 0.55, 0, 0.55);
  }
  return s;
}

/** Textura radial suave para la sombra de la cara (una sola, reutilizada). */
let sombraCv: THREE.CanvasTexture | null = null;
function texturaSombra(): THREE.CanvasTexture {
  if (sombraCv) return sombraCv;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const ctx = cv.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
  g.addColorStop(0, "rgba(20,28,48,0.55)");
  g.addColorStop(0.6, "rgba(20,28,48,0.28)");
  g.addColorStop(1, "rgba(20,28,48,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  sombraCv = new THREE.CanvasTexture(cv);
  return sombraCv;
}

/** Sombra de contacto en el suelo: mancha oscura suave y ancha bajo los pies (los personajes son planos,
 *  no proyectan sombra de verdad; esta los apoya en el mundo como en la referencia). */
let sombraSueloCv: THREE.CanvasTexture | null = null;
function texturaSombraSuelo(): THREE.CanvasTexture {
  if (sombraSueloCv) return sombraSueloCv;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const ctx = cv.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 70, 6, 64, 64, 60);
  g.addColorStop(0, "rgba(15,12,10,0.5)");
  g.addColorStop(0.55, "rgba(15,12,10,0.28)");
  g.addColorStop(1, "rgba(15,12,10,0)");
  ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
  sombraSueloCv = new THREE.CanvasTexture(cv);
  return sombraSueloCv;
}

/** Semilla estable por id de actor, para parpadeos y fase de respiración. */
function semillaDe(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function Personaje({ a }: { a: ActorPlan }) {
  const bill = useRef<THREE.Group>(null);
  const camara = useThree((s) => s.camera);
  const luz = useLuz();
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const semilla = semillaDe(a.id);

  const def = poseDe(a.pose);

  // --- Pose efectiva: mezcla desde la pose anterior durante 5 cuadros, luego los ciclos ---
  const trans = useRef<{ nombre: string; desde: PoseParams; cuadro: number } | null>(null);
  const ultimos = useRef<PoseParams | null>(null);
  if (!trans.current || trans.current.nombre !== a.pose) {
    trans.current = { nombre: a.pose, desde: ultimos.current ?? copiaParams(def.params), cuadro: frame };
  }
  const k = Math.min(1, Math.max(0, (frame - trans.current.cuadro) / 5));
  let params: PoseParams = mezclaPose(trans.current.desde, def.params, rebote(k));
  ultimos.current = params;

  if (def.ciclo === "camina") {
    const va = Math.sin(t * Math.PI * 2 * 1.7);
    params = copiaParams(params);
    params.pL.fin = [params.pL.fin[0] + va * 0.16, params.pL.fin[1] + Math.abs(va) * 0.06];
    params.pR.fin = [params.pR.fin[0] - va * 0.16, params.pR.fin[1] + Math.abs(-va) * 0.06];
    params.bL.fin = [params.bL.fin[0] - va * 0.12, params.bL.fin[1]];
    params.bR.fin = [params.bR.fin[0] + va * 0.12, params.bR.fin[1]];
    params.cy += Math.abs(Math.sin(t * Math.PI * 2 * 1.7)) * 0.03;
    params.ct += va * 0.02;
  } else if (def.ciclo === "cava") {
    params = copiaParams(params);
    const golpe = Math.floor(t / 0.55) % 2; // pico cada ~0,55 s
    const sube = golpe === 0 ? 1 : -1;
    params.bR.fin = [params.bR.fin[0], params.bR.fin[1] + sube * 0.22];
    params.bR.ctrl = [params.bR.ctrl[0], params.bR.ctrl[1] + sube * 0.12];
    params.ct += sube * 0.05;
    params.cy += Math.sin(t * Math.PI * 2 * 0.9) * 0.01;
  } else if (def.ciclo === "flota") {
    params = copiaParams(params);
    params.cy += Math.sin(t * 1.1 + semilla) * 0.05;
    params.ct += Math.sin(t * 0.7 + semilla) * 0.06;
  }

  // Respiración e idle: squash sutil y balanceo de cabeza.
  const resp = 1 + Math.sin(t * Math.PI * 2 * 0.38 + (semilla % 10)) * 0.012;
  const squash = params.sq * resp;
  const hyIdle = Math.sin(t * Math.PI * 2 * 0.5 + semilla) * 0.012;

  // --- Cara y boca efectivas ---
  const caraAhora = (() => {
    let c = { cara: "normal", boca: "linea" };
    for (const ev of a.caras) {
      if (ev.f <= frame) c = { cara: ev.cara, boca: ev.boca };
      else break;
    }
    return c;
  })();
  const bocaFinal = a.parlanchin && !a.caras.some((c) => c.boca !== "linea")
    ? ["habla-a", "habla-e", "habla-o", "habla-e"][Math.floor(t * 9) % 4]
    : caraAhora.boca;

  // Parpadeo: cada 2.6–4.4 s, 4 cuadros de cierre.
  const periodo = 2.6 + (semilla % 100) / 100 * 1.8;
  const fase = (t + semilla) % periodo;
  const parp = fase < 4 / fps ? Math.sin((fase / (4 / fps)) * Math.PI) : 0;

  // --- Texturas ---
  const tinte = luz.tinte;
  const extrasCara = a.extras.filter((e) => EXTRAS_CARA.has(e));
  const extrasCuerpo = a.extras.filter((e) => !EXTRAS_CARA.has(e));
  const caraTex = useMemo(
    () => caraTextura(caraAhora.cara, bocaFinal, extrasCara, tinte),
    [caraAhora.cara, bocaFinal, extrasCara.join(","), tinte.join(",")]
  );
  const peloTex = useMemo(() => peloTextura(a.pelo, tinte), [a.pelo, tinte.join(",")]);
  const cuerpoTex = useMemo(() => cuerpoTextura(extrasCuerpo, tinte), [extrasCuerpo.join(","), tinte.join(",")]);

  const colorCuerpo = useMemo(() => {
    const c = new THREE.Color(a.color);
    c.r *= tinte[0]; c.g *= tinte[1]; c.b *= tinte[2];
    return c;
  }, [a.color, tinte.join(",")]);
  const colorTinta = useMemo(() => {
    const c = new THREE.Color(TINTA);
    c.r *= tinte[0]; c.g *= tinte[1]; c.b *= tinte[2];
    return c;
  }, [tinte.join(",")]);
  const colorHueso = useMemo(() => {
    const c = new THREE.Color(HUESO);
    c.r *= tinte[0] * 0.96; c.g *= tinte[1] * 0.96; c.b *= tinte[2] * 0.96;
    return c;
  }, [tinte.join(",")]);

  const forma = useMemo(() => formaCuerpo(a.cuerpo), [a.cuerpo]);
  const formaGeo = useMemo(() => new THREE.ShapeGeometry(forma, 24), [forma]);

  const inkMat = useMemo(() => new THREE.MeshBasicMaterial({ color: colorTinta }), [colorTinta]);
  const pielMat = useMemo(() => new THREE.MeshBasicMaterial({ color: colorHueso }), [colorHueso]);
  const cabezaMat = useMemo(
    () => new THREE.MeshBasicMaterial({ map: cabezaTextura(luz.sombraLado, tinte), transparent: true }),
    [luz.sombraLado, tinte.join(",")]
  );
  const sombraSueloMat = useMemo(
    () => new THREE.MeshBasicMaterial({ map: texturaSombraSuelo(), transparent: true, depthWrite: false }),
    []
  );
  const cuerpoMat = useMemo(() => new THREE.MeshBasicMaterial({ color: colorCuerpo }), [colorCuerpo]);
  const detalleMat = useMemo(
    () => new THREE.MeshBasicMaterial({ map: cuerpoTex, transparent: true, depthWrite: false }),
    [cuerpoTex]
  );
  const caraMat = useMemo(
    () => new THREE.MeshBasicMaterial({ map: caraTex, transparent: true, depthWrite: false }),
    [caraTex]
  );
  const peloMat = useMemo(
    () => new THREE.MeshBasicMaterial({ map: peloTex, transparent: true, depthWrite: false }),
    [peloTex]
  );
  const sombraMat = useMemo(
    () => new THREE.MeshBasicMaterial({ map: texturaSombra(), transparent: true, depthWrite: false }),
    []
  );
  const focoMat = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ffd84a" }), []);

  // Posición con el vaivén de "duerme-flota" (flota en z, no en y).
  const pos: [number, number, number] = [...a.pos];
  if (def.ciclo === "flota") pos[2] += Math.sin(t * 1.1 + semilla) * 0.07;

  useFrame(() => {
    if (!bill.current || !camara) return;
    const p = bill.current.getWorldPosition(new THREE.Vector3());
    bill.current.rotation.y = Math.atan2(camara.position.x - p.x, camara.position.z - p.z);
  });

  const cabezaY = 1.05 + params.hy + hyIdle;
  const cabezaRot = params.ht + Math.sin(t * Math.PI * 2 * 0.4 + semilla) * 0.02;

  return (
    <group position={pos}>
      {/* sombra de contacto en el piso, bajo los pies */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0.05]} material={sombraSueloMat}>
        <planeGeometry args={[0.95, 0.6]} />
      </mesh>
      <group ref={bill}>
        <group scale={[ESCALA_H * a.escala, ESCALA_H * a.escala * squash, ESCALA_H * a.escala]}>
          <group position={[params.cx, CUERPO_Y + params.cy, 0]} rotation={[0, 0, params.ct]}>
            {/* sombra de la cara, del lado que dicta la luz */}
            <mesh material={sombraMat} position={[luz.sombraLado * 0.24, cabezaY + 0.06, 0.012]}>
              <planeGeometry args={[0.95, 0.95]} />
            </mesh>

            {/* cuatro miembros: cintas de tinta */}
            <Trazo raiz={HOMBROS[0]} m={params.bL} ancho={0.085} material={inkMat} />
            <Trazo raiz={HOMBROS[1]} m={params.bR} ancho={0.085} material={inkMat} />
            <Trazo raiz={CADERAS[0]} m={params.pL} ancho={0.1} material={inkMat} />
            <Trazo raiz={CADERAS[1]} m={params.pR} ancho={0.1} material={inkMat} />

            {/* manos y pies */}
            {([params.bL.fin, params.bR.fin] as [number, number][]).map((f, i) => (
              <mesh key={"m" + i} material={inkMat} position={[f[0], f[1], 0.004]}>
                <circleGeometry args={[0.068, 10]} />
              </mesh>
            ))}
            {([params.pL.fin, params.pR.fin] as [number, number][]).map((f, i) => (
              <mesh key={"p" + i} material={inkMat} position={[f[0], f[1] + 0.02, 0.004]} scale={[1.25, 0.7, 1]}>
                <circleGeometry args={[0.08, 10]} />
              </mesh>
            ))}

            {/* cuerpo: relleno + borde de tinta + detalles */}
            <group position={[0, 0, -0.012]} scale={1.075}>
              <mesh geometry={formaGeo} material={inkMat} />
            </group>
            <mesh geometry={formaGeo} material={cuerpoMat} />
            <mesh position={[0, 0.02, 0.022]} material={detalleMat}>
              <planeGeometry args={[1.02, 1.24]} />
            </mesh>

            {/* cabeza */}
            <group position={[params.hx, cabezaY, 0]} rotation={[0, 0, cabezaRot]}>
              <group position={[0, 0, -0.014]} scale={1.08}>
                <mesh material={pielMat}>
                  <circleGeometry args={[0.5, 28]} />
                </mesh>
              </group>
              <mesh material={cabezaMat} scale={[1, 0.93, 1]}>
                <circleGeometry args={[0.5, 28]} />
              </mesh>
              {/* pelo */}
              <mesh position={[0, 0.02, 0.016]} material={peloMat}>
                <planeGeometry args={[1.12, 1.12]} />
              </mesh>
              {/* cara */}
              <mesh position={[0, 0.01, 0.03]} material={caraMat}>
                <planeGeometry args={[1.04, 1.0]} />
              </mesh>
              {/* parpados */}
              {([-1, 1] as const).map((s) => (
                <mesh
                  key={"par" + s}
                  material={pielMat}
                  position={[s * 0.163, 0.028, 0.036]}
                  scale={[1, Math.max(0.02, parp * 1.6), 1]}
                >
                  <circleGeometry args={[0.1, 12]} />
                </mesh>
              ))}
              {/* am-polleta */}
              {a.extras.includes("lampara") && (
                <group position={[0.52, 0.72, 0]}>
                  <mesh position={[0, 0.24, 0]} material={inkMat}>
                    <cylinderGeometry args={[0.02, 0.02, 0.24, 6]} />
                  </mesh>
                  <mesh material={focoMat}>
                    <sphereGeometry args={[0.11, 12, 10]} />
                  </mesh>
                  <pointLight color="#ffd84a" intensity={0.6} distance={2.2} />
                </group>
              )}
              {/* audífonos */}
              {a.extras.includes("auriculares") && (
                <group>
                  <mesh position={[0, 0.42, -0.05]} rotation={[0, 0, Math.PI]} material={inkMat}>
                    <torusGeometry args={[0.42, 0.035, 8, 20, Math.PI]} />
                  </mesh>
                  {([-1, 1] as const).map((s) => (
                    <mesh key={"au" + s} position={[s * 0.5, 0.05, 0]} material={cuerpoMat}>
                      <circleGeometry args={[0.11, 12]} />
                    </mesh>
                  ))}
                </group>
              )}
              {/* casco */}
              {a.extras.includes("casco") && (
                <mesh position={[0, 0.18, 0]} scale={[1, 0.62, 1]} material={cuerpoMat}>
                  <sphereGeometry args={[0.56, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
                </mesh>
              )}
            </group>

            {/* mochila, detrás del cuerpo */}
            {a.extras.includes("mochila") && (
              <mesh position={[0, 0.15, -0.4]} material={cuerpoMat} scale={[0.62, 0.8, 0.4]}>
                <sphereGeometry args={[0.5, 14, 10]} />
              </mesh>
            )}
          </group>
        </group>
      </group>
    </group>
  );
}
