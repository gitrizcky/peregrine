import React from 'react';
import {E, SPR, lerp, sp, tw} from '../lib/anim';
import {C, FILES} from '../lib/tokens';
import {Chip, PolyLeader, Ring, Shot} from '../components/UI';
import {Line} from '../components/Text';
import {Glow} from '../components/Stage';
import {S4Bottleneck, S4_CARD_RECT} from './S4Bottleneck';

const A = {x: 72, y: 610, w: 936, h: 330};
const B = {x: 72, y: 1030, w: 936, h: 126};
const Cc = {x: 513, y: 1230, w: 427, h: 136};
// The detail stack is shrunk by GS (about 540,1000) so the 3D dolly never pushes planes past the 72px safe margin.
const GS = 0.94;
const PILL = {x: 203.6, y: 793.8, w: 110, h: 40}; // pill centre after GS * dolly scale (~0.968)

type ChipDef = {text: string; at: number; cx: number; cy: number; plane: 'A' | 'B' | 'C'; rings: [number, number, number, number][]; leaders: [number, number][][]};
// Leaders route through card whitespace only (title row right side, the right-edge channel, row gaps).
const CHIPS: ChipDef[] = [
  {text: 'Penanggung jawab', at: 480, cx: 270, cy: 975, plane: 'A', rings: [[76, 722, 294, 46]], leaders: [[[172, 946], [172, 768]]]},
  {text: 'Prioritas & tenggat', at: 492, cx: 700, cy: 540, plane: 'A', rings: [[658, 678, 334, 42], [828, 802, 170, 40]], leaders: [[[730, 568], [822, 678]], [[860, 568], [997, 592], [997, 822]]]},
  {text: 'Blocks / blocked by', at: 504, cx: 640, cy: 1048, plane: 'B', rings: [[66, 1030, 132, 36]], leaders: [[[470, 1048], [198, 1048]]]},
  {text: 'Diskusi pakai @mention', at: 516, cx: 726, cy: 1430, plane: 'C', rings: [[Cc.x - 2, Cc.y - 2, Cc.w + 4, Cc.h + 4]], leaders: [[[726, 1402], [726, 1368]]]},
];
const Z = {A: 0, B: 60, C: 120};

