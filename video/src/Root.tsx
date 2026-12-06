import { Composition } from "remotion";
import { Yoink, DURATION, FPS } from "./Yoink";

export const RemotionRoot: React.FC = () => {
  return <Composition id="Yoink" component={Yoink} durationInFrames={DURATION} fps={FPS} width={1920} height={1080} />;
};
