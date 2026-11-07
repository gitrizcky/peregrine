import React from 'react';
import {E, SPR, lerp, sp, tw} from '../lib/anim';
import {C, FILES} from '../lib/tokens';
import {Shot, Src, SrcSpace, Window} from '../components/UI';
import {Line, Rise} from '../components/Text';
import {Glow} from '../components/Stage';
import {BADGE_REVIEW, WIN3, s3Map} from './S3Drag';

export const WIN4 = {x: 270, y: 610, w: 540, h: 828};
const K4 = 1.8;
const F4 = {ax: WIN4.x - 1236 * K4, ay: WIN4.y - 160 * K4, k: K4};

export const s4Map = (f: number) => {
  const t = tw(f, 360, 390, 0, 1, E.inOut);
  const a = s3Map(1.05);
  return {
    t,
    ax: lerp(a.ax, F4.ax, t), ay: lerp(a.ay, F4.ay, t), k: lerp(a.k, F4.k, t),
    win: {x: lerp(WIN3.x, WIN4.x, t), y: lerp(WIN3.y, WIN4.y, t), w: lerp(WIN3.w, WIN4.w, t), h: lerp(WIN3.h, WIN4.h, t)},
  };
};

const NODES: Record<string, [number, number]> = {backlog: [321, 193], ready: [321, 269], progress: [631, 193], review: [631, 269], done: [941, 193], cancelled: [1251, 193]};

export const S4Bottleneck: React.FC<{f: number; noCard?: boolean}> = ({f, noCard}) => {
  const m = s4Map(f);
  const crane = -60 * tw(f, 390, 420, 0, 1, E.inOut);
  const exit = tw(f, 436, 449, 0, 1, E.inQuart);
  const textExit = 438;

  // workflow strip
  const rise = f < 390 ? 0 : sp(f - 390, SPR.cardLift);
  const stripY = lerp(1560, 1330, rise);
  const tilt = 2 * (1 - Math.min(1, rise));
  const dimO = 0.55 * tw(f, 405, 412, 0, 1, E.linear);
  const ringP = tw(f, 412, 422, 0, 1, E.linear);

  const ringPulse = (a: number) => {
    const p = tw(f, a, a + 14, 0, 1, E.outExpo);
    return f >= a && f <= a + 14 ? {s: lerp(1, 1.8, p), o: lerp(0.7, 0, p)} : null;
  };
  const r1 = ringPulse(372), r2 = ringPulse(387);

  const cardX = m.ax + m.k * 1246, cardY = m.ay + m.k * 478 + crane;
  const group: React.CSSProperties = {position: 'absolute', inset: 0, transform: `scale(${1 - 0.08 * exit})`, transformOrigin: '540px 1000px'};

  return (
    <div style={{position: 'absolute', inset: 0}}>
      <Glow x={540} y={1000} size={560} color={C.review} opacity={0.18} />
      <Line text="Numpuk di review?" f={f} at={366} y={290} size={84} color={C.ink} exitAt={textExit} />
      <Line text="Langsung kelihatan." f={f} at={381} y={385} size={52} weight={500} color={C.ink} exitAt={textExit} />
      <Rise text="Jumlah kartu per status tampil di board & Workflow." f={f} at={396} y={458} size={38} color={C.ink} exitAt={textExit} wrap width={900} />

      <div style={group}>
        <div style={{position: 'absolute', inset: 0, transform: `translateY(${crane}px)`}}>
          <Window x={m.win.x} y={m.win.y} w={m.win.w} h={m.win.h} radius={24}>
            <SrcSpace ax={m.ax} ay={m.ay} k={m.k}>
              <Src file={FILES.after} />
              <div style={{position: 'absolute', left: 0, top: 0, width: 1236, height: 1080, background: '#000', opacity: 0.55 * m.t, backdropFilter: `blur(${3 * m.t}px)`}} />
              <div style={{position: 'absolute', left: 1536, top: 0, width: 400, height: 1080, background: '#000', opacity: 0.55 * m.t, backdropFilter: `blur(${3 * m.t}px)`}} />
              {[r1, r2].map((r, i) => r && (
                <div key={i} style={{position: 'absolute', left: BADGE_REVIEW[0] - 14, top: BADGE_REVIEW[1] - 12, width: 28, height: 24, borderRadius: 13, border: `3px solid ${C.review}`, opacity: r.o, transform: `scale(${r.s})`, boxSizing: 'border-box'}} />
              ))}
            </SrcSpace>
          </Window>
        </div>

        {f >= 390 && (
          <div style={{position: 'absolute', left: 80, top: stripY, width: 920, height: 104, transform: `perspective(1400px) rotateX(${tilt}deg)`, transformOrigin: '50% 100%', borderRadius: 16, boxShadow: '0 30px 60px -16px rgba(6,24,17,.5)', border: '1px solid rgba(0,0,0,.08)'}}>
            <Shot file={FILES.workflow} sx={300} sy={185} sw={1150} sh={130} scale={0.8} radius={16} />
            {Object.entries(NODES).map(([key, [nx, ny]]) => {
              const lx = (nx - 300) * 0.8, ly = (ny - 185) * 0.8;
              return key === 'review' ? null : (
                <div key={key} style={{position: 'absolute', left: lx, top: ly, width: 152, height: 32, borderRadius: 4, background: 'rgba(246,248,247,1)', opacity: dimO}} />
              );
            })}
            <svg style={{position: 'absolute', left: 0, top: 0, overflow: 'visible'}} width={920} height={104}>
              <rect x={(631 - 300) * 0.8 - 3} y={(269 - 185) * 0.8 - 3} width={158} height={38} rx={7} fill="none" stroke={C.mint} strokeWidth={3.5} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - ringP} />
            </svg>
          </div>
        )}
      </div>
      <div style={{position: 'absolute', inset: 0, background: '#000', opacity: 0.7 * exit, pointerEvents: 'none'}} />

      {/* ENG-31 card lifted toward camera */}
      {!noCard && f >= 436 && (
        <div style={{position: 'absolute', left: cardX, top: cardY, width: 281 * K4, height: 125 * K4, transform: `scale(${1 + 0.25 * exit})`, transformOrigin: '50% 50%', boxShadow: `0 ${20 * exit}px ${50 * exit}px rgba(0,0,0,.45)`, borderRadius: 18}}>
          <Shot file={FILES.after} sx={1246} sy={478} sw={281} sh={125} scale={K4} radius={18} />
        </div>
      )}
    </div>
  );
};

export const S4_CARD_RECT = () => {
  const m = s4Map(449);
  const w = 281 * K4, h = 125 * K4;
  const x = m.ax + m.k * 1246, y = m.ay + m.k * 478 - 60;
  const s = 1.25;
  return {x: x - (w * (s - 1)) / 2, y: y - (h * (s - 1)) / 2, w: w * s, h: h * s};
};
