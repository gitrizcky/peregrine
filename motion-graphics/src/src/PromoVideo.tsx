import React from 'react';
import {AbsoluteFill, Sequence, useCurrentFrame} from 'remotion';
import storyboard from '../../docs/storyboard.json';
import {Stage, Vignette} from './components/Stage';
import {DemoChip} from './components/DemoChip';
import {Grain} from './components/Grain';
import {S1Hook} from './scenes/S1Hook';
import {S2Board} from './scenes/S2Board';
import {S3Drag} from './scenes/S3Drag';
import {S4Bottleneck} from './scenes/S4Bottleneck';
import {S5Detail} from './scenes/S5Detail';
import {S6Sprint} from './scenes/S6Sprint';
import {S7Outcome, OutcomeBoard} from './scenes/S7Outcome';
import {S8Cta} from './scenes/S8Cta';

type SceneC = React.FC<{f: number}>;
const COMPONENTS: Record<number, SceneC> = {1: S1Hook, 2: S2Board, 3: S3Drag, 4: S4Bottleneck, 5: S5Detail, 6: S6Sprint, 7: S7Outcome, 8: S8Cta};

/** Scenes render from the absolute frame so cross-scene continuity (carry-over text, shared elements) stays exact. */
const SceneHost: React.FC<{id: number; start: number}> = ({id, start}) => {
  const f = useCurrentFrame() + start;
  const C = COMPONENTS[id];
  return (
    <>
      {id === 7 && <OutcomeBoard f={f} />}
      <C f={f} />
    </>
  );
};

export const PromoVideo: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{backgroundColor: '#0B1F17', overflow: 'hidden'}}>
      <Stage f={f} />
      {storyboard.scenes.map((s) => (
        <Sequence key={s.id} from={s.start} durationInFrames={s.durationFrames} name={`S${s.id} ${s.name}`}>
          <SceneHost id={s.id} start={s.start} />
        </Sequence>
      ))}
      <Vignette f={f} />
      <DemoChip f={f} />
      <Grain f={f} />
    </AbsoluteFill>
  );
};
