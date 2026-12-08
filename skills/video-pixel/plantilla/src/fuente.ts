// La fuente de puntos del estilo: bitmap de 5×7 (un bit por píxel interno), sin suavizado. Cada glifo son 7
// filas de 5 bits (bit 4 = columna izquierda). Los textos del kit son siempre MAYÚSCULAS; lo que no esté en la
// tabla lo avisa hacer.py antes de renderizar.
export const GLIFO_ANCHO = 5;
export const GLIFO_ALTO = 7;
export const AVANCE = 6; // 5 de glifo + 1 de aire

const g = (rows: number[]) => rows;

export const FUENTE: Record<string, number[]> = {
  " ": g([0, 0, 0, 0, 0, 0, 0]),
  "0": g([0b01110, 0b10001, 0b10011, 0b10101, 0b11001, 0b10001, 0b01110]),
  "1": g([0b00100, 0b01100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110]),
  "2": g([0b01110, 0b10001, 0b00001, 0b00010, 0b00100, 0b01000, 0b11111]),
  "3": g([0b11111, 0b00010, 0b00100, 0b00010, 0b00001, 0b10001, 0b01110]),
  "4": g([0b00010, 0b00110, 0b01010, 0b10010, 0b11111, 0b00010, 0b00010]),
  "5": g([0b11111, 0b10000, 0b11110, 0b00001, 0b00001, 0b10001, 0b01110]),
  "6": g([0b00110, 0b01000, 0b10000, 0b11110, 0b10001, 0b10001, 0b01110]),
  "7": g([0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b01000, 0b01000]),
  "8": g([0b01110, 0b10001, 0b10001, 0b01110, 0b10001, 0b10001, 0b01110]),
  "9": g([0b01110, 0b10001, 0b10001, 0b01111, 0b00001, 0b00010, 0b01100]),
  A: g([0b01110, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001]),
  B: g([0b11110, 0b10001, 0b10001, 0b11110, 0b10001, 0b10001, 0b11110]),
  C: g([0b01110, 0b10001, 0b10000, 0b10000, 0b10000, 0b10001, 0b01110]),
  D: g([0b11100, 0b10010, 0b10001, 0b10001, 0b10001, 0b10010, 0b11100]),
  E: g([0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b11111]),
  F: g([0b11111, 0b10000, 0b10000, 0b11110, 0b10000, 0b10000, 0b10000]),
  G: g([0b01110, 0b10001, 0b10000, 0b10111, 0b10001, 0b10001, 0b01111]),
  H: g([0b10001, 0b10001, 0b10001, 0b11111, 0b10001, 0b10001, 0b10001]),
  I: g([0b01110, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b01110]),
  J: g([0b00111, 0b00010, 0b00010, 0b00010, 0b00010, 0b10010, 0b01100]),
  K: g([0b10001, 0b10010, 0b10100, 0b11000, 0b10100, 0b10010, 0b10001]),
  L: g([0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b10000, 0b11111]),
  M: g([0b10001, 0b11011, 0b10101, 0b10101, 0b10001, 0b10001, 0b10001]),
  N: g([0b10001, 0b11001, 0b10101, 0b10011, 0b10001, 0b10001, 0b10001]),
  O: g([0b01110, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110]),
  P: g([0b11110, 0b10001, 0b10001, 0b11110, 0b10000, 0b10000, 0b10000]),
  Q: g([0b01110, 0b10001, 0b10001, 0b10001, 0b10101, 0b10010, 0b01101]),
  R: g([0b11110, 0b10001, 0b10001, 0b11110, 0b10100, 0b10010, 0b10001]),
  S: g([0b01111, 0b10000, 0b10000, 0b01110, 0b00001, 0b00001, 0b11110]),
  T: g([0b11111, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00100]),
  U: g([0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01110]),
  V: g([0b10001, 0b10001, 0b10001, 0b10001, 0b10001, 0b01010, 0b00100]),
  W: g([0b10001, 0b10001, 0b10001, 0b10101, 0b10101, 0b10101, 0b01010]),
  X: g([0b10001, 0b10001, 0b01010, 0b00100, 0b01010, 0b10001, 0b10001]),
  Y: g([0b10001, 0b10001, 0b01010, 0b00100, 0b00100, 0b00100, 0b00100]),
  Z: g([0b11111, 0b00001, 0b00010, 0b00100, 0b01000, 0b10000, 0b11111]),
  "!": g([0b00100, 0b00100, 0b00100, 0b00100, 0b00100, 0b00000, 0b00100]),
  "?": g([0b01110, 0b10001, 0b00001, 0b00010, 0b00100, 0b00000, 0b00100]),
  ".": g([0b00000, 0b00000, 0b00000, 0b00000, 0b00000, 0b00110, 0b00110]),
  ",": g([0b00000, 0b00000, 0b00000, 0b00000, 0b00110, 0b00100, 0b01000]),
  ":": g([0b00000, 0b00110, 0b00110, 0b00000, 0b00110, 0b00110, 0b00000]),
  ";": g([0b00000, 0b00110, 0b00110, 0b00000, 0b00110, 0b00100, 0b01000]),
  "'": g([0b00100, 0b00100, 0b01000, 0b00000, 0b00000, 0b00000, 0b00000]),
  '"': g([0b01010, 0b01010, 0b01010, 0b00000, 0b00000, 0b00000, 0b00000]),
  "-": g([0b00000, 0b00000, 0b00000, 0b11111, 0b00000, 0b00000, 0b00000]),
  "–": g([0b00000, 0b00000, 0b00000, 0b11111, 0b00000, 0b00000, 0b00000]),
  "—": g([0b00000, 0b00000, 0b00000, 0b11111, 0b00000, 0b00000, 0b00000]),
  "+": g([0b00000, 0b00100, 0b00100, 0b11111, 0b00100, 0b00100, 0b00000]),
  "=": g([0b00000, 0b00000, 0b11111, 0b00000, 0b11111, 0b00000, 0b00000]),
  "/": g([0b00001, 0b00010, 0b00010, 0b00100, 0b01000, 0b01000, 0b10000]),
  "\\": g([0b10000, 0b01000, 0b01000, 0b00100, 0b00010, 0b00010, 0b00001]),
  "×": g([0b00000, 0b10001, 0b01010, 0b00100, 0b01010, 0b10001, 0b00000]),
  "%": g([0b11001, 0b11010, 0b00010, 0b00100, 0b01000, 0b01011, 0b10011]),
  "(": g([0b00010, 0b00100, 0b01000, 0b01000, 0b01000, 0b00100, 0b00010]),
  ")": g([0b01000, 0b00100, 0b00010, 0b00010, 0b00010, 0b00100, 0b01000]),
  "·": g([0b00000, 0b00000, 0b00110, 0b00110, 0b00000, 0b00000, 0b00000]),
  "▶": g([0b10000, 0b11000, 0b11100, 0b11110, 0b11100, 0b11000, 0b10000]),
  "‖": g([0b01010, 0b01010, 0b01010, 0b01010, 0b01010, 0b01010, 0b01010]),
  "<": g([0b00010, 0b00100, 0b01000, 0b10000, 0b01000, 0b00100, 0b00010]),
  ">": g([0b01000, 0b00100, 0b00010, 0b00001, 0b00010, 0b00100, 0b01000]),
};

