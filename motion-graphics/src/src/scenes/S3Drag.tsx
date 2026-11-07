import React from 'react';
import {E, SPR, lerp, sp, tw} from '../lib/anim';
import {C, FILES} from '../lib/tokens';
import {Chip, Src, SrcSpace, Window} from '../components/UI';
import {Line, Rise, Underline} from '../components/Text';
import {Glow} from '../components/Stage';
import {Img, staticFile} from 'remotion';
import {S2Subhead} from './S2Board';

export const K0 = 1.55;
export const WIN3 = {x: 47, y: 600, w: 986, h: 837};
const CEN = {x: 540, y: 1018.5};
const M0 = {x: WIN3.x - 910 * K0, y: WIN3.y - 160 * K0}; // source -> window-space at d = 1

/** S3 camera: screen = (ax,ay) + k * src, drift d scales the crop about its centre. */
export const s3Map = (d: number) => ({
  ax: CEN.x + d * (M0.x - CEN.x),
  ay: CEN.y + d * (M0.y - CEN.y),
  k: K0 * d,
});
export const s3Drift = (f: number) => (f < 346 ? tw(f, 210, 346, 1, 1.04, (t) => t) : tw(f, 346, 359, 1.04, 1.05, E.inOut));

// Source-space geometry (px in the 1920x1080 captures)
export const CARD = {w: 281, h: 125};
export const SLOT = {x: 930, y: 344};
// Hover pose over the In Review column (kept inside the frame: right edge 1537 src -> ~1030 px on screen)
export const DRAG = {x: 1254, y: 392};
export const FINAL = {x: 1246, y: 478};
const SHIFT = 134; // card height + gap: how far siblings move when ENG-31 leaves / lands
const COL_BG = 'rgb(242,246,243)';

