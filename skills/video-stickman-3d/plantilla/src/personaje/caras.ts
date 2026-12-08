// Las caras de los personajes: se dibujan en un canvas de 512 px y van en un plano justo delante de la cabeza.
// Cara (ojos y cejas) y boca son dos decisiones independientes, como en la referencia: 7 caras × 7 bocas.
// Extras de un vistazo (sudor, rubor, rayas de estrés, gafas, bigote, barba, antifaz) se suman encima.
import * as THREE from "three";
import { TINTA, LETRA } from "../tema";

const LADO = 512;
const cache = new Map<string, THREE.CanvasTexture>();

/** El color de la tinta con el tinte de la escena aplicado (los trazos nunca son negros puros). */
export function tintaTinteada(tinte: [number, number, number]): string {
  const c = (h: string, i: number) => parseInt(h.slice(1 + 2 * i, 3 + 2 * i), 16);
  const m = (i: number) => Math.round(c(TINTA, i) * tinte[i]);
  return `rgb(${m(0)},${m(1)},${m(2)})`;
}

function trazo(ctx: CanvasRenderingContext2D, pts: number[][], w = 9, color = "#231a17") {
  ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
}

function arco(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, w = 9, color = "#231a17", relleno = false) {
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = w; ctx.lineCap = "round";
  ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, a0, a1);
  if (relleno) { ctx.lineTo(cx + rx * Math.cos(a1), cy + ry * Math.sin(a1)); ctx.lineTo(cx, cy); ctx.closePath(); ctx.fill(); }
  else ctx.stroke();
}

function punto(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color = "#231a17") {
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}

const OJOS = { x: 82, y: 190 };

function ojos(ctx: CanvasRenderingContext2D, cara: string, ink: string) {
  const X = OJOS.x, Y = OJOS.y;
  switch (cara) {
    case "asombro": {
      // Ojos grandes: blanco con pupila diminuta.
      for (const s of [-1, 1]) {
        ctx.fillStyle = "#ffffff"; ctx.strokeStyle = ink; ctx.lineWidth = 7;
        ctx.beginPath(); ctx.ellipse(X * s + (s < 0 ? 0 : 0), Y, 34, 42, 0, 0, Math.PI * 2);
        // centramos: los ojos van en ±X respecto al centro
        ctx.fill(); ctx.stroke();
        punto(ctx, X * s, Y + 4, 9, ink);
      }
      break;
    }
    case "feliz": {
      // Ojos cerrados en arco (∩).
      for (const s of [-1, 1]) arco(ctx, X * s, Y + 14, 30, 26, Math.PI * 1.15, Math.PI * 1.85, 10, ink);
      break;
    }
    case "serio": {
      // Mirada ladeada con párpados caídos.
      for (const s of [-1, 1]) {
        arco(ctx, X * s, Y, 22, 12, 0, Math.PI * 2, 8, ink);
        trazo(ctx, [[X * s - 24, Y - 34], [X * s + 24, Y - 44]], 8, ink);
      }
      break;
    }
    case "dudoso": {
      // Un ojo normal, el otro como guiño; cejas en ángulo.
      arco(ctx, -X, Y, 14, 17, 0, Math.PI * 2, 8, ink);
      arco(ctx, X, Y + 8, 26, 10, Math.PI, Math.PI * 2, 9, ink);
      break;
    }
    case "dormido": {
      for (const s of [-1, 1]) trazo(ctx, [[X * s - 24, Y], [X * s + 24, Y]], 8, ink);
      break;
    }
    case "malo":
    case "normal":
    default: {
      for (const s of [-1, 1]) punto(ctx, X * s, Y, 13, ink);
      break;
    }
  }
}

function cejas(ctx: CanvasRenderingContext2D, cara: string, ink: string) {
  const X = OJOS.x, Y = OJOS.y - 52;
  const par = (a0: number[][], a1: number[][]) => { trazo(ctx, a0, 8, ink); trazo(ctx, a1, 8, ink); };
  switch (cara) {
    case "asombro": par([[-X - 26, Y - 12], [-X + 26, Y - 18]], [[X - 26, Y - 18], [X + 26, Y - 12]]); break;
    case "feliz": par([[-X - 26, Y + 4], [-X + 26, Y - 8]], [[X - 26, Y - 8], [X + 26, Y + 4]]); break;
    case "serio": par([[-X - 26, Y - 4], [-X + 26, Y + 14]], [[X - 26, Y + 14], [X + 26, Y - 4]]); break;
    case "dudoso": par([[-X - 26, Y - 16], [-X + 26, Y - 2]], [[X - 26, Y + 10], [X + 26, Y - 6]]); break;
    case "malo": par([[-X - 26, Y - 8], [-X + 26, Y + 6]], [[X - 26, Y + 2], [X + 26, Y - 10]]); break;
    case "dormido": par([[-X - 26, Y], [-X + 26, Y]], [[X - 26, Y], [X + 26, Y]]); break;
    default: par([[-X - 26, Y - 4], [-X + 26, Y - 10]], [[X - 26, Y - 10], [X + 26, Y - 4]]);
  }
}

