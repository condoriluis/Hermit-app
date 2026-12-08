// Los subtítulos del estilo: una palabra a la vez, Poppins ExtraBlack grande al 70 % de la altura, con entrada
// elástica al aparecer y las palabras de énfasis en amarillo. Van sobre el 3D, nunca dentro del mundo.
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { PLAN } from "./director/plan";
import { LETRA, SUBTAM, SUB_Y, SUBTITULO, ENFASIS, ANCHO } from "./tema";
import { rebote } from "./mundo/util";

const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9ñ]/g, "");

export function Captions() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const palabras = PLAN.palabras;
  if (!palabras.length) return null;

  // la palabra vigente: la última que ya empezó (se mantiene hasta que entra la siguiente)
  let i = -1;
  for (let k = 0; k < palabras.length; k++) {
    if (palabras[k].s <= t) i = k;
    else break;
  }
  if (i < 0) return null;
  const p = palabras[i];
  const entra = (t - p.s) * fps; // cuadros desde que empezó la palabra
  const pop = rebote(Math.min(1, entra / 4)); // entra elástica en 4 cuadros
  const escala = 0.6 + 0.4 * Math.max(0, Math.min(1.15, pop));
  const enfasis = PLAN.enfasis.has(norm(p.w));

  return (
    <AbsoluteFill style={{ justifyContent: "flex-start", alignItems: "center", pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          top: `${SUB_Y * 100}%`,
          transform: `translateY(-50%) scale(${escala * (enfasis ? 1.1 : 1)})`,
          fontFamily: LETRA,
          fontWeight: 800,
          fontSize: SUBTAM,
          color: enfasis ? ENFASIS : SUBTITULO,
          textAlign: "center",
          maxWidth: ANCHO * 0.86,
          lineHeight: 1.05,
          // contorno negro del estilo: el texto blanco se lee sobre cualquier fondo pintado
          WebkitTextStroke: `${Math.max(4, Math.round((ANCHO / 1080) * 9))}px #000`,
          textShadow: "0 4px 0 rgba(0,0,0,0.45), 0 0 14px rgba(0,0,0,0.4)",
          letterSpacing: "0.5px",
          whiteSpace: "pre-wrap",
        }}
      >
        {p.w}
      </div>
    </AbsoluteFill>
  );
}
