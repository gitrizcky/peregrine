import React from 'react';
import {E, lerp, tw} from '../lib/anim';
import {C, COL_W, COL_X, FILES, STATUS} from '../lib/tokens';
import {Cam, project} from '../lib/camera';
import {Src, SrcPlane} from '../components/UI';
import {Line, Rise} from '../components/Text';
import {Glow} from '../components/Stage';

export const TILE_C = {x: 351, y: 360};
const DOT_X = COL_X.map((x) => x + 22);
const DOT_Y = 185;

export const s7Cam = (f: number): Cam => ({
  px: 540, py: 1100, rx: 18, ry: lerp(-20, -12, tw(f, 690, 779, 0, 1, E.inOut)), rz: 3,
  k: lerp(0.58, 0.625, tw(f, 690, 779, 0, 1, E.inOut)), ox: 1070, oy: 600,
});

const beamX = (f: number) => lerp(COL_X[0] - 150, COL_X[4] + COL_W + 150, tw(f, 705, 760, 0, 1, E.inOut));
const bloomStart = DOT_X.map((dx) => {
  for (let f = 705; f <= 760; f++) if (beamX(f) >= dx) return f;
  return 760;
});

/** Dark board plane with the mint sweep and status-dot blooms. Driven by absolute frame. */
export const OutcomeBoard: React.FC<{f: number}> = ({f}) => {
  const cam = s7Cam(f);
  const dim = lerp(1, 0.38, tw(f, 755, 779, 0, 1, E.inOut));
  const sweepO = 0.35 * tw(f, 705, 710, 0, 1, E.linear) * (1 - tw(f, 756, 764, 0, 1, E.linear));
  return (
    <div style={{position: 'absolute', inset: 0}}>
      <Glow x={540} y={1050} size={700} color={C.mint} opacity={0.14 * dim} />
      <div style={{position: 'absolute', inset: 0, opacity: dim}}>
        <SrcPlane cam={cam} w={1920} h={1080}>
          <div style={{position: 'absolute', inset: 0, borderRadius: 24, overflow: 'hidden', boxShadow: '0 60px 120px rgba(0,0,0,.5)', border: '1px solid rgba(255,255,255,.08)'}}>
            <Src file={FILES.dark} />
            <div style={{position: 'absolute', left: beamX(f) - 150, top: 150, width: 300, height: 80, background: `linear-gradient(90deg, rgba(69,210,158,0), ${C.mint}, rgba(69,210,158,0))`, opacity: sweepO, mixBlendMode: 'screen'}} />
            {DOT_X.map((dx, i) => {
              const t = tw(f, bloomStart[i], bloomStart[i] + 10, 0, 1, E.outExpo);
              const fade = 1 - tw(f, bloomStart[i] + 14, bloomStart[i] + 28, 0, 1, E.inOut);
              const r = 24 * t * fade;
              return i < 4 && r > 0.5 && <div key={i} style={{position: 'absolute', left: dx - 5, top: DOT_Y - 5, width: 10, height: 10, borderRadius: 5, background: STATUS[i], boxShadow: `0 0 ${r}px ${r / 2}px ${STATUS[i]}`}} />;
            })}
          </div>
        </SrcPlane>
      </div>
    </div>
  );
};

export const S7Outcome: React.FC<{f: number}> = ({f}) => {
  const cam = s7Cam(f);
  const [dx, dy] = project(cam, DOT_X[4], DOT_Y);
  // glow collapses to a point and travels to the brand tile
  const grow = tw(f, 755, 768, 0, 1, E.outExpo);
  const shrink = tw(f, 768, 779, 0, 1, E.inQuart);
  const pre = 24 * tw(f, bloomStart[4], bloomStart[4] + 10, 0, 1, E.outExpo);
  const r = lerp(pre, 60, grow) * (1 - shrink);
  const mv = tw(f, 770, 779, 0, 1, E.inOut);
  const gx = lerp(dx, TILE_C.x, mv), gy = lerp(dy, TILE_C.y, mv);
  const textExit = 768;
  return (
    <div style={{position: 'absolute', inset: 0}}>
      <Glow x={200} y={1300} size={500} color={C.mint} opacity={0.15} />
      <Line text="Satu board." f={f} at={699} y={285} size={104} color={C.offWhite} glow exitAt={textExit} />
      <Line text="Satu tim." f={f} at={714} y={397} size={104} color={C.offWhite} glow exitAt={textExit} />
      <Line text="Sampai Done." f={f} at={729} y={509} size={104} color={C.offWhite} glow exitAt={textExit} wordColors={{1: C.mint}} />
      <Rise text="Semua orang lihat progres yang sama." f={f} at={744} y={652} size={38} color={C.offWhite} exitAt={textExit} glow />
      {r > 0.5 && (
        <div style={{position: 'absolute', left: gx - 6, top: gy - 6, width: 12, height: 12, borderRadius: 6, background: C.mint, boxShadow: `0 0 ${r}px ${r / 2}px ${C.mint}`}} />
      )}
    </div>
  );
};