function pintarBoca(ctx: CanvasRenderingContext2D, tipo: string, ink: string) {
  const Y = 336;
  switch (tipo) {
    case "sonrisa": arco(ctx, 0, Y - 26, 52, 30, Math.PI * 0.15, Math.PI * 0.85, 10, ink); break;
    case "o": punto(ctx, 0, Y, 20, "#ffffff"); ctx.strokeStyle = ink; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(0, Y, 20, 0, Math.PI * 2); ctx.stroke(); break;
    case "grito": {
      ctx.fillStyle = ink; ctx.beginPath(); ctx.ellipse(0, Y, 46, 52, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffffff"; ctx.fillRect(-30, Y - 30, 60, 14); // dientes arriba
      break;
    }
    case "dientes": {
      ctx.fillStyle = ink; ctx.beginPath(); ctx.ellipse(0, Y, 58, 34, 0, 0, Math.PI); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 5;
      for (let x = -40; x <= 40; x += 16) { ctx.beginPath(); ctx.moveTo(x, Y - 26); ctx.lineTo(x, Y); ctx.stroke(); }
      break;
    }
    case "rechinar": {
      const pts: number[][] = [[-52, Y]];
      for (let x = -52; x <= 52; x += 13) pts.push([x + 6, Y - 12], [x + 13, Y]);
      trazo(ctx, pts, 9, ink);
      break;
    }
    case "habla-a": arco(ctx, 0, Y - 14, 26, 16, Math.PI * 0.2, Math.PI * 0.8, 9, ink); break;
    case "habla-e": arco(ctx, 0, Y - 10, 34, 10, Math.PI * 0.15, Math.PI * 0.85, 9, ink); break;
    case "habla-o": punto(ctx, 0, Y - 8, 13, ink); break;
    case "cerrada": trazo(ctx, [[-30, Y], [30, Y]], 9, ink); break;
    case "linea":
    default: arco(ctx, 0, Y - 16, 30, 14, Math.PI * 0.2, Math.PI * 0.8, 9, ink); break;
  }
}

function extrasCara(ctx: CanvasRenderingContext2D, extras: string[], ink: string) {
  for (const e of extras) {
    switch (e) {
      case "sudor":
        // Gota de sudor junto a la sien.
        ctx.fillStyle = "#7ec8e8"; ctx.strokeStyle = ink; ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(196, 120);
        ctx.quadraticCurveTo(226, 168, 196, 178);
        ctx.quadraticCurveTo(168, 160, 196, 120);
        ctx.fill(); ctx.stroke();
        break;
      case "rubor":
        for (const s of [-1, 1]) {
          const g = ctx.createRadialGradient(s * 148, 316, 2, s * 148, 316, 26);
          g.addColorStop(0, "rgba(240,120,120,0.55)"); g.addColorStop(1, "rgba(240,120,120,0)");
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s * 148, 316, 26, 0, Math.PI * 2); ctx.fill();
        }
        break;
      case "rayas-estres":
        for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
          trazo(ctx, [[s * (212 + i * 8), 168 + i * 14], [s * (232 + i * 8), 158 + i * 14]], 6, ink);
        }
        break;
      case "gafas":
        for (const s of [-1, 1]) {
          ctx.strokeStyle = ink; ctx.lineWidth = 7;
          ctx.strokeRect(s * OJOS.x - (s < 0 ? 62 : -26), OJOS.y - 42, 88, 62);
        }
        trazo(ctx, [[-OJOS.x + 62, OJOS.y - 12], [OJOS.x - 62, OJOS.y - 12]], 7, ink);
        break;
      case "bigote":
        for (const s of [-1, 1]) {
          ctx.strokeStyle = ink; ctx.lineWidth = 8; ctx.lineCap = "round";
          ctx.beginPath(); ctx.moveTo(s * 14, 306);
          ctx.quadraticCurveTo(s * 60, 296, s * 96, 306 + s * 4);
          ctx.stroke();
        }
        break;
      case "barba":
        ctx.fillStyle = ink;
        ctx.beginPath();
        ctx.moveTo(-150, 350); ctx.quadraticCurveTo(0, 430, 150, 350);
        ctx.quadraticCurveTo(120, 396, 0, 402); ctx.quadraticCurveTo(-120, 396, -150, 350);
        ctx.fill();
        break;
      case "antifaz": {
        ctx.fillStyle = ink;
        ctx.beginPath(); ctx.ellipse(0, OJOS.y - 6, 150, 52, 0, 0, Math.PI * 2); ctx.fill();
        // los ojitos del antifaz, en blanco
        for (const s of [-1, 1]) {
          ctx.fillStyle = "#ffffff"; ctx.beginPath(); ctx.ellipse(s * OJOS.x, OJOS.y - 2, 24, 16, 0, 0, Math.PI * 2); ctx.fill();
          punto(ctx, s * OJOS.x, OJOS.y, 7, ink);
        }
        break;
      }
    }
  }
}

