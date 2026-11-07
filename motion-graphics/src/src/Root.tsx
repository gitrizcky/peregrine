import React from 'react';
import {Composition} from 'remotion';
import config from '../video-config.json';
import {PromoVideo} from './PromoVideo';

export const Root: React.FC = () => (
  <Composition id="PromoVideo" component={PromoVideo} width={config.width} height={config.height} fps={config.fps} durationInFrames={config.frames} />
);
