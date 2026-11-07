import {Easing, interpolate, spring} from 'remotion';

export const FPS = 30;

export const E = {
  outExpo: Easing.bezier(0.16, 1, 0.3, 1),
  inOut: Easing.bezier(0.65, 0, 0.35, 1),
  inQuart: Easing.bezier(0.5, 0, 0.75, 0),
  outBack: Easing.bezier(0.34, 1.56, 0.64, 1),
  linear: (t: number) => t,
};

export const SPR = {
  cardLift: {damping: 18, stiffness: 140, mass: 0.9},
  textRise: {damping: 26, stiffness: 180, mass: 1},
  chipPop: {damping: 14, stiffness: 220, mass: 0.6},
  buttonPop: {damping: 12, stiffness: 120, mass: 0.8},
  cameraSoft: {damping: 30, stiffness: 60, mass: 1.2},
} as const;

type SpringCfg = {damping: number; stiffness: number; mass: number};

/** Spring that is 0 before `frame` 0. Optionally stretched to settle exactly at `dur`. */
export const sp = (frame: number, config: SpringCfg, dur?: number) =>
  spring({frame: Math.max(0, frame), fps: FPS, config, ...(dur ? {durationInFrames: dur} : {})});

/** Clamped tween between frames a and b. */
export const tw = (f: number, a: number, b: number, from = 0, to = 1, easing: (t: number) => number = E.inOut) =>
  interpolate(f, [a, b], [from, to], {easing, extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Deterministic noise in [-1, 1]. */
export const noise = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
};