/** Dibuja la cara completa en un canvas y la devuelve como textura (con caché por combinación). */
export function caraTextura(cara: string, boca: string, extras: string[], tinte: [number, number, number]): THREE.CanvasTexture {
  const extrasOrdenados = [...extras].sort().join("+");
  const llave = `${cara}|${boca}|${extrasOrdenados}|${tinte.join(",")}`;
  const ya = cache.get(llave);
  if (ya) return ya;

  const cv = document.createElement("canvas");
  cv.width = cv.height = LADO;
  const ctx = cv.getContext("2d")!;
  const ink = tintaTinteada(tinte);
  ctx.clearRect(0, 0, LADO, LADO);
  // La cara va centrada; el canvas cubre la cabeza entera con margen.
  ojos(ctx, cara === "antifaz" ? "normal" : cara, ink);
  if (cara !== "antifaz") cejas(ctx, cara, ink);
  pintarBoca(ctx, boca, ink);
  extrasCara(ctx, extras, ink);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(llave, tex);
  return tex;
}

/**
 * La cabeza entera: relleno #fbfbf9 con la medialuna de sombra del lado contrario a la luz de la escena
 * (#d8d9e2 al 25 %) y un brillo pequeño del lado iluminado — la cabeza se pinta con la luz del set, no es
 * un círculo blanco plano. `lado` es el lado en sombra según la receta de luz (−1 izquierda, +1 derecha).
 */
export function cabezaTextura(lado: 1 | -1, tinte: [number, number, number] = [1, 1, 1]): THREE.CanvasTexture {
  const llave = `cabeza|${lado}|${tinte.join(",")}`;
  const ya = cache.get(llave);
  if (ya) return ya;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const ctx = cv.getContext("2d")!;
  // base #fbfbf9
  ctx.fillStyle = "#fbfbf9";
  ctx.beginPath(); ctx.arc(128, 128, 126, 0, Math.PI * 2); ctx.fill();
  // medialuna: gradiente radial corrido hacia el lado en sombra
  const gx = 128 + lado * 62;
  const g = ctx.createRadialGradient(gx, 118, 30, gx, 128, 170);
  g.addColorStop(0, "rgba(216,217,226,0.55)");
  g.addColorStop(0.55, "rgba(216,217,226,0.28)");
  g.addColorStop(1, "rgba(216,217,226,0)");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(128, 128, 126, 0, Math.PI * 2); ctx.fill();
  // brillo del lado iluminado
  const hx = 128 - lado * 52;
  const hl = ctx.createRadialGradient(hx, 96, 4, hx, 96, 60);
  hl.addColorStop(0, "rgba(255,255,255,0.85)");
  hl.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = hl;
  ctx.beginPath(); ctx.arc(128, 128, 126, 0, Math.PI * 2); ctx.fill();
  // borde de tinta muy suave, como el resto del personaje
  ctx.strokeStyle = tintaTinteada(tinte);
  ctx.lineWidth = 7;
  ctx.beginPath(); ctx.arc(128, 128, 121, 0, Math.PI * 2); ctx.stroke();

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(llave, tex);
  return tex;
}

/** Pelo del personaje: se dibuja en un canvas transparente encima de la cabeza. */
export function peloTextura(tipo: string, tinte: [number, number, number]): THREE.CanvasTexture {
  const llave = `pelo|${tipo}|${tinte.join(",")}`;
  const ya = cache.get(llave);
  if (ya) return ya;
  const cv = document.createElement("canvas");
  cv.width = cv.height = 256;
  const ctx = cv.getContext("2d")!;
  ctx.translate(128, 128);
  const ink = tintaTinteada(tinte);
  ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineCap = "round";
  switch (tipo) {
    case "tuft":
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(-8, -86); ctx.quadraticCurveTo(10, -118, 34, -104); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -88); ctx.quadraticCurveTo(30, -112, 52, -96); ctx.stroke();
      break;
    case "entradas":
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(-70, -40); ctx.quadraticCurveTo(-30, -80, 10, -70); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(70, -40); ctx.quadraticCurveTo(30, -80, -10, -70); ctx.stroke();
      break;
    case "melena":
      ctx.lineWidth = 12;
      for (const s of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(s * 78, -30);
        ctx.quadraticCurveTo(s * 110, 40, s * 92, 110); ctx.stroke();
      }
      break;
    case "afro":
      ctx.lineWidth = 9;
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI - Math.PI / 2;
        const x = Math.cos(a) * 92, y = Math.sin(a) * 92 - 10;
        ctx.beginPath(); ctx.arc(x, y, 22, 0, Math.PI * 2); ctx.stroke();
      }
      break;
    case "rapado":
      ctx.lineWidth = 5;
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath(); ctx.moveTo(i * 26, -78); ctx.lineTo(i * 26 + 6, -60); ctx.stroke();
      }
      break;
    case "calvo":
    default:
      break;
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(llave, tex);
  return tex;
}

