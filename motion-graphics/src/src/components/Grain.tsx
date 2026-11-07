import React from 'react';
import {stageLight} from './Stage';

/** Subtle film grain: animated feTurbulence (new seed every 2 frames), overlay-blended, a touch stronger on the dark stage. */
export const Grain: React.FC<{f: number}> = ({f}) => {
  const seed = Math.floor(f / 2) % 12;
  const o = 0.07 - 0.03 * stageLight(f);
  return (
    <svg width={1080} height={1920} style={{position: 'absolute', left: 0, top: 0, pointerEvents: 'none', mixBlendMode: 'overlay', opacity: o}}>
      <filter id="grain" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={2} seed={seed} stitchTiles="stitch" />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width={1080} height={1920} filter="url(#grain)" />
    </svg>
  );
};
