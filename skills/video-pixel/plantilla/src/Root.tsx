import { Composition } from "remotion";
import { Video } from "./Video";
import { ANCHO, ALTO, FPS } from "./tema";
import { CUADROS } from "./ritmo";

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="Video"
      component={Video}
      durationInFrames={CUADROS}
      fps={FPS}
      width={ANCHO}
      height={ALTO}
    />
  );
};
