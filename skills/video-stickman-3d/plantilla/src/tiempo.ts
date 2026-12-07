// La duración del video en cuadros: la de la voz (src/datos/voz.json, la escribe alinear.py) más una cola de 0,6 s.
// Sin voz todavía (el proyecto recién creado), se estima por las palabras del guion a 2,7 palabras por segundo, el
// ritmo medido de la referencia: solo sirve para el preview de Remotion Studio.
import voz from "./datos/voz.json";
import guion from "./datos/guion.json";
import { FPS } from "./tema";

const COLA = 0.6;

function estimada(): number {
  const palabras = (guion as { texto?: string }).texto
    ?.split(/\s+/)
    .filter((w) => /[a-záéíóúñü0-9]/i.test(w)).length ?? 0;
  return Math.max(10, palabras / 2.7 + COLA);
}

export const DURACION_VOZ = (voz as { duracion?: number }).duracion || estimada();
export const DURACION = Math.max(1, Math.round(DURACION_VOZ * FPS));
