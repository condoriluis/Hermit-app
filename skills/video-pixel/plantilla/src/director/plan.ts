// El director: convierte escena.json + ritmo.json en la línea de tiempo del video, TODO en negras
// (beats del compás de 4). De aquí salen: los tramos con su factor de lentitud (el reloj de la máquina),
// las poses de cámara por sección, los eventos de UI (títulos, etiquetas, chips, sellos, SFX) y el
// tiempo de máquina acumulado cuadro a cuadro (así los engranajes son cinemáticamente verdaderos).
import { ESCENA, RITMO, CUADROS_NEGRAS, CUADROS, cuadroDeBeat, beatDeCuadro, type CapituloSpec } from "../ritmo";
import { FPS, ANCHO_INT, ALTO_INT } from "../tema";
import type { Maquina, PoseCam, EstadoMaquina } from "../maquinas/tipos";
import { maquinaDe } from "../maquinas";

export interface TramoLento {
  f0: number;
  f1: number;
  lento: number; // potencia de 2: 1 = real, 256 = 1/256 de velocidad
}
export interface EventoUI {
  tipo: "titulo" | "sub" | "pregunta" | "respuesta" | "x2" | "etiqueta" | "chip" | "sello" | "sticker" | "flash" | "cierre" | "gancho";
  f: number;
  f1?: number;
  capitulo?: number;
  datos?: Record<string, unknown>;
}
export interface SfxEv {
  f: number;
  sonido: string;
}
export interface SeccionPlan {
  tipo: string;
  f0: number;
  f1: number;
  capitulo?: number;
  negro0: number;
  negro1: number;
}

export interface Plan {
  maquina: Maquina;
  tema: "taller" | "synthwave";
  cuadros: number;
  fps: number;
  tramos: TramoLento[]; // la escalera de lentitud, en orden
  secciones: SeccionPlan[];
  eventos: EventoUI[];
  sfx: SfxEv[];
  /** mt[f] = tiempo de máquina acumulado al cuadro f (incluye la rampa final ajustada para cerrar el loop). */
  mt: Float64Array;
  /** El estado de la máquina en el cuadro f (sección, capítulo, avance, blur, vidrio…). */
  estadoEn: (f: number) => EstadoMaquina;
  /** La pose de cámara en el cuadro f (con drift y transiciones marcadas en negras). */
  camaraEn: (f: number) => PoseCam;
  /** La velocidad de máquina (1/lento) del cuadro f, para la posición de la manecilla del velocímetro. */
  velocidadEn: (f: number) => number;
  /** El factor de lentitud (potencia de 2) del cuadro f. */
  lentoEn: (f: number) => number;
}

const log2 = Math.log2;

/** Los lentos de cada sección: capítulo i = lentoMax>>i, juntos/pago = lentoMax>>n. */
function escalera(lentoMax: number, nCap: number): { dive: number[]; caps: number[]; juntos: number } {
  const pasos = log2(lentoMax); // 2,4,…,lentoMax → `pasos` pasos en el buzo
  const dive: number[] = [];
  for (let i = 1; i <= pasos; i++) dive.push(2 ** i);
  const caps: number[] = [];
  for (let i = 0; i < nCap; i++) caps.push(lentoMax >> i);
  return { dive, caps, juntos: lentoMax >> nCap };
}

