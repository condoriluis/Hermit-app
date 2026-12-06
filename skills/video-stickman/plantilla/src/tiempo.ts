// La voz manda: cada escena entra en el cuadro en que se dice su palabra. voz.json lo escribe scripts/voz.py con los
// tiempos del alineador de Hermit sobre la voz.
import voz from "./datos/voz.json";

export const FPS = 30;
export const PALABRAS: { w: string; s: number; e: number }[] = voz.palabras;
export const DURACION = Math.max(1, Math.ceil((voz.duracion + 0.5) * FPS));

export const cuadro = (s: number) => Math.round(s * FPS);

const normal = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9ñ%$]/g, "");

/** Índice de la voz donde empieza `texto` (una o varias palabras seguidas), la vez `n`. -1 si no se dice. */
export const indice = (texto: string, n = 1): number => {
  const buscadas = texto.split(/\s+/).map(normal).filter(Boolean);
  let vistas = 0;
  for (let i = 0; i + buscadas.length <= PALABRAS.length; i++) {
    if (buscadas.every((b, k) => normal(PALABRAS[i + k].w) === b) && ++vistas === n) return i;
  }
  return -1;
};

/** Cuadro en que empieza a decirse `texto`; si la voz no lo dice, 0 (el --revisa ya lo habría parado). */
export const en = (texto: string, n = 1) => {
  const i = indice(texto, n);
  return i < 0 ? 0 : cuadro(PALABRAS[i].s);
};
