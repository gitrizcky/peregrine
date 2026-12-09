import React from 'react';
import {LockIcon, PersonIcon, Stage, useClip} from '../components/Common';
import {E, SPR, sp, tw} from '../lib/anim';
import {MONO, SANS} from '../lib/fonts';
import {C} from '../lib/tokens';

type Node = {title: string; sub: string};
export type ArsitekturProps = {
  durationInSeconds: number;
  user: string;
  app: Node;
  db: Node;
  storage: Node;
  docs: Node;
  cardLabel: string;
  cardDoc: string;
  edges: {data: string; images: string; link: string};
};

export const arsitekturDefaults: ArsitekturProps = {
  durationInSeconds: 12,
  user: 'Pengguna',
  app: {title: 'Next.js', sub: 'hosting di Render'},
  db: {title: 'Postgres', sub: 'di Neon'},
  storage: {title: 'Cloudflare R2', sub: 'khusus gambar, tanpa biaya egress'},
  docs: {title: 'SharePoint', sub: 'dokumen tetap di sana, akses diatur perusahaan'},
  cardLabel: 'Card ENG-42',
  cardDoc: 'UT-ENG-42.docx',
  edges: {data: 'data', images: 'gambar', link: 'link'},
};

type Box = {x: number; y: number; w: number; h: number};
const USER: Box = {x: 80, y: 430, w: 290, h: 220};
const APP: Box = {x: 520, y: 290, w: 520, h: 500};
const CARD: Box = {x: 560, y: 560, w: 440, h: 180};
const DB: Box = {x: 1260, y: 110, w: 580, h: 200};
const R2: Box = {x: 1260, y: 420, w: 580, h: 220};
const SP: Box = {x: 1260, y: 750, w: 580, h: 240};

const Panel: React.FC<{b: Box; p: number; accent?: string; children: React.ReactNode; dashed?: boolean}> = ({b, p, accent = C.border, children, dashed}) => (
  <div
    style={{
      position: 'absolute',
      left: b.x,
      top: b.y,
      width: b.w,
      height: b.h,
      borderRadius: 24,
      background: C.card,
      border: `2px ${dashed ? 'dashed' : 'solid'} ${accent}`,
      boxShadow: '0 24px 60px -24px rgba(16,33,26,.32), 0 2px 6px rgba(16,33,26,.06)',
      padding: '26px 30px',
      boxSizing: 'border-box',
      fontFamily: SANS,
      opacity: Math.min(1, p * 1.4),
      transform: `translateY(${(1 - p) * 26}px)`,
    }}
  >
    {children}
  </div>
);

const Title: React.FC<{text: string; size?: number; color?: string}> = ({text, size = 46, color = C.ink}) => (
  <div style={{fontSize: size, fontWeight: 750, letterSpacing: '-0.02em', color, lineHeight: 1.1, whiteSpace: 'nowrap'}}>{text}</div>
);
const Sub: React.FC<{text: string}> = ({text}) => <div style={{marginTop: 10, fontSize: 30, fontWeight: 500, color: C.muted, lineHeight: 1.25}}>{text}</div>;

/** Elbow arrow drawn with progress p, with a label chip at its midpoint. */
const Arrow: React.FC<{pts: [number, number][]; p: number; label?: string; labelAt?: [number, number]; dashed?: boolean; color?: string}> = ({pts, p, label, labelAt, dashed, color = C.brand}) => {
  const d = pts.map((q, i) => `${i ? 'L' : 'M'} ${q[0]} ${q[1]}`).join(' ');
  const [ex, ey] = pts[pts.length - 1];
  const [px, py] = pts[pts.length - 2];
  const ang = Math.atan2(ey - py, ex - px);
  const head = (a: number) => `${ex - 18 * Math.cos(ang + a)},${ey - 18 * Math.sin(ang + a)}`;
  return (
    <>
      <svg width={1920} height={1080} style={{position: 'absolute', inset: 0, overflow: 'visible'}}>
        <path d={d} fill="none" stroke={color} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} opacity={dashed ? 0 : 1} />
        {dashed && (
          <>
            <mask id="dashmask">
              <path d={d} fill="none" stroke="#fff" strokeWidth={9} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - p} />
            </mask>
            <path d={d} fill="none" stroke={color} strokeWidth={5} strokeDasharray="14 12" strokeLinecap="round" mask="url(#dashmask)" />
          </>
        )}
        {p > 0.97 && <polygon points={`${ex},${ey} ${head(0.5)} ${head(-0.5)}`} fill={color} />}
      </svg>
      {label && labelAt && (
        <div style={{position: 'absolute', left: labelAt[0], top: labelAt[1], transform: 'translate(-50%,-50%)', padding: '6px 16px', borderRadius: 999, background: '#EAF6F0', color: C.brand, fontFamily: SANS, fontSize: 26, fontWeight: 650, whiteSpace: 'nowrap', opacity: tw(p, 0.6, 1, 0, 1, E.linear)}}>
          {label}
        </div>
      )}
    </>
  );
};

