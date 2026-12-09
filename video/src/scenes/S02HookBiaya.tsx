import React from 'react';
import {Stage, useClip} from '../components/Common';
import {Rise} from '../components/Text';
import {E, SPR, sp, tw} from '../lib/anim';
import {C} from '../lib/tokens';

export type HookBiayaProps = {
  durationInSeconds: number;
  kicker: string;
  aName: string;
  aValue: number;
  bName: string;
  bValue: number;
  unit: string;
  diffLabel: string;
};

export const hookBiayaDefaults: HookBiayaProps = {
  durationInSeconds: 8,
  kicker: 'Biaya tool per bulan',
  aName: 'Kanban Kita',
  aValue: 7,
  bName: 'ClickUp Core',
  bValue: 225,
  unit: '/ bulan',
  diffLabel: '32× lebih mahal',
};

const X = 80;
const MAXW = 1760;

const Row: React.FC<{y: number; name: string; value: number; unit: string; color: string; barW: number; textColor: string; nameO: number; valueO: number}> = ({y, name, value, unit, color, barW, textColor, nameO, valueO}) => (
  <>
    <div style={{position: 'absolute', left: X, top: y, width: MAXW, display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', whiteSpace: 'nowrap'}}>
      <span style={{fontSize: 64, fontWeight: 650, color: C.offWhite, opacity: nameO, letterSpacing: '-0.02em'}}>{name}</span>
      <span style={{opacity: valueO}}>
        <span style={{fontSize: 110, fontWeight: 750, color: textColor, letterSpacing: '-0.03em', fontVariantNumeric: 'tabular-nums'}}>${value}</span>
        <span style={{fontSize: 48, fontWeight: 500, color: C.mutedOnDark, marginLeft: 16}}>{unit}</span>
      </span>
    </div>
    <div style={{position: 'absolute', left: X, top: y + 150, width: MAXW, height: 72, borderRadius: 18, background: 'rgba(255,255,255,.06)'}} />
    <div style={{position: 'absolute', left: X, top: y + 150, width: barW, height: 72, borderRadius: 18, background: color, boxShadow: `0 0 40px ${color}55`}} />
  </>
);

export const HookBiaya: React.FC<HookBiayaProps> = (p) => {
  const {f, at} = useClip();
  const pA = tw(f, at(0.02), at(0.22), 0, 1, E.outExpo);
  const pB = tw(f, at(0.25), at(0.72), 0, 1, E.inOut);
  const ratio = Math.min(1, p.aValue / p.bValue);
  const pop = sp(f - at(0.8), SPR.chipPop);
  return (
    <Stage tone="dark" glow={[{x: 400, y: 300, size: 700}, {x: 1600, y: 800, size: 700, color: C.danger, opacity: 0.1}]}>
      <Rise text={p.kicker} f={f} at={0} y={110} size={44} color={C.mutedOnDark} />
      <Row y={210} name={p.aName} value={Math.round(p.aValue * pA)} unit={p.unit} color={C.mint} textColor={C.mint} barW={Math.max(14, MAXW * ratio * pA)} nameO={tw(f, 4, 16)} valueO={tw(f, at(0.02), at(0.06))} />
      <Row y={530} name={p.bName} value={Math.round(p.bValue * pB)} unit={p.unit} color={C.danger} textColor="#FF9B9B" barW={Math.max(14, MAXW * pB)} nameO={tw(f, 10, 22)} valueO={tw(f, at(0.25), at(0.29))} />
      <div
        style={{
          position: 'absolute',
          right: 80,
          top: 840,
          padding: '14px 34px',
          borderRadius: 999,
          background: 'rgba(245,111,111,.14)',
          border: `2px solid ${C.danger}`,
          color: '#FFB4B4',
          fontSize: 60,
          fontWeight: 700,
          whiteSpace: 'nowrap',
          transform: `scale(${pop})`,
          transformOrigin: '100% 50%',
          opacity: f >= at(0.8) ? 1 : 0,
        }}
      >
        {p.diffLabel}
      </div>
    </Stage>
  );
};
