import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {E, tw} from '../lib/anim';
import {SANS} from '../lib/fonts';
import {C, H, W} from '../lib/tokens';

export type Tone = 'dark' | 'light';

/** Frame helpers shared by every clip: 1 s entrance at the start, 1 s still hold at the end. */
export const INTRO = 30;
export const HOLD = 30;

/** Current frame plus the active window between the entrance and the final hold. */
export const useClip = () => {
  const f = useCurrentFrame();
  const {durationInFrames, fps} = useVideoConfig();
  const end = durationInFrames - HOLD; // everything has settled by this frame
  /** Frame at fraction p (0..1) of the active window [INTRO, end]. */
  const at = (p: number) => Math.round(INTRO + (end - INTRO) * p);
  return {f, dur: durationInFrames, fps, end, at};
};

/** Deep forest or light stage background, as in the vertical promo. */
export const Background: React.FC<{tone: Tone}> = ({tone}) => (
  <AbsoluteFill
    style={{
      background:
        tone === 'dark'
          ? `radial-gradient(ellipse 80% 70% at 50% 40%, ${C.forestTop} 0%, ${C.forest} 100%)`
          : `radial-gradient(ellipse 90% 80% at 50% 45%, ${C.offWhite} 0%, ${C.stageLight} 100%)`,
    }}
  />
);

export const Vignette: React.FC<{tone: Tone}> = ({tone}) => (
  <AbsoluteFill
    style={{
      pointerEvents: 'none',
      background: `radial-gradient(ellipse 85% 80% at 50% 50%, rgba(0,0,0,0) 55%, rgba(6,24,17,${tone === 'dark' ? 0.36 : 0.12}) 100%)`,
    }}
  />
);

/** Soft blurred colour blob. */
export const Glow: React.FC<{x: number; y: number; size: number; color: string; opacity?: number}> = ({x, y, size, color, opacity = 0.3}) => (
  <div style={{position: 'absolute', left: x - size / 2, top: y - size / 2, width: size, height: size, borderRadius: '50%', background: color, opacity, filter: 'blur(140px)'}} />
);

/** Subtle film grain (new seed every 2 frames), overlay-blended. */
export const Grain: React.FC<{tone: Tone}> = ({tone}) => {
  const f = useCurrentFrame();
  const seed = Math.floor(f / 2) % 12;
  const id = `grain-${tone}`;
  return (
    <svg width={W} height={H} style={{position: 'absolute', left: 0, top: 0, pointerEvents: 'none', mixBlendMode: 'overlay', opacity: tone === 'dark' ? 0.07 : 0.04}}>
      <filter id={id} x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves={2} seed={seed} stitchTiles="stitch" />
        <feColorMatrix type="saturate" values="0" />
      </filter>
      <rect width={W} height={H} filter={`url(#${id})`} />
    </svg>
  );
};

/** The full backdrop of a clip. */
export const Stage: React.FC<{tone: Tone; children: React.ReactNode; glow?: {x: number; y: number; size?: number; color?: string; opacity?: number}[]}> = ({tone, children, glow = []}) => (
  <AbsoluteFill style={{fontFamily: SANS, overflow: 'hidden'}}>
    <Background tone={tone} />
    {glow.map((g, i) => (
      <Glow key={i} x={g.x} y={g.y} size={g.size ?? 700} color={g.color ?? C.mint} opacity={g.opacity ?? (tone === 'dark' ? 0.16 : 0.18)} />
    ))}
    <Vignette tone={tone} />
    {children}
    <Grain tone={tone} />
  </AbsoluteFill>
);

/** Honesty chip shown over app UI: "Tampilan aplikasi asli · data demo". */
export const DemoChip: React.FC<{f: number; at?: number; x?: number; y?: number; text?: string}> = ({f, at = 6, x = 80, y = 80, text = 'Tampilan aplikasi asli · data demo'}) => {
  const o = tw(f, at, at + 12, 0, 1, E.linear);
  return (
    <div style={{position: 'absolute', left: x, top: y, padding: '8px 20px', borderRadius: 999, background: C.ink, color: '#fff', fontFamily: SANS, fontWeight: 500, fontSize: 26, opacity: 0.72 * o, whiteSpace: 'nowrap'}}>
      {text}
    </div>
  );
};

