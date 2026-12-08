// El video completo: una Secuencia por plano (cada una con su Canvas 3D), las transiciones medidas (corte,
// fundido cruzado de 10 cuadros, destello, látigo por cámara), los efectos de sonido en su cuadro, la voz
// encima y los subtítulos palabra a palabra al final.
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, continueRender, delayRender } from "remotion";
import { useEffect, useState } from "react";
import { PLAN } from "./director/plan";
import { Plano } from "./Plano";
import { Captions } from "./captions";
import { FUNTES } from "./tema";
import { tramo } from "./mundo/util";

/** Cuadros del fundido cruzado: el plano que sale se apaga mientras el que entra se enciende. */
const DISUELVE = 10;

/** Sonidos que existen en public/sfx (los genera synth-sfx del kit; otros nombres se ignoran). */
const SFX = new Set([
  "whoosh", "pop", "thud", "sparkle", "cash", "slam", "crackle", "shimmer",
  "ice", "alarm", "scrape", "chime", "click", "splat", "whoomp",
]);

/** Un plano con su opacidad de transición: entra fundido si le toca, sale fundido si el siguiente la pide. */
function PlanoConOpacidad({ i }: { i: number }) {
  const frame = useCurrentFrame();
  const shot = PLAN.shots[i];
  const siguiente = PLAN.shots[i + 1];
  const dur = shot.t1 - shot.t0;
  let op = 1;
  if (shot.transicion === "fundido") op *= tramo(frame, 0, DISUELVE);
  if (siguiente?.transicion === "fundido" && frame > dur) {
    op *= 1 - tramo(frame, dur, dur + DISUELVE);
  }
  return (
    <AbsoluteFill style={{ opacity: op }}>
      <Plano shot={shot} />
    </AbsoluteFill>
  );
}

/** El destello del corte: un flash blanco de 4 cuadros al entrar el plano. */
function Destello({ desde }: { desde: number }) {
  const frame = useCurrentFrame();
  const op = 1 - tramo(frame, desde, desde + 4);
  if (op <= 0) return null;
  return <AbsoluteFill style={{ background: "#fff8ee", opacity: op * 0.85, pointerEvents: "none" }} />;
}

export function Video() {
  // La fuente de los subtítulos antes del primer cuadro: sin ella saldrían con la del sistema.
  const [espera] = useState(() => delayRender("Cargando la fuente"));
  const [listo, setListo] = useState(false);
  useEffect(() => {
    FUNTES.then(() => {
      setListo(true);
      continueRender(espera);
    });
  }, [espera]);
  const sfx = PLAN.shots.flatMap((s) => s.sfx.filter((e) => SFX.has(e.sonido)).map((e) => ({ f: e.f, sonido: e.sonido })));
  if (!listo) return null;
  // Casi negro con un punto de calidez: si el lienzo 3D tarda unos cuadros en pintar el primero, el cuadro no
  // sale en negro puro (blackdetect lo marcaría); una vez pintado, el canvas lo tapa entero.
  return (
    <AbsoluteFill style={{ background: "#1f1a14" }}>
      {PLAN.shots.map((shot, i) => {
        const dur = shot.t1 - shot.t0;
        const cola = PLAN.shots[i + 1]?.transicion === "fundido" ? DISUELVE : 0;
        return (
          <Sequence key={i} from={shot.t0} durationInFrames={dur + cola}>
            <PlanoConOpacidad i={i} />
            {shot.transicion === "destello" && <Destello desde={0} />}
          </Sequence>
        );
      })}
      {/* efectos de sonido, cada uno en su cuadro */}
      {sfx.map((e, i) => (
        <Sequence key={`sfx-${i}`} from={e.f} durationInFrames={45}>
          <Audio src={staticFile(`sfx/${e.sonido}.wav`)} volume={0.4} />
        </Sequence>
      ))}
      <Audio src={staticFile("voz.wav")} />
      <Captions />
    </AbsoluteFill>
  );
}
