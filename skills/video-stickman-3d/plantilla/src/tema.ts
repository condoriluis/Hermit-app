// Medidas del estilo: vertical 1080×1920 (TikTok, Reels, Shorts) u horizontal 1920×1080 (YouTube), el que eligió el
// usuario en Hermit (la línea `Formato:`; `nuevo.py --formato` lo deja en datos/formato.json). Los subtítulos van
// palabra por palabra al 70 % de la altura, como en la referencia; en horizontal bajan a la franja inferior.
import { loadFont } from "@remotion/google-fonts/Poppins";
import formato from "./datos/formato.json";

export const HORIZONTAL = formato.formato === "horizontal";
export const ANCHO = HORIZONTAL ? 1920 : 1080;
export const ALTO = HORIZONTAL ? 1080 : 1920;
export const FPS = 30;

const poppins = loadFont("normal", { weights: ["800"], subsets: ["latin", "latin-ext"] });
export const LETRA = poppins.fontFamily;
export const FUNTES = poppins.waitUntilDone();

/** Tinta de los trazos y archivos: el marrón-negro cálido de la referencia. */
export const TINTA = "#231a17";
/** Cabeza de los personajes: blanco hueso. */
export const HUESO = "#fbfbf9";
/** La palabra activa de los subtítulos (y las de énfasis, en amarillo). */
export const SUBTITULO = "#ffffff";
export const ENFASIS = "#ffd84a";

/** La altura en píxeles de la palabra de subtítulo: 74 px a 1080 de ancho, como se midió en la referencia. */
export const SUBTAM = Math.round((ANCHO / 1080) * 74);
/** Centro vertical de los subtítulos: 70 % del alto (y ≈ 1344 px en 1920). */
export const SUB_Y = HORIZONTAL ? 0.78 : 0.7;
