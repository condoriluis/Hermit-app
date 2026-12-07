// El plan del video: lee los datos (momentos.json, voz.json, formato.json) y arma los planos. Corre al empaquetar
// (webpack lo ejecuta en Node), así que es determinista y barato: nada de fechas ni azar sin semilla.
//
// Cada momento del guion es un plano: empieza en la palabra que ancla (`palabra`) o donde cae su `en`, y termina
// donde empieza el siguiente. De ahí salen los actores (pose, caras con sus tiempos), la cámara, los props, los
// efectos y los sonidos, todo en cuadros.
import momentosJson from "../datos/momentos.json";
import vozJson from "../datos/voz.json";
import formato from "../datos/formato.json";
import { FPS } from "../tema";
import { DURACION_VOZ } from "../tiempo";

export type Vec3 = [number, number, number];

export interface CaraEv {
  /** Cuadro dentro del plano en que entra la cara. */
  f: number;
  cara: string;
  boca: string;
}

export interface ActorPlan {
  id: string;
  /** Posición en el mundo [x, y, z]; y=0 es el piso. */
  pos: Vec3;
  escala: number;
  pose: string;
  parlanchin: boolean;
  caras: CaraEv[];
  /** Definición del actor (de `actores` en momentos.json). */
  color: string;
  cuerpo: string;
  pelo: string;
  extras: string[];
  /** true si el actor se ve en este plano (si no, se omite). */
  visible: boolean;
}

export interface PropPlan {
  tipo: string;
  pos: Vec3;
  giro: number;
  escala: number;
  /** Contorno de tinta: true/false lo fija el momento; null = lo decide el tipo de prop (los héroes lo llevan). */
  tinta: boolean | null;
  anim: string | null;
  texto: string | null;
}

export interface CamPlan {
  plano: string;
  movimiento: string;
  /** Punto [x,y,z] al que mira la cámara (siempre resuelto: actor, prop o centro). */
  hacia: Vec3;
}

export interface SfxEv {
  f: number;
  sonido: string;
}

export interface Shot {
  /** Cuadro global de inicio y fin (fin exclusivo). */
  t0: number;
  t1: number;
  set: string;
  setOpts: Record<string, unknown>;
  luz: string | null;
  camara: CamPlan;
  actores: ActorPlan[];
  props: PropPlan[];
  fx: string[];
  sfx: SfxEv[];
  transicion: "corte" | "fundido" | "destello" | "latigo";
}

interface Palabra {
  w: string;
  s: number;
  e: number;
}

const datos = momentosJson as {
  actores?: Record<string, Record<string, unknown>>;
  enfasis?: string[];
  momentos?: Record<string, unknown>[];
};
const voz = vozJson as { duracion?: number; palabras?: Palabra[] };
const palabras: Palabra[] = voz.palabras ?? [];

const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ñ ]/g, " ").replace(/\s+/g, " ").trim();

/** Índice de la primera palabra dicha que coincide con `buscar` (frase completa o palabra suelta). */
function buscaPalabra(buscar: string, desde = 0): number {
  const objetivo = norm(buscar);
  const toks = objetivo.split(" ").filter(Boolean);
  if (!toks.length) return -1;
  for (let i = desde; i < palabras.length; i++) {
    if (toks.length === 1) {
      if (norm(palabras[i].w) === toks[0]) return i;
      continue;
    }
    // frase: que las siguientes palabras dichas formen el objetivo
    const dicho = norm(palabras.slice(i, i + toks.length).map((p) => p.w).join(" "));
    if (dicho === objetivo) return i;
  }
  return -1;
}

function num(v: unknown, def = 0): number {
  return typeof v === "number" && Number.isFinite(v) ? v : def;
}

function pos3(v: unknown, def: Vec3 = [0, 0, 0]): Vec3 {
  if (Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === "number")) return [v[0], 0, v[1]];
  if (Array.isArray(v) && v.length >= 3 && v.every((n) => typeof n === "number")) return [v[0], v[1], v[2]];
  return def;
}

/** El cuadro dentro del plano (relativo a t0) en que cae una marca: por palabra dicha o por segundo (`en`). */
function marca(ev: Record<string, unknown>, t0: number): number {
  const palabra = typeof ev.palabra === "string" ? ev.palabra : null;
  if (palabra) {
    const i = buscaPalabra(palabra);
    if (i >= 0) return Math.max(0, Math.round(palabras[i].s * FPS) - t0);
  }
  if (typeof ev.en === "number") return Math.max(0, Math.round(ev.en * FPS));
  return 0;
}

function actoresDe(ev: Record<string, unknown>, t0: number, base: Record<string, Record<string, unknown>>): ActorPlan[] {
  const lista = Array.isArray(ev.actores) ? ev.actores : [];
  return lista
    .filter((a): a is Record<string, unknown> => !!a && typeof a === "object")
    .map((a) => {
      const id = String(a.id ?? "");
      const def = base[id] ?? {};
      const caras = (Array.isArray(a.caras) ? a.caras : [])
        .filter((c): c is Record<string, unknown> => !!c && typeof c === "object")
        .map((c) => ({
          f: Math.max(0, marca(c, t0)),
          cara: String(c.cara ?? "normal"),
          boca: String(c.boca ?? "linea"),
        }))
        .sort((x, y) => x.f - y.f);
      const extras = Array.isArray(def.extras) ? (def.extras as unknown[]).filter((e): e is string => typeof e === "string") : [];
      const extrasA = Array.isArray(a.extras) ? (a.extras as unknown[]).filter((e): e is string => typeof e === "string") : extras;
      return {
        id,
        pos: pos3(a.pos ?? a.en, [0, 0, 0]),
        escala: num(a.escala ?? def.escala, num(def.escala, 1)),
        pose: String(a.pose ?? def.pose ?? "de-pie"),
        parlanchin: !!(a.parlanchin ?? def.parlanchin),
        caras,
        color: String(def.color ?? a.color ?? "#f5c518"),
        cuerpo: String(def.cuerpo ?? a.cuerpo ?? "bean"),
        pelo: String(def.pelo ?? a.pelo ?? "calvo"),
        extras: extrasA,
        visible: true,
      };
    });
}

