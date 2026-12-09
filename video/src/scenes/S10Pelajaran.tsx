import React from 'react';
import {Stage, useClip} from '../components/Common';
import {Line, Rise} from '../components/Text';
import {E, tw} from '../lib/anim';
import {SANS} from '../lib/fonts';
import {C} from '../lib/tokens';

export type PelajaranProps = {durationInSeconds: number; kicker: string; lines: string[]; highlightWords: string[]};

export const pelajaranDefaults: PelajaranProps = {
  durationInSeconds: 6,
  kicker: 'Pelajaran',
  lines: ['Dengan AI, skill PM', 'justru makin penting.'],
  highlightWords: ['PM', 'penting.'],
};

const CARD = {x: 200, y: 220, w: 1520, h: 640};

export const Pelajaran: React.FC<PelajaranProps> = (p) => {
  const {f, at} = useClip();
  const card = tw(f, 0, 22, 0, 1, E.outExpo);
  const quote = tw(f, 6, 20, 0, 1, E.outExpo);
  const words = (line: string) => Object.fromEntries(line.split(' ').map((w, i) => [i, p.highlightWords.includes(w) ? C.mint : C.offWhite]).filter(([, c]) => c === C.mint));
  return (
    <Stage tone="dark" glow={[{x: 960, y: 540, size: 1000, opacity: 0.18}]}>
      <div style={{position: 'absolute', left: CARD.x, top: CARD.y + (1 - card) * 30, width: CARD.w, height: CARD.h, borderRadius: 36, background: 'rgba(255,255,255,.05)', border: `1.5px solid ${C.forestLine}`, boxShadow: '0 40px 90px -30px rgba(0,0,0,.6)', opacity: card}} />
      <div style={{position: 'absolute', left: CARD.x + 90, top: CARD.y + 40, fontFamily: SANS, fontSize: 220, fontWeight: 800, lineHeight: 1, color: C.mint, opacity: quote * 0.9, transform: `translateY(${(1 - quote) * 20}px)`}}>“</div>
      <Rise text={p.kicker} f={f} at={8} y={CARD.y + 90} x={CARD.x + 240} size={36} weight={600} color={C.mutedOnDark} />
      {p.lines.map((l, i) => (
        <Line key={i} text={l} f={f} at={at(0.02) + i * 8} y={CARD.y + 262 + i * 120} x={CARD.x + 140} width={CARD.w - 280} size={96} weight={750} color={C.offWhite} wordColors={words(l)} />
      ))}
    </Stage>
  );
};
