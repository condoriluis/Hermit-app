import { Composition } from "remotion";
import { Video } from "./Video";
import { DURACION } from "./tiempo";
import { ANCHO, ALTO, FPS } from "./tema";

export const Root = () => (
  <Composition id="Video" component={Video} durationInFrames={DURACION} fps={FPS} width={ANCHO} height={ALTO} />
);