function propsDe(ev: Record<string, unknown>): PropPlan[] {
  const lista = Array.isArray(ev.props) ? ev.props : [];
  return lista
    .filter((p): p is Record<string, unknown> => !!p && typeof p === "object")
    .map((p) => ({
      tipo: String(p.tipo ?? "caja"),
      pos: pos3(p.pos ?? p.en, [0, 0, 0]),
      giro: num(p.giro, 0),
      escala: num(p.escala, 1),
      tinta: typeof p.tinta === "boolean" ? p.tinta : null,
      anim: typeof p.anim === "string" ? p.anim : null,
      texto: typeof p.texto === "string" ? p.texto : null,
    }));
}

function camaraDe(ev: Record<string, unknown>, actores: ActorPlan[], props: PropPlan[]): CamPlan {
  const c = (ev.camara ?? {}) as Record<string, unknown>;
  let hacia = pos3(c.hacia, [NaN, NaN, NaN]) as Vec3;
  if (!Number.isFinite(hacia[0])) {
    // Sin `hacia`: el primer actor del plano; si no hay, el primer prop; si no, el centro.
    const a = actores[0];
    if (a) hacia = [a.pos[0], a.pos[1] + 1.0, a.pos[2]];
    else if (props[0]) hacia = [props[0].pos[0], props[0].pos[1] + 0.8, props[0].pos[2]];
    else hacia = [0, 1.0, 0];
  }
  return {
    plano: String(c.plano ?? "medio"),
    movimiento: String(c.movimiento ?? "acerca"),
    hacia,
  };
}

function sfxDe(ev: Record<string, unknown>, t0: number): SfxEv[] {
  const lista = Array.isArray(ev.sfx) ? ev.sfx : [];
  const out: SfxEv[] = [];
  for (const s of lista) {
    if (typeof s === "string") out.push({ f: t0, sonido: s });
    else if (s && typeof s === "object") {
      const o = s as Record<string, unknown>;
      const sonido = String(o.sonido ?? o.tipo ?? "");
      if (!sonido) continue;
      out.push({ f: t0 + marca(o, t0), sonido });
    }
  }
  return out;
}

const TRANSICIONES = new Set(["corte", "fundido", "destello", "latigo"]);

export function plan(): { shots: Shot[]; palabras: Palabra[]; enfasis: Set<string>; duracion: number; horizontal: boolean } {
  const lista = (datos.momentos ?? []) as Record<string, unknown>[];
  const base = (datos.actores ?? {}) as Record<string, Record<string, unknown>>;
  const enfasis = new Set(((datos.enfasis ?? []) as string[]).map(norm));
  const fin = Math.round(((voz.duracion as number) || DURACION_VOZ) * FPS);

  // Tiempos de corte: cada momento empieza en su palabra; sin palabra, en su `en` (segundos del video); el último
  // acaba con la voz.
  const inicios: number[] = [];
  let desde = 0;
  for (const m of lista) {
    const p = typeof m.palabra === "string" ? m.palabra : "";
    let i = -1;
    if (p) {
      i = buscaPalabra(p, desde);
      if (i < 0) i = buscaPalabra(p, 0); // por si el ancla se repite y la 1ª vez ya pasó
    }
    if (i >= 0) {
      inicios.push(Math.max(0, Math.round(palabras[i].s * FPS)));
      desde = i + 1;
    } else if (typeof m.en === "number" && Number.isFinite(m.en)) {
      inicios.push(Math.max(0, Math.round(m.en * FPS)));
    } else {
      // Sin palabra dicha todavía (preview sin voz): repartir el video en partes iguales.
      inicios.push(Math.round((lista.indexOf(m) / Math.max(1, lista.length)) * fin));
    }
  }

  const shots: Shot[] = lista.map((m, i) => {
    const t0 = inicios[i];
    const t1 = i + 1 < lista.length ? inicios[i + 1] : fin;
    const actores = actoresDe(m, t0, base);
    const props = propsDe(m);
    const transicion = TRANSICIONES.has(String(m.transicion)) ? (m.transicion as Shot["transicion"]) : "corte";
    return {
      t0,
      t1,
      set: String(m.set ?? "sala"),
      setOpts: (m.setOpts ?? {}) as Record<string, unknown>,
      luz: typeof m.luz === "string" ? m.luz : null,
      camara: camaraDe(m, actores, props),
      actores,
      props,
      fx: Array.isArray(m.fx) ? (m.fx as string[]).filter((f): f is string => typeof f === "string") : [],
      sfx: sfxDe(m, t0),
      transicion,
    };
  });

  return { shots, palabras, enfasis, duracion: fin, horizontal: formato.formato === "horizontal" };
}

export const PLAN = plan();
