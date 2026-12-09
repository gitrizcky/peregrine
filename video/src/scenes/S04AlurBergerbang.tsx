import React from 'react';
import {CheckIcon, DocIcon, GateIcon, Stage, useClip} from '../components/Common';
import {Line} from '../components/Text';
import {E, SPR, sp, tw} from '../lib/anim';
import {SANS} from '../lib/fonts';
import {C} from '../lib/tokens';

type Step = {title: string; note?: string};
export type AlurBergerbangProps = {durationInSeconds: number; steps: Step[]; closing: string};

export const alurBergerbangDefaults: AlurBergerbangProps = {
  durationInSeconds: 15,
  steps: [
    {title: 'Development'},
    {title: 'Dokumen unit testing'},
    {title: 'Testing internal', note: 'skenario + evidence'},
    {title: 'UAT'},
    {title: 'Security testing', note: 'tergantung besar perubahan'},
    {title: 'Approval rilis'},
    {title: 'Production'},
  ],
  closing: 'Setiap gerbang wajib ada dokumennya.',
};

const COLS = 4;
const GAP = 90;
const CW = (1760 - GAP * (COLS - 1)) / COLS; // 372.5
const CH = 236;
const ROW_Y = [140, 510];
const CHANNEL_Y = ROW_Y[0] + CH + (ROW_Y[1] - ROW_Y[0] - CH) / 2;

const pos = (i: number) => {
  const row = Math.floor(i / COLS);
  const col = i % COLS;
  return {x: 80 + col * (CW + GAP), y: ROW_Y[row], row, col};
};

/** Path from step i to step i+1 (centre-right to centre-left, or the row change via the channel). */
const connector = (i: number) => {
  const a = pos(i);
  const b = pos(i + 1);
  if (a.row === b.row) {
    const y = a.y + CH / 2;
    return {d: `M ${a.x + CW} ${y} L ${b.x} ${y}`, gate: [a.x + CW + GAP / 2, y] as [number, number]};
  }
  const ax = a.x + CW / 2;
  const bx = b.x + CW / 2;
  return {
    d: `M ${ax} ${a.y + CH} L ${ax} ${CHANNEL_Y - 24} Q ${ax} ${CHANNEL_Y} ${ax - 24} ${CHANNEL_Y} L ${bx + 24} ${CHANNEL_Y} Q ${bx} ${CHANNEL_Y} ${bx} ${CHANNEL_Y + 24} L ${bx} ${b.y}`,
    gate: [(ax + bx) / 2, CHANNEL_Y] as [number, number],
  };
};

export const AlurBergerbang: React.FC<AlurBergerbangProps> = ({steps, closing}) => {
  const {f, at} = useClip();
  const n = steps.length;
  // Step i appears at show(i); the line to the next step draws, its gate opens, then the next step appears.
  const span = 0.78 / Math.max(1, n - 1);
  const show = (i: number) => at(0.01 + i * span);
  const last = n - 1;

  return (
    <Stage tone="light" glow={[{x: 1500, y: 200, size: 800}]}>
      <svg width={1920} height={1080} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
        {steps.slice(0, -1).map((_, i) => {
          const c = connector(i);
          const p = tw(f, show(i) + 8, show(i + 1), 0, 1, E.inOut);
          return (
            <g key={i}>
              <path d={c.d} fill="none" stroke={C.border} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" />
              <path d={c.d} fill="none" stroke={C.brand} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
            </g>
          );
        })}
      </svg>

      {/* Gates on every connector: closed (grey) until the line reaches them, then open (green). */}
      {steps.slice(0, -1).map((_, i) => {
        const [gx, gy] = connector(i).gate;
        const reach = show(i) + Math.round((show(i + 1) - show(i) - 8) * 0.5) + 8;
        const open = sp(f - reach, SPR.chipPop);
        const vis = tw(f, show(i), show(i) + 8, 0, 1, E.linear);
        const isOpen = f >= reach;
        return (
          <div key={i} style={{position: 'absolute', left: gx - 32, top: gy - 32, width: 64, height: 64, borderRadius: 18, display: 'grid', placeItems: 'center', background: isOpen ? C.brand : '#fff', border: `2px solid ${isOpen ? C.brand : C.border}`, boxShadow: '0 8px 20px -8px rgba(16,33,26,.35)', opacity: vis, transform: `scale(${isOpen ? 0.9 + 0.1 * open : 1})`}}>
            {isOpen ? <CheckIcon size={36} color="#fff" progress={tw(f, reach, reach + 8, 0, 1, E.outExpo)} /> : <GateIcon size={36} color={C.muted} />}
          </div>
        );
      })}

      {steps.map((s, i) => {
        const {x, y} = pos(i);
        const p = sp(f - show(i), SPR.cardLift);
        const final = i === last;
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: x,
              top: y,
              width: CW,
              height: CH,
              borderRadius: 24,
              background: final ? C.brand : C.card,
              border: `2px solid ${final ? C.brand : C.border}`,
              boxShadow: '0 24px 50px -24px rgba(16,33,26,.35), 0 2px 6px rgba(16,33,26,.06)',
              padding: '26px 28px',
              boxSizing: 'border-box',
              fontFamily: SANS,
              opacity: Math.min(1, p * 1.4),
              transform: `translateY(${(1 - p) * 28}px)`,
            }}
          >
            <div style={{fontSize: 22, fontWeight: 600, letterSpacing: '0.08em', color: final ? 'rgba(255,255,255,.75)' : C.muted, fontVariantNumeric: 'tabular-nums'}}>{String(i + 1).padStart(2, '0')}</div>
            <div style={{marginTop: 8, fontSize: 38, lineHeight: 1.12, fontWeight: 700, letterSpacing: '-0.02em', color: final ? '#fff' : C.ink, paddingRight: final ? 0 : 56}}>{s.title}</div>
            {s.note && <div style={{marginTop: 8, fontSize: 26, lineHeight: 1.2, fontWeight: 500, color: C.muted}}>{s.note}</div>}
            {!final && (
              <div style={{position: 'absolute', right: 22, top: 22, width: 52, height: 52, borderRadius: 14, background: '#EAF6F0', display: 'grid', placeItems: 'center'}}>
                <DocIcon size={30} color={C.brand} stroke={2.2} />
              </div>
            )}
          </div>
        );
      })}

      <Line text={closing} f={f} at={at(0.86)} y={850} size={64} weight={700} color={C.ink} />
    </Stage>
  );
};
