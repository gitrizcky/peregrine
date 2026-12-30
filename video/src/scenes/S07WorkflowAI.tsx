import React from 'react';
import {Stage, useClip} from '../components/Common';
import {Line} from '../components/Text';
import {E, SPR, sp, tw} from '../lib/anim';
import {SANS} from '../lib/fonts';
import {C} from '../lib/tokens';

type Lane = 'pm' | 'ai';
type Step = {title: string; lane: Lane; tag?: string};
export type WorkflowAIProps = {
  durationInSeconds: number;
  pmLabel: string;
  aiLabel: string;
  steps: Step[];
  closing: [string, string];
};

export const workflowAIDefaults: WorkflowAIProps = {
  durationInSeconds: 15,
  pmLabel: 'Saya (PM)',
  aiLabel: 'Claude Code',
  steps: [
    {title: 'Ide & masalah', lane: 'pm'},
    {title: 'Brainstorm dengan Opus', lane: 'ai', tag: 'model mahal'},
    {title: 'Rencana seperti PRD', lane: 'ai', tag: 'model mahal'},
    {title: 'Implementation plan', lane: 'ai', tag: 'model mahal'},
    {title: 'Eksekusi per batch', lane: 'ai', tag: 'model lebih murah'},
    {title: 'Review & keputusan produk', lane: 'pm'},
  ],
  closing: ['Model mahal untuk berpikir,', 'model murah untuk eksekusi.'],
};

const LANE_COLOR: Record<Lane, string> = {pm: C.mint, ai: '#B79CFF'};
const LANE_Y: Record<Lane, number> = {pm: 100, ai: 380};
const LANE_H = 256;
const X0 = 110;
const X1 = 1810;
const CARD_GAP = 22;
const LABEL_H = 74;

export const WorkflowAI: React.FC<WorkflowAIProps> = (p) => {
  const {f, at} = useClip();
  const n = p.steps.length;
  const cw = (X1 - X0 - CARD_GAP * (n - 1)) / n;
  const ch = 168;
  const cx = (i: number) => X0 + i * (cw + CARD_GAP);
  const cy = (lane: Lane) => LANE_Y[lane] + LABEL_H;
  const span = 0.68 / Math.max(1, n - 1);
  const show = (i: number) => at(0.02 + i * span);
  const lanesIn = tw(f, 0, 20, 0, 1, E.outExpo);

  return (
    <Stage tone="dark" glow={[{x: 500, y: 250, size: 700}, {x: 1300, y: 560, size: 700, color: '#8B6CFF', opacity: 0.14}]}>
      {(['pm', 'ai'] as Lane[]).map((lane) => (
        <React.Fragment key={lane}>
          <div style={{position: 'absolute', left: 80, top: LANE_Y[lane], width: 1760, height: LANE_H, borderRadius: 24, background: `${LANE_COLOR[lane]}0F`, border: `1.5px solid ${LANE_COLOR[lane]}33`, opacity: lanesIn}} />
          <div style={{position: 'absolute', left: X0, top: LANE_Y[lane] + 18, height: 40, display: 'flex', whiteSpace: 'nowrap', alignItems: 'center', gap: 14, fontFamily: SANS, fontSize: 34, fontWeight: 700, color: LANE_COLOR[lane], opacity: lanesIn, lineHeight: 1.15}}>
            <span style={{width: 14, height: 14, borderRadius: 7, background: LANE_COLOR[lane], flexShrink: 0}} />
            {lane === 'pm' ? p.pmLabel : p.aiLabel}
          </div>
        </React.Fragment>
      ))}

      <svg width={1920} height={1080} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
        {p.steps.slice(0, -1).map((s, i) => {
          const t = p.steps[i + 1];
          const x1 = cx(i) + cw;
          const y1 = cy(s.lane) + ch / 2;
          const x2 = cx(i + 1);
          const y2 = cy(t.lane) + ch / 2;
          const mx = (x1 + x2) / 2;
          const d = s.lane === t.lane ? `M ${x1} ${y1} L ${x2} ${y2}` : `M ${x1} ${y1} C ${mx + 30} ${y1} ${mx - 30} ${y2} ${x2} ${y2}`;
          const pr = tw(f, show(i) + 6, show(i + 1), 0, 1, E.inOut);
          return <path key={i} d={d} fill="none" stroke="rgba(255,255,255,.55)" strokeWidth={4} strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - pr} />;
        })}
      </svg>

      {p.steps.map((s, i) => {
        const pr = sp(f - show(i), SPR.cardLift);
        const col = LANE_COLOR[s.lane];
        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: cx(i),
              top: cy(s.lane),
              width: cw,
              height: ch,
              borderRadius: 20,
              background: '#13291F',
              border: `2px solid ${col}88`,
              boxShadow: `0 20px 40px -20px rgba(0,0,0,.6), inset 0 0 0 1px rgba(255,255,255,.03)`,
              padding: '20px 20px',
              boxSizing: 'border-box',
              fontFamily: SANS,
              opacity: Math.min(1, pr * 1.4),
              transform: `translateY(${(1 - pr) * 24}px)`,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div style={{fontSize: 29, lineHeight: 1.14, fontWeight: 700, color: C.offWhite, letterSpacing: '-0.01em'}}>{s.title}</div>
            {s.tag && (
              <div style={{alignSelf: 'flex-start', padding: '4px 12px', borderRadius: 999, background: s.tag.includes('murah') ? 'rgba(69,210,158,.16)' : 'rgba(183,156,255,.16)', color: s.tag.includes('murah') ? C.mint : '#CDBBFF', fontSize: 22, fontWeight: 600, whiteSpace: 'nowrap'}}>
                {s.tag}
              </div>
            )}
          </div>
        );
      })}

      <Line text={p.closing[0]} f={f} at={at(0.78)} y={738} size={64} weight={700} color={C.offWhite} />
      <Line text={p.closing[1]} f={f} at={at(0.82)} y={828} size={64} weight={700} color={C.mint} />
    </Stage>
  );
};
