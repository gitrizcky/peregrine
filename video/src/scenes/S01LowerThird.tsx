import React from 'react';
import {AbsoluteFill} from 'remotion';
import {useClip} from '../components/Common';
import {E, SPR, sp, tw} from '../lib/anim';
import {SANS} from '../lib/fonts';
import {C} from '../lib/tokens';

export type LowerThirdProps = {durationInSeconds: number; name: string; role: string};
export const lowerThirdDefaults: LowerThirdProps = {durationInSeconds: 5, name: 'Rizcky Fawzy Ramadhan', role: 'IT Project Manager'};

/** Transparent lower third (rendered as ProRes 4444 with alpha). Bottom-left, inside the 80 px safe area. */
export const LowerThird: React.FC<LowerThirdProps> = ({name, role}) => {
  const {f} = useClip();
  const bar = sp(f - 0, SPR.cardLift, 14);
  const wipe = tw(f, 4, 22, 0, 1, E.outExpo);
  const n = tw(f, 9, 24, 0, 1, E.outExpo);
  const r = tw(f, 14, 28, 0, 1, E.outExpo);
  return (
    <AbsoluteFill style={{fontFamily: SANS}}>
      <div style={{position: 'absolute', left: 80, bottom: 80, display: 'flex', alignItems: 'stretch'}}>
        <div style={{width: 12, borderRadius: 6, background: C.mint, transform: `scaleY(${bar})`, transformOrigin: '50% 100%'}} />
        <div
          style={{
            marginLeft: 14,
            padding: '26px 44px 28px 36px',
            borderRadius: 20,
            background: 'rgba(11,31,23,.92)',
            boxShadow: '0 24px 60px -20px rgba(0,0,0,.55)',
            border: '1.5px solid rgba(255,255,255,.08)',
            clipPath: `inset(0 ${100 - 100 * wipe}% 0 0 round 20px)`,
          }}
        >
          <div style={{fontSize: 60, fontWeight: 700, color: C.offWhite, lineHeight: 1.1, letterSpacing: '-0.02em', whiteSpace: 'nowrap', opacity: n, transform: `translateY(${(1 - n) * 24}px)`}}>
            {name}
          </div>
          <div style={{marginTop: 8, fontSize: 38, fontWeight: 500, color: C.mint, lineHeight: 1.2, whiteSpace: 'nowrap', opacity: r, transform: `translateY(${(1 - r) * 18}px)`}}>
            {role}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
