// Ayudas 3D del estilo: materiales toon de 4 bandas, contornos de 1 píxel interno por hull invertido
// y las piezas primitivas que usan las máquinas (cajas, cilindros, esferas, engranajes, placas).
import * as THREE from "three";


let _gradiente: THREE.DataTexture | null = null;
/** El degradado de 4 pasos del cel shading ( MeshToonMaterial ). */
export function gradiente(): THREE.DataTexture {
  if (_gradiente) return _gradiente;
  const datos = new Uint8Array([70, 128, 200, 255]);
  _gradiente = new THREE.DataTexture(datos, 4, 1, THREE.RedFormat);
  _gradiente.minFilter = THREE.NearestFilter;
  _gradiente.magFilter = THREE.NearestFilter;
  _gradiente.needsUpdate = true;
  return _gradiente;
}

export function toon(color: string | number, opts: { transparente?: boolean; opacidad?: number } = {}): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({ color, gradientMap: gradiente() });
  if (opts.transparente) {
    m.transparent = true;
    m.opacity = opts.opacidad ?? 0.5;
    m.depthWrite = false;
  }
  return m;
}

export function basico(color: string | number, opts: { transparente?: boolean; opacidad?: number } = {}): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color });
  if (opts.transparente) {
    m.transparent = true;
    m.opacity = opts.opacidad ?? 0.5;
  }
  return m;
}

const cacheContorno = new WeakMap<THREE.BufferGeometry, Map<number, THREE.BufferGeometry>>();
/** La geometría "hinchada" a lo largo de sus normales: base del contorno de 1 píxel. */
function conNormals(geo: THREE.BufferGeometry, ancho: number): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  const pos = g.attributes.position as THREE.BufferAttribute;
  const nor = g.attributes.normal as THREE.BufferAttribute | undefined;
  if (!nor) return g;
  const p = pos.array as Float32Array;
  const n = nor.array as Float32Array;
  for (let i = 0; i < pos.count; i++) {
    p[i * 3] += n[i * 3] * ancho;
    p[i * 3 + 1] += n[i * 3 + 1] * ancho;
    p[i * 3 + 2] += n[i * 3 + 2] * ancho;
  }
  pos.needsUpdate = true;
  return g;
}
function hull(geo: THREE.BufferGeometry, ancho: number): THREE.BufferGeometry {
  let porAncho = cacheContorno.get(geo);
  if (!porAncho) {
    porAncho = new Map();
    cacheContorno.set(geo, porAncho);
  }
  let cg = porAncho.get(ancho);
  if (!cg) {
    cg = conNormals(geo, ancho);
    porAncho.set(ancho, cg);
  }
  return cg;
}

export interface OpcionesPieza {
  pos?: [number, number, number];
  rot?: [number, number, number];
  escala?: number | [number, number, number];
  contorno?: number; // ancho del contorno en unidades del mundo (0 = sin contorno)
  contornoColor?: string;
  nombre?: string;
}

/** Una malla toon con su contorno de silueta (hull invertido). Devuelve un Group: [contorno, malla]. */
export function pieza(geo: THREE.BufferGeometry, color: string | number, o: OpcionesPieza = {}): THREE.Group {
  const g = new THREE.Group();
  g.name = o.nombre ?? "";
  const ancho = o.contorno ?? 0.035;
  const colorContorno = o.contornoColor ?? "#0c0b22";
  if (ancho > 0) {
    const cont = new THREE.Mesh(hull(geo, ancho), basico(colorContorno));
    cont.name = "contorno";
    g.add(cont);
  }
  const m = new THREE.Mesh(geo, toon(color));
  m.name = "malla";
  g.add(m);
  if (o.pos) g.position.set(...o.pos);
  if (o.rot) g.rotation.set(...o.rot);
  if (o.escala !== undefined) {
    if (typeof o.escala === "number") g.scale.setScalar(o.escala);
    else g.scale.set(...o.escala);
  }
  return g;
}

// ---- Primitivas con medidas legibles ----

export function caja(w: number, h: number, d: number, color: string | number, o: OpcionesPieza = {}): THREE.Group {
  return pieza(new THREE.BoxGeometry(w, h, d), color, o);
}
export function esfera(r: number, color: string | number, o: OpcionesPieza & { detalle?: number } = {}): THREE.Group {
  return pieza(new THREE.SphereGeometry(r, o.detalle ?? 14, o.detalle ?? 10), color, o);
}
export function cilindro(rt: number, rb: number, h: number, color: string | number, o: OpcionesPieza & { radial?: number } = {}): THREE.Group {
  return pieza(new THREE.CylinderGeometry(rt, rb, h, o.radial ?? 14), color, o);
}
export function toro(r: number, tubo: number, color: string | number, o: OpcionesPieza & { radial?: number; tubular?: number } = {}): THREE.Group {
  return pieza(new THREE.TorusGeometry(r, tubo, o.tubular ?? 8, o.radial ?? 20), color, o);
}
export function plano(w: number, h: number, color: string | number, o: OpcionesPieza = {}): THREE.Group {
  return pieza(new THREE.PlaneGeometry(w, h), color, { contorno: 0, ...o });
}

/** Un diente de engranaje: caja trapezoidal simple; `n` dientes alrededor. */
export function engranaje(radio: number, dientes: number, grosor: number, color: string | number, o: OpcionesPieza = {}): THREE.Group {
  const g = new THREE.Group();
  g.name = o.nombre ?? "engranaje";
  const base = pieza(new THREE.CylinderGeometry(radio * 0.82, radio * 0.82, grosor, dientes * 2), color, { contorno: o.contorno ?? 0.03 });
  base.rotation.x = Math.PI / 2;
  g.add(base);
  const dienteGeo = new THREE.BoxGeometry(radio * 0.34, grosor, radio * 0.3);
  for (let i = 0; i < dientes; i++) {
    const a = (i / dientes) * Math.PI * 2;
    const d = pieza(dienteGeo, color, { contorno: 0 });
    d.position.set(Math.cos(a) * radio * 0.92, Math.sin(a) * radio * 0.92, 0);
    d.rotation.z = a + Math.PI / 2;
    g.add(d);
  }
  const eje = pieza(new THREE.CylinderGeometry(radio * 0.2, radio * 0.2, grosor * 1.6, 10), "#cromo", { contorno: 0.02 });
  eje.rotation.x = Math.PI / 2;
  g.add(eje);
  if (o.pos) g.position.set(...o.pos);
  if (o.rot) g.rotation.set(...o.rot);
  if (o.escala !== undefined) g.scale.setScalar(o.escala as number);
  return g;
}

/** Una letra N/S en placa pequeña (para imanes): canvas → textura. */
const cacheTexturas = new Map<string, THREE.CanvasTexture>();
export function texturaTexto(texto: string, fondo: string, tinta: string): THREE.CanvasTexture {
  const clave = `${texto}|${fondo}|${tinta}`;
  const hay = cacheTexturas.get(clave);
  if (hay) return hay;
  const cv = document.createElement("canvas");
  cv.width = 64;
  cv.height = 64;
  const ctx = cv.getContext("2d")!;
  ctx.fillStyle = fondo;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = tinta;
  ctx.font = "bold 44px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(texto, 32, 34);
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  cacheTexturas.set(clave, tex);
  return tex;
}

