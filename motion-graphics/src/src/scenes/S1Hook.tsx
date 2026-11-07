import React from 'react';
import {E, SPR, lerp, noise, sp, tw} from '../lib/anim';
import {C, STATUS} from '../lib/tokens';
import {SANS} from '../lib/fonts';
import {DarkBoardBg, Glow} from '../components/Stage';

type B = {text: string[]; cx: number; cy: number; w: number; h: number; size: number; tail: 'l' | 'r'; pop: number; barX: number};
const BUBBLES: B[] = [
  {text: ['“Udah sampai', 'mana?”'], cx: 560, cy: 470, w: 800, h: 300, size: 104, tail: 'l', pop: 0, barX: 180},
  {text: ['Siapa yang pegang?'], cx: 380, cy: 700, w: 540, h: 112, size: 46, tail: 'l', pop: 18, barX: 360},
  {text: ['Mana yang duluan?'], cx: 680, cy: 860, w: 520, h: 112, size: 46, tail: 'r', pop: 30, barX: 540},
  {text: ['Kok nyangkut terus?'], cx: 400, cy: 1020, w: 560, h: 112, size: 46, tail: 'l', pop: 42, barX: 720},
  {text: ['Rapat status... lagi.'], cx: 640, cy: 1180, w: 600, h: 112, size: 46, tail: 'r', pop: 54, barX: 900},
];
const POPS = [6, 18, 30, 42, 54];

export const BAR_Y = 1030;

export const S1Hook: React.FC<{f: number}> = ({f}) => {
  // camera: slow tension push, micro-shake on pops, pull back from f66
  const push = tw(f, 0, 66, 1, 1.08, (t) => t);
  const pull = tw(f, 66, 89, 1.08, 1, E.inOut);
  const camScale = f < 66 ? push : pull;
  let shx = 0, shy = 0;
  POPS.slice(1).forEach((p, i) => {
    const d = f - p;
    if (d >= 0 && d < 4) {
      const a = 2 * (1 - d / 4);
      shx += noise(p * 3 + d) * a;
      shy += noise(p * 7 + d) * a;
    }
  });

  return (
    <div style={{position: 'absolute', inset: 0}}>
      <DarkBoardBg blur={lerp(18, 16, f / 89)} opacity={0.2} />
      <Glow x={300} y={500} size={520} color={C.mint} opacity={0.18} />
      <Glow x={820} y={1200} size={480} color={C.ready} opacity={0.14} />
      <div style={{position: 'absolute', inset: 0, transform: `translate(${shx}px,${shy}px) scale(${camScale})`, transformOrigin: '540px 960px'}}>
        {BUBBLES.map((b, i) => {
          const pop = i === 0 ? 1 : sp(f - b.pop, SPR.chipPop);
          const popO = i === 0 ? 1 : tw(f - b.pop, 0, 4, 0, 1, E.linear);
          const tailP = i === 0 ? 1 : sp(f - b.pop - 4, SPR.chipPop);
          // pushed up by later bubbles
          let push14 = 0;
          for (let j = i + 1; j < BUBBLES.length; j++) push14 += 14 * sp(f - BUBBLES[j].pop, SPR.cardLift);
          // B1 received nudge f6-12
          let nudge = 0;
          if (i === 0) nudge = -6 * sp(f - 6, SPR.chipPop) * (1 - tw(f, 9, 15, 0, 1, E.inOut));
          const jit = f >= 54 && f < 66 ? noise(i * 11 + Math.floor(f / 3)) * 1.5 * tw(f, 54, 58, 0, 1, E.linear) : 0;

          // morph to bar f66-89, staggered 3 f
          const m = sp(f - (66 + i * 3), SPR.cardLift, 22);
          const t = Math.min(1, m);
          const w = lerp(b.w, 120, t), h = lerp(b.h, 900, t);
          const cx = lerp(b.cx, b.barX, t), cy = lerp(b.cy + (-push14), BAR_Y, t) ;
          const radius = lerp(28, 16, t);
          const textO = 1 - tw(f, 66 + i * 3, 72 + i * 3, 0, 1, E.linear);
          const fillT = tw(f, 66 + i * 3, 80 + i * 3, 0, 1, E.inOut);
          const bg = fillT <= 0 ? 'rgba(246,248,247,.96)' : mix('#F6F8F7', STATUS[i], fillT);
          const morphing = f >= 66;
          const yOff = morphing ? 0 : (1 - pop) * 40 + nudge;
          const outline = i === 0 ? tw(f, 6, 14, 0, 1, E.linear) : 0;
          return (
            <div key={i} style={{position: 'absolute', left: cx - w / 2, top: cy - h / 2 + yOff, width: w, height: h, opacity: popO, transform: `scale(${morphing ? 1 : lerp(0.6, 1, pop)}) rotate(${jit}deg)`, transformOrigin: b.tail === 'l' ? '10% 90%' : '90% 90%'}}>
              <div style={{position: 'absolute', inset: 0, borderRadius: radius, background: bg, boxShadow: '0 20px 50px rgba(0,0,0,.3)'}} />
              {i === 0 && <svg style={{position: 'absolute', inset: -2, overflow: 'visible', opacity: 1 - t}} width={w + 4} height={h + 4}>
                <rect x={1} y={1} width={w + 2} height={h + 2} rx={29} fill="none" stroke={C.mint} strokeWidth={4} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - outline} />
              </svg>}
              <div style={{position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', fontFamily: SANS, fontWeight: i === 0 ? 600 : 500, fontSize: b.size, letterSpacing: i === 0 ? '-0.02em' : '-0.01em', lineHeight: 1.06, color: C.ink, opacity: textO, whiteSpace: 'nowrap'}}>
                {b.text.map((l) => <div key={l}>{l}</div>)}
              </div>
              {t < 0.05 && <>
                <div style={{position: 'absolute', bottom: -6, [b.tail === 'l' ? 'left' : 'right']: 34, width: 28, height: 28, background: 'rgba(246,248,247,.96)', transform: `rotate(45deg) scale(${tailP})`, borderRadius: 4}} />
                <div style={{position: 'absolute', bottom: -14, [b.tail === 'l' ? 'left' : 'right']: -14, width: 28, height: 28, borderRadius: '50%', background: '#9AA6A0', border: '3px solid #F6F8F7', opacity: tailP}} />
              </>}
            </div>
          );
        })}
      </div>
    </div>
  );
};

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
export const mix = (a: string, b: string, t: number) => {
  const A = hex(a), B = hex(b);
  return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',')})`;
};