export function construirPlan(): Plan {
  const esc = ESCENA;
  const maq = maquinaDe(esc.maquina);
  if (!maq) throw new Error(`maquina desconocida: ${esc.maquina}`);
  const nCap = esc.capitulos.length;
  if (nCap < 1 || nCap > 4) throw new Error("capitulos: entre 1 y 4");
  const lentoMax = esc.lentoMax ?? maq.lentoMax;
  if (log2(lentoMax) % 1 !== 0 || lentoMax < 8) throw new Error("lentoMax debe ser potencia de 2 ≥ 8");
  const { dive, caps, juntos } = escalera(lentoMax, nCap);

  // ---- La línea de tiempo en negras ----
  // HOOK: negras 0-3. BUZO: negras 4..(4+pasos) redondeado al alza a compás. CAPÍTULOS: 8 negras c/u.
  // JUNTOS: 4, PAGO: 4, RAMPA: max(8, 2·log2(lentoPago)+2), REAL+STAT: 8, LOOP: el resto (mín. 8).
  const pasosDive = dive.length;
  const cap0 = Math.ceil((4 + pasosDive) / 4) * 4; // la primera negra de capítulo 1 (en compás)
  const lentoPago = juntos;
  const halvings = Math.max(0, log2(lentoPago));
  const rampNeg = Math.max(4, 2 * halvings); // un doblaje cada 2 negras; mínimo 1 compás
  const realNeg = cap0 + nCap * 8 + 4 + 4 + rampNeg; // negra del REAL SPEED (fin de la rampa)
  const statNeg = realNeg; // REAL y STAT comparten las 8 negras siguientes
  const loopNeg = statNeg + 8;
  const totalNeg = RITMO.compases * 4;
  if (loopNeg + 4 > totalNeg) {
    throw new Error(
      `la hoja no cabe en ${RITMO.compases} compases: hacen falta ≥ ${Math.ceil((loopNeg + 4) / 4)}. ` +
        `Baja lentoMax, quita un capítulo o sube compases (máx. 18).`,
    );
  }
  const f = (neg: number) => cuadroDeBeat(neg);

  // Secciones
  const secciones: SeccionPlan[] = [];
  const poner = (tipo: string, n0: number, n1: number, capitulo?: number) =>
    secciones.push({ tipo, negro0: n0, negro1: n1, f0: f(n0), f1: f(n1), capitulo });
  poner("gancho", 0, 4);
  poner("buzo", 4, cap0);
  for (let i = 0; i < nCap; i++) poner("capitulo", cap0 + i * 8, cap0 + (i + 1) * 8, i + 1);
  const juntosNeg = cap0 + nCap * 8;
  poner("juntos", juntosNeg, juntosNeg + 4);
  poner("pago", juntosNeg + 4, juntosNeg + 8);
  poner("rampa", juntosNeg + 8, realNeg);
  poner("real", realNeg, statNeg + 8); // real+stat juntos 8 negras
  poner("loop", statNeg + 8, totalNeg);

  // Tramos de lentitud (a negras; el último tramo de rampa puede quedar en 1 antes del REAL)
  const tramos: TramoLento[] = [{ f0: 0, f1: f(4), lento: 1 }];
  // buzo: un paso por negra
  for (let i = 0; i < pasosDive; i++) {
    tramos.push({ f0: f(4 + i), f1: f(5 + i), lento: dive[i] });
  }
  // lo que falte del buzo hasta cap0 se queda en el máximo
  tramos.push({ f0: f(Math.min(4 + pasosDive, cap0)), f1: f(cap0), lento: lentoMax });
  for (let i = 0; i < nCap; i++) {
    tramos.push({ f0: f(cap0 + i * 8), f1: f(cap0 + (i + 1) * 8), lento: caps[i] });
  }
  tramos.push({ f0: f(juntosNeg), f1: f(juntosNeg + 8), lento: juntos });
  // rampa: baja de a un escalón cada 2 negras hasta 1, y se queda en 1 hasta el REAL
  let negro = juntosNeg + 8;
  let lento = juntos;
  while (lento > 1 && negro < realNeg) {
    const dur = Math.min(2, realNeg - negro);
    lento = Math.max(1, lento / 2);
    tramos.push({ f0: f(negro), f1: f(negro + dur), lento });
    negro += dur;
  }
  if (negro < realNeg) tramos.push({ f0: f(negro), f1: f(realNeg), lento: 1 });
  tramos.push({ f0: f(realNeg), f1: CUADROS, lento: 1 });

  // ---- Eventos de UI ----
  const eventos: EventoUI[] = [];
  const sfx: SfxEv[] = [];
  const anotar = (e: EventoUI) => eventos.push(e);
  const golpe = (ff: number, sonido: string) => sfx.push({ f: ff, sonido });

  // Gancho: la caja del título aparece vacía en el cuadro 0 y se mecanografía en el beat 1; se va cuando
  // empiezan los capítulos (su pregunta ocupa la misma banda). En el LOOP BACK se re-escribe (ver abajo).
  anotar({ tipo: "gancho", f: 2, f1: f(cap0), datos: { titulo: esc.gancho.titulo, sub: esc.gancho.sub, apunta: esc.gancho.apunta } });
  golpe(f(4), "whoosh"); // el buzo arranca con un whoosh

  // Buzo: la escalera dispara el badge cada negra; SFX suaves al cambiar de escalón (cada 2).
  for (let i = 1; i <= pasosDive; i++) {
    anotar({ tipo: "x2", f: f(4 + i - 1), datos: { texto: dive[i - 1] === lentoMax && i === pasosDive ? `${lentoMax}X SLOW` : `${2 ** i}X SLOWER` } });
    if (i % 2 === 0) golpe(f(4 + i - 1), "pip");
  }

  // Capítulos
  esc.capitulos.forEach((cap: CapituloSpec, i: number) => {
    const n0 = cap0 + i * 8;
    const f0 = f(n0);
    anotar({ tipo: "pregunta", f: f0, capitulo: cap.n, datos: { n: cap.n, texto: cap.pregunta, respuesta: cap.respuesta } });
    if (i > 0) {
      anotar({ tipo: "x2", f: f0, datos: { texto: "X2 FASTER!" } });
      golpe(f0, "chirp");
    }
    // etiquetas: `en` es negra relativa al inicio del capítulo
    for (const et of cap.etiquetas) {
      anotar({ tipo: "etiqueta", f: f(n0 + et.en), f1: f(n0 + 8), capitulo: cap.n, datos: { texto: et.texto, ancla: et.ancla, capitulo: cap.n } });
      golpe(f(n0 + et.en), "pip");
    }
    // respuesta al empezar el segundo compás del capítulo
    anotar({ tipo: "respuesta", f: f(n0 + 4), capitulo: cap.n, datos: { texto: cap.respuesta } });
    // chips del capítulo
    if (cap.chips) {
      const orden = cap.chips.orden;
      for (let k = 0; k < 8; k++) {
        const idx = orden[k % orden.length];
        if (idx >= 0) anotar({ tipo: "chip", f: f(n0 + k), capitulo: cap.n, datos: { pasos: cap.chips.pasos, activo: idx } });
      }
    }
  });

  // Juntos: etiquetas juntas + x2
  anotar({ tipo: "x2", f: f(juntosNeg), datos: { texto: "X2 FASTER!" } });
  golpe(f(juntosNeg), "chirp");
  for (const et of esc.juntos?.etiquetas ?? []) {
    anotar({ tipo: "etiqueta", f: f(juntosNeg + et.en), f1: f(juntosNeg + 8), datos: { texto: et.texto, ancla: et.ancla, capitulo: 0 } });
  }

  // Pago: sticker + golpe
  if (esc.pago?.sticker) {
    anotar({ tipo: "sticker", f: f(juntosNeg + 6), datos: { texto: esc.pago.sticker } });
    golpe(f(juntosNeg + 6), "boom");
  }
  if (esc.pago?.texto) anotar({ tipo: "sub", f: f(juntosNeg + 4), f1: CUADROS, datos: { texto: esc.pago.texto } });

  // Rampa: THROTTLE UP / FLOOR IT en la última negra antes del REAL
  anotar({ tipo: "x2", f: f(realNeg - 2), datos: { texto: esc.tema === "synthwave" ? "FLOOR IT!" : "THROTTLE UP!" } });
  golpe(f(realNeg - 2), "chirp");

  // REAL SPEED: flash + sello en la negra del real
  anotar({ tipo: "flash", f: f(realNeg) });
  anotar({ tipo: "sello", f: f(realNeg) + 2, f1: CUADROS, datos: { texto: "REAL SPEED" } });
  golpe(f(realNeg), "slam");

  // Stat: las líneas del cierre durante las 8 negras de real+stat
  if (esc.cierre?.lineas) {
    esc.cierre.lineas.forEach((l, i) => anotar({ tipo: "cierre", f: f(statNeg) + i * Math.floor(CUADROS_NEGRAS / 2), f1: CUADROS, datos: { texto: l, ultima: i === esc.cierre!.lineas.length - 1 } }));
  }

  // LOOP BACK: la cámara vuelve al encuadre de apertura y la caja del título se re-escribe (spec 4.x).
  // Todos los textos de cierre se desvanecen en el último tramo para que el último cuadro empalme con el primero.
  anotar({ tipo: "gancho", f: f(loopNeg) + 2, f1: CUADROS, datos: { titulo: esc.gancho.titulo } });

  // Seguimiento (opcional): 1 compás antes del final del loop si cabe
  if (esc.seguimiento && totalNeg - loopNeg >= 12) {
    anotar({ tipo: "gancho", f: f(totalNeg - 4), f1: CUADROS, datos: { seguimiento: true } });
  }

  // ---- mt: tiempo de máquina por cuadro ----
  const lentoDe = (ff: number) => {
    for (const t of tramos) if (ff >= t.f0 && ff < t.f1) return t.lento;
    return 1;
  };
  const mt = new Float64Array(CUADROS + 1);
  for (let i = 0; i < CUADROS; i++) mt[i + 1] = mt[i] + 1 / FPS / lentoDe(i);
  // Cierre del loop: el tiempo de máquina del ÚLTIMO cuadro renderizado (CUADROS-1) debe ser ≡ 0
  // (mod periodo) para que el fotograma final coincida con el primero: el estado de la máquina se lee
  // como mt[f], así que el objetivo es el cuadro 1919, no el 1920 (que nunca se dibuja).
  {
    const periodo = maq.periodo;
    let add = (periodo - (mt[CUADROS - 1] % periodo)) % periodo;
    if (add > periodo / 2) add -= periodo;
    if (Math.abs(add) > 1e-9) {
      const a = f(juntosNeg + 8);
      const b = f(realNeg);
      const n = Math.max(1, b - a);
      const s = add / n;
      // offset acumulativo: crece 0→add a lo largo de la rampa (sus cuadros ganan `s` de tiempo de
      // máquina cada uno) y se queda en `add` para todo el tramo final, que es lo que alinea el loop
      for (let k = a + 1; k <= CUADROS; k++) mt[k] += Math.min(k - a, n) * s;
    }
  }

  // ---- estado y cámara por cuadro ----
  const seccionDe = (ff: number): SeccionPlan => {
    for (const s of secciones) if (ff >= s.f0 && ff < s.f1) return s;
    return secciones[secciones.length - 1];
  };
  const nombreSeccion = (s: SeccionPlan, ff: number): string => {
    if (s.tipo === "real") return ff < s.f0 + CUADROS_NEGRAS * 2 ? "real" : "stat";
    return s.tipo;
  };
  const lentoMaxLog = log2(lentoMax);
  const blurDe = (lento: number) => Math.max(0, Math.min(1, 1 - log2(lento) / Math.max(1, lentoMaxLog - 2)));

  const estadoEn = (ff: number): EstadoMaquina => {
    const s = seccionDe(ff);
    const cap = s.capitulo ?? 0;
    const lento = lentoDe(ff);
    const avance = Math.min(1, (ff - s.f0) / Math.max(1, s.f1 - s.f0));
    const seccion = nombreSeccion(s, ff);
    // vidrio: las cáscaras se hacen rayos X al entrar cada capítulo y en juntos; en el buzo se asoma el interior.
    // En el loop la máquina vuelve opaca como en el primer cuadro: el objetivo es 0 todo el tramo (el
    // lerp de la máquina no llega a 0 si el objetivo sube y baja en los últimos cuadros).
    let vidrio = 0;
    if (seccion === "capitulo" || seccion === "juntos" || seccion === "pago") vidrio = 1;
    else if (seccion === "buzo") vidrio = Math.min(1, avance * 1.6);
    return { seccion, capitulo: cap, avance, lento, blur: blurDe(lento), vidrio, chapa: 0 };
  };

  // Cámara: poses por sección (la máquina las da); transiciones de `mueve` negras al entrar cada sección;
  // el buzo interpola gancho→capítulo 1 en toda su duración; deriva orbital suave y periódica (cierra en loop).
  const cachePoses = new Map<number, Record<string, PoseCam | ((t: number) => PoseCam)>>();
  const poseDe = (s: SeccionPlan, ff: number): PoseCam => {
    const cap = s.capitulo ?? 0;
    if (!cachePoses.has(cap)) cachePoses.set(cap, maq.poses(cap));
    const mapa = cachePoses.get(cap)!;
    const clave = nombreSeccion(s, ff);
    const p = mapa[clave] ?? mapa[s.tipo] ?? mapa["gancho"];
    return typeof p === "function" ? p(0) : p;
  };
  const mueveNeg = 4; // 1 compás de transición entre secciones
  const camaraEn = (ff: number): PoseCam => {
    const s = seccionDe(ff);
    const idx = secciones.indexOf(s);
    const objetivo = poseDe(s, ff);
    let pose = objetivo;
    const negroLocal = (ff - s.f0) / CUADROS_NEGRAS;
    if (negroLocal < mueveNeg && idx > 0) {
      const prev = secciones[idx - 1];
      const desde = poseDe(prev, prev.f1 - 1);
      const t = Math.min(1, (ff - s.f0) / (mueveNeg * CUADROS_NEGRAS));
      const e = t * t * (3 - 2 * t);
      pose = {
        pos: [0, 1, 2].map((i) => desde.pos[i] + (objetivo.pos[i] - desde.pos[i]) * e) as [number, number, number],
        look: [0, 1, 2].map((i) => desde.look[i] + (objetivo.look[i] - desde.look[i]) * e) as [number, number, number],
        fov: desde.fov + (objetivo.fov - desde.fov) * e,
      };
    }
    // el buzo: de la pose del gancho a la del primer capítulo en toda la sección (el empujón)
    if (s.tipo === "buzo" && idx > 0) {
      const dest = poseDe(secciones[idx + 1], secciones[idx + 1].f0);
      const t = Math.min(1, (ff - s.f0) / Math.max(1, s.f1 - s.f0));
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; // easeInOutQuad
      pose = {
        pos: [0, 1, 2].map((i) => posesGanchoPos[i] + (dest.pos[i] - posesGanchoPos[i]) * e) as [number, number, number],
        look: [0, 1, 2].map((i) => posesGanchoLook[i] + (dest.look[i] - posesGanchoLook[i]) * e) as [number, number, number],
        fov: posesGanchoFov + (dest.fov - posesGanchoFov) * e,
      };
    }
    // deriva orbital: seno global de período = duración del video → 0 en el cuadro 0 y en el último (loop)
    const ang = 0.05 * Math.sin((2 * Math.PI * ff) / CUADROS);
    const cx = pose.look[0], cy = pose.look[1], cz = pose.look[2];
    const dx = pose.pos[0] - cx, dz = pose.pos[2] - cz;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    return {
      pos: [cx + dx * ca - dz * sa, pose.pos[1], cz + dx * sa + dz * ca],
      look: pose.look,
      fov: pose.fov,
    };
  };
  const posesGanchoPos = poseDe(secciones[0], 0).pos;
  const posesGanchoLook = poseDe(secciones[0], 0).look;
  const posesGanchoFov = poseDe(secciones[0], 0).fov;

  const velocidadEn = (ff: number) => 1 / lentoDe(ff);

  return {
    maquina: maq,
    tema: esc.tema,
    cuadros: CUADROS,
    fps: FPS,
    tramos,
    secciones,
    eventos,
    sfx,
    mt,
    estadoEn,
    camaraEn,
    velocidadEn,
    lentoEn: lentoDe,
  };
}

export const PLAN = construirPlan();

export { ANCHO_INT, ALTO_INT };
export { beatDeCuadro };
