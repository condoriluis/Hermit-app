// La escena 3D de un plano: un Canvas con el set, los actores, los props, los efectos y la cámara del plano.
// La "post-producción" del estilo no va en shaders (el compositor de three no suelta cuadro en el render de
// Remotion): la gradación es un filtro CSS sobre el lienzo, la viñeta y el grano son capas DOM encima — mismo
// resultado, gratis y determinista cuadro a cuadro.
import { useFrame, useThree } from "@react-three/fiber";
import { useContextBridge } from "its-fine";
import { ThreeCanvas } from "@remotion/three";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { useCurrentFrame } from "remotion";
import { useEffect, useMemo } from "react";
import type { Shot } from "./director/plan";
import { ANCHO, ALTO } from "./tema";
import { setDe } from "./sets";
import { receta, LuzCtx } from "./luces";
import { camaraDe } from "./camara";
import { Personaje } from "./personaje/Personaje";
import { Prop } from "./atrezzo";
import { FX } from "./fx";

/** La cámara del plano: se coloca y mira cada cuadro según la coreografía. */
function CamaraRig({ shot }: { shot: Shot }) {
  const camara = useThree((s) => s.camera);
  const frame = useCurrentFrame();
  useFrame(() => {
    const c = camaraDe(shot, frame);
    camara.position.set(c.pos[0], c.pos[1], c.pos[2]);
    camara.lookAt(c.look[0], c.look[1], c.look[2]);
    const p = camara as THREE.PerspectiveCamera;
    if (Math.abs(p.fov - c.fov) > 0.01) {
      p.fov = c.fov;
      p.updateProjectionMatrix();
    }
  });
  return null;
}

/** Los contextos de React no cruzan al árbol del lienzo 3D: el puente los pasa (la receta de luz llega a
 *  los personajes y a las mallas de tinta con el tinte y la medialuna de su escena). */
function ConContexto({ children }: { children: React.ReactNode }) {
  const Bridge = useContextBridge();
  return <Bridge>{children}</Bridge>;
}

const GRANO =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='240' height='240' filter='url(%23n)'/%3E%3C/svg%3E\")";

/**
 * El post del estilo: la escena pasa por un EffectComposer con bloom en las zonas emisivas (el `bloom` de la
 * receta de luz) y el OutputPass que aplica el tono ACES y el color space. Sin esto las lámparas, las pantallas
 * y los brillos quedan planos y el mundo pierde el pulido de la referencia. Prioridad 1: toma el render.
 */
function Post({ fuerza }: { fuerza: number }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const composer = useMemo(() => {
    const c = new EffectComposer(gl);
    c.addPass(new RenderPass(scene, camera));
    c.addPass(new UnrealBloomPass(new THREE.Vector2(size.width, size.height), 0, 0.55, 0.82));
    c.addPass(new OutputPass());
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl]);
  useEffect(() => {
    composer.setSize(size.width, size.height);
    const bloom = composer.passes[1] as UnrealBloomPass;
    bloom.strength = fuerza;
  }, [composer, size, fuerza]);
  useFrame(() => {
    composer.render();
  }, 1);
  return null;
}

/** El grano de película del estilo: una baldosa de ruido que salta de sitio cada cuadro (determinista). */
function Grano() {
  const f = useCurrentFrame();
  return (
    <div
      style={{
        position: "absolute",
        inset: -240,
        backgroundImage: GRANO,
        backgroundPosition: `${(f * 37) % 240}px ${(f * 91) % 240}px`,
        opacity: 0.05,
        mixBlendMode: "overlay",
        pointerEvents: "none",
      }}
    />
  );
}

/** La viñeta: los bordes se cierran un punto, como en la referencia pintada. */
function Vineta() {
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: "radial-gradient(ellipse 120% 105% at 50% 46%, transparent 58%, rgba(0,0,0,0.42) 100%)",
        pointerEvents: "none",
      }}
    />
  );
}

export function Plano({ shot }: { shot: Shot }) {
  const set = setDe(shot.set);
  const luz = receta(shot.luz ?? set.luz);
  const SetComp = set.Comp;
  return (
    <LuzCtx.Provider value={luz}>
      <div style={{ position: "absolute", inset: 0, filter: `saturate(${luz.saturacion}) contrast(${luz.contraste})` }}>
        <ThreeCanvas
          width={ANCHO}
          height={ALTO}
          style={{ position: "absolute", inset: 0 }}
          shadows
          dpr={1}
          gl={{ antialias: false, toneMapping: THREE.ACESFilmicToneMapping, outputColorSpace: THREE.SRGBColorSpace }}
          camera={{ fov: 40, near: 0.1, far: 90, position: [0, 1.4, 4] }}
        >
          <ConContexto>
            <CamaraRig shot={shot} />
            <color attach="background" args={[luz.niebla?.color ?? "#0e1118"]} />
            {luz.niebla && <fog attach="fog" args={[luz.niebla.color, luz.niebla.cerca, luz.niebla.lejos]} />}
            {/* la luz de la receta: key con sombras, relleno y hemisferio */}
            <directionalLight
              position={luz.key.pos}
              color={luz.key.color}
              intensity={luz.key.intensidad}
              castShadow
              shadow-mapSize={[1024, 1024]}
              shadow-camera-left={-7}
              shadow-camera-right={7}
              shadow-camera-top={7}
              shadow-camera-bottom={-7}
              shadow-camera-near={0.5}
              shadow-camera-far={20}
              shadow-bias={-0.0004}
            />
            <directionalLight position={luz.relleno.pos} color={luz.relleno.color} intensity={luz.relleno.intensidad} />
            <hemisphereLight args={[luz.hemi.cielo, luz.hemi.suelo, luz.hemi.intensidad]} />
            <SetComp opts={shot.setOpts} />
            {shot.props.map((p, i) => (
              <Prop key={i} p={p} />
            ))}
            {shot.actores.filter((a) => a.visible).map((a) => (
              <Personaje key={a.id} a={a} />
            ))}
            {shot.fx.map((f, i) => {
              const C = FX[f];
              return C ? <C key={`${f}-${i}`} semilla={shot.t0 * 7 + i * 31} /> : null;
            })}
            <Post fuerza={luz.bloom} />
          </ConContexto>
        </ThreeCanvas>
      </div>
      <Vineta />
      <Grano />
    </LuzCtx.Provider>
  );
}
