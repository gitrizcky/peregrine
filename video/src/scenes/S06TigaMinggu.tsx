import React from 'react';
import {MoonIcon, Stage, useClip} from '../components/Common';
import {Line} from '../components/Text';
import {E, tw} from '../lib/anim';
import {C} from '../lib/tokens';

export type TigaMingguProps = {
  durationInSeconds: number;
  headline: string;
  days: string[];
  weekLabel: string;
  workLabel: string;
  nightLabel: string;
  /** Days (0 = first column) that have a work block. */
  workDays: number[];
};

export const tigaMingguDefaults: TigaMingguProps = {
  durationInSeconds: 8,
  headline: '3 minggu. Cuma malam hari, sepulang kerja.',
  days: ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'],
  weekLabel: 'Minggu',
  workLabel: 'Kerja',
  nightLabel: '20–23',
  workDays: [0, 1, 2, 3, 4],
};

const LEFT = 250;
const GAP = 14;
const CELL_W = (1840 - LEFT - GAP * 6) / 7;
const TOP = 280;
const CELL_H = 210;
const ROW_GAP = 22;

export const TigaMinggu: React.FC<TigaMingguProps> = (p) => {
  const {f, at} = useClip();
  const grid = tw(f, 0, 22, 0, 1, E.outExpo);
  // Evenings light up one by one, week by week.
  const first = at(0.05);
  const lastAt = at(0.7);
  const lightAt = (i: number) => first + ((lastAt - first) * i) / 20;

  return (
    <Stage tone="dark" glow={[{x: 1100, y: 700, size: 1000, opacity: 0.12}]}>
      <Line text={p.headline} f={f} at={2} y={96} size={64} weight={700} color={C.offWhite} />

      {p.days.map((d, c) => (
        <div key={d} style={{position: 'absolute', left: LEFT + c * (CELL_W + GAP), top: TOP - 52, width: CELL_W, textAlign: 'center', fontSize: 30, fontWeight: 600, color: C.mutedOnDark, opacity: grid}}>
          {d}
        </div>
      ))}

      {[0, 1, 2].map((w) => (
        <React.Fragment key={w}>
          <div style={{position: 'absolute', left: 80, top: TOP + w * (CELL_H + ROW_GAP) + CELL_H / 2 - 22, fontSize: 34, fontWeight: 650, color: C.offWhite, opacity: grid, whiteSpace: 'nowrap'}}>
            {p.weekLabel} {w + 1}
          </div>
          {p.days.map((_, c) => {
            const i = w * 7 + c;
            const x = LEFT + c * (CELL_W + GAP);
            const y = TOP + w * (CELL_H + ROW_GAP);
            const lit = tw(f, lightAt(i), lightAt(i) + 8, 0, 1, E.outExpo);
            const work = p.workDays.includes(c);
            return (
              <div key={c} style={{position: 'absolute', left: x, top: y, width: CELL_W, height: CELL_H, borderRadius: 18, background: 'rgba(255,255,255,.04)', border: `1.5px solid ${C.forestLine}`, opacity: grid, overflow: 'hidden'}}>
                <div style={{position: 'absolute', left: 12, right: 12, top: 12, height: 86, borderRadius: 12, background: work ? 'rgba(255,255,255,.07)' : 'transparent', border: work ? 'none' : '1.5px dashed rgba(255,255,255,.08)', display: 'grid', placeItems: 'center', fontSize: 26, fontWeight: 500, color: 'rgba(255,255,255,.35)'}}>
                  {work ? p.workLabel : ''}
                </div>
                <div
                  style={{
                    position: 'absolute',
                    left: 12,
                    right: 12,
                    bottom: 12,
                    height: 86,
                    borderRadius: 12,
                    background: `rgba(69,210,158,${0.08 + 0.92 * lit})`,
                    boxShadow: lit > 0 ? `0 0 ${36 * lit}px rgba(69,210,158,${0.45 * lit})` : 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 10,
                    color: lit > 0.5 ? C.forest : 'rgba(255,255,255,.3)',
                    fontSize: 30,
                    fontWeight: 700,
                  }}
                >
                  <MoonIcon size={30} color={lit > 0.5 ? C.forest : 'rgba(255,255,255,.3)'} fill={lit > 0.5 ? C.forest : 'none'} stroke={2.2} />
                  {p.nightLabel}
                </div>
              </div>
            );
          })}
        </React.Fragment>
      ))}
    </Stage>
  );
};
