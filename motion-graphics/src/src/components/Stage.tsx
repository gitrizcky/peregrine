import React from 'react';
import {Img, staticFile} from 'remotion';
import {tw, E} from '../lib/anim';
import {C, FILES} from '../lib/tokens';

/** Global stage (L0): deep forest <-> light stage, mix driven by absolute frame. */
export const stageLight = (f: number) =>
  Math.min(tw(f, 90, 102, 0, 1, E.inOut), 1 - tw(f, 672, 689, 0, 1, E.inOut));

export const Stage: React.FC<{f: number}> = ({f}) => {
  const l = stageLight(f);
  return (
    <div style={{position: 'absolute', inset: 0}}>
      <div style={{position: 'absolute', inset: 0, background: `radial-gradient(ellipse 80% 60% at 50% 40%, ${C.forestTop} 0%, ${C.forest} 100%)`}} />
      <div style={{position: 'absolute', inset: 0, opacity: l, background: `radial-gradient(ellipse 90% 70% at 50% 45%, ${C.offWhite} 0%, ${C.stageLight} 100%)`}} />
    </div>
  );
};

export const Vignette: React.FC<{f: number}> = ({f}) => {
  const l = stageLight(f);
  return <div style={{position: 'absolute', inset: 0, pointerEvents: 'none', background: `radial-gradient(ellipse 85% 75% at 50% 50%, rgba(0,0,0,0) 55%, rgba(6,24,17,${0.34 - 0.18 * l}) 100%)`}} />;
};

/** Soft blurred colour blob (L1). */
export const Glow: React.FC<{x: number; y: number; size: number; color: string; opacity?: number}> = ({x, y, size, color, opacity = 0.3}) => (
  <div style={{position: 'absolute', left: x - size / 2, top: y - size / 2, width: size, height: size, borderRadius: '50%', background: color, opacity, filter: 'blur(120px)'}} />
);

export const DarkBoardBg: React.FC<{blur: number; opacity: number}> = ({blur, opacity}) => (
  <div style={{position: 'absolute', inset: 0, overflow: 'hidden', opacity}}>
    <Img src={staticFile(FILES.dark)} style={{position: 'absolute', height: 1920 * 1.1, width: 1920 * 1.1 * (1920 / 1080), left: 540 - 1070 * (1920 * 1.1) / 1080, top: -96, filter: `blur(${blur}px)`}} />
  </div>
);
