// El mundo de fondo por tema y la receta de luz del estilo: una key alta a la izquierda, relleno frío y
// un fondo que nunca compite con la máquina (sección 3.5 del kit). El post-proceso (paleta + dithering
// Bayer) vive en el shader de `postMaterial`, que corre sobre el render target de 270×480.
import * as THREE from "three";
import { COLOR_3D, type TemaId } from "../tema";
import { basico, plano } from "./mallas";

// ---------- Fondos ----------

const VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** Cielo degradado en bandas (el dithering de la paleta hace el resto). `paradas` = [pos 0..1, color]. */
export function cielo(pasos: [number, string][], ancho = 20, alto = 12): THREE.Mesh {
  const colores: THREE.Color[] = [];
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  // Tiras horizontales: cada una un quad con su color de banda
  const n = pasos.length - 1;
  for (let i = 0; i < n; i++) {
    const y0 = -alto / 2 + (i / n) * alto;
    const y1 = -alto / 2 + ((i + 1) / n) * alto;
    const base = pos.length / 3;
    pos.push(-ancho / 2, y0, 0, ancho / 2, y0, 0, -ancho / 2, y1, 0, ancho / 2, y1, 0);
    uv.push(0, 0, 1, 0, 0, 1, 1, 1);
    idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    const c0 = new THREE.Color(pasos[i][1]);
    const c1 = new THREE.Color(pasos[i + 1][1]);
    colores.push(c0, c0, c1, c1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colores.flatMap((c) => [c.r, c.g, c.b]), 3));
  geo.setIndex(idx);
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true });
  return new THREE.Mesh(geo, mat);
}

/** Anillos de brillo suaves detrás del héroe (taller) — discos planos con borde difuso falso. */
function anillosDeBrillo(color: string, cantidad = 3): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < cantidad; i++) {
    const r = 1.6 + i * 1.1;
    const aro = new THREE.Mesh(
      new THREE.RingGeometry(r, r + 0.05, 40),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16 - i * 0.04, side: THREE.DoubleSide }),
    );
    aro.position.z = -3.5 - i * 0.4;
    g.add(aro);
  }
  return g;
}

/** Estrellas/pixeles sueltos del taller. */
function estrellas(n = 60, color = "#90a6d1"): THREE.Points {
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (Math.sin(i * 12.9898) * 43758.5453 % 1) * 14 - 7;
    pos[i * 3 + 1] = ((Math.sin(i * 78.233) * 12543.21) % 1) * 8 + 0.5;
    pos[i * 3 + 2] = -4 - ((i * 7) % 5);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 0.045, sizeAttenuation: true }));
}

/** El atardecer synthwave: cielo en bandas, sol con rayas, mar yGRID lejana. */
export function fondoSynthwave(): THREE.Group {
  const g = new THREE.Group();
  const cieloM = cielo(
    [
      [0, "#0a0617"],
      [0.45, "#13102e"],
      [0.62, "#261b46"],
      [0.72, "#312353"],
      [0.78, "#ff8c42"],
      [0.85, "#ff6fa0"],
      [1, "#ffd7a8"],
    ],
    24,
    14,
  );
  cieloM.position.set(0, 2.5, -8);
  g.add(cieloM);
  // el sol: disco durazno con rayas oscuras (synthwave clásico)
  const sol = new THREE.Mesh(new THREE.CircleGeometry(1.5, 24), basico("#ff8c42"));
  sol.position.set(0, 0.6, -7.8);
  g.add(sol);
  for (let i = 0; i < 5; i++) {
    const raya = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.05 + i * 0.02), basico("#13102e"));
    raya.position.set(0, 0.15 + i * 0.28, -7.7);
    g.add(raya);
  }
  // mar: plano teal con el reflejo del sol
  const mar = plano(24, 4, "#1f5265", { pos: [0, -2.2, -5] });
  g.add(mar);
  const reflejo = plano(0.7, 3.4, "#ff8c42", { pos: [0, -2.4, -4.9], rot: [0, 0, 0] });
  (reflejo.children[0] as THREE.Mesh).material = new THREE.MeshBasicMaterial({ color: "#ff8c42", transparent: true, opacity: 0.5 });
  g.add(reflejo);
  // grid del horizonte
  const grid = new THREE.Group();
  for (let i = -8; i <= 8; i++) {
    const linea = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 6), basico("#5a5186"));
    linea.position.set(i * 1.4, -4.6, -3);
    linea.rotation.x = -0.5;
    grid.add(linea);
    const linea2 = new THREE.Mesh(new THREE.PlaneGeometry(24, 0.04), basico("#5a5186"));
    linea2.position.set(0, -4.4 - Math.abs(i) * 0.18, -3 - Math.abs(i) * 0.4);
    linea2.rotation.x = -0.5;
    grid.add(linea2);
  }
  g.add(grid);
  return g;
}

