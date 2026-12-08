// El video completo: UN tablero gigante bajo una cámara 2D que vuela (plano general, acercamientos,
// látigos y el pull-out final), las piezas que caen en su sitio, las cuerdas y pins, los sellos y las
// etiquetas que llegan con la palabra, y encima los beats de pantalla completa (año, intertítulo,
// vineta sepia, tesis, título). La voz manda; no hay subtítulos de la narración.
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame, continueRender, delayRender } from "remotion";
import { useEffect, useState } from "react";
import { PLAN } from "./director/plan";
import { camaraEn } from "./camara";
import { CamaraTablero, LuzTablero, Pelicula, Mapa, Superficie } from "./tablero/Pizarra";
import { Pieza, Pin, Cuerda, Sello } from "./tablero/items";
import { Ano, Intertitulo, Vineta, Tesis, Titulo } from "./escenas";
import { FUNTES, ANCHO, ALTO, T, SERIF, MONO, ESCALA } from "./tema";
import { tramo } from "./tablero/util";
import type { EvPlan, ItemPlan } from "./director/plan";

const ESCENAS: Record<string, React.ComponentType<{ f: number; f1: number; payload: Record<string, unknown> }>> = {
  ano: Ano,
  intertitulo: Intertitulo,
  vineta: Vineta,
  tesis: Tesis,
  titulo: Titulo,
};

const SFX = new Set([
  "paper", "pin", "zip", "type", "squeak", "stamp", "whoosh", "rattle", "glitch", "chime", "thud",
]);

/** El golpe de un sello sacude el encuadre dos cuadros (6 px). */
function usaSelloReciente(evs: EvPlan[], f: number): number {
  let golpe = 0;
  for (const e of evs) {
    if (e.tipo === "sello") {
      const d = f - e.f;
      if (d >= 0 && d < 7) golpe = Math.max(golpe, (1 - d / 7) * 6);
    }
  }
  return golpe;
}

export function Video() {
  const [espera] = useState(() => delayRender("Cargando las fuentes"));
  const [listo, setListo] = useState(false);
  useEffect(() => {
    FUNTES.then(() => {
      setListo(true);
      continueRender(espera);
    });
  }, [espera]);

  const frame = useCurrentFrame();
  const vista = camaraEn(PLAN.camara, frame);
  const sacudida = usaSelloReciente(PLAN.eventos, frame);
  const itemsPorId = new Map(PLAN.items.map((i) => [i.id, i]));

  const sfx = PLAN.sfx.filter((e) => SFX.has(e.sonido));
  const overlays = PLAN.eventos.filter((e) => ESCENAS[e.tipo]);
  const sellos = PLAN.eventos.filter((e) => e.tipo === "sello");

  if (!listo) return null;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {/* el escenario: el tablero bajo la cámara, con la sacudida del sello encima */}
      <div style={{ position: "absolute", inset: 0, transform: `translate(${sacudida * Math.sin(frame * 2.1)}px, ${sacudida * Math.cos(frame * 1.7)}px)` }}>
        {/* fondo: superficie + mapa, la capa más profunda */}
        <CamaraTablero vista={vista} factor={1}>
          <Superficie />
          <Mapa mapa={PLAN.mapa} />
        </CamaraTablero>
        {/* frente: cartas, pins y cuerdas — elevadas sobre el tablero (paralaje) */}
        <CamaraTablero vista={vista} factor={1.04}>
          {PLAN.cuerdas.map((c, i) => (
            <Cuerda key={i} c={c} f={frame} />
          ))}
          {PLAN.pines.map((p) => (
            <Pin key={p.id} p={p} f={frame} />
          ))}
          {PLAN.items.map((it) => (
            <Pieza key={it.id} it={it} f={frame} evs={PLAN.eventos} />
          ))}
        </CamaraTablero>
        <LuzTablero vista={vista} />
      </div>
      {/* sellos: caen sobre su pieza */}
      {sellos.map((e, i) => {
        const it = e.item ? itemsPorId.get(e.item) : undefined;
        const pos = it ? posSello(it) : ([ANCHO / 2 - 180, ALTO / 2 - 60] as [number, number]);
        // El sello se dibuja en coordenadas de pantalla: hay que llevar la posición del tablero a pantalla.
        const s = vista.zoom * ESCALA;
        const sx = ANCHO / 2 + (pos[0] - vista.x) * s;
        const sy = ALTO / 2 + (pos[1] - vista.y) * s;
        return <Sello key={i} texto={e.texto ?? "VERIFIED"} x={sx} y={sy} rot={-11 - (i % 3) * 2} f={frame} t0={e.f} />;
      })}
      {/* beats de pantalla completa */}
      {overlays.map((e, i) => {
        const C = ESCENAS[e.tipo];
        const f1 = Number(e.payload?.f1 ?? e.f + 90);
        return <C key={i} f={e.f} f1={f1} payload={e.payload ?? {}} />;
      })}
      {/* sonido */}
      {sfx.map((e, i) => (
        <Sequence key={`sfx-${i}`} from={Math.max(0, e.f)} durationInFrames={50}>
          <Audio src={staticFile(`sfx/${e.sonido}.wav`)} volume={0.5} />
        </Sequence>
      ))}
      <Audio src={staticFile("voz.wav")} />
      <Pelicula />
    </AbsoluteFill>
  );
}

/** Dónde cae el sello sobre cada tipo de pieza (esquina libre de la carta, en coords del tablero). */
function posSello(it: ItemPlan): [number, number] {
  switch (it.tipo) {
    case "foto":
      return [it.pos[0] + 240, it.pos[1] + 330];
    case "cita":
      return [it.pos[0] + 180, it.pos[1] + 260];
    default:
      return [it.pos[0] + 330, it.pos[1] + 420];
  }
}