const bez = (t: number, p0: [number, number], c: [number, number], p2: [number, number]): [number, number] => [
  (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p2[0],
  (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p2[1],
];

/** ENG-31 card transform at absolute frame f, in source px. The card is a crop of the real capture; no screenshot is cross-faded. */
export const cardState = (f: number) => {
  const lift = sp(f - 226, SPR.cardLift);
  const lift_y = -10 / K0; // -10 output px
  let pos: [number, number] = [SLOT.x, SLOT.y];
  let scale = 1 + 0.05 * lift;
  let rot = 2.5 * lift;
  let dy = lift_y * lift;
  let shadow = 8 + 32 * lift;
  let ring = 0.9 * tw(f, 226, 234, 0, 1, E.linear);
  if (f >= 241 && f <= 286) {
    const t = tw(f, 241, 285, 0, 1, E.inOut);
    const p0: [number, number] = [SLOT.x, SLOT.y];
    const p2: [number, number] = [DRAG.x, DRAG.y];
    const c: [number, number] = [(p0[0] + p2[0]) / 2, (p0[1] + p2[1]) / 2 - 90 / K0];
    pos = bez(t, p0, c, p2);
    const w = tw(f, 270, 286, 0, 1, E.inOut);
    rot = lerp(lerp(2.5, 1.5, t), 0, w);
    scale = lerp(1.05, 1.03, w);
    dy = lerp(lift_y, 0, w);
    shadow = lerp(40, 30, w);
  } else if (f > 286) {
    pos = [DRAG.x, DRAG.y];
    scale = 1.03; rot = 0; dy = 0; shadow = 30;
    if (f < 311) {
      // held over the column: gentle float so the card never freezes
      const ph = ((f - 286) / 25) * Math.PI * 2;
      const env = tw(f, 286, 296, 0, 1, E.outExpo);
      dy = (-5 / K0) * Math.sin(ph) * env;
      rot = 1.2 * Math.sin(ph * 2) * env;
      shadow = 30 + 5 * Math.sin(ph) * env;
    } else {
      const q = sp(f - 311, SPR.cardLift, 18);
      const set = tw(f, 311, 329, 0, 1, E.outExpo);
      pos = [lerp(DRAG.x, FINAL.x, q), lerp(DRAG.y, FINAL.y, q)];
      scale = lerp(1.03, 1, set);
      shadow = lerp(30, 0, set);
      ring = 0.9 * (1 - tw(f, 316, 330, 0, 1, E.linear));
    }
  }
  const shadowA = 0.28 * (shadow > 0 ? 1 : 0);
  return {x: pos[0], y: pos[1] + dy, scale, rot, shadow, shadowA, ring};
};

export const ENG31_BADGE_PROG = [1052, 185];
export const BADGE_REVIEW = [1358, 185];

/** Crop of the real light capture (positioned in source px). */
const Crop: React.FC<{x: number; y: number; w: number; h: number; dx?: number; dy?: number; r?: number; o?: number; file?: string; style?: React.CSSProperties}> = ({x, y, w, h, dx = 0, dy = 0, r = 0, o = 1, file = FILES.light, style}) => (
  <div style={{position: 'absolute', left: x + dx, top: y + dy, width: w, height: h, overflow: 'hidden', borderRadius: r, opacity: o, ...style}}>
    <Img src={staticFile(file)} style={{position: 'absolute', left: -x, top: -y, width: 1920, height: 1080}} />
  </div>
);

export const S3Drag: React.FC<{f: number}> = ({f}) => {
  const d = s3Drift(f);
  const base = s3Map(d);
  const cs = cardState(f);

  // micro-follow: content parallax toward the dragged card, released before the S4 push
  const fol = tw(f, 228, 262, 0, 1, E.inOut) * (1 - tw(f, 318, 346, 0, 1, E.inOut));
  const ax = base.ax - 0.05 * (cs.x - 1100) * base.k * fol;
  const ay = base.ay - 0.035 * (cs.y - 400) * base.k * fol;
  const k = base.k;

  const patchO = f >= 225 ? 1 : 0;
  const hl = tw(f, 266, 282, 0, 1, E.outExpo) * (1 - tw(f, 311, 324, 0, 1, E.inOut));

  // sibling layout shifts on drop (real behaviour: the source column closes the gap, the target opens one)
  const sA = f < 313 ? 0 : sp(f - 313, SPR.cardLift, 18);
  const sB = f < 316 ? 0 : sp(f - 316, SPR.cardLift, 18);
  const sC = f < 311 ? 0 : sp(f - 311, SPR.cardLift, 18);
  const badgeNew = tw(f, 318, 326, 0, 1, E.outExpo);
  const badgePop = 1 + 0.35 * Math.sin(Math.min(1, Math.max(0, (f - 318) / 14)) * Math.PI);

  const travel = f > 241 && f < 285;
  const speed = travel ? Math.abs(tw(f + 1, 241, 285, 0, 1, E.inOut) - tw(f - 1, 241, 285, 0, 1, E.inOut)) : 0;

  const pulse = tw(f, 331, 343, 0, 1, E.linear);
  const scr = (sx: number, sy: number): [number, number] => [ax + k * sx, ay + k * sy];
  const [bpx, bpy] = scr(BADGE_REVIEW[0], BADGE_REVIEW[1]);
  const [ppx] = scr(ENG31_BADGE_PROG[0], ENG31_BADGE_PROG[1]);

  // overhang allowance while the card is airborne; collapses to the window edge once it has landed (matches S4)
  const m = 120 * (1 - tw(f, 322, 338, 0, 1, E.inOut));

  const cardStyle: React.CSSProperties = {
    position: 'absolute', left: cs.x, top: cs.y, width: CARD.w, height: CARD.h,
    transform: `rotate(${cs.rot}deg) scale(${cs.scale})`, transformOrigin: '50% 50%', borderRadius: 10, overflow: 'hidden',
    boxShadow: `0 0 0 1px rgba(98,174,150,${cs.ring}), 0 0 0 1px rgba(220,229,223,${1 - cs.ring}), 0 ${cs.shadow * 0.5}px ${cs.shadow}px rgba(6,24,17,${cs.shadowA})`,
    filter: speed > 0.002 ? `blur(${(speed * 12).toFixed(2)}px)` : undefined,
    opacity: f < 226 ? 0 : 1,
  };

  return (
    <div style={{position: 'absolute', inset: 0}}>
      <Glow x={850} y={700} size={460} color={C.mint} opacity={0.2} />

      {/* headline band (carry-over from S2 exits 210-217) */}
      <S2Subhead f={f} exitAt={210} />
      <Line text="Geser kartu." f={f} at={222} y={290} size={84} color={C.ink} exitAt={350} />
      <Line text="Status langsung ter-update." f={f} at={237} y={388} size={52} weight={500} color={C.ink} exitAt={350} />
      <Rise text="Nggak perlu nunggu rapat status." f={f} at={300} y={462} size={38} color={C.ink} exitAt={350} />
      <Underline f={f} at={305} dur={10} x={72} y={514} w={640} color={C.mint} exitAt={350} />

      <Window x={WIN3.x} y={WIN3.y} w={WIN3.w} h={WIN3.h} radius={24}>
        <SrcSpace ax={ax} ay={ay} k={k}>
          <Src file={FILES.light} />
          {/* In Progress: slot opens, ENG-35 and "Add task" glide up when the card leaves */}
          <div style={{position: 'absolute', left: 921, top: 338, width: 298, height: 368, background: COL_BG, opacity: patchO}} />
          <Crop x={928} y={476} w={285} h={169} r={11} dy={-SHIFT * sA} />
          <Crop x={928} y={656} w={285} h={34} dy={-SHIFT * sC} />
          {/* In Review: drop-target highlight, cards re-drawn above the tint, gap opens below ENG-32 */}
          <div style={{position: 'absolute', left: 1237, top: 473, width: 298, height: 233, background: COL_BG}} />
          <div style={{position: 'absolute', left: 1236, top: 160, width: 300, height: 895, borderRadius: 14, background: 'rgb(247,252,250)', mixBlendMode: 'multiply', opacity: hl}} />
          {hl > 0.01 && <Crop x={1246} y={210} w={281} h={125} r={10} o={hl} />}
          {hl > 0.01 && <Crop x={1246} y={344} w={281} h={125} r={10} o={hl} />}
          <div style={{position: 'absolute', left: 1236, top: 160, width: 300, height: 895, borderRadius: 14, border: '1.5px solid rgb(98,174,150)', boxSizing: 'border-box', opacity: hl}} />
          <Crop x={1244} y={483} w={285} h={34} dy={SHIFT * sB} />
          {/* count badges: real pills from the before / after captures, new value pops in */}
          <Crop x={1040} y={174} w={25} h={22} r={11} file={FILES.after} o={badgeNew} style={{transform: `scale(${badgePop})`}} />
          <Crop x={1346} y={174} w={26} h={22} r={11} file={FILES.after} o={badgeNew} style={{transform: `scale(${badgePop})`}} />
        </SrcSpace>
      </Window>

      {/* dragged card floats above the window so its edges are never cropped */}
      <div style={{position: 'absolute', inset: 0, clipPath: `inset(${WIN3.y - m}px ${1080 - WIN3.x - WIN3.w - m}px ${1920 - WIN3.y - WIN3.h - m}px ${WIN3.x - m}px round 24px)`}}>
        <SrcSpace ax={ax} ay={ay} k={k}>
          <div style={cardStyle}>
            <Img src={staticFile(FILES.light)} style={{position: 'absolute', left: -SLOT.x, top: -SLOT.y, width: 1920, height: 1080}} />
          </div>
        </SrcSpace>
      </div>

      {/* count tags */}
      {f >= 331 && (
        <>
          <Chip mono text={'3 → 2'} color={C.ink} bg={'#FFF3D6'} border={C.progress} scale={sp(f - 331, SPR.chipPop)} opacity={1 - tw(f, 350, 357, 0, 1, E.inQuart)} style={{left: ppx, top: 575, fontSize: 34}} />
          <Chip mono text={'2 → 3'} color={C.ink} bg={'#F1E4FC'} border={C.review} scale={sp(f - 335, SPR.chipPop)} opacity={1 - tw(f, 350, 357, 0, 1, E.inQuart)} style={{left: bpx, top: 575, fontSize: 34}} />
        </>
      )}
      <div style={{position: 'absolute', left: bpx - 15, top: bpy - 12, width: 30, height: 24, borderRadius: 14, border: `3px solid ${C.review}`, opacity: f >= 331 && f < 344 ? 0.8 * (1 - pulse) : 0, transform: `scale(${1 + 0.6 * pulse})`}} />
    </div>
  );
};
