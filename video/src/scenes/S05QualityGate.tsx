import React, {useLayoutEffect, useRef, useState} from 'react';
import {AbsoluteFill} from 'remotion';
import {KanbanBoard} from '@/components/board/kanban-board';
import {GateWarningDialog} from '@/components/workflow/gate-warning-dialog';
import {DemoWorkspaceContext} from '../app-shim/workspace-store';
import {CheckIcon, Cursor, DemoChip, Stage, useClip} from '../components/Common';
import {Line} from '../components/Text';
import {E, SPR, lerp, sp, tw} from '../lib/anim';
import {C} from '../lib/tokens';
import {DetailPanel, DraggedCard, type PanelState} from './gate/AppParts';
import {ST, TEAM, buildState, type GateCopy, type GateFrameState} from './gate/demo-data';

export type QualityGateProps = GateCopy & {
  durationInSeconds: number;
  captionMove: string;
  captionBlocked: string;
  captionFix: string;
  captionPass: string;
  closing: string;
};

export const qualityGateDefaults: QualityGateProps = {
  durationInSeconds: 15,
  captionMove: 'Geser ENG-42 ke Testing Internal…',
  captionBlocked: 'Ditahan gate: dokumen unit testing belum siap.',
  captionFix: 'Tempel link dokumen, tandai Ready.',
  captionPass: 'Syarat lengkap, card lolos.',
  closing: 'Nggak perlu ngecek manual lagi.',
  columns: ['Development', 'Testing Internal', 'UAT'],
  cardTitle: 'Ekspor laporan bulanan ke PDF',
  deliverableName: 'Unit testing document',
  docUrl: 'contoh.sharepoint.com/…/UT-ENG-42.docx',
  docName: 'UT-ENG-42.docx',
};

// Layout: the app is rendered at its desktop size (CSS px) and scaled up by K.
const K = 1.6;
const BOARD = {x: 176, y: 196, w: 980, h: 465}; // w/h in app CSS px
const PANEL = {w: 600, inset: 12};
const PANEL_X = BOARD.w - PANEL.inset - PANEL.w;
const DIALOG_SCALE = 1.7;
const DIALOG_TOP = 600;

type Box = {x: number; y: number; w: number; h: number};
type Measures = Partial<Record<'devList' | 'sitList' | 'linkDoc' | 'urlInput' | 'linkSubmit' | 'docSelect' | 'stateSelect' | 'cancel', Box>>;

const bez = (t: number, a: [number, number], c: [number, number], b: [number, number]): [number, number] => [
  (1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0],
  (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1],
];

