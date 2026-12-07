// Texturas pintadas a mano: la firma del estilo. En vez de texturas de archivo, cada superficie se pinta en un
// canvas: fondo de color, pinceladas con variación, un motivo (ladrillo, madera, baldosa…) y suciedad en los bordes.
// Todo con azar con semilla: el mismo material siempre sale igual.
import * as THREE from "three";
import { useMemo } from "react";
import { azar } from "../mundo/util";

export interface PinturaOpts {
  base: string;
  /** Motivo de superficie; sin él, solo pinceladas y suciedad. */
  patron?: "ladrillo" | "bloque" | "baldosa" | "madera" | "metal" | "suelo" | "tierra" | "empapelado" | "panel" | "nada";
  /** Pinceladas extra: 0–1, más = más textura visible. */
  textura?: number;
  /** Suciedad: 0–1, manchones oscuros sobre todo abajo y a los lados. */
  mugre?: number;
  /** Grietas de tinta dibujadas encima (paredes viejas, concreto roto). */
  grietas?: boolean;
  /** Alto contraste de pincelada para fondos lejanos. */
  grueso?: boolean;
  semilla?: number;
}

const cache = new Map<string, THREE.CanvasTexture>();
const LADO = 512;

function hex(c: string): [number, number, number] {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function css(c: [number, number, number], a = 1): string {
  return `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
}

/** Aclara u oscurece un color #rrggbb un porcentaje (-100…100). */
export function tono(color: string, pct: number): string {
  const [r, g, b] = hex(color);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v + (v * pct) / 100)));
  return `#${((f(r) << 16) | (f(g) << 8) | f(b)).toString(16).padStart(6, "0")}`;
}

function pintar(ctx: CanvasRenderingContext2D, o: PinturaOpts) {
  const rand = azar(o.semilla ?? 7);
  const base = hex(o.base);
  ctx.fillStyle = o.base;
  ctx.fillRect(0, 0, LADO, LADO);
  const tex = o.textura ?? 0.5;
  const grueso = o.grueso ?? false;

  // Pinceladas: manchones suaves de tono cercano, como pintura a mano.
  const manchones = Math.round((grueso ? 260 : 140) * (0.4 + tex));
  for (let i = 0; i < manchones; i++) {
    const x = rand() * LADO, y = rand() * LADO, r = (grueso ? 30 : 14) + rand() * (grueso ? 90 : 46);
    const pct = (rand() - 0.5) * (grueso ? 22 : 14);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, css(hex(tono(o.base, pct)), 0.10 + tex * 0.10));
    g.addColorStop(1, css(base, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }

  // Motivo de superficie.
  const linea = (x1: number, y1: number, x2: number, y2: number, w = 3, c = "rgba(0,0,0,0.16)") => {
    ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  };
  const relleno = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c; ctx.fillRect(x, y, w, h);
  };
  switch (o.patron) {
    case "ladrillo": {
      const fh = 42, bw = 84;
      for (let y = 0, fila = 0; y < LADO; y += fh, fila++) {
        for (let x = -bw; x < LADO + bw; x += bw) {
          const off = fila % 2 ? bw / 2 : 0;
          relleno(x + off + 2, y + 2, bw - 4, fh - 4, css(hex(tono(o.base, (rand() - 0.5) * 10)), 0.5));
        }
      }
      for (let y = 0; y <= LADO; y += fh) linea(0, y, LADO, y, 4);
      for (let y = 0, fila = 0; y < LADO; y += fh, fila++) {
        const off = fila % 2 ? bw / 2 : 0;
        for (let x = -bw; x < LADO + bw; x += bw) linea(x + off, y, x + off, y + fh, 3);
      }
      break;
    }
    case "bloque": {
      const bh = 128;
      for (let y = 0; y < LADO; y += bh) {
        for (let x = 0; x < LADO; x += bh) {
          relleno(x + 3, y + 3, bh - 6, bh - 6, css(hex(tono(o.base, (rand() - 0.5) * 8)), 0.55));
        }
      }
      for (let y = 0; y <= LADO; y += bh) linea(0, y, LADO, y, 5);
      for (let y = 0; y < LADO; y += bh) {
        const off = (y / bh) % 2 ? bh / 2 : 0;
        for (let x = -bh; x < LADO + bh; x += bh) linea(x + off, y, x + off, y + bh, 4);
      }
      break;
    }
    case "baldosa": {
      const s = 64;
      for (let y = 0; y < LADO; y += s) for (let x = 0; x < LADO; x += s) {
        relleno(x + 2, y + 2, s - 4, s - 4, css(hex(tono(o.base, (rand() - 0.5) * 9)), 0.6));
      }
      for (let i = 0; i <= LADO; i += s) { linea(i, 0, i, LADO, 3); linea(0, i, LADO, i, 3); }
      break;
    }
    case "madera": {
      const pw = 64;
      for (let x = 0; x < LADO; x += pw) {
        relleno(x + 2, 0, pw - 4, LADO, css(hex(tono(o.base, (rand() - 0.5) * 12)), 0.6));
        linea(x, 0, x, LADO, 4);
        for (let i = 0; i < 7; i++) {
          const gx = x + 8 + rand() * (pw - 16);
          ctx.strokeStyle = `rgba(0,0,0,${0.05 + rand() * 0.07})`; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.moveTo(gx, rand() * LADO);
          for (let y = 0; y < LADO; y += 64) ctx.lineTo(gx + Math.sin(y * 0.02 + i) * 4, y);
          ctx.stroke();
        }
      }
      break;
    }
    case "metal": {
      const pw = 128;
      for (let x = 0; x < LADO; x += pw) {
        relleno(x + 2, 2, pw - 4, LADO - 4, css(hex(tono(o.base, (rand() - 0.5) * 7)), 0.7));
        linea(x, 0, x, LADO, 4);
        for (const cy of [30, LADO - 30]) for (const cx of [x + 20, x + pw - 20]) {
          ctx.fillStyle = "rgba(0,0,0,0.28)"; ctx.beginPath(); ctx.arc(cx, cy, 5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "rgba(255,255,255,0.14)"; ctx.beginPath(); ctx.arc(cx - 1.5, cy - 1.5, 2, 0, Math.PI * 2); ctx.fill();
        }
      }
      break;
    }
    case "suelo": {
      const s = 96;
      for (let y = 0; y < LADO; y += s) for (let x = 0; x < LADO; x += s) {
        relleno(x + 2, y + 2, s - 4, s - 4, css(hex(tono(o.base, (rand() - 0.5) * 8)), 0.6));
        linea(x + s / 2, y + 8, x + s / 2 + (rand() - 0.5) * 10, y + s - 8, 2, "rgba(0,0,0,0.10)");
      }
      for (let i = 0; i <= LADO; i += s) { linea(i, 0, i, LADO, 3); linea(0, i, LADO, i, 3); }
      break;
    }
    case "tierra": {
      // Estratos horizontales con cantos irregulares, como un corte de sección.
      const bandas = 7;
      for (let b = 0; b < bandas; b++) {
        const y0 = (b * LADO) / bandas, y1 = ((b + 1) * LADO) / bandas;
        relleno(0, y0, LADO, y1 - y0, css(hex(tono(o.base, (b - bandas / 2) * 5 + (rand() - 0.5) * 8)), 0.7));
        ctx.strokeStyle = "rgba(0,0,0,0.22)"; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(0, y1);
        for (let x = 0; x <= LADO; x += 32) ctx.lineTo(x, y1 + Math.sin(x * 0.03 + b * 2) * 5 + (rand() - 0.5) * 4);
        ctx.stroke();
        for (let i = 0; i < 14; i++) {
          ctx.fillStyle = `rgba(0,0,0,${0.05 + rand() * 0.08})`;
          ctx.beginPath(); ctx.arc(rand() * LADO, y0 + rand() * (y1 - y0), 2 + rand() * 6, 0, Math.PI * 2); ctx.fill();
        }
      }
      break;
    }
    case "empapelado": {
      const s = 64;
      for (let y = 0; y < LADO; y += s) for (let x = 0; x < LADO; x += s) {
        const cx = x + s / 2, cy = y + s / 2;
        ctx.fillStyle = css(hex(tono(o.base, (rand() - 0.5) * 6)), 0.5);
        ctx.beginPath();
        ctx.moveTo(cx, cy - s * 0.42); ctx.lineTo(cx + s * 0.42, cy); ctx.lineTo(cx, cy + s * 0.42); ctx.lineTo(cx - s * 0.42, cy);
        ctx.closePath(); ctx.fill();
      }
      break;
    }
    case "panel": {
      const pw = 96;
      for (let y = 0; y < LADO; y += pw) for (let x = 0; x < LADO; x += pw) {
        relleno(x + 2, y + 2, pw - 4, pw - 4, css(hex(tono(o.base, (rand() - 0.5) * 8)), 0.6));
      }
      for (let i = 0; i <= LADO; i += pw) { linea(i, 0, i, LADO, 3); linea(0, i, LADO, i, 3); }
      break;
    }
  }

  // Suciedad: manchones oscuros que se acumulan abajo y en los bordes.
  const mugre = o.mugre ?? 0.25;
  if (mugre > 0) {
    for (let i = 0; i < Math.round(mugre * 60); i++) {
      const x = rand() * LADO;
      const y = LADO - Math.pow(rand(), 1.6) * LADO * 0.55; // más cerca del borde inferior
      const r = 10 + rand() * 60;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(10,8,6,${0.05 + mugre * 0.12})`);
      g.addColorStop(1, "rgba(10,8,6,0)");
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Grietas de tinta: polilíneas quebradas.
  if (o.grietas) {
    ctx.strokeStyle = "rgba(35,26,23,0.30)";
    for (let i = 0; i < 12; i++) {
      let x = rand() * LADO, y = rand() * LADO;
      ctx.lineWidth = 1.5 + rand() * 2.5;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let s = 0; s < 8; s++) {
        x += (rand() - 0.5) * 60; y += rand() * 50;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  // Viñeta suave: las esquinas un poco más oscuras, como una foto.
  const v = ctx.createRadialGradient(LADO / 2, LADO / 2, LADO * 0.35, LADO / 2, LADO / 2, LADO * 0.75);
  v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.14)");
  ctx.fillStyle = v; ctx.fillRect(0, 0, LADO, LADO);
}

/** Textura pintada con memoria: misma receta, mismo canvas. */
export function pintura(o: PinturaOpts): THREE.CanvasTexture {
  const llave = JSON.stringify(o);
  const ya = cache.get(llave);
  if (ya) return ya;
  const cv = document.createElement("canvas");
  cv.width = cv.height = LADO;
  const ctx = cv.getContext("2d")!;
  pintar(ctx, o);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  cache.set(llave, tex);
  return tex;
}

/** Material pintado estándar (rugoso, nada metálico). */
export function materialPintado(o: PinturaOpts, repeticion: [number, number] = [1, 1]): THREE.MeshStandardMaterial {
  const tex = pintura(o).clone();
  tex.needsUpdate = true;
  tex.repeat.set(repeticion[0], repeticion[1]);
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92, metalness: 0.02 });
}

/** Lo mismo pero memoizado: los componentes del mundo se redibujan cada cuadro y no deben crear materiales nuevos. */
export function useMaterialPintado(o: PinturaOpts, repeticion: [number, number] = [1, 1]): THREE.MeshStandardMaterial {
  const llave = JSON.stringify(o);
  const rep = repeticion.join(",");
  return useMemo(() => materialPintado(o, repeticion), [llave, rep]); // eslint-disable-line react-hooks/exhaustive-deps
}