export const S5Detail: React.FC<{f: number}> = ({f}) => {
  const rect0 = S4_CARD_RECT();
  const mp = tw(f, 450, 464, 0, 1, E.outExpo);
  const rect = {x: lerp(rect0.x, A.x, mp), y: lerp(rect0.y, A.y, mp), w: lerp(rect0.w, A.w, mp), h: lerp(rect0.h, A.h, mp)};
  const radius = lerp(12, 24, mp);
  const cardO = 1 - tw(f, 450, 456, 0, 1, E.linear);

  const ry = f < 466 ? 8 * tw(f, 450, 466, 0, 1, E.inOut) : lerp(8, -4, tw(f, 466, 569, 0, 1, E.inOut));
  const dolly = lerp(0, 80, tw(f, 450, 569, 0, 1, E.inOut));
  const textExit = 556;

  const enter = (at: number) => {
    if (f < at) return null;
    const p = sp(f - at, SPR.cardLift);
    return {y: (1 - p) * 160, rx: (1 - p) * 10, o: tw(f, at, at + 6, 0, 1, E.linear)};
  };
  const eB = enter(466), eC = enter(478);

  // pill zoom + wipe
  const pillS = lerp(1, 4, tw(f, 550, 563, 0, 1, E.inQuart));
  const wipe = tw(f, 556, 569, 0, 1, E.inQuart);
  const pillRing = tw(f, 550, 558, 0, 1, E.linear);

  const planeStyle = (z: number, e: {y: number; rx: number; o: number} | null): React.CSSProperties => ({
    position: 'absolute', inset: 0,
    transform: `translateZ(${z}px) ${e ? `translateY(${e.y}px) rotateX(${e.rx}deg)` : ''}`,
    transformOrigin: '540px 1000px',
    opacity: e ? e.o : 1,
  });

  return (
    <div style={{position: 'absolute', inset: 0}}>
      <Glow x={200} y={800} size={520} color={C.mint} opacity={0.2} />
      <Glow x={900} y={1250} size={480} color={C.ready} opacity={0.14} />

      {/* S4 carry-over fades out while the card morphs into the detail crop */}
      {f < 462 && <div style={{position: 'absolute', inset: 0, opacity: 1 - tw(f, 450, 460, 0, 1, E.inOut)}}><S4Bottleneck f={449} noCard /></div>}

      <Line text="Satu kartu," f={f} at={459} y={290} size={84} color={C.ink} exitAt={textExit} />
      <Line text="semua konteks." f={f} at={474} y={380} size={84} color={C.ink} exitAt={textExit} />

      <div style={{position: 'absolute', inset: 0, transformStyle: 'preserve-3d', transformOrigin: '540px 1000px', transform: `scale(${lerp(1, GS, tw(f, 450, 470, 0, 1, E.inOut))}) perspective(2200px) translateZ(${dolly}px) rotateY(${ry}deg)`}}>
        {/* B */}
        {eB && (
          <div style={planeStyle(Z.B, eB)}>
            <div style={{position: 'absolute', left: B.x, top: B.y, boxShadow: '0 40px 80px -20px rgba(6,24,17,.45)', borderRadius: 24, border: '1px solid rgba(0,0,0,.06)'}}>
              <Shot file={FILES.detail} sx={420} sy={735} sw={780} sh={105} scale={1.2} radius={24} />
            </div>
          </div>
        )}
        {/* C */}
        {eC && (
          <div style={planeStyle(Z.C, eC)}>
            <div style={{position: 'absolute', left: Cc.x, top: Cc.y, boxShadow: '0 40px 80px -20px rgba(6,24,17,.45)', borderRadius: 20, border: '1px solid rgba(0,0,0,.06)'}}>
              <Shot file={FILES.detail} sx={1236} sy={850} sw={267} sh={85} scale={1.6} radius={20} />
            </div>
          </div>
        )}
        {/* A (morph target) */}
        <div style={planeStyle(Z.A, null)}>
          <div style={{position: 'absolute', left: rect.x, top: rect.y, width: rect.w, height: rect.h, borderRadius: radius, overflow: 'hidden', boxShadow: '0 40px 80px -20px rgba(6,24,17,.45)', border: '1px solid rgba(0,0,0,.06)', background: '#fff'}}>
            <div style={{position: 'absolute', left: 0, top: 0, opacity: cardO}}>
              <Shot file={FILES.after} sx={1246} sy={478} sw={281} sh={125} scale={rect.w / 281} />
            </div>
            <div style={{position: 'absolute', left: 0, top: 0, opacity: 1 - cardO}}>
              <Shot file={FILES.detail} sx={420} sy={140} sw={780} sh={275} scale={rect.w / 780} />
            </div>
          </div>
        </div>

        {/* L3 callouts, coplanar with their targets */}
        {(['A', 'B', 'C'] as const).map((pl) => (
          <div key={pl} style={{position: 'absolute', inset: 0, transform: `translateZ(${Z[pl] + 20}px)`, transformOrigin: '540px 1000px'}}>
            {CHIPS.filter((c) => c.plane === pl).map((c) => {
              if (f < c.at) return null;
              const pop = sp(f - c.at, SPR.chipPop);
              return (
                <React.Fragment key={c.text}>
                  {c.rings.map((r, i) => {
                    const ringO = f >= c.at + 10 ? 1 - tw(f, c.at + 26, c.at + 34, 0, 1, E.linear) : 0;
                    return <Ring key={i} x={r[0]} y={r[1]} w={r[2]} h={r[3]} radius={10} opacity={ringO} />;
                  })}
                  {c.leaders.map((pts, i) => <PolyLeader key={i} pts={pts} p={tw(f, c.at + 4, c.at + 12, 0, 1, E.outExpo)} />)}
                  <Chip text={c.text} scale={pop} style={{left: c.cx, top: c.cy}} />
                </React.Fragment>
              );
            })}
          </div>
        ))}
      </div>

      {/* "Sprint 1" pill -> S6 */}
      {f >= 550 && (
        <>
          <div style={{position: 'absolute', inset: 0, background: C.offWhite, clipPath: `inset(0 0 ${(1 - wipe) * 100}% 0)`}} />
          <div style={{position: 'absolute', left: PILL.x + 4, top: PILL.y - 2, width: PILL.w, height: PILL.h, transform: `scale(${pillS})`, transformOrigin: '50% 50%'}}>
            <Shot file={FILES.detail} sx={522} sy={288} sw={92} sh={33} scale={1.2} radius={8} style={{boxShadow: '0 0 0 2px #fff'}} />
            <Ring x={-4} y={-4} w={PILL.w + 8} h={PILL.h + 8} radius={12} opacity={pillRing} width={2 / Math.sqrt(pillS)} glow />
          </div>
        </>
      )}
    </div>
  );
};
export const S5_PILL = PILL;
