// El plan del video: lee los datos (momentos.json, voz.json, formato.json) y arma la línea de tiempo del
// tablero de evidencias. Corre al empaquetar (webpack lo ejecuta en Node): determinista, sin fechas ni azar.
//
// La idea del estilo: UN solo tablero grande donde cada pieza (foto, memo, etiqueta, pin, cuerda, sello) cae
// en su sitio y se queda. La cámara vuela encima. Los beats de pantalla completa (año, intertítulo, vineta
// sepia, tesis, título) son capas encima del tablero, nunca cortan el tablero de verdad.
import momentosJson from "../datos/momentos.json";
import vozJson from "../datos/voz.json";
import formato from "../datos/formato.json";
import { FPS, TABLERO_ANCHO, TABLERO_ALTO } from "../tema";
import { DURACION_VOZ } from "../tiempo";

export type Pos = [number, number];

export interface ItemPlan {
  id: string;
  tipo: "foto" | "memo" | "cita";
  pos: Pos;
  /** Centro aproximado de la carta (para cámara, pins y cuerdas: `pos` es la esquina). */
  centro: Pos;
  rot: number;
  /** Cuadro en que entra (cae al tablero). */
  entra: number;
  src?: string;
  etiqueta?: string;
  ladoEtiqueta?: "arriba" | "abajo" | "izquierda" | "derecha";
  cabecera?: string;
  sub?: string;
  lineas?: string[];
  texto?: string;
  quien?: string;
  /** Número de pieza del expediente (EX. 01…). */
  ex: number;
}

export interface PinPlan {
  id: string;
  pos: Pos;
  etiqueta?: string;
  entra: number;
  rot?: number;
  /** "pieza" si cae sobre una carta (va en la capa elevada con las piezas); si no, sobre el tablero. */
  capa: "tablero" | "pieza";
}

export interface CuerdaPlan {
  de: Pos;
  a: Pos;
  f: number;
  punteada: boolean;
}

export type Movimiento = "acercamiento" | "alejamiento" | "planeo" | "latigo";

export interface CamKey {
  f: number;
  /** Punto del tablero que queda en el centro del encuadre. */
  x: number;
  y: number;
  zoom: number;
  mov: Movimiento;
}

export interface EvPlan {
  f: number;
  tipo:
    | "etiqueta" | "subrayado" | "circulo" | "tachado" | "sello" | "pin"
    | "foto" | "memo" | "cita" | "cuerda"
    | "ano" | "intertitulo" | "vineta" | "tesis" | "titulo";
  item?: string;
  linea?: number;
  texto?: string;
  lado?: string;
  payload?: Record<string, unknown>;
}

export interface Plan {
  duracion: number;
  horizontal: boolean;
  tablero: { ancho: number; alto: number };
  mapa: MapaPlan;
  items: ItemPlan[];
  pines: PinPlan[];
  cuerdas: CuerdaPlan[];
  camara: CamKey[];
  eventos: EvPlan[];
  sfx: { f: number; sonido: string }[];
}

export interface MapaPlan {
  semilla: number;
  puntos: { id: string; nombre: string; pos: Pos; tipo: string }[];
}

interface Palabra {
  w: string;
  s: number;
  e: number;
}

const datos = momentosJson as {
  formato?: string;
  tablero?: { ancho?: number; alto?: number };
  mapa?: { semilla?: number; puntos?: Record<string, unknown>[] };
  items?: Record<string, unknown>[];
  cuerdas?: Record<string, unknown>[];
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
    const dicho = norm(palabras.slice(i, i + toks.length).map((p) => p.w).join(" "));
    if (dicho === objetivo) return i;
  }
  return -1;
}

const fin = Math.max(1, Math.round(((voz.duracion as number) || DURACION_VOZ) * FPS));

/** El cuadro en que cae un ancla: por palabra dicha (`palabra`, buscando hacia adelante desde la última) o
 *  por segundo (`en`). Sin ancla: 0. Devuelve también el índice de palabra para seguir buscando. */
function marca(ev: Record<string, unknown>): { f: number; idx: number } {
  const p = typeof ev.palabra === "string" ? ev.palabra : null;
  if (p) {
    let i = buscaPalabra(p, marca.desde);
    if (i < 0) i = buscaPalabra(p, 0);
    if (i >= 0) {
      marca.desde = i + 1;
      return { f: Math.max(0, Math.round(palabras[i].s * FPS) - 2), idx: i }; // 2 cuadros antes: cae con la palabra
    }
  }
  if (typeof ev.en === "number" && Number.isFinite(ev.en)) return { f: Math.max(0, Math.round(ev.en * FPS)), idx: marca.desde };
  return { f: 0, idx: marca.desde };
}
marca.desde = 0;

function pos2(v: unknown, def: Pos): Pos {
  if (Array.isArray(v) && v.length >= 2 && v.every((n) => typeof n === "number")) return [v[0], v[1]];
  return def;
}

