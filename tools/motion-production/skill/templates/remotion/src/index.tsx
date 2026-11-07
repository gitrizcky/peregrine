import React from 'react';
import {AbsoluteFill, Composition, registerRoot, useCurrentFrame, useVideoConfig, interpolate} from 'remotion';
import config from '../video-config.json';

// Infrastructure smoke fixture only. Replace with storyboard scenes and authentic UI.
const SmokeFixture: React.FC = () => {
  const frame = useCurrentFrame();
  const {width} = useVideoConfig();
  return <AbsoluteFill style={{backgroundColor: '#152335', color: '#fff', justifyContent: 'center', alignItems: 'center', fontFamily: 'sans-serif'}}>
    <div style={{fontSize: width / 18, textAlign: 'center', padding: width / 10}}>RENDER SMOKE TEST<br/>Replace with product story</div>
    <div style={{width: width / 5, height: width / 5, borderRadius: width / 20, backgroundColor: '#67e8f9', transform: `translateX(${interpolate(frame, [0, config.frames - 1], [-width / 4, width / 4])}px)`}}/>
  </AbsoluteFill>;
};
const Root: React.FC = () => <Composition id="Promo" component={SmokeFixture} width={config.width} height={config.height} fps={config.fps} durationInFrames={config.frames}/>;
registerRoot(Root);
