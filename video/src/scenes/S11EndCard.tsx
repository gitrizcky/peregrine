import React from 'react';
import {BrandMark, Stage, useClip} from '../components/Common';
import {Line, Rise, Underline} from '../components/Text';
import {E, SPR, sp, tw} from '../lib/anim';
import {SANS} from '../lib/fonts';
import {C} from '../lib/tokens';

export type EndCardProps = {durationInSeconds: number; brand: string; url: string; nextLabel: string; nextTitle: string[]};

export const endCardDefaults: EndCardProps = {
  durationInSeconds: 10,
  brand: 'Kanban Kita',
  url: 'kanbankita.my.id',
  nextLabel: 'Video berikutnya',
  nextTitle: ['Dari tool internal', 'jadi produk SaaS'],
};

/** Content stays in the left 60 % (x ≤ 1072); the right 40 % is left empty for YouTube end-screen elements. */
const LEFT_W = 1152 - 80 - 80;

export const EndCard: React.FC<EndCardProps> = (p) => {
  const {f, at} = useClip();
  const mark = sp(f - 0, SPR.chipPop);
  const brand = tw(f, 4, 18, 0, 1, E.outExpo);
  return (
    <Stage tone="dark" glow={[{x: 450, y: 420, size: 800}]}>
      <div style={{position: 'absolute', left: 80, top: 170, display: 'flex', alignItems: 'center', gap: 20, fontFamily: SANS, opacity: brand, transform: `translateY(${(1 - brand) * 16}px)`}}>
        <div style={{width: 72, height: 72, borderRadius: 18, background: C.brand, display: 'grid', placeItems: 'center', transform: `scale(${mark})`}}>
          <BrandMark size={46} />
        </div>
        <span style={{fontSize: 48, fontWeight: 700, color: C.offWhite, letterSpacing: '-0.02em'}}>{p.brand}</span>
      </div>
      <Line text={p.url} f={f} at={6} y={300} size={104} weight={750} color={C.mint} width={LEFT_W} glow />
      <Underline f={f} at={20} dur={14} x={80} y={432} w={Math.min(LEFT_W, p.url.length * 52.5)} color={C.mint} h={6} />

      <Rise text={p.nextLabel} f={f} at={at(0.12)} y={560} size={40} weight={600} color={C.mutedOnDark} width={LEFT_W} />
      {p.nextTitle.map((l, i) => (
        <Line key={i} text={l} f={f} at={at(0.16) + i * 6} y={630 + i * 84} size={72} weight={700} color={C.offWhite} width={LEFT_W} />
      ))}
    </Stage>
  );
};
