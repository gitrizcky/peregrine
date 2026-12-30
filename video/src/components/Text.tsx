import React from 'react';
import {E, SPR, sp, tw} from '../lib/anim';
import {MONO, SANS} from '../lib/fonts';

type LineProps = {
  text: string; f: number; at: number; y: number; size: number; color: string;
  weight?: number; x?: number; width?: number; exitAt?: number; stagger?: number;
  align?: 'left' | 'center'; mono?: boolean; glow?: boolean; wordColors?: Record<number, string>;
  noMask?: boolean; opacity?: number;
};

/** Kinetic text: mask-rise per word (textRise spring), 3 f word stagger, tracking +1% -> -2%. */
export const Line: React.FC<LineProps> = ({text, f, at, y, size, color, weight = 600, x = 80, width = 1760, exitAt, stagger = 3, align = 'left', mono, glow, wordColors, opacity = 1}) => {
  const words = text.split(' ');
  const ex = exitAt === undefined ? 0 : tw(f, exitAt, exitAt + 8, 0, 1, E.inQuart);
  if (f < at) return null;
  return (
    <div style={{position: 'absolute', left: x, top: y, width, textAlign: align, whiteSpace: 'nowrap', opacity: (1 - ex) * opacity, transform: `translateY(${-40 * ex}px)`, fontFamily: mono ? MONO : SANS, fontSize: size, fontWeight: weight, lineHeight: 1.08, color, textShadow: glow ? '0 0 40px rgba(0,0,0,.25)' : undefined}}>
      {words.map((w, i) => {
        const s = at + i * stagger;
        const p = sp(f - s, SPR.textRise);
        const o = tw(f - s, 0, 6, 0, 1, E.linear);
        const ls = tw(f - s, 0, 14, 0.01, -0.02, E.outExpo);
        return (
          <span key={i} style={{display: 'inline-block', overflow: 'hidden', verticalAlign: 'top', padding: '0.08em 0.04em 0.16em', margin: '-0.08em -0.04em -0.16em', marginRight: i < words.length - 1 ? '0.2em' : 0}}>
            <span style={{display: 'inline-block', transform: `translateY(${(1 - p) * 110}%)`, opacity: o, letterSpacing: `${ls}em`, color: wordColors?.[i] ?? color, textShadow: wordColors?.[i] && glow ? `0 0 30px ${wordColors[i]}66` : undefined}}>{w}</span>
          </span>
        );
      })}
    </div>
  );
};

/** Fade + 20 px rise (body copy). */
export const Rise: React.FC<{f: number; at: number; y: number; size: number; color: string; text: string; weight?: number; x?: number; width?: number; exitAt?: number; align?: 'left' | 'center'; mono?: boolean; wrap?: boolean; glow?: boolean}> = ({f, at, y, size, color, text, weight = 500, x = 80, width = 1760, exitAt, align = 'left', mono, wrap, glow}) => {
  const p = tw(f, at, at + 12, 0, 1, E.outExpo);
  const ex = exitAt === undefined ? 0 : tw(f, exitAt, exitAt + 8, 0, 1, E.inQuart);
  return (
    <div style={{position: 'absolute', left: x, top: y, width, textAlign: align, opacity: p * (1 - ex), transform: `translateY(${(1 - p) * 20 - 40 * ex}px)`, fontFamily: mono ? MONO : SANS, fontSize: size, fontWeight: weight, lineHeight: 1.2, color, whiteSpace: wrap ? 'normal' : 'nowrap', textShadow: glow ? '0 0 40px rgba(0,0,0,.25)' : undefined}}>{text}</div>
  );
};

/** Underline that draws left to right. */
export const Underline: React.FC<{f: number; at: number; dur: number; x: number; y: number; w: number; color: string; h?: number; exitAt?: number}> = ({f, at, dur, x, y, w, color, h = 4, exitAt}) => {
  const p = tw(f, at, at + dur, 0, 1, E.outExpo);
  const ex = exitAt === undefined ? 0 : tw(f, exitAt, exitAt + 8, 0, 1, E.inQuart);
  return <div style={{position: 'absolute', left: x, top: y - 40 * ex, width: w * p, height: h, borderRadius: h, background: color, opacity: 1 - ex}} />;
};
