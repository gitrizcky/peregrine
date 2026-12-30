import React from 'react';
import {Composition, Series, type CalculateMetadataFunction} from 'remotion';
import {Background} from './components/Common';
import './lib/fonts';
import {LowerThird, lowerThirdDefaults} from './scenes/S01LowerThird';
import {HookBiaya, hookBiayaDefaults} from './scenes/S02HookBiaya';
import {HargaPerSeat, hargaPerSeatDefaults} from './scenes/S03HargaPerSeat';
import {AlurBergerbang, alurBergerbangDefaults} from './scenes/S04AlurBergerbang';
import {QualityGate, qualityGateDefaults} from './scenes/S05QualityGate';
import {TigaMinggu, tigaMingguDefaults} from './scenes/S06TigaMinggu';
import {WorkflowAI, workflowAIDefaults} from './scenes/S07WorkflowAI';
import {Arsitektur, arsitekturDefaults} from './scenes/S08Arsitektur';
import {RincianBiaya, rincianBiayaDefaults} from './scenes/S09RincianBiaya';
import {Pelajaran, pelajaranDefaults} from './scenes/S10Pelajaran';
import {EndCard, endCardDefaults} from './scenes/S11EndCard';

const FPS = 30;
// Every clip takes `durationInSeconds` from its props, so length can be changed in the Studio or with --props.
const byDuration: CalculateMetadataFunction<{durationInSeconds: number}> = ({props}) => ({
  durationInFrames: Math.round(props.durationInSeconds * FPS),
});

type Clip = {id: string; component: React.FC<any>; defaultProps: {durationInSeconds: number} & Record<string, unknown>};

export const CLIPS: Clip[] = [
  {id: '01-LowerThird', component: LowerThird, defaultProps: lowerThirdDefaults},
  {id: '02-HookBiaya', component: HookBiaya, defaultProps: hookBiayaDefaults},
  {id: '03-HargaPerSeat', component: HargaPerSeat, defaultProps: hargaPerSeatDefaults},
  {id: '04-AlurBergerbang', component: AlurBergerbang, defaultProps: alurBergerbangDefaults},
  {id: '05-QualityGate', component: QualityGate, defaultProps: qualityGateDefaults},
  {id: '06-TigaMinggu', component: TigaMinggu, defaultProps: tigaMingguDefaults},
  {id: '07-WorkflowAI', component: WorkflowAI, defaultProps: workflowAIDefaults},
  {id: '08-Arsitektur', component: Arsitektur, defaultProps: arsitekturDefaults},
  {id: '09-RincianBiaya', component: RincianBiaya, defaultProps: rincianBiayaDefaults},
  {id: '10-Pelajaran', component: Pelajaran, defaultProps: pelajaranDefaults},
  {id: '11-EndCard', component: EndCard, defaultProps: endCardDefaults},
];

// ---------- All clips back to back, as one long video ----------

type GabunganProps = {
  /** Clip ids in play order. 01-LowerThird is left out by default: it is an overlay for the face camera. */
  urutan: string[];
};
const gabunganDefaults: GabunganProps = {urutan: CLIPS.filter((c) => c.id !== '01-LowerThird').map((c) => c.id)};

const clipFrames = (c: Clip) => Math.round(c.defaultProps.durationInSeconds * FPS);
const pickClips = (ids: string[]) => ids.map((id) => CLIPS.find((c) => c.id === id)).filter((c): c is Clip => Boolean(c));

/** Each clip keeps its own timing: inside a Series.Sequence, frames and duration are local to that clip. */
const Gabungan: React.FC<GabunganProps> = ({urutan}) => (
  <Series>
    {pickClips(urutan).map((c) => (
      <Series.Sequence key={c.id} durationInFrames={clipFrames(c)} name={c.id}>
        {/* The lower third is transparent; give it the dark stage when it plays inside the long video. */}
        {c.id === '01-LowerThird' && <Background tone="dark" />}
        <c.component {...c.defaultProps} />
      </Series.Sequence>
    ))}
  </Series>
);

const gabunganDuration: CalculateMetadataFunction<GabunganProps> = ({props}) => ({
  durationInFrames: Math.max(1, pickClips(props.urutan).reduce((n, c) => n + clipFrames(c), 0)),
});

export const Root: React.FC = () => (
  <>
    <Composition
      id="00-SemuaKlip"
      component={Gabungan}
      width={1920}
      height={1080}
      fps={FPS}
      durationInFrames={pickClips(gabunganDefaults.urutan).reduce((n, c) => n + clipFrames(c), 0)}
      defaultProps={gabunganDefaults}
      calculateMetadata={gabunganDuration}
    />
    {CLIPS.map((c) => (
      <Composition
        key={c.id}
        id={c.id}
        component={c.component}
        width={1920}
        height={1080}
        fps={FPS}
        durationInFrames={Math.round(c.defaultProps.durationInSeconds * FPS)}
        defaultProps={c.defaultProps}
        calculateMetadata={byDuration as CalculateMetadataFunction<any>}
      />
    ))}
  </>
);