/** Ancho en píxeles internos de un texto a escala 1 (cada carácter: AVANCE píxeles). */
export function anchoTexto(texto: string, escala = 1): number {
  return texto.length * AVANCE * escala - escala;
}

/** Dibuja un texto en el canvas 2D a resolución interna. `x,y` = esquina sup. izquierda en píxeles
 *  internos. Devuelve el ancho ocupado. */
export function texto(
  ctx: CanvasRenderingContext2D,
  t: string,
  x: number,
  y: number,
  escala: number,
  color: string,
  contorno?: string,
): number {
  const s = t.toUpperCase();
  const px = Math.round(x);
  const py = Math.round(y);
  const w = anchoTexto(s, escala);
  if (contorno) {
    for (const [dx, dy] of [[-escala, 0], [escala, 0], [0, -escala], [0, escala]] as const) {
      pintar(ctx, s, px + dx, py + dy, escala, contorno);
    }
  }
  pintar(ctx, s, px, py, escala, color);
  return w;
}

function pintar(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, escala: number, color: string) {
  ctx.fillStyle = color;
  let cx = x;
  for (const ch of s) {
    const glifo = FUENTE[ch] ?? FUENTE["?"];
    for (let r = 0; r < GLIFO_ALTO; r++) {
      const fila = glifo[r];
      for (let c = 0; c < GLIFO_ANCHO; c++) {
        if (fila & (1 << (GLIFO_ANCHO - 1 - c))) {
          ctx.fillRect(cx + c * escala, y + r * escala, escala, escala);
        }
      }
    }
    cx += AVANCE * escala;
  }
}

/** Dibuja texto centrado en `cx` (píxel interno). */
export function textoCentrado(
  ctx: CanvasRenderingContext2D,
  t: string,
  cx: number,
  y: number,
  escala: number,
  color: string,
  contorno?: string,
): number {
  return texto(ctx, t, cx - anchoTexto(t, escala) / 2, y, escala, color, contorno);
}

/** Los caracteres que la fuente sabe dibujar (para que hacer.py valide los textos). */
export const CARACTERES = Object.keys(FUENTE).join("");
