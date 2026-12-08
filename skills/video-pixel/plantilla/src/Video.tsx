// El video completo: UN mundo 3D continuo bajo el post de píxeles, la UI en su retícula y la música del
// estilo (generada o la del usuario) con sus golpes en el cuadro que manda la hoja de ritmo.
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, continueRender, delayRender } from "remotion";
import { useEffect, useState } from "react";
import { PLAN } from "./director/plan";
import { Lienzo } from "./Lienzo";
import { CUADROS } from "./ritmo";

const SFX = new Set(["pip", "chirp", "boom", "whoosh", "slam", "pop", "tick"]);

export function Video() {
  const [espera] = useState(() => delayRender("Cargando el mundo"));
  const [listo, setListo] = useState(false);
  useEffect(() => {
    // las texturas de las máquinas se crean en canvas: esperar un cuadro para que el mundo exista
    setListo(true);
    continueRender(espera);
  }, [espera]);

  const sfx = PLAN.sfx.filter((e) => SFX.has(e.sonido));
  if (!listo) return null;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <Sequence from={0} durationInFrames={CUADROS}>
        <Lienzo />
      </Sequence>
      {/* la música del estilo: una pista sintetizada o la del usuario, ya cortada a los compases */}
      <Audio src={staticFile("musica.wav")} />
      {/* golpes del estilo, cada uno en su cuadro */}
      {sfx.map((e, i) => (
        <Sequence key={`sfx-${i}`} from={Math.max(0, e.f)} durationInFrames={40}>
          <Audio src={staticFile(`sfx/${e.sonido}.wav`)} volume={0.5} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
}
