import React from 'react';
import {E, SPR, lerp, sp, tw} from '../lib/anim';
import {C, FILES} from '../lib/tokens';
import {MONO, SANS} from '../lib/fonts';
import {BrandMark, Chip, Shot} from '../components/UI';
import {Line, Rise} from '../components/Text';
import {Glow} from '../components/Stage';
import {TILE_C} from './S7Outcome';

const URL = 'kanbankita.my.id';

export const S8Cta: React.FC<{f: number}> = ({f}) => {
  const tile = f < 780 ? 0 : sp(f - 780, SPR.buttonPop);
  const bar = (i: number) => tw(f, 784 + i * 3, 794 + i * 3, 0, 1, E.outExpo);
  const wm = tw(f, 792, 804, 0, 1, E.outExpo);
  const phoneO = 0.7 * tw(f, 790, 810, 0, 1, E.linear);
  const drift = lerp(20, 0, tw(f, 780, 899, 0, 1, (t) => t));
  const offer = f < 820 ? 0 : sp(f - 820, SPR.chipPop);
  const btn = f < 835 ? 0 : sp(f - 835, SPR.buttonPop);
  const glowSpread = f >= 860 ? 9 * (1 - Math.cos(((f - 860) / 30) * Math.PI * 2)) : 0;
  const chars = Math.max(0, Math.min(URL.length, Math.floor((f - 845) / 2) + 1));
  const ul = tw(f, 850, 870, 0, 1, E.outExpo);
  const micro = tw(f, 855, 867, 0, 1, E.outExpo);
  const h2 = tw(f, 811, 823, 0, 1, E.outExpo);

  return (
    <div style={{position: 'absolute', inset: 0}}>
      <Glow x={540} y={500} size={620} color={C.mint} opacity={0.16} />
      <Glow x={900} y={1250} size={520} color={C.brand} opacity={0.22} />

      {/* phone mockup at back depth (plain device frame) */}
      <div style={{position: 'absolute', left: 38 + 10 * Math.sin((f - 780) / 60), top: 790 + drift + 8 * Math.sin((f - 780) / 45), width: 482, height: 834, transform: `rotate(${-6 + 0.8 * Math.sin((f - 780) / 70)}deg)`, opacity: phoneO, filter: 'blur(2.5px) brightness(.5)', borderRadius: 64, background: '#0E1A15', boxShadow: '0 40px 80px -20px rgba(0,0,0,.6)', padding: 14, boxSizing: 'border-box'}}>
        <Shot file={FILES.phone} sx={0} sy={0} sw={1080} sh={1920} scale={0.42} radius={52} fw={1080} fh={1920} />
      </div>

      {/* brand lockup */}
      {f >= 780 && (
        <>
          <div style={{position: 'absolute', left: TILE_C.x - 60, top: TILE_C.y - 60, width: 120, height: 120, borderRadius: 26, background: C.brand, transform: `scale(${tile})`, display: 'grid', placeItems: 'center', boxShadow: `0 0 60px ${C.mint}55`}}>
            <BrandMark size={84} barScale={[bar(0), bar(1), bar(2)]} />
          </div>
          <div style={{position: 'absolute', left: TILE_C.x + 88, top: TILE_C.y - 38, fontFamily: SANS, fontWeight: 600, fontSize: 64, letterSpacing: '-0.02em', color: C.offWhite, clipPath: `inset(0 ${(1 - wm) * 100}% 0 0)`, whiteSpace: 'nowrap'}}>KanbanKita</div>
        </>
      )}

      <Line text="Squad agile Anda" f={f} at={790} y={470} size={84} color={C.offWhite} glow />
      <Line text="siap sprint?" f={f} at={805} y={560} size={84} color={C.offWhite} glow />
      <div style={{position: 'absolute', left: 72, top: 672, width: 936, fontFamily: SANS, fontWeight: 500, fontSize: 52, color: C.mint, opacity: h2, transform: `translateY(${(1 - h2) * 20}px)`, whiteSpace: 'nowrap'}}>Mulai gratis di KanbanKita.</div>

      {f >= 820 && <Chip text={'Gratis sampai 8 orang · Tanpa kartu kredit'} bg="rgba(246,248,247,.96)" color={C.ink} border={C.mint} scale={offer} style={{left: 540, top: 960}} />}

      {f >= 835 && (
        <div style={{position: 'absolute', left: 220, top: 1080, width: 640, height: 112, borderRadius: 28, background: C.brand, color: '#fff', fontFamily: SANS, fontWeight: 600, fontSize: 44, display: 'grid', placeItems: 'center', transform: `scale(${lerp(0.8, 1, btn)})`, opacity: Math.min(1, btn * 2), boxShadow: `0 0 0 ${glowSpread}px rgba(69,210,158,.35), 0 20px 40px -10px rgba(0,0,0,.4)`}}>Mulai gratis</div>
      )}

      {f >= 845 && (
        <div style={{position: 'absolute', left: 0, top: 1226, width: 1080, textAlign: 'center', fontFamily: MONO, fontWeight: 500, fontSize: 40, color: C.mint, letterSpacing: 0}}>
          <span style={{position: 'relative', display: 'inline-block'}}>
            <span style={{visibility: 'hidden'}}>{URL}</span>
            <span style={{position: 'absolute', left: 0, top: 0}}>{URL.slice(0, chars)}</span>
            <span style={{position: 'absolute', left: 0, bottom: -6, height: 4, width: `${ul * 100}%`, background: C.mint, borderRadius: 4}} />
          </span>
        </div>
      )}

      {f >= 855 && (
        <div style={{position: 'absolute', left: 72, top: 1310, width: 936, textAlign: 'center', fontFamily: SANS, fontWeight: 500, fontSize: 32, color: C.offWhite, opacity: micro * 0.85, transform: `translateY(${(1 - micro) * 12}px)`}}>
          Bisa dibuka di browser HP {'·'} Tanpa instalasi
        </div>
      )}
    </div>
  );
};
