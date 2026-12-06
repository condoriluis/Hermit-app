// El director: de momentos.json (lo único que escribe el agente, además del guion) saca las escenas del video: en qué
// cuadro entra cada una, con qué fondo y qué hace el stickman. La voz manda: cada momento se ancla a su palabra.
import momentos from "./datos/momentos.json";
import { DURACION, en } from "./tiempo";
import { NOMBRES_FONDOS } from "./fondos";
import { ACCIONES } from "./personaje";

export type Escena = {
  desde: number;
  hasta: number;
  fondo: string;
  accion: (typeof ACCIONES)[number];
  /** 'izquierda' o 'derecha': de qué lado del cuadro está el personaje (mira hacia el centro). */
  lado: "izquierda" | "derecha";
};

type Momento = { palabra: string; vez?: number; fondo?: string; accion?: string; lado?: string };

const MOMENTOS = momentos as unknown as { titulo?: string; fondo?: string; momentos: Momento[] };
const FONDO_DEFECTO = MOMENTOS.fondo && NOMBRES_FONDOS.includes(MOMENTOS.fondo) ? MOMENTOS.fondo : NOMBRES_FONDOS[0];
const accionDe = (a?: string): (typeof ACCIONES)[number] =>
  a && (ACCIONES as readonly string[]).includes(a) ? (a as (typeof ACCIONES)[number]) : "habla";
const ladoDe = (l?: string): "izquierda" | "derecha" => (l === "derecha" || l === "d" ? "derecha" : "izquierda");

/** Las escenas ordenadas por cuadro; la primera cubre desde el 0 y la última hasta el final de la voz. */
export const escenas: Escena[] = (() => {
  const lista = [...(MOMENTOS.momentos ?? [])]
    .map((m, i) => ({ m, desde: en(m.palabra ?? "", m.vez ?? 1), i }))
    .sort((a, b) => a.desde - b.desde || a.i - b.i);
  const out: Escena[] = [];
  let ultimo = 0;
  for (const { m, desde } of lista) {
    const d = Math.max(desde, ultimo);
    if (out.length) out[out.length - 1].hasta = d;
    out.push({ desde: d, hasta: DURACION, fondo: m.fondo ?? FONDO_DEFECTO, accion: accionDe(m.accion), lado: ladoDe(m.lado) });
    ultimo = d;
  }
  if (!out.length) out.push({ desde: 0, hasta: DURACION, fondo: FONDO_DEFECTO, accion: "habla", lado: "izquierda" });
  return out;
})();

/** La escena que manda en el cuadro `f` (la última que empezó). */
export const escenaEn = (f: number): { escena: Escena; indice: number } => {
  let i = 0;
  for (let k = 0; k < escenas.length; k++) if (escenas[k].desde <= f) i = k;
  return { escena: escenas[i], indice: i };
};

/** El título de portada (para portada_sin_ia). */
export const titulo = (MOMENTOS.titulo ?? "").trim();