const str = (v: unknown, def = ""): string => (typeof v === "string" ? v : def);
const num = (v: unknown, def: number): number => (typeof v === "number" && Number.isFinite(v) ? v : def);

/** Resuelve `hacia` de un momento de cámara: id de item, id de punto del mapa, "tablero" o [x,y] crudo. */
function puntoDeHacia(
  hacia: unknown,
  items: Map<string, ItemPlan>,
  pines: Map<string, PinPlan>,
  puntosMapa: Map<string, Pos>
): Pos {
  if (typeof hacia === "string") {
    const it = items.get(hacia);
    if (it) return it.centro;
    const pi = pines.get(hacia);
    if (pi) return pi.pos;
    const mp = puntosMapa.get(hacia);
    if (mp) return mp;
    if (hacia === "tablero") return [TABLERO_ANCHO / 2, TABLERO_ALTO / 2];
  }
  return pos2(hacia, [TABLERO_ANCHO / 2, TABLERO_ALTO / 2]);
}

const MOVIMIENTOS = new Set(["acercamiento", "alejamiento", "planeo", "latigo"]);
const TIPOS_ITEM = new Set(["foto", "memo", "cita"]);
const SFX_POR_EVENTO: Record<string, string> = {
  pin: "pin",
  cuerda: "zip",
  etiqueta: "type",
  sello: "stamp",
  subrayado: "squeak",
  circulo: "squeak",
  foto: "paper",
  memo: "paper",
  cita: "paper",
  ano: "chime",
  intertitulo: "paper",
  vineta: "rattle",
  tesis: "thud",
  titulo: "glitch",
};

