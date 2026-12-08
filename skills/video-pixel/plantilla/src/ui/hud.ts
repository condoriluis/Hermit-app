// La UI del estilo, dibujada en el canvas 2D de 270×480 (luego ×4 con píxeles duros): el HUD de velocidad
// (badge + medidor + tacómetro LCD), los títulos mecanografiados, las etiquetas con línea guía que siguen
// su ancla 3D, los chips de proceso, el sello REAL SPEED, los stickers y la tarjeta de seguimiento.
// Todo en la retícula de píxeles: coordenadas enteras y fuente de puntos de fuente.ts.
import { ANCHO_INT, ALTO_INT, PALETAS, type TemaId, SAFE_TOP, SAFE_BOT } from "../tema";
import { texto, textoCentrado, anchoTexto, GLIFO_ALTO } from "../fuente";
import { PLAN } from "../director/plan";
import { CUADROS_NEGRAS, back } from "../ritmo";
import type { EventoUI } from "../director/plan";

const W = ANCHO_INT;
const H = ALTO_INT;

export interface Proyeccion {
  (ancla: string): [number, number] | null;
}

const TIPOS_POR_CUADRO = 0.67; // caracteres por cuadro a 60 fps (≈40 por segundo)

function charsVisibles(f: number, f0: number, largo: number): number {
  return Math.max(0, Math.min(largo, Math.floor((f - f0) * TIPOS_POR_CUADRO)));
}

// ---------- piezas ----------

function placa(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fondo: string, borde: string) {
  ctx.fillStyle = borde;
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = fondo;
  ctx.fillRect(x, y, w, h);
}

function cajaTexto(ctx: CanvasRenderingContext2D, lineas: string[], cx: number, y: number, opts: { esc?: number; fondo: string; borde: string; tcolor: string; contorno?: string; espacio?: number }) {
  const esc = opts.esc ?? 2;
  const espacio = opts.espacio ?? 3;
  const lh = GLIFO_ALTO * esc + espacio;
  const maxW = Math.max(...lineas.map((l) => anchoTexto(l, esc)));
  const h = lineas.length * lh - espacio + 6;
  const x = Math.round(cx - maxW / 2 - 4);
  placa(ctx, x, y - 3, maxW + 8, h, opts.fondo, opts.borde);
  lineas.forEach((l, i) => textoCentrado(ctx, l, cx, y + i * lh, esc, opts.tcolor, opts.contorno));
  return h;
}

