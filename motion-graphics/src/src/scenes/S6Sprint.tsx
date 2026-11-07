import React from 'react';
import {Img, staticFile} from 'remotion';
import {E, SPR, lerp, sp, tw} from '../lib/anim';
import {C, FILES} from '../lib/tokens';
import {Chip, Shot} from '../components/UI';
import {Line, Rise} from '../components/Text';
import {Glow} from '../components/Stage';
import {S5_PILL} from './S5Detail';
import {OutcomeBoard} from './S7Outcome';

const A = {x: 74, y: 610, scale: 1.35, sx: 300, sy: 175, sw: 675, sh: 75}; // 911x101
const B = {x: 74, y: 830, scale: 1.15, sx: 980, sy: 175, sw: 810, sh: 60}; // 931x69
const CR = {x: 74, y: 1080, sx: 288, sy: 580, sw: 900, sh: 285};

// In Sprint list slices (source y): header + 4 rows
const SLICES: [number, number][] = [[580, 657], [657, 709], [709, 761], [761, 813], [813, 865]];

export const S6Sprint: React.FC<{f: number}> = ({f}) => {
  const crane = tw(f, 570, 689, 0, 1, E.inOut) * 80;
  const exit = tw(f, 672, 689, 0, 1, E.inOut);
  const scale = lerp(1, 0.9, exit);
  const fade = 1 - tw(f, 676, 689, 0, 1, E.inOut);
  const textExit = 674;

  const bIn = f < 582 ? null : sp(f - 582, SPR.cardLift);
  const cIn = f < 600 ? null : sp(f - 600, SPR.cardLift);
  const wipe = tw(f, 570, 584, 0, 1, E.outExpo);
  const pillS = lerp(4, 2.4, tw(f, 570, 580, 0, 1, E.outExpo));
  const pillO = 1 - tw(f, 574, 582, 0, 1, E.linear);

  const glint = tw(f, 630, 660, 0, 1, (t) => t);
  const barX = B.x + (1393 - B.sx) * B.scale, barW = (1750 - 1393) * B.scale;
  const barY = B.y + (205 - B.sy) * B.scale;
  const tagPop = f < 615 ? 0 : sp(f - 615, SPR.chipPop);
  const rowBar = tw(f, 620, 628, 0, 1, E.outExpo);

  return (
    <div style={{position: 'absolute', inset: 0}}>
      {f >= 680 && <div style={{position: 'absolute', inset: 0, opacity: tw(f, 680, 689, 0, 1, E.inOut)}}><OutcomeBoard f={f} /></div>}
      <Glow x={850} y={1100} size={500} color={C.mint} opacity={0.2 * (1 - exit)} />
      <Glow x={150} y={700} size={400} color={C.ready} opacity={0.12} />

      <Line text="Sprint terencana." f={f} at={579} y={290} size={84} color={C.ink} exitAt={textExit} />
      <Line text="Progres terlihat." f={f} at={594} y={385} size={52} weight={500} color={C.ink} exitAt={textExit} />
      <Rise text={'Atur task masuk & keluar sprint.'} f={f} at={630} y={458} size={38} color={C.ink} exitAt={textExit} />

      <div style={{position: 'absolute', inset: 0, transform: `scale(${scale})`, transformOrigin: '540px 1000px', opacity: fade}}>
        {/* A */}
        <div style={{position: 'absolute', left: A.x, top: A.y - crane * 1.0, boxShadow: '0 40px 80px -20px rgba(6,24,17,.45)', borderRadius: 24, border: '1px solid rgba(0,0,0,.06)', opacity: tw(f, 570, 578, 0, 1, E.linear)}}>
          <Shot file={FILES.sprint} sx={A.sx} sy={A.sy} sw={A.sw} sh={A.sh} scale={A.scale} radius={24} />
        </div>
        {/* mono tag */}
        {f >= 615 && <Chip mono text={'Sprint 1 · 6-20 Nov'} bg={C.ink} color={C.mint} scale={tagPop} style={{left: 74 + 240, top: A.y - crane * 1.0 + 160, fontSize: 34}} />}
        {/* B */}
        {bIn !== null && (
          <div style={{position: 'absolute', left: B.x, top: B.y - crane * 1.1, transform: `translateX(${(1 - bIn) * 240}px)`, opacity: tw(f, 582, 588, 0, 1, E.linear), boxShadow: '0 40px 80px -20px rgba(6,24,17,.45)', borderRadius: 24, border: '1px solid rgba(0,0,0,.06)'}}>
            <Shot file={FILES.sprint} sx={B.sx} sy={B.sy} sw={B.sw} sh={B.sh} scale={B.scale} radius={24} />
            {/* glint over the progress bar (value untouched) */}
            <div style={{position: 'absolute', left: 0, top: 0, width: 74 + 931 - 74, height: 69, overflow: 'hidden', borderRadius: 24, pointerEvents: 'none'}}>
              {f >= 630 && f <= 660 && (
                <div style={{position: 'absolute', left: barX - B.x + glint * barW - 30, top: barY - B.y - 10, width: 60, height: 30, background: 'linear-gradient(100deg, rgba(255,255,255,0), rgba(255,255,255,.85), rgba(255,255,255,0))', opacity: 0.6, transform: 'skewX(-20deg)'}} />
              )}
            </div>
          </div>
        )}
        {/* C */}
        {cIn !== null && (
          <div style={{position: 'absolute', left: CR.x, top: CR.y - crane * 1.25 + (1 - cIn) * 200, boxShadow: '0 40px 80px -20px rgba(6,24,17,.45)', borderRadius: 24, border: '1px solid rgba(0,0,0,.06)', width: CR.sw, height: CR.sh, overflow: 'hidden', background: '#fff'}}>
            {SLICES.map(([y0, y1], i) => {
              const p = tw(f, 600 + i * 4, 600 + i * 4 + 8, 0, 1, E.outExpo);
              return (
                <div key={i} style={{position: 'absolute', left: 0, top: y0 - CR.sy, width: CR.sw, height: y1 - y0, overflow: 'hidden', clipPath: `inset(0 0 ${(1 - p) * 100}% 0)`}}>
                  <Img src={staticFile(FILES.sprint)} style={{position: 'absolute', left: -CR.sx, top: -y0, width: 1920, height: 1080}} />
                </div>
              );
            })}
            <div style={{position: 'absolute', left: 0, top: 709 - CR.sy, width: 4, height: 52 * rowBar, background: C.mint, borderRadius: 2}} />
          </div>
        )}
      </div>

      {/* wipe resolve from S5 (pill match-cut) */}
      {f < 585 && (
        <>
          <div style={{position: 'absolute', inset: 0, background: C.offWhite, clipPath: `inset(${wipe * 100}% 0 0 0)`}} />
          <div style={{position: 'absolute', left: S5_PILL.x + 4, top: S5_PILL.y - 2, width: S5_PILL.w, height: S5_PILL.h, transform: `scale(${pillS})`, opacity: pillO}}>
            <Shot file={FILES.detail} sx={522} sy={288} sw={92} sh={33} scale={1.2} radius={8} />
          </div>
        </>
      )}
    </div>
  );
};