/** Brand mark geometry from the product BrandMark (24x24 viewBox). */
export const BrandMark: React.FC<{size: number; fill?: string}> = ({size, fill = '#fff'}) => {
  const bars = [{x: 3, h: 16}, {x: 9.5, h: 11}, {x: 16, h: 14}];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      {bars.map((b, i) => (
        <rect key={i} x={b.x} y={4} width={5} height={b.h} rx={1.5} fill={fill} />
      ))}
    </svg>
  );
};

/** Pointer cursor with an optional press (0..1). */
export const Cursor: React.FC<{x: number; y: number; press?: number; opacity?: number; scale?: number}> = ({x, y, press = 0, opacity = 1, scale = 1.6}) => (
  <div style={{position: 'absolute', left: x, top: y, opacity, transform: `scale(${scale * (1 - 0.12 * press)})`, transformOrigin: '0 0', pointerEvents: 'none', zIndex: 100}}>
    <svg width={28} height={34} viewBox="0 0 28 34" style={{overflow: 'visible', filter: 'drop-shadow(0 4px 6px rgba(6,24,17,.35))'}}>
      <path d="M2 2 L2 27 L8.5 20.8 L13 31 L17.6 29 L13.2 19 L22 19 Z" fill="#111" stroke="#fff" strokeWidth={2} strokeLinejoin="round" />
    </svg>
  </div>
);

// ---------- Simple line icons (no brand logos) ----------

type IconProps = {size: number; color: string; stroke?: number; style?: React.CSSProperties};

export const DocIcon: React.FC<IconProps & {fill?: string}> = ({size, color, stroke = 2, style, fill = 'none'}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" style={style}>
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <path d="M14 2v6h6" />
    <path d="M8 13h8M8 17h5" />
  </svg>
);

export const CheckIcon: React.FC<IconProps & {progress?: number}> = ({size, color, stroke = 3, style, progress = 1}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" style={style}>
    <path d="M5 12.5l4.5 4.5L19 7.5" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - progress} />
  </svg>
);

export const LockIcon: React.FC<IconProps> = ({size, color, stroke = 2.2, style}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" style={style}>
    <rect x="4" y="10.5" width="16" height="11" rx="2.5" />
    <path d="M8 10.5V7a4 4 0 0 1 8 0v3.5" />
    <circle cx="12" cy="16" r="1.3" fill={color} />
  </svg>
);

export const MoonIcon: React.FC<IconProps & {fill?: string}> = ({size, color, stroke = 2, style, fill = 'none'}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" style={style}>
    <path d="M20.5 14.5A8.5 8.5 0 1 1 9.5 3.5a7 7 0 0 0 11 11z" />
  </svg>
);

export const PersonIcon: React.FC<{size: number; color: string; style?: React.CSSProperties}> = ({size, color, style}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={color} style={style}>
    <circle cx="12" cy="7.5" r="4.2" />
    <path d="M3.8 21.5c.6-4.6 4-7.5 8.2-7.5s7.6 2.9 8.2 7.5z" />
  </svg>
);

export const GateIcon: React.FC<IconProps> = ({size, color, stroke = 2.2, style}) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" style={style}>
    <path d="M4 21V6l8-3 8 3v15" />
    <path d="M9 21v-7h6v7" />
  </svg>
);

/** Rounded card with the app's soft shadow. */
export const Card: React.FC<{style?: React.CSSProperties; children?: React.ReactNode; dark?: boolean}> = ({style, children, dark}) => (
  <div
    style={{
      position: 'absolute',
      borderRadius: 24,
      background: dark ? 'rgba(255,255,255,.05)' : C.card,
      border: `1.5px solid ${dark ? C.forestLine : C.border}`,
      boxShadow: dark ? '0 30px 60px -24px rgba(0,0,0,.55)' : '0 24px 64px -24px rgba(16,33,26,.28), 0 2px 6px rgba(16,33,26,.06)',
      ...style,
    }}
  >
    {children}
  </div>
);
