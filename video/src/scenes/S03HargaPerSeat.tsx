import React from 'react';
import {PersonIcon, Stage, useClip} from '../components/Common';
import {Rise} from '../components/Text';
import {E, SPR, sp, tw} from '../lib/anim';
import {C} from '../lib/tokens';

export type HargaPerSeatProps = {
  durationInSeconds: number;
  kicker: string;
  pricePerSeat: number;
  seats: number;
  seatWord: string;
  unit: string;
  yearly: string;
};

export const hargaPerSeatDefaults: HargaPerSeatProps = {
  durationInSeconds: 10,
  kicker: 'ClickUp Core · harga per orang',
  pricePerSeat: 9,
  seats: 25,
  seatWord: 'orang',
  unit: '/ bulan',
  yearly: '≈ $2.700 / tahun',
};

const ICON = 56;

export const HargaPerSeat: React.FC<HargaPerSeatProps> = (p) => {
  const {f, at} = useClip();
  const a = at(0.08);
  const b = at(0.6);
  // Seat k (1-based) appears at frame appear(k); the formula counts along with the icons.
  const appear = (k: number) => a + ((b - a) * (k - 1)) / Math.max(1, p.seats - 1);
  let n = 0;
  for (let k = 1; k <= p.seats; k++) if (f >= appear(k)) n = k;
  const total = n * p.pricePerSeat;
  const gap = Math.min(16, (1760 - p.seats * ICON) / Math.max(1, p.seats - 1));
  const rowW = p.seats * ICON + (p.seats - 1) * gap;
  const eq = tw(f, at(0.0), at(0.06), 0, 1, E.outExpo);
  const done = f >= b;

  return (
    <Stage tone="dark" glow={[{x: 960, y: 500, size: 900}]}>
      <Rise text={p.kicker} f={f} at={0} y={120} size={44} color={C.mutedOnDark} />
      <div style={{position: 'absolute', left: 80, top: 220, display: 'flex', alignItems: 'baseline', gap: 28, whiteSpace: 'nowrap', fontSize: 96, fontWeight: 700, letterSpacing: '-0.03em', color: C.offWhite, opacity: eq, transform: `translateY(${(1 - eq) * 24}px)`}}>
        <span style={{color: C.mint}}>${p.pricePerSeat}</span>
        <span style={{color: C.mutedOnDark, fontWeight: 500}}>×</span>
        <span style={{fontVariantNumeric: 'tabular-nums'}}>
          {n} <span style={{fontWeight: 500}}>{p.seatWord}</span>
        </span>
        <span style={{color: C.mutedOnDark, fontWeight: 500}}>=</span>
        <span style={{color: done ? '#FF9B9B' : C.offWhite, fontVariantNumeric: 'tabular-nums'}}>${total}</span>
        <span style={{fontSize: 52, fontWeight: 500, color: C.mutedOnDark}}>{p.unit}</span>
      </div>

      <div style={{position: 'absolute', left: (1920 - rowW) / 2, top: 470, width: rowW, height: ICON + 20}}>
        {Array.from({length: p.seats}, (_, i) => {
          const k = i + 1;
          const s = sp(f - appear(k), SPR.chipPop);
          const on = f >= appear(k);
          return (
            <div key={k} style={{position: 'absolute', left: i * (ICON + gap), top: 0, width: ICON, height: ICON}}>
              <PersonIcon size={ICON} color="rgba(255,255,255,.08)" style={{position: 'absolute', left: 0, top: 0}} />
              {on && <PersonIcon size={ICON} color={k === n && !done ? C.mint : '#CFE9DD'} style={{position: 'absolute', left: 0, top: 0, transform: `scale(${s})`, transformOrigin: '50% 100%'}} />}
            </div>
          );
        })}
      </div>
      <Rise text={`${n} / ${p.seats}`} f={f} at={a} y={560} size={36} color={C.mutedOnDark} align="center" mono />

      <Rise text={p.yearly} f={f} at={at(0.7)} y={700} size={120} weight={750} color={C.mint} align="center" glow />
    </Stage>
  );
};
