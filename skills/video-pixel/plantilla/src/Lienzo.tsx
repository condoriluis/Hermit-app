// El lienzo del estilo: DOS capas de 270×480 (o 480×270) que se agrandan ×4 con píxeles duros.
// Abajo, WebGL: la escena three.js se dibuja a resolución interna en un render target y pasa por el
// shader de paleta + dithering Bayer (mundo/escena.ts). Encima, canvas 2D: toda la UI (HUD, títulos,
// etiquetas, chips, sellos) con la fuente de puntos. Nada de suavizado en ninguna capa.
import { useEffect, useRef } from "react";
import { useCurrentFrame } from "remotion";
import * as THREE from "three";
import { PLAN } from "./director/plan";
import { ANCHO_INT, ALTO_INT, ANCHO, ALTO, COLOR_3D, PALETAS, type TemaId } from "./tema";
import { fondoDe, luces, POST_VERT, POST_FRAG } from "./mundo/escena";
import { dibujarUI } from "./ui/hud";

interface Mundo {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  quadScene: THREE.Scene;
  quadCam: THREE.OrthographicCamera;
  rt: THREE.WebGLRenderTarget;
  maquina: THREE.Group;
  anclas: Record<string, THREE.Object3D>;
}

function paletaPlana(tema: TemaId): { value: number[]; n: number } {
  const cols = COLOR_3D[tema];
  const plano: number[] = [];
  for (let i = 0; i < 32; i++) {
    const c = new THREE.Color(cols[Math.min(i, cols.length - 1)]);
    plano.push(c.r, c.g, c.b);
  }
  return { value: plano, n: cols.length };
}

export function Lienzo() {
  const frame = useCurrentFrame();
  const webglRef = useRef<HTMLCanvasElement>(null);
  const uiRef = useRef<HTMLCanvasElement>(null);
  const mundoRef = useRef<Mundo | null>(null);
  const tema = PLAN.tema;

  // El mundo 3D se arma una vez (el tema y la máquina no cambian dentro del video).
  useEffect(() => {
    const canvas = webglRef.current;
    if (!canvas) return;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: "high-performance" });
    renderer.setSize(ANCHO_INT, ALTO_INT, false);
    renderer.setPixelRatio(1);
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.add(fondoDe(tema));
    scene.add(luces(tema));
    const maquina = new THREE.Group();
    scene.add(maquina);
    PLAN.maquina.construir(maquina);
    const anclas = PLAN.maquina.anclas();

    const camera = new THREE.PerspectiveCamera(42, ANCHO_INT / ALTO_INT, 0.1, 60);

    const rt = new THREE.WebGLRenderTarget(ANCHO_INT, ALTO_INT, {
      depthBuffer: true,
      stencilBuffer: false,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    const pal = paletaPlana(tema);
    const post = new THREE.ShaderMaterial({
      vertexShader: POST_VERT,
      fragmentShader: POST_FRAG,
      uniforms: {
        tDiffuse: { value: rt.texture },
        uPaleta: { value: pal.value },
        uN: { value: pal.n },
      },
      depthTest: false,
      depthWrite: false,
    });
    const quadScene = new THREE.Scene();
    quadScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post));
    const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    mundoRef.current = { renderer, scene, camera, quadScene, quadCam, rt, maquina, anclas };
    return () => {
      rt.dispose();
      renderer.dispose();
      mundoRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cada cuadro: estado de la máquina, cámara, render a baja resolución + post, y la UI encima.
  useEffect(() => {
    const m = mundoRef.current;
    const uicanvas = uiRef.current;
    if (!m || !uicanvas) return;
    const f = Math.min(frame, PLAN.cuadros - 1);
    const est = PLAN.estadoEn(f);
    const cam = PLAN.camaraEn(f);

    m.camera.position.set(...cam.pos);
    m.camera.lookAt(...cam.look);
    if (Math.abs(m.camera.fov - cam.fov) > 0.01) {
      m.camera.fov = cam.fov;
      m.camera.updateProjectionMatrix();
    }
    PLAN.maquina.animar(PLAN.mt[f], est);

    m.renderer.setRenderTarget(m.rt);
    m.renderer.render(m.scene, m.camera);
    m.renderer.setRenderTarget(null);
    m.renderer.render(m.quadScene, m.quadCam);

    // proyección de anclas → píxeles internos para las líneas guía
    const v = new THREE.Vector3();
    const proyectar = (nombre: string): [number, number] | null => {
      const o = m.anclas[nombre];
      if (!o) return null;
      o.getWorldPosition(v);
      v.project(m.camera);
      if (v.z > 1) return null;
      return [((v.x + 1) / 2) * ANCHO_INT, ((1 - v.y) / 2) * ALTO_INT];
    };

    const ctx = uicanvas.getContext("2d");
    if (ctx) dibujarUI(ctx, f, tema, proyectar);
  }, [frame, tema]);

  const style = { width: ANCHO, height: ALTO, imageRendering: "pixelated" as const };
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      <canvas ref={webglRef} width={ANCHO_INT} height={ALTO_INT} style={{ ...style, position: "absolute", inset: 0 }} />
      <canvas ref={uiRef} width={ANCHO_INT} height={ALTO_INT} style={{ ...style, position: "absolute", inset: 0 }} />
    </div>
  );
}
