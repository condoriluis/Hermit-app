import { Composition } from "remotion";
import { Stickman } from "./Stickman";
import formato from "./datos/formato.json";
import { DURACION, FPS } from "./tiempo";

export const Root = () => (
  <Composition
    id="Stickman"
    component={Stickman}
    durationInFrames={Math.max(1, DURACION)}
    fps={FPS}
    width={formato.formato === "horizontal" ? 1920 : 1080}
    height={formato.formato === "horizontal" ? 1080 : 1920}
  />
);