export function plan(): Plan {
  // --- El tablero y sus piezas declaradas -------------------------------------
  const mapa: MapaPlan = {
    semilla: num(datos.mapa?.semilla, 7),
    puntos: (datos.mapa?.puntos ?? [])
      .filter((p): p is Record<string, unknown> => !!p && typeof p === "object")
      .map((p) => ({
        id: str(p.id),
        nombre: str(p.nombre),
        pos: pos2(p.pos, [TABLERO_ANCHO / 2, TABLERO_ALTO / 2]),
        tipo: str(p.tipo, "ciudad"),
      })),
  };
  const puntosMapa = new Map(mapa.puntos.map((p) => [p.id, p.pos]));

  const items = new Map<string, ItemPlan>();
  // Mitad del tamaño de cada carta (ancho y alto aprox. en coords del tablero), para el centro.
  const MITAD: Record<ItemPlan["tipo"], Pos> = { foto: [416, 300], memo: [460, 150], cita: [420, 140] };
  (datos.items ?? []).forEach((it, i) => {
    const id = str(it.id, `item${i}`);
    const tipo = TIPOS_ITEM.has(str(it.tipo)) ? (str(it.tipo) as ItemPlan["tipo"]) : "memo";
    const pos = pos2(it.pos, [TABLERO_ANCHO / 2 + (i - 2) * 700, TABLERO_ALTO / 2 + (i % 2) * 500]);
    const [mw, mh] = MITAD[tipo];
    items.set(id, {
      id,
      tipo,
      pos,
      centro: [pos[0] + mw, pos[1] + mh],
      rot: num(it.rot, 0),
      entra: -1,
      src: typeof it.src === "string" ? it.src : undefined,
      etiqueta: typeof it.etiqueta === "string" ? it.etiqueta : undefined,
      ladoEtiqueta: (it.ladoEtiqueta as ItemPlan["ladoEtiqueta"]) ?? "arriba",
      cabecera: typeof it.cabecera === "string" ? it.cabecera : undefined,
      sub: typeof it.sub === "string" ? it.sub : undefined,
      lineas: Array.isArray(it.lineas) ? (it.lineas as unknown[]).map(String) : undefined,
      texto: typeof it.texto === "string" ? it.texto : undefined,
      quien: typeof it.quien === "string" ? it.quien : undefined,
      ex: num(it.ex, i + 1),
    });
  });
  const pines = new Map<string, PinPlan>();

  // --- Los momentos: cada uno es un evento con su cuadro ------------------------
  const eventos: EvPlan[] = [];
  const camara: CamKey[] = [];
  const cuerdas: CuerdaPlan[] = [];
  const sfx: { f: number; sonido: string }[] = [];

  const empuja = (tipo: EvPlan["tipo"], f: number, extra: Partial<EvPlan> = {}) => {
    eventos.push({ f, tipo, ...extra });
    const sonido = SFX_POR_EVENTO[tipo];
    if (sonido) sfx.push({ f: Math.max(0, f), sonido });
  };

  const momentos = (datos.momentos ?? []) as Record<string, unknown>[];
  for (const m of momentos) {
    const tipo = str(m.tipo);
    const { f } = marca(m);

    switch (tipo) {
      case "camara": {
        const hacia = puntoDeHacia(m.hacia, items, pines, puntosMapa);
        camara.push({
          f,
          x: hacia[0],
          y: hacia[1],
          zoom: Math.max(0.6, num(m.zoom, 2.2)),
          mov: MOVIMIENTOS.has(str(m.movimiento)) ? (str(m.movimiento) as Movimiento) : "planeo",
        });
        if (str(m.movimiento) === "latigo") sfx.push({ f, sonido: "whoosh" });
        break;
      }
      case "foto":
      case "memo":
      case "cita": {
        const id = str(m.item);
        const it = items.get(id);
        if (it) {
          it.entra = f;
          empuja(tipo, f, { item: id });
        }
        break;
      }
      case "pin": {
        const id = str(m.item);
        // El pin cae sobre un punto del mapa o sobre una pieza ya puesta (en la pieza va arriba,
        // donde la carta dibuja su propio pivote; en el mapa, directo sobre el punto).
        let pos: Pos | null = null;
        let capa: PinPlan["capa"] = "tablero";
        const mp = mapa.puntos.find((p) => p.id === id);
        const pieza = items.get(id);
        if (mp) pos = mp.pos;
        else if (pieza) {
          pos = [pieza.centro[0], pieza.pos[1] - 14];
          capa = "pieza";
        }
        if (pos) {
          const rot = num(m.rot, (id.charCodeAt(0) % 5) - 2);
          pines.set(id, { id, pos, etiqueta: typeof m.etiqueta === "string" ? m.etiqueta : undefined, entra: f, rot, capa });
          empuja("pin", f, { item: id });
        }
        break;
      }
      case "cuerda": {
        const resolver = (ref: unknown): Pos | null => {
          const s = str(ref);
          const mp = mapa.puntos.find((p) => p.id === s);
          if (mp) return mp.pos;
          const it = items.get(s);
          if (it) return it.centro;
          const pi = pines.get(s);
          if (pi) return pi.pos;
          return pos2(ref, [NaN, NaN]) as Pos;
        };
        const a = resolver(m.de);
        const b = resolver(m.a);
        if (a && b && Number.isFinite(a[0]) && Number.isFinite(b[0])) {
          cuerdas.push({ de: a, a: b, f, punteada: !!m.punteada });
          empuja("cuerda", f);
        }
        break;
      }
      case "etiqueta":
      case "subrayado":
      case "circulo":
      case "tachado":
      case "sello":
        empuja(tipo, f, {
          item: str(m.item) || undefined,
          linea: num(m.linea, -1) >= 0 ? num(m.linea, -1) : undefined,
          texto: typeof m.texto === "string" ? m.texto : undefined,
          lado: typeof m.lado === "string" ? m.lado : undefined,
        });
        break;
      case "ano":
      case "intertitulo":
      case "vineta":
      case "tesis":
      case "titulo":
        // Toque de la casa: antes de la tesis, un último pin rojo se clava en el centro del mapa.
        if (tipo === "tesis" && !pines.has("cierre")) {
          pines.set("cierre", { id: "cierre", pos: [TABLERO_ANCHO / 2, TABLERO_ALTO * 0.44], entra: Math.max(0, f - 10), capa: "tablero" });
          empuja("pin", Math.max(0, f - 10), { item: "cierre" });
        }
        empuja(tipo, f, { payload: m });
        break;
      case "red": {
        // El pull-out final: la cámara se va al tablero entero, lento. Sin ancla propia va al final del video.
        const tieneAncla = typeof m.palabra === "string" || typeof m.en === "number";
        camara.push({ f: tieneAncla ? f : fin - Math.round(2 * FPS), x: TABLERO_ANCHO / 2, y: TABLERO_ALTO / 2, zoom: 1, mov: "alejamiento" });
        break;
      }
      default:
        break;
    }
  }

  // Cámara por omisión: si no hay ni una, un plano general lento del tablero.
  if (!camara.length) camara.push({ f: 0, x: TABLERO_ANCHO / 2, y: TABLERO_ALTO / 2, zoom: 1, mov: "planeo" });
  camara.sort((a, b) => a.f - b.f);

  // Duración de cada overlay de pantalla completa: hasta el siguiente momento o `dura`.
  const ordenados = eventos.filter((e) => ["ano", "intertitulo", "vineta", "tesis", "titulo"].includes(e.tipo)).sort((a, b) => a.f - b.f);
  const finTodo = fin + Math.round(1.5 * FPS);
  for (let i = 0; i < ordenados.length; i++) {
    const e = ordenados[i];
    const siguiente = ordenados[i + 1]?.f ?? finTodo;
    const dura = num(e.payload?.dura, (siguiente - e.f) / FPS);
    e.payload = { ...(e.payload ?? {}), f1: e.f + Math.round(dura * FPS) };
  }

  return {
    duracion: finTodo,
    horizontal: formato.formato !== "vertical",
    tablero: { ancho: TABLERO_ANCHO, alto: TABLERO_ALTO },
    mapa,
    items: [...items.values()].sort((a, b) => a.entra - b.entra),
    pines: [...pines.values()],
    cuerdas,
    camara,
    eventos,
    sfx,
  };
}

export const PLAN = plan();