function rayaPeligro(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c1: string, c2: string) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = c1;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = c2;
  for (let i = -h; i < w + h; i += 8) {
    ctx.beginPath();
    ctx.moveTo(x + i, y + h);
    ctx.lineTo(x + i + h, y);
    ctx.lineTo(x + i + h + 4, y);
    ctx.lineTo(x + i + 4, y + h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// ---------- HUD ----------

function badgeTexto(lento: number, seccion: string): { texto: string; color: string } {
  if (lento <= 1) return { texto: seccion === "buzo" ? "TOO FAST TO SEE" : "REAL SPEED", color: "#c45244" };
  if (lento >= 1000) return { texto: `${lento}X SLOW`, color: "#2b2a3f" };
  return { texto: `${lento}X SLOWER`, color: "#2b2a3f" };
}

function hud(ctx: CanvasRenderingContext2D, f: number, tema: TemaId) {
  const P = PALETAS[tema];
  const lento = PLAN.lentoEn(f);
  const lit = Math.max(0, 12 - Math.round(Math.log2(Math.max(1, lento))));
  const badge = badgeTexto(lento, PLAN.secciones.find((s) => f >= s.f0 && f < s.f1)?.tipo ?? "gancho");
  const statValor = Number(PLAN.maquina.statValor.replace(/[^\d]/g, ""));
  const rpm = Math.max(1, Math.round(statValor / lento));

  if (tema === "taller") {
    // badge izquierdo: placa amarilla con pestana roja
    const txt = badge.texto;
    const bw = anchoTexto(txt, 1) + 16;
    rayaPeligro(ctx, 4, 5, 5, 12, P.rayas, P.rayaTexto);
    placa(ctx, 9, 4, bw, 14, P.placa, P.placaBorde);
    texto(ctx, txt, 17, 8, 1, badge.color);
    // medidor central: panel oscuro con 12 segmentos que se encienden
    const mx = W / 2 - 34;
    placa(ctx, mx, 4, 68, 14, P.lcdFondo, P.placaBorde);
    for (let i = 0; i < 12; i++) {
      const on = i < lit;
      ctx.fillStyle = on ? P.acento : "#2b2a3f";
      const h = 3 + ((i * 7) % 8);
      ctx.fillRect(mx + 4 + i * 5, 13 - h, 3, h);
    }
    // tacómetro derecho: etiqueta + LCD + rayo
    const rx = W - 4 - (anchoTexto(rpm.toLocaleString("en-US"), 1) + 30);
    placa(ctx, rx - 14, 3, 14, 16, P.sub, P.placaBorde);
    // icono rayo
    ctx.fillStyle = P.acento;
    ctx.fillRect(rx - 10, 8, 2, 6);
    ctx.fillRect(rx - 12, 10, 4, 2);
    ctx.fillRect(rx - 8, 12, 6, 2);
    placa(ctx, rx, 3, anchoTexto(rpm.toLocaleString("en-US"), 1) + 12, 16, P.lcdFondo, P.placaBorde);
    texto(ctx, rpm.toLocaleString("en-US"), rx + 6, 7, 1, P.lcd);
    texto(ctx, PLAN.maquina.statEtiqueta, rx + 2, 20, 1, P.texto === "#2b2a3f" ? "#4a4c6b" : P.texto);
  } else {
    // synthwave: caja cyan izquierda, caja cyan derecha con RPM + barra de segmentos
    const txt = lento <= 1 ? "▶REAL SPEED" : `‖SLOW-MO 1/${lento}`;
    const bw = anchoTexto(txt, 1) + 10;
    placa(ctx, 4, 4, bw, 13, "#0d0a1f", P.acento);
    texto(ctx, txt, 9, 8, 1, lento <= 1 ? "#ff8c42" : P.acento);
    // 6 pips de progreso
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i < Math.ceil((lit / 12) * 6) ? P.acento2 : "#312353";
      ctx.fillRect(4 + i * 5, 19, 4, 3);
    }
    // derecha: RPM cyan + barra verde
    const rv = rpm.toFixed(1);
    const rw = anchoTexto(rv, 1) + anchoTexto(" RPM", 1) + 16;
    placa(ctx, W - 4 - rw, 3, rw, 18, "#0d0a1f", P.acento);
    texto(ctx, rv, W - 4 - rw + 6, 6, 1, P.acento);
    texto(ctx, " RPM", W - 4 - rw + 6 + anchoTexto(rv, 1), 6, 1, "#5a5186");
    const fill = Math.round(((lit / 12) * (rw - 12)));
    ctx.fillStyle = P.lcd;
    ctx.fillRect(W - 4 - rw + 6, 15, fill, 3);
  }
}

// ---------- títulos y placas ----------

/** Alfa de un evento con ventana: 1 hasta `f1 − ALFA_FIN` y baja lineal a 0 en el último tramo.
 *  Los textos de cierre se desvanecen así para que el último cuadro empalme con el primero (loop). */
const ALFA_FIN = 20;
function alfaCierre(e: EventoUI, f: number): number {
  if (e.f1 === undefined) return 1;
  // −1 cuadro: en el último cuadro de la ventana el alfa ya es 0 (el último fotograma empalma con el primero)
  return Math.max(0, Math.min(1, (e.f1 - 1 - f) / ALFA_FIN));
}

function dentroDe(e: EventoUI, f: number): boolean {
  return f >= e.f && (e.f1 === undefined || f < e.f1);
}

// ---------- la UI completa ----------

export function dibujarUI(ctx: CanvasRenderingContext2D, f: number, tema: TemaId, proyectar: Proyeccion) {
  ctx.clearRect(0, 0, W, H);
  const P = PALETAS[tema];
  const evs = PLAN.eventos;

  hud(ctx, f, tema);

  // ---- eventos activos ----
  // gancho (título + stat + apunta): el de apertura y el del LOOP BACK; cada uno vive en su ventana
  const gancho = evs
    .filter((e) => e.tipo === "gancho" && f >= e.f && (e.f1 === undefined || f < e.f1))
    .sort((a, b) => b.f - a.f)[0];
  if (gancho) {
    const alfa = alfaCierre(gancho, f);
    if (alfa > 0) {
      ctx.save();
      ctx.globalAlpha = alfa;
      const d = gancho.datos ?? {};
      if (d.seguimiento) {
        // tarjeta de seguimiento: letrero enmarcado con el handle
        const t = Math.min(1, (f - gancho.f) / 12);
        if (t > 0 && t < 1) {
          const sc = back(Math.min(1, t * 2));
          ctx.save();
          ctx.translate(W / 2, H * 0.55);
          ctx.scale(sc, sc);
          cajaTexto(ctx, ["FOLLOW", "FOR MORE", "@TU-USUARIO"], 0, 0, { esc: 2, fondo: P.placa, borde: P.placaBorde, tcolor: P.placaTexto });
          ctx.restore();
        }
      } else {
        dibujarGancho(ctx, f, gancho.f, d as { titulo: string[]; sub?: string; apunta?: string }, tema);
      }
      ctx.restore();
    }
  }

  // x2 FASTER / badges de sección
  for (const e of evs) {
    if (e.tipo !== "x2") continue;
    const dur = CUADROS_NEGRAS * 1.6;
    if (f >= e.f && f < e.f + dur) dibujarX2(ctx, f, e);
  }

  // preguntas de capítulo + respuesta + badges numerados
  for (const e of evs) {
    if (e.tipo !== "pregunta") continue;
    const cap = PLAN.secciones.find((s) => s.capitulo === e.capitulo);
    if (!cap || f < cap.f0 || f >= cap.f1) continue;
    dibujarPregunta(ctx, f, e, tema);
  }
  for (const e of evs) {
    if (e.tipo !== "respuesta") continue;
    if (f < e.f) continue;
    const cap = PLAN.secciones.find((s) => s.f1 > e.f && s.capitulo === e.capitulo);
    if (cap && f >= cap.f1) continue;
    dibujarRespuesta(ctx, f, e.f, String(e.datos?.texto ?? ""), tema);
  }

  // etiquetas con línea guía
  const activas = evs.filter((e) => e.tipo === "etiqueta" && f >= e.f && (e.f1 === undefined || f < e.f1));
  // orden inverso: las últimas aparecen encima
  for (const e of activas) {
    const ancla = String(e.datos?.ancla ?? "");
    const pos = proyectar(ancla);
    if (!pos) continue;
    dibujarEtiqueta(ctx, f, e.f, String(e.datos?.texto ?? ""), pos[0], pos[1], tema);
  }

  // chips del capítulo activo
  const capActual = PLAN.secciones.find((s) => s.tipo === "capitulo" && f >= s.f0 && f < s.f1);
  if (capActual) {
    const chipEv = evs.filter((e) => e.tipo === "chip" && e.capitulo === capActual.capitulo);
    if (chipEv.length) dibujarChips(ctx, f, chipEv[chipEv.length - 1], tema);
  }

  // pago: subtexto
  for (const e of evs) {
    if (e.tipo === "sub" && dentroDe(e, f)) {
      const alfa = alfaCierre(e, f);
      if (alfa > 0) {
        ctx.save();
        ctx.globalAlpha = alfa;
        dibujarSub(ctx, f, e.f, String(e.datos?.texto ?? ""), tema);
        ctx.restore();
      }
    }
  }

  // sello REAL SPEED
  const sello = evs.find((e) => e.tipo === "sello" && dentroDe(e, f));
  if (sello) {
    const alfa = alfaCierre(sello, f);
    if (alfa > 0) {
      ctx.save();
      ctx.globalAlpha = alfa;
      dibujarSello(ctx, f, sello.f, tema);
      ctx.restore();
    }
  }

  // cierre (stat line)
  for (const e of evs) {
    if (e.tipo === "cierre" && dentroDe(e, f)) {
      const alfa = alfaCierre(e, f);
      if (alfa > 0) {
        ctx.save();
        ctx.globalAlpha = alfa;
        dibujarCierre(ctx, f, e.f, String(e.datos?.texto ?? ""), Boolean(e.datos?.ultima), tema);
        ctx.restore();
      }
    }
  }

  // sticker de impacto (BANG!, etc.)
  for (const e of evs) {
    if (e.tipo === "sticker" && f >= e.f && f < e.f + CUADROS_NEGRAS * 2) {
      dibujarSticker(ctx, f, e.f, String(e.datos?.texto ?? ""), tema);
    }
  }

  // flash del REAL SPEED
  for (const e of evs) {
    if (e.tipo === "flash" && f >= e.f && f < e.f + 3) {
      ctx.fillStyle = `rgba(255,255,255,${1 - (f - e.f) / 3})`;
      ctx.fillRect(0, 0, W, H);
    }
  }
}

// ---------- cada pieza ----------

function dibujarGancho(ctx: CanvasRenderingContext2D, f: number, f0: number, d: { titulo: string[]; sub?: string; apunta?: string }, tema: TemaId) {
  const P = PALETAS[tema];
  const lineas = d.titulo;
  const esc = 2;
  const lh = GLIFO_ALTO * esc + 2;
  const maxW = Math.max(...lineas.map((l) => anchoTexto(l, esc)));
  const total = lineas.length * lh;
  const y0 = Math.round(H * 0.1);
  // placa del título
  const pw = maxW + 14;
  const ph = total + 10;
  if (tema === "taller") {
    // hazard stripes en los extremos
    rayaPeligro(ctx, Math.round(W / 2 - pw / 2), y0 - 2, 8, ph + 4, P.rayas, P.rayaTexto);
    rayaPeligro(ctx, Math.round(W / 2 + pw / 2 - 8), y0 - 2, 8, ph + 4, P.rayas, P.rayaTexto);
    placa(ctx, Math.round(W / 2 - pw / 2 + 8), y0 - 2, pw - 16, ph + 4, P.placa, P.placaBorde);
    lineas.forEach((l, i) => {
      // la palabra clave (la del medio o la última) va en rojo
      const esClave = i === lineas.length - 1 || (lineas.length === 3 && i === 1);
      const hasta = charsVisibles(f, f0 + 2 + i * 6, l.length);
      if (hasta > 0) textoCentrado(ctx, l.slice(0, hasta), W / 2, y0 + 4 + i * lh, esc, esClave ? P.sub : P.placaTexto);
    });
    if (d.sub) {
      const sy = y0 + ph + 6;
      const hasta = charsVisibles(f, f0 + 10, d.sub.length);
      if (hasta > 0) {
        const w = anchoTexto(d.sub.slice(0, hasta), 1) + 10;
        placa(ctx, Math.round(W / 2 - w / 2), sy, w, 11, P.sub, P.placaBorde);
        textoCentrado(ctx, d.sub.slice(0, hasta), W / 2, sy + 3, 1, P.subTexto);
      }
    }
    if (d.apunta) {
      const hasta = charsVisibles(f, f0 + 14, d.apunta.length);
      if (hasta > 0) {
        const t = d.apunta.slice(0, hasta);
        const w = anchoTexto(t, 1) + 8;
        placa(ctx, Math.round(W / 2 - w / 2), H * 0.62, w, 10, "#0e1413", P.placaBorde);
        textoCentrado(ctx, t, W / 2, H * 0.62 + 3, 1, "#e9e6dc");
      }
    }
  } else {
    // synthwave: caja negra con borde crema, sustantivo en amarillo
    placa(ctx, Math.round(W / 2 - pw / 2), y0 - 2, pw, ph + 4, "#0d0a1f", P.placaBorde);
    lineas.forEach((l, i) => {
      const esClave = i === lineas.length - 1 || (lineas.length === 3 && i === 1);
      const hasta = charsVisibles(f, f0 + 2 + i * 6, l.length);
      if (hasta > 0) textoCentrado(ctx, l.slice(0, hasta), W / 2, y0 + 4 + i * lh, esc, esClave ? P.acento2 : P.placaTexto);
    });
    if (d.sub) {
      const sy = y0 + ph + 6;
      const hasta = charsVisibles(f, f0 + 10, d.sub.length);
      if (hasta > 0) {
        const w = anchoTexto(d.sub.slice(0, hasta), 1) + 10;
        placa(ctx, Math.round(W / 2 - w / 2), sy, w, 11, "#0d0a1f", P.acento2);
        textoCentrado(ctx, d.sub.slice(0, hasta), W / 2, sy + 3, 1, P.acento2);
      }
    }
    if (d.apunta) {
      const hasta = charsVisibles(f, f0 + 14, d.apunta.length);
      if (hasta > 0) {
        const t = d.apunta.slice(0, hasta);
        const w = anchoTexto(t, 1) + 8;
        placa(ctx, Math.round(W / 2 - w / 2), H * 0.62, w, 10, P.placa, P.placaBorde);
        textoCentrado(ctx, t, W / 2, H * 0.62 + 3, 1, P.placaTexto);
      }
    }
  }
}

function dibujarPregunta(ctx: CanvasRenderingContext2D, f: number, e: EventoUI, tema: TemaId) {
  const P = PALETAS[tema];
  const d = e.datos ?? {};
  const n = Number(d.n ?? 1);
  const textoP = String(d.texto ?? "");
  const esc = 2;
  const y = Math.round(H * 0.105);
  // badge numerado ①②③④: círculo rojo con el número
  const bx = Math.round(W / 2 - (anchoTexto(textoP, esc) + 30) / 2 - 4);
  ctx.fillStyle = P.sello;
  ctx.beginPath();
  ctx.arc(bx + 8, y + 8, 9, 0, Math.PI * 2);
  ctx.fill();
  textoCentrado(ctx, String(n), bx + 8, y + 3, 1, "#fef5dd");
  // la pregunta mecanografiada
  const hasta = charsVisibles(f, e.f, textoP.length);
  if (hasta > 0) {
    const w = anchoTexto(textoP.slice(0, hasta), esc);
    const x = Math.round(W / 2 - w / 2 + 14);
    if (tema === "taller") {
      placa(ctx, x - 5, y - 3, w + 10, GLIFO_ALTO * esc + 8, P.placa, P.placaBorde);
      texto(ctx, textoP.slice(0, hasta), x, y, esc, P.placaTexto);
    } else {
      placa(ctx, x - 5, y - 3, w + 10, GLIFO_ALTO * esc + 8, "#0d0a1f", P.placaBorde);
      texto(ctx, textoP.slice(0, hasta), x, y, esc, P.placaTexto);
    }
  }
}

function dibujarRespuesta(ctx: CanvasRenderingContext2D, f: number, f0: number, textoR: string, tema: TemaId) {
  const P = PALETAS[tema];
  const esc = 1;
  const y = Math.round(H * 0.105 + GLIFO_ALTO * 2 + 16);
  const hasta = charsVisibles(f, f0 + 4, textoR.length);
  if (hasta <= 0) return;
  const t = textoR.slice(0, hasta);
  const w = anchoTexto(t, esc) + 10;
  placa(ctx, Math.round(W / 2 - w / 2), y, w, 11, tema === "taller" ? P.placa : "#0d0a1f", tema === "taller" ? P.placaBorde : P.acento2);
  textoCentrado(ctx, t, W / 2, y + 3, esc, tema === "taller" ? P.sub : P.acento2);
}

function dibujarX2(ctx: CanvasRenderingContext2D, f: number, e: EventoUI) {
  const P = PALETAS[PLAN.tema];
  const t = f - e.f;
  const dur = CUADROS_NEGRAS * 1.6;
  const prog = t / dur;
  // fase 1 (0-20%): píldora destello; fase 2: X2 FASTER!; fase 3: vuelve al badge
  if (prog < 0.22) {
    // píldora palido-amarilla vacía en la esquina del badge
    ctx.fillStyle = "#fcdb61";
    ctx.fillRect(12, 4, 30, 14);
    return;
  }
  if (prog > 0.85) return; // el HUD ya muestra el nuevo estado
  const textoX = String(e.datos?.texto ?? "X2 FASTER!");
  const esc = 1;
  const w = anchoTexto(textoX, esc) + 12;
  const pop = back(Math.min(1, (prog - 0.22) * 4));
  ctx.save();
  ctx.translate(W / 2, Math.round(H * 0.3));
  ctx.scale(pop, pop);
  placa(ctx, -w / 2, -8, w, 16, P.placa, P.placaBorde);
  textoCentrado(ctx, textoX, 0, -4, esc, P.sello);
  // icono rayo
  ctx.fillStyle = P.acento2;
  ctx.fillRect(-w / 2 - 8, -4, 3, 8);
  ctx.fillRect(-w / 2 - 6, -2, 5, 3);
  ctx.restore();
  // sticker x2 cerca de la máquina (abajo-derecha del centro)
  if (prog > 0.3 && prog < 0.8) {
    const st = back(Math.min(1, (prog - 0.3) * 5));
    ctx.save();
    ctx.translate(Math.round(W * 0.62), Math.round(H * 0.52));
    ctx.rotate(-0.18);
    ctx.scale(st, st);
    textoCentrado(ctx, "X2", 0, 0, 3, "#ffd23f", "#0d0a1f");
    ctx.restore();
  }
  // anillo que se expande (arco de velocidad)
  if (prog > 0.22 && prog < 0.6) {
    const rp = (prog - 0.22) / 0.38;
    ctx.strokeStyle = `rgba(255,255,255,${1 - rp})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(W / 2, H * 0.45, 20 + rp * 90, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function dibujarEtiqueta(ctx: CanvasRenderingContext2D, f: number, f0: number, textoE: string, ax: number, ay: number, tema: TemaId) {
  const P = PALETAS[tema];
  const esc = 1;
  const w = anchoTexto(textoE, esc) + 8;
  const h = 10;
  // pop 0→1.15→1 en 6 cuadros; la línea guía se dibuja en 4
  const popT = Math.min(1, (f - f0) / 6);
  const sc = popT >= 1 ? 1 : back(popT) * 1.15;
  // posición de la etiqueta: a la derecha del ancla si hay sitio, si no a la izquierda; nunca tapa el centro
  let lx = ax + 8;
  if (lx + w > W - 4) lx = ax - w - 8;
  lx = Math.max(3, Math.min(W - w - 3, lx));
  let ly = ay - h / 2;
  ly = Math.max(SAFE_TOP + 4, Math.min(H - SAFE_BOT - h - 4, ly));
  // línea guía: del punto del ancla a la etiqueta (se dibuja en 4 cuadros)
  const lineaT = Math.min(1, Math.max(0, (f - f0 - 2) / 4));
  if (lineaT > 0) {
    const ex = lx + (lx > ax ? -2 : w + 2);
    const ey = ly + h / 2;
    const mx = ax + (ex - ax) * lineaT;
    const my = ay + (ey - ay) * lineaT;
    ctx.strokeStyle = tema === "taller" ? "#1d1b18" : "#e1d3bd";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(Math.round(ax), Math.round(ay));
    ctx.lineTo(Math.round(mx), Math.round(my));
    ctx.stroke();
    if (lineaT >= 1) {
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fillRect(Math.round(ax) - 1, Math.round(ay) - 1, 3, 3);
      ctx.fillRect(Math.round(ex) - 1, Math.round(ey) - 1, 3, 3);
    }
  }
  ctx.save();
  ctx.translate(Math.round(lx + w / 2), Math.round(ly + h / 2));
  ctx.scale(sc, sc);
  placa(ctx, -w / 2, -h / 2, w, h, tema === "taller" ? P.placa : "#0d0a1f", tema === "taller" ? P.placaBorde : "#e1d3bd");
  textoCentrado(ctx, textoE, 0, -GLIFO_ALTO / 2 - 0.5, esc, tema === "taller" ? P.placaTexto : P.placaTexto);
  ctx.restore();
}

function dibujarChips(ctx: CanvasRenderingContext2D, f: number, e: EventoUI, tema: TemaId) {
  const P = PALETAS[tema];
  const d = e.datos ?? {};
  const pasos = (d.pasos as string[]) ?? [];
  const activo = Number(d.activo ?? -1);
  if (!pasos.length) return;
  const esc = 1;
  const cw = Math.max(...pasos.map((p) => anchoTexto(p, esc))) + 8;
  const gap = 4;
  const total = pasos.length * cw + (pasos.length - 1) * gap;
  const x0 = Math.round(W / 2 - total / 2);
  const y = H - SAFE_BOT - 16;
  pasos.forEach((p, i) => {
    const on = i === activo;
    const x = x0 + i * (cw + gap);
    placa(ctx, x, y, cw, 12, on ? P.acento : P.placa, on ? P.placaBorde : (tema === "taller" ? P.placaBorde : "#312353"));
    textoCentrado(ctx, p, x + cw / 2, y + 3, esc, on ? "#0d0a1f" : (tema === "taller" ? P.placaTexto : "#5a5186"));
  });
}

function dibujarSub(ctx: CanvasRenderingContext2D, f: number, f0: number, textoS: string, tema: TemaId) {
  const P = PALETAS[tema];
  const hasta = charsVisibles(f, f0 + 2, textoS.length);
  if (hasta <= 0) return;
  const t = textoS.slice(0, hasta);
  const w = anchoTexto(t, 1) + 10;
  const y = H - SAFE_BOT - 34;
  placa(ctx, Math.round(W / 2 - w / 2), y, w, 11, tema === "taller" ? P.sub : "#0d0a1f", tema === "taller" ? P.placaBorde : P.acento2);
  textoCentrado(ctx, t, W / 2, y + 3, 1, tema === "taller" ? P.subTexto : P.acento2);
}

function dibujarSello(ctx: CanvasRenderingContext2D, f: number, f0: number, tema: TemaId) {
  const P = PALETAS[tema];
  const t = f - f0;
  // slam: scale 1.6→1 en 6 cuadros con overshoot
  const sc = t < 6 ? 1.6 - 0.6 * back(Math.min(1, t / 6)) : 1;
  const textoS = "REAL SPEED";
  const esc = 3;
  const w = anchoTexto(textoS, esc);
  ctx.save();
  ctx.translate(W / 2, H * 0.42);
  ctx.rotate(-0.12);
  ctx.scale(sc, sc);
  // sombra offset para el sello
  textoCentrado(ctx, textoS, 2, 2, esc, "#0d0a1f");
  textoCentrado(ctx, textoS, 0, 0, esc, P.sello);
  ctx.restore();
}

function dibujarCierre(ctx: CanvasRenderingContext2D, f: number, f0: number, linea: string, ultima: boolean, tema: TemaId) {
  const P = PALETAS[tema];
  const esc = ultima ? 3 : 2;
  const color = ultima ? P.acento2 : P.placaTexto;
  const hasta = charsVisibles(f, f0, linea.length);
  if (hasta <= 0) return;
  const t = linea.slice(0, hasta);
  const lh = GLIFO_ALTO * esc + 4;
  // dos líneas: la segunda más abajo; si es una sola, centrada
  const yBase = ultima ? H * 0.55 : H * 0.5;
  if (tema === "taller") {
    textoCentrado(ctx, t, W / 2, yBase, esc, color, P.placaBorde);
  } else {
    textoCentrado(ctx, t, W / 2, yBase, esc, color, "#0d0a1f");
  }
}

function dibujarSticker(ctx: CanvasRenderingContext2D, f: number, f0: number, textoS: string, tema: TemaId) {
  const P = PALETAS[tema];
  const t = f - f0;
  const sc = t < 4 ? back(t / 4) : 1 + 0.06 * Math.sin(t * 0.4);
  const esc = 3;
  ctx.save();
  ctx.translate(Math.round(W * 0.68), Math.round(H * 0.4));
  ctx.rotate(0.2 + 0.03 * Math.sin(t * 0.3));
  ctx.scale(sc, sc);
  const w = anchoTexto(textoS, esc);
  placa(ctx, -w / 2 - 4, -GLIFO_ALTO * esc / 2 - 4, w + 8, GLIFO_ALTO * esc + 8, P.placa, P.placaBorde);
  textoCentrado(ctx, textoS, 0, -GLIFO_ALTO * esc / 2, esc, P.sello);
  ctx.restore();
}
