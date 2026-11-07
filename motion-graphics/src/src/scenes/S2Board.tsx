import React from 'react';
import {E, lerp, sp, tw} from '../lib/anim';
import {C, COL_X, COL_W, FILES, STATUS} from '../lib/tokens';
import {Cam, project} from '../lib/camera';
import {Chip, Leader, Src, SrcPlane} from '../components/UI';
import {sp as spr, SPR} from '../lib/anim';
import {Line} from '../components/Text';
import {Glow} from '../components/Stage';
import {BAR_Y} from './S1Hook';

// S3 mapping anchor: source (1070,406) lands at (295, 981.3) at scale 1.55 so that
// source (910,160) -> (47,600): the exact S3 window framing.
export const S2_END = {px: 295, py: 600 + 1.55 * (406 - 160), k: 1.55, ox: 1070, oy: 406};

export const s2Cam = (f: number): Cam => {
  const truck = tw(f, 90, 150, 0, 1, E.inOut);
  const p = tw(f, 150, 209, 0, 1, E.inOut);
  const tx = lerp(220, -260, truck);
  const ry = lerp(-18, -10, truck) * (1 - p);
  return {
    px: lerp(540 + tx, S2_END.px, p),
    py: lerp(1030, S2_END.py, p),
    rx: 14 * (1 - p),
    ry,
    rz: 2 * (1 - p),
    k: lerp(0.95, S2_END.k, p),
    ox: 1070,
    oy: lerp(605, S2_END.oy, p),
  };
};

// Callouts are anchored in board (source) space so they ride the camera push; leaders only cross card whitespace.
type CO = {text: string; at: number; chip: [number, number]; from: [number, number]; to: [number, number]; ring: [number, number, number, number]};
const CHIPS: CO[] = [
  {text: 'Siapa', at: 162, chip: [1150, 316], from: [1162, 334], to: [1186, 352], ring: [1170, 352, 32, 32]},
  {text: 'Apa', at: 167, chip: [1338, 408], from: [1306, 408], to: [1174, 408], ring: [936, 388, 238, 42]},
  {text: 'Prioritas', at: 172, chip: [1010, 507], from: [980, 489], to: [966, 462], ring: [938, 438, 56, 22]},
  {text: 'Kapan', at: 177, chip: [1160, 507], from: [1124, 489], to: [1028, 462], ring: [994, 438, 68, 22]},
];
const CARD31 = {x: 930, y: 344, w: 281, h: 125};

