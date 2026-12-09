import React from 'react';
import {Stage, useClip} from '../components/Common';
import {E, tw} from '../lib/anim';
import {SANS} from '../lib/fonts';
import {C} from '../lib/tokens';

type Row = [string, string];
export type RincianBiayaProps = {
  durationInSeconds: number;
  header: Row;
  rows: Row[];
  total: Row;
  compare: Row;
};

export const rincianBiayaDefaults: RincianBiayaProps = {
  durationInSeconds: 12,
  header: ['Komponen', 'Biaya'],
  rows: [
    ['Hosting Render', '$7 / bulan'],
    ['Database Neon', 'Gratis'],
    ['Cloudflare R2', 'Gratis (di bawah 10 GB)'],
    ['Domain .my.id', 'Rp10.000 / tahun'],
  ],
  total: ['Total', '$7 / bulan'],
  compare: ['ClickUp Core, 25 orang', '$225 / bulan'],
};

const X = 260;
const W = 1400;
const ROW_H = 96;
const TOP = 110;

const Cells: React.FC<{row: Row; y: number; o: number; size: number; weight: number; color: string; valueColor?: string; h?: number}> = ({row, y, o, size, weight, color, valueColor, h = ROW_H}) => (
  <div style={{position: 'absolute', left: X + 40, top: y, width: W - 80, height: h, display: 'flex', alignItems: 'center', justifyContent: 'space-between', whiteSpace: 'nowrap', fontFamily: SANS, fontSize: size, fontWeight: weight, color, opacity: o, transform: `translateY(${(1 - o) * 18}px)`}}>
    <span>{row[0]}</span>
    <span style={{color: valueColor ?? color, fontVariantNumeric: 'tabular-nums'}}>{row[1]}</span>
  </div>
);

export const RincianBiaya: React.FC<RincianBiayaProps> = (p) => {
  const {f, at} = useClip();
  const n = p.rows.length;
  const rowAt = (i: number) => at(0.04 + i * 0.12);
  const totalAt = at(0.04 + n * 0.12 + 0.02);
  const compareAt = at(0.82);
  const card = tw(f, 0, 20, 0, 1, E.outExpo);
  const totalY = TOP + ROW_H * (n + 1) + 16;
  const cmpY = totalY + ROW_H + 70;
  const cmp = tw(f, compareAt, compareAt + 12, 0, 1, E.outExpo);

  return (
    <Stage tone="light" glow={[{x: 960, y: 400, size: 1000}]}>
      <div style={{position: 'absolute', left: X, top: TOP - 20, width: W, height: totalY + ROW_H + 20 - (TOP - 20), borderRadius: 28, background: C.card, border: `1.5px solid ${C.border}`, boxShadow: '0 30px 70px -30px rgba(16,33,26,.35)', opacity: card, transform: `translateY(${(1 - card) * 24}px)`}} />
      <Cells row={p.header} y={TOP - 10} o={card} size={30} weight={600} color={C.muted} h={ROW_H - 10} />
      {p.rows.map((r, i) => {
        const o = tw(f, rowAt(i), rowAt(i) + 10, 0, 1, E.outExpo);
        const y = TOP + ROW_H * (i + 1) - 10;
        return (
          <React.Fragment key={i}>
            <div style={{position: 'absolute', left: X + 40, top: y, width: W - 80, height: 1.5, background: C.border, opacity: card}} />
            <Cells row={r} y={y} o={o} size={46} weight={550} color={C.ink} valueColor={r[1].startsWith('Gratis') ? C.brand : C.ink} />
          </React.Fragment>
        );
      })}
      <div style={{position: 'absolute', left: X + 40, top: totalY - 6, width: W - 80, height: 4, borderRadius: 2, background: C.ink, opacity: tw(f, totalAt - 6, totalAt, 0, 1, E.linear)}} />
      <Cells row={p.total} y={totalY} o={tw(f, totalAt, totalAt + 10, 0, 1, E.outExpo)} size={60} weight={750} color={C.ink} valueColor={C.brand} />

      <div style={{position: 'absolute', left: X, top: cmpY, width: W, height: ROW_H + 10, borderRadius: 24, background: '#FDECEC', border: '2px solid #F3B9B9', opacity: cmp, transform: `translateY(${(1 - cmp) * 18}px)`}} />
      <Cells row={p.compare} y={cmpY + 5} o={cmp} size={48} weight={650} color="#8A2E2E" valueColor="#C0392B" />
    </Stage>
  );
};