export function fondoDe(tema: TemaId): THREE.Group {
  const g = new THREE.Group();
  if (tema === "synthwave") {
    g.add(fondoSynthwave());
  } else {
    const cieloM = cielo(
      [
        [0, "#09112d"],
        [0.6, "#110f29"],
        [1, "#1b1a33"],
      ],
      24,
      14,
    );
    cieloM.position.set(0, 2.5, -8);
    g.add(cieloM);
    const brillo = anillosDeBrillo("#4a4c6b");
    brillo.position.set(0, 1.2, 0);
    g.add(brillo);
    g.add(estrellas());
    // piso oscuro con retícula sutil
    const piso = plano(24, 10, "#0d0b20", { pos: [0, -4.4, -2], rot: [-Math.PI / 2.6, 0, 0] });
    g.add(piso);
  }
  return g;
}

// ---------- Luces ----------

export function luces(tema: TemaId): THREE.Group {
  const g = new THREE.Group();
  const key = new THREE.DirectionalLight(tema === "taller" ? "#fff4d6" : "#ffe9c9", tema === "taller" ? 2.4 : 2.0);
  key.position.set(-4, 6, 5);
  g.add(key);
  const relleno = new THREE.DirectionalLight(tema === "taller" ? "#90a6d1" : "#5fc8ff", 0.7);
  relleno.position.set(4, 2, 3);
  g.add(relleno);
  const hemi = new THREE.HemisphereLight(tema === "taller" ? "#2b2a3f" : "#261b46", "#0a0617", 0.9);
  g.add(hemi);
  // rim: borde claro detrás, como el 1px de luz del kit
  const rim = new THREE.DirectionalLight("#ffffff", 0.5);
  rim.position.set(0, 3, -6);
  g.add(rim);
  return g;
}

// ---------- Post-proceso: paleta + dithering Bayer 4×4 ----------

export const POST_VERT = VERT;
export const POST_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tDiffuse;
uniform vec3 uPaleta[32];
uniform int uN;
float bayer(vec2 p) {
  int x = int(mod(p.x, 4.0));
  int y = int(mod(p.y, 4.0));
  int i = y * 4 + x;
  // matriz de Bayer 4×4
  float m[16];
  m[0]=0.0;  m[1]=8.0;  m[2]=2.0;  m[3]=10.0;
  m[4]=12.0; m[5]=4.0;  m[6]=14.0; m[7]=6.0;
  m[8]=3.0;  m[9]=11.0; m[10]=1.0; m[11]=9.0;
  m[12]=15.0;m[13]=7.0; m[14]=13.0;m[15]=5.0;
  return (m[i] + 0.5) / 16.0 - 0.5;
}
vec3 linealASrgb(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}
void main() {
  vec2 px = floor(gl_FragCoord.xy);
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  // el render target guarda lineal; la paleta y la pantalla son sRGB
  c = linealASrgb(c);
  // dithering solo en zonas de gradiente: se aplica sobre la luminancia antes de cuantizar
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  float d = bayer(px) * 0.09;
  c += vec3(d);
  // cuantizar a la paleta más cercana (RGB con peso a luminancia)
  vec3 best = uPaleta[0];
  float bd = 1e9;
  for (int i = 0; i < 32; i++) {
    if (i >= uN) break;
    vec3 p = uPaleta[i];
    float dd = dot((c - p) * (c - p), vec3(0.30, 0.59, 0.11));
    if (dd < bd) { bd = dd; best = p; }
  }
  gl_FragColor = vec4(best, 1.0);
}
`;