/** Detalles del cuerpo (cuello, botones, bolsillo, etiqueta con nombre, cinturón) en un canvas. */
export function cuerpoTextura(extras: string[], tinte: [number, number, number]): THREE.CanvasTexture {
  const extrasOrdenados = [...extras].sort().join("+");
  const llave = `cuerpo|${extrasOrdenados}|${tinte.join(",")}`;
  const ya = cache.get(llave);
  if (ya) return ya;
  const cv = document.createElement("canvas");
  cv.width = 256; cv.height = 320;
  const ctx = cv.getContext("2d")!;
  ctx.translate(128, 160);
  const ink = tintaTinteada(tinte);
  ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineCap = "round";
  ctx.lineWidth = 7;

  // cuello
  trazo(ctx, [[-16, -118], [-16, -92], [16, -92], [16, -118]], 7, ink);
  // botones
  for (const y of [-40, -8, 24]) punto(ctx, 0, y, 7, ink);
  // bolsillo
  ctx.strokeRect(-52, 30, 44, 34);
  // etiqueta con nombre
  const etiqueta = extras.find((e) => e.startsWith("etiqueta:"));
  if (etiqueta) {
    const texto = etiqueta.slice(9).toUpperCase();
    ctx.font = `800 34px ${LETRA}, sans-serif`;
    const w = ctx.measureText(texto).width + 26;
    ctx.fillStyle = "#ffffff"; ctx.strokeStyle = ink; ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 8, 62); ctx.lineTo(w / 2 - 8, 62); ctx.lineTo(w / 2 - 8, 96); ctx.lineTo(-w / 2 + 8, 96);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = ink; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(texto, 0, 85);
  }
  // corbata
  if (extras.includes("corbata")) {
    ctx.beginPath(); ctx.moveTo(0, -88); ctx.lineTo(-14, -40); ctx.lineTo(0, 10); ctx.lineTo(14, -40); ctx.closePath(); ctx.fill();
    trazo(ctx, [[-8, -88], [8, -88]], 7, ink);
  }
  // cinturón
  if (extras.includes("cinturon")) {
    ctx.fillStyle = ink; ctx.fillRect(-52, 96, 104, 16);
    ctx.fillStyle = "#ffffff"; ctx.fillRect(-10, 92, 20, 24);
    ctx.strokeStyle = ink; ctx.lineWidth = 4; ctx.strokeRect(-10, 92, 20, 24);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(llave, tex);
  return tex;
}

/**
 * Relleno del cuerpo: degradado vertical (10 % más oscuro abajo) y medio tono según el lado de la luz,
 * en grises casi blancos para que el color del outfit lo ponga el material. Se aplica sobre la forma.
 */
export function cuerpoRellenoTextura(ladoLuz: 1 | -1, tinte: [number, number, number]): THREE.CanvasTexture {
  const llave = `relleno|${ladoLuz}|${tinte.join(",")}`;
  const ya = cache.get(llave);
  if (ya) return ya;
  const cv = document.createElement("canvas");
  cv.width = 256; cv.height = 320;
  const ctx = cv.getContext("2d")!;
  // vertical: claro arriba, 12 % más oscuro abajo
  const v = ctx.createLinearGradient(0, 0, 0, 320);
  v.addColorStop(0, "rgb(255,255,255)");
  v.addColorStop(0.55, "rgb(250,250,250)");
  v.addColorStop(1, "rgb(226,226,226)");
  ctx.fillStyle = v; ctx.fillRect(0, 0, 256, 320);
  // lateral: el lado de la luz un punto más claro, el contrario un punto más oscuro
  const h = ctx.createLinearGradient(ladoLuz > 0 ? 0 : 256, 0, ladoLuz > 0 ? 256 : 0, 0);
  h.addColorStop(0, ladoLuz > 0 ? "rgba(255,255,255,0.10)" : "rgba(30,30,30,0.10)");
  h.addColorStop(0.5, "rgba(0,0,0,0)");
  h.addColorStop(1, ladoLuz > 0 ? "rgba(30,30,30,0.10)" : "rgba(255,255,255,0.10)");
  ctx.fillStyle = h; ctx.fillRect(0, 0, 256, 320);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(llave, tex);
  return tex;
}
