import { Composition } from 'remotion';
import { FPS, Intro, TOTAL } from './Intro';

export const Root: React.FC = () => <Composition id="Intro" component={Intro} durationInFrames={TOTAL} fps={FPS} width={1280} height={720} />;
