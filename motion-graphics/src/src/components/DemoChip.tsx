import React from 'react';
import {E, tw} from '../lib/anim';
import {SANS} from '../lib/fonts';

/** Persistent honesty chip, f90-779. Not part of any parallax. */
export const DemoChip: React.FC<{f: number}> = ({f}) => {
  const o = 0.6 * tw(f, 90, 102, 0, 1, E.linear) * (1 - tw(f, 770, 779, 0, 1, E.linear));
  if (o <= 0) return null;
  return (
    <div style={{position: 'absolute', left: 72, top: 236, padding: '5px 16px', borderRadius: 999, background: '#18211D', color: '#fff', fontFamily: SANS, fontWeight: 500, fontSize: 26, opacity: o, whiteSpace: 'nowrap'}}>
      Tampilan aplikasi asli {'·'} data demo
    </div>
  );
};