export const QualityGate: React.FC<QualityGateProps> = (props) => {
  const {f, dur} = useClip();
  // Choreography is written for 450 frames (15 s) and stretched to the chosen duration.
  const s = (dur - 60) / 390;
  const T = (x: number) => (x <= 30 ? x : Math.round(30 + (x - 30) * s));
  const copy: GateCopy = props;

  // ---------- story state at this frame ----------
  const commit = T(364);
  const st: GateFrameState = {
    eng42Status: f >= commit ? ST.sit : ST.dev,
    pendingMove: f >= T(98) && f < T(182),
    linked: f >= T(266),
    docSelected: f >= T(280),
    docState: f >= T(294) ? 'ready' : 'missing',
  };
  const state = buildState(copy, st);

  const typed = (text: string, a: number, b: number) => text.slice(0, Math.round(tw(f, a, b, 0, text.length, E.linear)));
  const urlFull = `https://${copy.docUrl}`;
  const panel: PanelState = {
    formOpen: f >= T(210) && f < T(266),
    // The link is pasted in one go; the display name is typed.
    url: f >= T(218) ? urlFull : '',
    name: typed(copy.docName, T(232), T(252)),
    linkPress: tw(f, T(262), T(264), 0, 1, E.linear) * (1 - tw(f, T(265), T(268), 0, 1, E.linear)),
  };

  // ---------- measurements (app CSS px, relative to the board) ----------
  const compRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const last = useRef('');
  const [m, setM] = useState<Measures>({});
  useLayoutEffect(() => {
    const root = boardRef.current;
    const comp = compRef.current;
    if (!root || !comp) return;
    const rr = root.getBoundingClientRect();
    const k = rr.width / root.offsetWidth;
    const loc = (el: Element | null | undefined): Box | undefined => {
      if (!el) return undefined;
      const r = el.getBoundingClientRect();
      return {x: (r.left - rr.left) / k, y: (r.top - rr.top) / k, w: r.width / k, h: r.height / k};
    };
    const q = (sel: string) => root.querySelector(sel);
    const button = (scope: string, text: string) => Array.from(root.querySelectorAll(`${scope} button`)).find((b) => b.textContent?.trim() === text);
    // The dialog is portalled to <body>: measure it in composition px and convert to board px.
    const cancelEl = Array.from(document.querySelectorAll('[data-slot="dialog-content"] button')).find((b) => b.textContent?.trim() === 'Cancel');
    let cancel: Box | undefined;
    if (cancelEl) {
      const cr = comp.getBoundingClientRect();
      const ck = cr.width / comp.offsetWidth;
      const r = cancelEl.getBoundingClientRect();
      cancel = {x: ((r.left - cr.left) / ck - BOARD.x) / K, y: ((r.top - cr.top) / ck - BOARD.y) / K, w: r.width / ck / K, h: r.height / ck / K};
    }
    const next: Measures = {
      devList: loc(q(`section[aria-labelledby="column-${ST.dev}"] > div:nth-child(2)`)),
      sitList: loc(q(`section[aria-labelledby="column-${ST.sit}"] > div:nth-child(2)`)),
      linkDoc: loc(button('[data-probe="a"]', 'Link SharePoint document')),
      urlInput: loc(q('[data-probe="b"] input')),
      linkSubmit: loc(button('[data-probe="b"]', 'Link')),
      docSelect: loc(q('[data-probe="c"] select[aria-label$=" document"]')),
      stateSelect: loc(q('[data-probe="c"] select[aria-label$=" state"]')),
      cancel: cancel ?? (last.current ? (JSON.parse(last.current) as Measures).cancel : undefined),
    };
    const key = JSON.stringify(next);
    if (key !== last.current) {
      last.current = key;
      setM(next);
    }
  });

  // ---------- card geometry ----------
  const cardW = m.devList ? m.devList.w - 16 : 282;
  const src: [number, number] = m.devList ? [m.devList.x + 8, m.devList.y] : [32, 160];
  const dst: [number, number] = m.sitList ? [m.sitList.x + 8, m.sitList.y] : [348, 160];
  const grab: [number, number] = [cardW * 0.42, 38]; // cursor offset on the card

  type Drag = {a: number; b: number};
  const drag1: Drag = {a: T(60), b: T(96)};
  const drag2: Drag = {a: T(332), b: T(362)};
  const along = (d: Drag) => {
    const t = tw(f, d.a, d.b, 0, 1, E.inOut);
    return bez(t, src, [(src[0] + dst[0]) / 2, Math.min(src[1], dst[1]) - 70], dst);
  };

  let cardPos: [number, number] | null = null;
  let lift = 0;
  if (f >= T(54) && f < T(98)) {
    lift = sp(f - T(54), SPR.cardLift);
    cardPos = f < drag1.a ? src : along(drag1);
  } else if (f >= T(98) && f < T(112)) {
    // Held at the gate: the move does not happen, the card goes back to Development.
    const q = tw(f, T(98), T(112), 0, 1, E.outExpo);
    cardPos = [lerp(dst[0], src[0], q), lerp(dst[1], src[1], q)];
    lift = 1 - q;
  } else if (f >= T(326) && f < commit) {
    lift = sp(f - T(326), SPR.cardLift);
    cardPos = f < drag2.a ? src : along(drag2);
  }
  const overTarget = (f >= T(80) && f < T(98)) || (f >= T(346) && f < commit);
  const hideSource = cardPos !== null;

  // ---------- panel ----------
  const panelIn = tw(f, T(186), T(204), 0, 1, E.outExpo) * (1 - tw(f, T(304), T(318), 0, 1, E.inOut));
  const slide = (1 - panelIn) * (PANEL.w + 40);

  // ---------- cursor (board px) ----------
  const centre = (b: Box | undefined, fx = 0.5, fy = 0.5): [number, number] => (b ? [b.x + b.w * fx, b.y + b.h * fy] : [700, 300]);
  const onCard = (p: [number, number]): [number, number] => [p[0] + grab[0], p[1] + grab[1]];
  const withSlide = (p: [number, number]): [number, number] => [p[0] + slide, p[1]];
  const wp: {at: number; p: [number, number]}[] = [
    {at: T(30), p: [src[0] + cardW + 140, src[1] + 260]},
    {at: T(50), p: onCard(src)},
    {at: T(98), p: onCard(dst)},
    {at: T(150), p: onCard(dst)},
    {at: T(168), p: centre(m.cancel)},
    {at: T(190), p: centre(m.cancel)},
    {at: T(204), p: withSlide(centre(m.linkDoc, 0.3))},
    {at: T(212), p: withSlide(centre(m.urlInput, 0.82, 0.7))},
    {at: T(254), p: withSlide(centre(m.urlInput, 0.82, 0.7))},
    {at: T(261), p: withSlide(centre(m.linkSubmit))},
    {at: T(268), p: withSlide(centre(m.linkSubmit))},
    {at: T(277), p: withSlide(centre(m.docSelect, 0.5))},
    {at: T(282), p: withSlide(centre(m.docSelect, 0.5))},
    {at: T(290), p: withSlide(centre(m.stateSelect, 0.5))},
    {at: T(302), p: withSlide(centre(m.stateSelect, 0.5))},
    {at: T(324), p: onCard(src)},
    {at: T(332), p: onCard(src)},
    {at: commit, p: onCard(dst)},
    {at: T(400), p: [dst[0] + cardW + 90, dst[1] + 210]},
  ];
  let cur = wp[0].p;
  for (let i = 0; i < wp.length - 1; i++) {
    const a = wp[i], b = wp[i + 1];
    if (f >= a.at && f <= b.at) {
      const t = tw(f, a.at, b.at, 0, 1, E.inOut);
      cur = [lerp(a.p[0], b.p[0], t), lerp(a.p[1], b.p[1], t)];
      break;
    }
    if (f > b.at) cur = b.p;
  }
  if (cardPos) cur = onCard(cardPos);
  const press = (a: number) => tw(f, T(a), T(a) + 3, 0, 1, E.linear) * (1 - tw(f, T(a) + 4, T(a) + 8, 0, 1, E.linear));
  const pressing = Math.max(press(170), press(206), press(262), press(278), press(292)) + (cardPos ? 1 : 0) * 0.6;
  const cursorO = tw(f, T(30), T(38), 0, 1, E.linear) * (1 - tw(f, T(392), T(404), 0, 1, E.linear));

  // ---------- dialog (portalled; styled from here) ----------
  const dlg = tw(f, T(102), T(112), 0, 1, E.outExpo) * (1 - tw(f, T(174), T(182), 0, 1, E.inQuart));
  const okPop = sp(f - T(296), SPR.chipPop);
  const landed = tw(f, commit, commit + 16, 0, 1, E.linear);

  const enter = tw(f, 0, 24, 0, 1, E.outExpo);
  const css = `
    [data-gate-board] section[aria-labelledby="column-${ST.dev}"] > div:nth-child(2) > button:first-child { opacity: ${hideSource ? 0 : 1}; }
    ${overTarget ? `[data-gate-board] section[aria-labelledby="column-${ST.sit}"] { border-color: color-mix(in oklab, var(--primary) 60%, transparent) !important; background-color: color-mix(in oklab, var(--accent) 70%, transparent) !important; box-shadow: 0 0 0 2px color-mix(in oklab, var(--primary) 30%, transparent); }` : ''}
    [data-slot="dialog-overlay"] { opacity: ${dlg} !important; }
    [data-slot="dialog-content"] { opacity: ${dlg} !important; top: ${DIALOG_TOP}px !important; transform: scale(${DIALOG_SCALE * (0.95 + 0.05 * dlg)}) !important; }
    [data-slot="dialog-content"] *:focus-visible { box-shadow: none !important; outline: none !important; }
    [data-caption] { z-index: 60; }
  `;

  const captions: {text: string; at: number; exit?: number}[] = [
    {text: props.captionMove, at: T(36), exit: T(98)},
    {text: props.captionBlocked, at: T(108), exit: T(186)},
    {text: props.captionFix, at: T(198), exit: T(318)},
    {text: props.captionPass, at: T(336), exit: T(372)},
    {text: props.closing, at: T(380)},
  ];

  return (
    <div ref={compRef} style={{position: 'absolute', inset: 0}}>
      <Stage tone="light" glow={[{x: 1500, y: 300, size: 800, opacity: 0.16}]}>
        <style>{css}</style>
        <DemoWorkspaceContext.Provider value={state}>
          <div
            style={{
              position: 'absolute',
              left: BOARD.x,
              top: BOARD.y + 30 * (1 - enter),
              width: BOARD.w,
              height: BOARD.h,
              transform: `scale(${K})`,
              transformOrigin: '0 0',
              opacity: enter,
            }}
          >
            <div
              ref={boardRef}
              data-gate-board
              className="relative h-full overflow-hidden rounded-2xl border border-border bg-background font-sans text-foreground"
              style={{boxShadow: 'var(--overlay-shadow)'}}
            >
              <KanbanBoard teamId={TEAM} />
              {cardPos && (
                <DraggedCard
                  style={{left: cardPos[0], top: cardPos[1], width: cardW, transform: `rotate(${1.5 * lift}deg) scale(${1 + 0.03 * lift})`, zIndex: 20}}
                />
              )}
              {f >= commit && m.sitList && (
                <div
                  className="rounded-xl"
                  style={{position: 'absolute', left: dst[0] - 4, top: dst[1] - 4, width: cardW + 8, height: 112, border: `3px solid ${C.mint}`, opacity: 1 - landed, transform: `scale(${1 + 0.05 * landed})`, pointerEvents: 'none'}}
                />
              )}
              {/* Off-screen probes of the panel in each state, so the cursor can aim at real control positions on any frame. */}
              {(['a', 'b', 'c'] as const).map((probe) => (
                <DemoWorkspaceContext.Provider
                  key={probe}
                  value={buildState(copy, {...st, linked: probe === 'c', docSelected: probe === 'c', docState: 'missing'})}
                >
                  <div data-probe={probe} aria-hidden style={{position: 'absolute', left: PANEL_X, top: PANEL.inset, width: PANEL.w, height: BOARD.h - 2 * PANEL.inset, visibility: 'hidden', pointerEvents: 'none'}}>
                    <DetailPanel p={{formOpen: probe === 'b', url: '', name: '', linkPress: 0}} />
                  </div>
                </DemoWorkspaceContext.Provider>
              ))}
              {panelIn > 0 && (
                <div style={{position: 'absolute', left: PANEL_X, top: PANEL.inset, width: PANEL.w, height: BOARD.h - 2 * PANEL.inset, transform: `translateX(${slide}px)`, zIndex: 30}}>
                  <DetailPanel
                    p={panel}
                    checkSlot={
                      f >= T(296) ? (
                        <div style={{position: 'absolute', right: 92, top: -6, width: 34, height: 34, borderRadius: 999, background: C.done, display: 'grid', placeItems: 'center', transform: `scale(${okPop})`, boxShadow: '0 6px 16px rgba(8,127,91,.35)'}}>
                          <CheckIcon size={22} color="#fff" stroke={3.2} progress={tw(f, T(298), T(308), 0, 1, E.outExpo)} />
                        </div>
                      ) : null
                    }
                  />
                </div>
              )}
            </div>
          </div>
          {/* The app's real gate dialog; it opens while a move is pending, as in the app. */}
          <GateWarningDialog />
        </DemoWorkspaceContext.Provider>

        {captions.map((c, i) =>
          c.text ? (
            <div data-caption key={i} style={{position: 'absolute', inset: 0, zIndex: 60}}>
              <Line text={c.text} f={f} at={c.at} exitAt={c.exit} y={86} x={BOARD.x} width={BOARD.w * K} size={60} weight={650} color={C.ink} />
            </div>
          ) : null,
        )}
        <DemoChip f={f} at={8} x={BOARD.x} y={956} />
        {m.devList && <Cursor x={BOARD.x + K * cur[0]} y={BOARD.y + K * cur[1]} press={Math.min(1, pressing)} opacity={cursorO} />}
      </Stage>
    </div>
  );
};
