// La medida y la paleta del estilo "tablero de evidencias": documental horizontal 1920×1080 a 30 fps.
// Los colores son los tokens del kit (medidos en las referencias): tablero verde azulado, papel crema,
// tinta, y el rojo como único acento (conexión, énfasis, veredicto). Nada de captions de la narración:
// el único texto en pantalla es el que forma parte del expediente.
import { loadFont as loadSerif } from "@remotion/google-fonts/SourceSerif4";
import { loadFont as loadMono } from "@remotion/google-fonts/IBMPlexMono";
import formato from "./datos/formato.json";

export const HORIZONTAL = formato.formato !== "vertical";
export const ANCHO = HORIZONTAL ? 1920 : 1080;
export const ALTO = HORIZONTAL ? 1080 : 1920;
export const FPS = 30;

const serif = loadSerif("normal", { weights: ["400", "700", "900"], subsets: ["latin"] });
const mono = loadMono("normal", { weights: ["400", "600", "700"], subsets: ["latin"] });

export const FUNTES = Promise.all([serif.waitUntilDone(), mono.waitUntilDone()]);

/** Tokens exactos del estilo (kit evidence-board, sección 2.2). */
export const T = {
  tablero: "#1f3634",
  tableroClaro: "#2c4a47",
  mapaLinea: "#5f8a86",
  mapaNombre: "#8fb3ae",
  papel: "#ebe4d0",
  papelSombra: "#c9bfa5",
  papelLinea: "#d6ccb2",
  tinta: "#1d1b18",
  rojo: "#c8202a",
  etiquetaFondo: "#0e1413",
  etiquetaTexto: "#e9e6dc",
  tituloBlanco: "#f2eee3",
  sepiaClaro: "#cfc2a0",
  sepiaOscuro: "#8c7d5c",
  intertitulo: "#1d1a15",
} as const;

/** El lienzo del tablero: más grande que el encuadre para que la cámara vuele sin bordes. */
export const TABLERO_ANCHO = 4800;
export const TABLERO_ALTO = 2700;

/** Escala base tablero→pantalla: en horizontal llena los 1920×1080; en vertical llena el alto y recorta
 *  los lados (el tablero es 16:9 y el vertical es 9:16: la cámara enfoca una franja alta del expediente). */
export const ESCALA = Math.max(ANCHO / TABLERO_ANCHO, ALTO / TABLERO_ALTO);

export const SERIF = '"Source Serif 4", Georgia, serif';
export const MONO = '"IBM Plex Mono", "Courier New", monospace';

/** El rojo con un poco de ruido de tinta (sellos y subrayados se sienten marcados a mano). */
export const ROJO = T.rojo;
