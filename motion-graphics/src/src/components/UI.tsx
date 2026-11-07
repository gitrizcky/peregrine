import React from 'react';
import {Img, staticFile} from 'remotion';
import {C} from '../lib/tokens';
import {MONO, SANS} from '../lib/fonts';
import {Cam, camCss} from '../lib/camera';

export const Abs: React.FC<{style?: React.CSSProperties; children?: React.ReactNode}> = ({style, children}) => (
  <div style={{position: 'absolute', ...style}}>{children}</div>
);

/** Full 1920x1080 (or custom size) screenshot at source scale 1; place inside a SrcSpace. */
export const Src: React.FC<{file: string; w?: number; h?: number; style?: React.CSSProperties}> = ({file, w = 1920, h = 1080, style}) => (
  <Img src={staticFile(file)} style={{position: 'absolute', left: 0, top: 0, width: w, height: h, ...style}} />
);

/** A crop of a screenshot rendered at `scale` as a self-contained box. */
export const Shot: React.FC<{
  file: string; sx: number; sy: number; sw: number; sh: number; scale: number;
  radius?: number; style?: React.CSSProperties; imgStyle?: React.CSSProperties; fw?: number; fh?: number;
}> = ({file, sx, sy, sw, sh, scale, radius = 0, style, imgStyle, fw = 1920, fh = 1080}) => (
  <div style={{position: 'relative', width: sw * scale, height: sh * scale, overflow: 'hidden', borderRadius: radius, ...style}}>
    <Img
      src={staticFile(file)}
      style={{position: 'absolute', left: -sx * scale, top: -sy * scale, width: fw * scale, height: fh * scale, filter: scale > 1.05 ? 'contrast(1.04)' : undefined, ...imgStyle}}
    />
  </div>
);

/** Container whose children are placed in source pixels and mapped to screen as screen = (ax,ay) + k * src. */
export const SrcSpace: React.FC<{ax: number; ay: number; k: number; children: React.ReactNode}> = ({ax, ay, k, children}) => (
  <div style={{position: 'absolute', left: 0, top: 0, width: 0, height: 0, transformOrigin: '0 0', transform: `translate(${ax}px, ${ay}px) scale(${k})`}}>
    {children}
  </div>
);

/** Screen-space clipped window with radius, border and contact shadow. */
export const Window: React.FC<{x: number; y: number; w: number; h: number; radius?: number; dark?: boolean; shadow?: boolean; children: React.ReactNode; style?: React.CSSProperties}> = ({x, y, w, h, radius = 24, dark, shadow = true, children, style}) => (
  <div style={{position: 'absolute', left: x, top: y, width: w, height: h, borderRadius: radius, boxShadow: shadow ? '0 40px 80px -20px rgba(6,24,17,.45)' : undefined, border: `1px solid ${dark ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.06)'}`, ...style}}>
    <div style={{position: 'absolute', inset: 0, overflow: 'hidden', borderRadius: radius, transform: 'translateZ(0)'}}>
      <div style={{position: 'absolute', left: -x, top: -y}}>{children}</div>
    </div>
  </div>
);

export const SrcPlane: React.FC<{cam: Cam; w: number; h: number; style?: React.CSSProperties; children: React.ReactNode}> = ({cam, w, h, style, children}) => (
  <div style={{position: 'absolute', left: 540, top: 960, width: w, height: h, transformOrigin: '0 0', transform: camCss(cam), ...style}}>{children}</div>
);

export const Chip: React.FC<{text: string; scale?: number; opacity?: number; style?: React.CSSProperties; mono?: boolean; color?: string; bg?: string; border?: string; size?: number}> = ({text, scale = 1, opacity = 1, style, mono, color = C.offWhite, bg = C.ink, border = C.mint, size = 32}) => (
  <div style={{position: 'absolute', transform: `translate(-50%,-50%) scale(${scale})`, opacity, whiteSpace: 'nowrap', padding: '10px 22px', borderRadius: 999, background: bg, color, border: `2px solid ${border}`, fontFamily: mono ? MONO : SANS, fontWeight: mono ? 500 : 600, fontSize: size, boxShadow: '0 10px 28px rgba(6,24,17,.35)', ...style}}>{text}</div>
);

/** Leader line drawn from (x1,y1) to (x2,y2) with progress p (0..1) plus an end dot. */
export const Leader: React.FC<{x1: number; y1: number; x2: number; y2: number; p: number; color?: string; opacity?: number}> = ({x1, y1, x2, y2, p, color = C.mint, opacity = 1}) => {
  const ex = x1 + (x2 - x1) * p, ey = y1 + (y2 - y1) * p;
  return (
    <svg style={{position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, overflow: 'visible', pointerEvents: 'none', opacity}}>
      <line x1={x1} y1={y1} x2={ex} y2={ey} stroke={color} strokeWidth={2} strokeLinecap="round" opacity={0.8} />
      {p > 0.98 && <circle cx={x2} cy={y2} r={6} fill={color} />}
    </svg>
  );
};

/** Polyline leader drawn along its length with progress p, ending in a dot. */
export const PolyLeader: React.FC<{pts: [number, number][]; p: number; color?: string; opacity?: number}> = ({pts, p, color = C.mint, opacity = 1}) => {
  const last = pts[pts.length - 1];
  return (
    <svg style={{position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, overflow: 'visible', pointerEvents: 'none', opacity}}>
      <polyline points={pts.map((q) => q.join(',')).join(' ')} fill="none" stroke={color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
      {p > 0.98 && <circle cx={last[0]} cy={last[1]} r={6} fill={color} />}
    </svg>
  );
};

export const Ring: React.FC<{x: number; y: number; w: number; h: number; radius?: number; opacity?: number; color?: string; width?: number; glow?: boolean}> = ({x, y, w, h, radius = 10, opacity = 1, color = C.mint, width = 2, glow}) => (
  <div style={{position: 'absolute', left: x, top: y, width: w, height: h, borderRadius: radius, border: `${width}px solid ${color}`, opacity, boxSizing: 'border-box', boxShadow: glow ? `0 0 16px ${color}88` : undefined}} />
);

/** Brand mark geometry from the product BrandMark (24x24 viewBox). */
export const BrandMark: React.FC<{size: number; barScale?: number[]; fill?: string}> = ({size, barScale = [1, 1, 1], fill = '#fff'}) => {
  const bars = [{x: 3, h: 16}, {x: 9.5, h: 11}, {x: 16, h: 14}];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      {bars.map((b, i) => {
        const h = b.h * barScale[i];
        return <rect key={i} x={b.x} y={4 + b.h - h} width={5} height={h} rx={1.5} fill={fill} />;
      })}
    </svg>
  );
};