export const S2Board: React.FC<{f: number}> = ({f}) => {
  const cam = s2Cam(f);
  const p = tw(f, 150, 209, 0, 1, E.inOut);
  const planeO = tw(f, 90, 102, 0, 1, E.linear);
  // window clip: loose band -> S3 window
  const top = lerp(500, 600, p), side = lerp(0, 47, p), bottom = lerp(380, 483, p), r = lerp(0, 24, p);
  const barsO = 1 - tw(f, 106, 124, 0, 1, E.inOut);
  const spot = tw(f, 160, 172, 0, 1, E.inOut) * (1 - tw(f, 198, 206, 0, 1, E.inOut));
  const cscale = Math.max(0.78, Math.min(1, cam.k / 1.55));
  const cc = [[CARD31.x, CARD31.y], [CARD31.x + CARD31.w, CARD31.y], [CARD31.x + CARD31.w, CARD31.y + CARD31.h], [CARD31.x, CARD31.y + CARD31.h]].map(([x, y]) => project(cam, x, y));
  const holeR = (r: number) => cc.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',');
  const chipExit = tw(f, 197, 203, 0, 1, E.inOut);
  const textExit1 = 155;

  return (
    <div style={{position: 'absolute', inset: 0}}>
      <Glow x={240} y={900} size={520} color={C.mint} opacity={0.22} />
      <Glow x={900} y={1300} size={480} color={C.ready} opacity={0.16} />

      {/* status bars from S1 morph into the projected column quads of the tilted board (exact handoff) */}
      {f < 126 && (
        <svg style={{position: 'absolute', left: 0, top: 0, width: 1080, height: 1920, overflow: 'visible', opacity: barsO}}>
          {STATUS.map((c, i) => {
            const t = Math.min(1, spr(f - (90 + i * 2), SPR.cardLift, 20));
            const bx = 180 + i * 180, y0 = BAR_Y - 450, y1 = BAR_Y + 450;
            const from = [[bx - 60, y0], [bx + 60, y0], [bx + 60, y1], [bx - 60, y1]];
            const to = [[COL_X[i], 160], [COL_X[i] + COL_W, 160], [COL_X[i] + COL_W, 1055], [COL_X[i], 1055]].map(([x, y]) => project(cam, x, y));
            const pts = from.map((p, j) => `${lerp(p[0], to[j][0], t)},${lerp(p[1], to[j][1], t)}`).join(' ');
            return <polygon key={i} points={pts} fill={c} fillOpacity={lerp(1, 0.55, tw(f, 96, 112, 0, 1, E.inOut))} stroke={c} strokeWidth={lerp(0, 3, t)} strokeLinejoin="round" />;
          })}
        </svg>
      )}

      {/* board plane in a screen-space window */}
      <div style={{position: 'absolute', inset: 0, opacity: planeO, clipPath: `inset(${top}px ${side}px ${bottom}px ${side}px round ${r}px)`}}>
        <SrcPlane cam={cam} w={1920} h={1080}>
          <div style={{position: 'absolute', inset: 0, clipPath: 'inset(150px 60px 20px 280px round 24px)'}}>
            <Src file={FILES.light} />
          </div>
          {CHIPS.map((c, i) => {
            const ro = f >= c.at + 6 ? 1 - tw(f, 198, 205, 0, 1, E.linear) : 0;
            return <div key={i} style={{position: 'absolute', left: c.ring[0], top: c.ring[1], width: c.ring[2], height: c.ring[3], borderRadius: 8, border: `${3 / cam.k}px solid ${C.mint}`, boxSizing: 'border-box', opacity: ro}} />;
          })}
          {COL_X.map((x, i) => {
            const s = 105 + 12 * i;
            const o = tw(f, s, s + 9, 0, 1, E.inOut) - 0.65 * tw(f, s + 9, s + 18, 0, 1, E.inOut);
            return <div key={i} style={{position: 'absolute', left: x, top: 160, width: COL_W, height: 6 / cam.k, borderRadius: 4, background: STATUS[i], opacity: o, boxShadow: `0 0 24px ${STATUS[i]}`}} />;
          })}
        </SrcPlane>
        {spot > 0.01 && <div style={{position: 'absolute', inset: 0, background: 'rgba(11,31,23,0.5)', opacity: spot, backdropFilter: 'blur(2px)', clipPath: `polygon(evenodd, 0px 0px, 1080px 0px, 1080px 1920px, 0px 1920px, 0px 0px, ${holeR(0)}, ${cc[0][0].toFixed(1)}px ${cc[0][1].toFixed(1)}px)`}} />}
      </div>

      {/* headline */}
      <Line text="Semua kerjaan," f={f} at={99} y={290} size={84} color={C.ink} exitAt={textExit1} />
      <Line text="satu board." f={f} at={114} y={380} size={84} color={C.ink} exitAt={textExit1} />
      <S2Subhead f={f} />

      {/* callout chips on ENG-31 */}
      {CHIPS.map((c, i) => {
        if (f < c.at) return null;
        const [cx, cy] = project(cam, c.chip[0], c.chip[1]);
        const [x1, y1] = project(cam, c.from[0], c.from[1]);
        const [x2, y2] = project(cam, c.to[0], c.to[1]);
        const pop = spr(f - c.at, {damping: 14, stiffness: 220, mass: 0.6});
        const lead = tw(f, c.at + 3, c.at + 10, 0, 1, E.outExpo);
        return (
          <React.Fragment key={i}>
            <Leader x1={x1} y1={y1} x2={x2} y2={y2} p={lead} opacity={1 - chipExit} />
            <Chip text={c.text} scale={pop * cscale * (1 - 0.15 * chipExit)} opacity={1 - chipExit} style={{left: cx, top: cy}} />
          </React.Fragment>
        );
      })}
    </div>
  );
};

/** "Siapa. Apa. Kapan." / "Sekali lihat." (h2 replaces h1 at f165). Exported so S3 can finish its exit. */
export const S2Subhead: React.FC<{f: number; exitAt?: number}> = ({f, exitAt}) => (
  <>
    <Line text="Siapa. Apa. Kapan." f={f} at={165} y={290} size={84} color={C.ink} stagger={4} exitAt={exitAt} />
    <Line text="Sekali lihat." f={f} at={180} y={385} size={84} color={C.ink} exitAt={exitAt} />
  </>
);
