// La composición entera: el fondo de la escena, el stickman en su lado (caminando cruza el cuadro) y la voz.
// Los subtítulos karaoke no van aquí: se queman después con subtitulos.py de video-base sobre el render.
import React from "react";
import { AbsoluteFill, Audio, interpolate, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Fondo } from "./fondos";
import { Personaje, type Accion } from "./personaje";
import { escenaEn, escenas } from "./director";

const ANCHO_P = 0.24; // el personaje ocupa ~24 % del ancho
const LADO_I = 0.16; // borde izquierdo de su caja cuando está a la izquierda
const LADO_D = 0.60; // y a la derecha

export const Stickman: React.FC = () => {
  const f = useCurrentFrame();
  const { width: W, height: H } = useVideoConfig();
  const { escena, indice } = escenaEn(f);
  const anterior: Accion = indice > 0 ? escenas[indice - 1].accion : escena.accion;

  // Al caminar o correr cruza el cuadro: de su lado hacia el otro extremo de su recorrido.
  const cruza = escena.accion === "camina" || escena.accion === "corre";
  const desde = escena.lado === "izquierda" ? LADO_I : LADO_D;
  const hacia = escena.lado === "izquierda" ? LADO_I + 0.34 : LADO_D - 0.34;
  const left = cruza
    ? interpolate(f, [escena.desde, escena.hasta], [desde, hacia], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })
    : desde;

  return (
    <AbsoluteFill style={{ background: "#0b0b14" }}>
      <Fondo id={escena.fondo} f={f} w={W} h={H} />
      <div
        style={{
          position: "absolute",
          left: `${left * 100}%`,
          bottom: "16%",
          width: `${ANCHO_P * 100}%`,
          aspectRatio: "200 / 340",
          transform: escena.lado === "izquierda" ? "scaleX(-1)" : undefined,
        }}
      >
        <Personaje f={f} accion={escena.accion} anterior={anterior} entrada={escena.desde} />
      </div>
      <Audio src={staticFile("voz.wav")} />
    </AbsoluteFill>
  );
};
