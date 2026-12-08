// La medida y las paletas del estilo "máquina en píxeles": vertical 1080×1920 a 60 fps, sin voz — la música
// es la narradora (115–130 BPM). La escena 3D se dibuja a 270×480 (o 480×270 en horizontal) y se agranda ×4
// con píxeles duros; todo el texto va en la misma retícula de 4 px con la fuente de puntos de fuente.ts.
// Los colores son los tokens medidos del kit (sección 3.6): dos temas, TALLER (navy + amarillo) y
// SYNTHWAVE (índigo + atardecer), y la UI se tiñe del tema.
import formato from "./datos/formato.json";

export const HORIZONTAL = formato.formato !== "vertical";
export const ANCHO = HORIZONTAL ? 1920 : 1080;
export const ALTO = HORIZONTAL ? 1080 : 1920;
export const FPS = 60;

/** Resolución interna del mundo 3D y de la UI: cada "píxel" del estilo son 4×4 de pantalla. */
export const ANCHO_INT = HORIZONTAL ? 480 : 270;
export const ALTO_INT = HORIZONTAL ? 270 : 480;
export const ESCALA = ANCHO / ANCHO_INT;

/** Zona segura (sección 5 del kit): la máquina no entra en el 18 % de arriba (HUD + título) ni en el 15 % de abajo. */
export const SAFE_TOP = Math.round(ALTO_INT * 0.18);
export const SAFE_BOT = Math.round(ALTO_INT * 0.15);

export type TemaId = "taller" | "synthwave";

export interface Paleta {
  fondo: string;
  fondo2: string;
  hui: string; // tinte general de las sombras/luz
  acento: string; // el acento del tema (amarillo taller / cian synthwave)
  acento2: string;
  texto: string;
  placa: string; // fondo de las placas de texto
  placaBorde: string;
  placaTexto: string;
  sub: string; // placa de la línea de dato
  subTexto: string;
  lcd: string; // número del tacómetro
  lcdFondo: string;
  sello: string; // rojo de REAL SPEED / stickers
  vidrio: string; // shell de rayos X
  rayas: string; // rayas de peligro
  rayaTexto: string;
}

export const PALETAS: Record<TemaId, Paleta> = {
  taller: {
    fondo: "#09112d",
    fondo2: "#110f29",
    hui: "#1b1a33",
    acento: "#fcc121",
    acento2: "#5688b3",
    texto: "#2b2a3f",
    placa: "#fef5dd",
    placaBorde: "#1d1b18",
    placaTexto: "#2b2a3f",
    sub: "#c45244",
    subTexto: "#fef5dd",
    lcd: "#8ff0c9",
    lcdFondo: "#0e1413",
    sello: "#c45244",
    vidrio: "#7fb6d9",
    rayas: "#fcc121",
    rayaTexto: "#2b2a3f",
  },
  synthwave: {
    fondo: "#0a0617",
    fondo2: "#13102e",
    hui: "#1e1840",
    acento: "#5fc8ff",
    acento2: "#ffd23f",
    texto: "#ffd7a8",
    placa: "#0d0a1f",
    placaBorde: "#e1d3bd",
    placaTexto: "#f2eee3",
    sub: "#0d0a1f",
    subTexto: "#ffd23f",
    lcd: "#4cd964",
    lcdFondo: "#0d0b20",
    sello: "#ff4d5e",
    vidrio: "#5fc8ff",
    rayas: "#ffd23f",
    rayaTexto: "#0d0a1f",
  },
};

/** La paleta de cuantización del mundo 3D: ~28 colores por tema, medida del kit. */
export const COLOR_3D: Record<TemaId, string[]> = {
  taller: [
    "#09112d", "#110f29", "#1b1a33", "#2b2a3f", "#4a4c6b",
    "#697194", "#90a6d1", "#636e91", "#3f496a",
    "#fcc121", "#fcdb61", "#fef5dd", "#fbf4e1",
    "#c45244", "#fda66a", "#db9c68", "#5688b3", "#c0d7dc",
    "#0c0b22", "#8ff0c9", "#ffffff",
  ],
  synthwave: [
    "#0a0617", "#0d0b20", "#13102e", "#191337", "#1e1840", "#261b46", "#312353",
    "#5a5186", "#5271a2", "#5d82b2",
    "#ffd7a8", "#f2c69c", "#c8734b", "#e1d3bd", "#1f5265",
    "#ff8c42", "#ff6fa0", "#ffd23f", "#5fc8ff", "#4cd964", "#0d0a1f", "#ffffff",
  ],
};

/** Colores de las partes: el juego de juguetes saturados del estilo (sección 3.3). */
export const MATERIAL = {
  amarillo: "#fcc121",
  amarilloClaro: "#fcdb61",
  rojo: "#c45244",
  rojoFuerte: "#e0523c",
  azul: "#5688b3",
  acero: "#90a6d1",
  aceroOsc: "#697194",
  cromo: "#dfe6f2",
  cobre: "#c8734b",
  cobreClaro: "#e8a878",
  plastico: "#fda66a",
  plasticoAzul: "#7fb6d9",
  verde: "#4cd964",
  rosa: "#ff6fa0",
  naranja: "#ff8c42",
  lavanda: "#5a5186",
  durazno: "#ffd7a8",
  teal: "#1f5265",
  crema: "#fef5dd",
  oscuro: "#2b2a3f",
  negro: "#14132b",
} as const;