export const Arsitektur: React.FC<ArsitekturProps> = (pr) => {
  const {f, at} = useClip();
  const s = (x: number) => sp(f - at(x), SPR.cardLift);
  const a = (x: number, y: number) => tw(f, at(x), at(y), 0, 1, E.inOut);
  const lock = sp(f - at(0.86), SPR.chipPop);

  return (
    <Stage tone="light" glow={[{x: 800, y: 540, size: 900}]}>
      <Arrow pts={[[USER.x + USER.w, 540], [APP.x, 540]]} p={a(0.08, 0.2)} />
      <Arrow pts={[[APP.x + APP.w, 390], [1150, 390], [1150, DB.y + DB.h / 2], [DB.x, DB.y + DB.h / 2]]} p={a(0.28, 0.42)} label={pr.edges.data} labelAt={[1150, 300]} />
      <Arrow pts={[[APP.x + APP.w, 470], [1150, 470], [1150, R2.y + R2.h / 2], [R2.x, R2.y + R2.h / 2]]} p={a(0.46, 0.6)} label={pr.edges.images} labelAt={[1150, 500]} />

      <Panel b={USER} p={s(0)}>
        <div style={{display: 'grid', placeItems: 'center', height: '100%'}}>
          <div style={{display: 'flex', gap: 4}}>
            <PersonIcon size={64} color={C.brand} />
            <PersonIcon size={64} color="#7CC9A8" />
          </div>
          <Title text={pr.user} size={40} />
        </div>
      </Panel>

      <Panel b={APP} p={s(0.06)} accent={C.brand}>
        <Title text={pr.app.title} size={56} />
        <Sub text={pr.app.sub} />
      </Panel>

      <Panel b={CARD} p={s(0.62)} accent={C.border}>
        <div style={{fontFamily: MONO, fontSize: 24, color: C.muted}}>{pr.cardLabel.split(' ')[1] ?? ''}</div>
        <Title text={pr.cardLabel.split(' ')[0]} size={40} />
        <div style={{marginTop: 14, display: 'inline-flex', alignItems: 'center', gap: 10, padding: '6px 14px', borderRadius: 10, background: '#F1F5F3', fontSize: 24, color: C.muted, whiteSpace: 'nowrap'}}>
          <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={C.brand} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round">
            <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" />
            <path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" />
          </svg>
          {pr.cardDoc}
        </div>
      </Panel>

      <Arrow pts={[[CARD.x + CARD.w, 650], [1150, 650], [1150, SP.y + SP.h / 2], [SP.x, SP.y + SP.h / 2]]} p={a(0.66, 0.8)} label={pr.edges.link} labelAt={[1150, 760]} dashed />

      <Panel b={DB} p={s(0.36)}>
        <Title text={pr.db.title} />
        <Sub text={pr.db.sub} />
      </Panel>
      <Panel b={R2} p={s(0.54)}>
        <Title text={pr.storage.title} />
        <Sub text={pr.storage.sub} />
      </Panel>
      <Panel b={SP} p={s(0.74)} accent="#B9C9C0">
        <div style={{paddingRight: 90}}>
          <Title text={pr.docs.title} />
          <Sub text={pr.docs.sub} />
        </div>
        <div style={{position: 'absolute', right: 26, top: 26, width: 72, height: 72, borderRadius: 20, background: C.ink, display: 'grid', placeItems: 'center', transform: `scale(${lock})`}}>
          <LockIcon size={40} color={C.mint} />
        </div>
      </Panel>
    </Stage>
  );
};
