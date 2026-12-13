import React from 'react';
import { getDirection, getLocale } from '../format.js';

// Line illustrations for the breast self-check guide (tabs/BreastCheckPage.jsx).
//
// DELIBERATELY SCHEMATIC. A torso outline, a shaded area and arrows teach the technique; anatomy
// does not. Two reasons, one practical and one from this app's threat model: the positions and the
// area to cover are what people get wrong, and a realistic drawing of a body is the loudest thing
// this screen could show someone looking over her shoulder. The page does not render these at all
// under decoy — the same call Wiki.jsx makes for its drawings.
//
// Every colour is a theme token, so both themes work without a second drawing. Every label comes in
// through `labels` (BREAST_GUIDE.labels in breastGuide.<locale>.js), so the SVGs hold no
// words of their own. `direction: ltr` pins the coordinate system; Persian text inside <text> still
// shapes right-to-left.

const SVG_STYLE = { direction: 'ltr', display: 'block', width: '100%', height: 'auto' };
const LABEL = { fill: 'var(--text-dim)', fontSize: 12, fontFamily: 'var(--fa)' };
const STROKE = { stroke: 'var(--text)', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' };
const ACCENT = 'var(--signal)';

// Sequences (the three poses, the three pressures) read in the reader's direction: first on the
// right in Persian and Arabic, first on the left in English. The drawings themselves are not
// mirrored — only the order of the panels.
const inReadingOrder = xs => (getDirection(getLocale()) === 'rtl' ? [...xs].reverse() : xs);

function Frame({ caption, children }) {
  return (
    <figure className="bc-illustration" role="img" aria-label={caption}>
      {children}
      <figcaption className="bc-illustration-caption" aria-hidden="true">{caption}</figcaption>
    </figure>
  );
}

// One upper-body figure, drawn around x = cx. `arms` picks the pose.
function Figure({ cx, arms }) {
  const torso = `M${cx - 22} 58 Q${cx - 25} 90 ${cx - 17} 118 L${cx + 17} 118 Q${cx + 25} 90 ${cx + 22} 58 Q${cx} 50 ${cx - 22} 58 Z`;
  const ARM_PATHS = {
    down: [`M${cx - 22} 60 Q${cx - 30} 88 ${cx - 29} 116`, `M${cx + 22} 60 Q${cx + 30} 88 ${cx + 29} 116`],
    hips: [`M${cx - 22} 60 L${cx - 40} 86 L${cx - 20} 102`, `M${cx + 22} 60 L${cx + 40} 86 L${cx + 20} 102`],
    up: [`M${cx - 22} 58 L${cx - 32} 30 L${cx - 9} 12`, `M${cx + 22} 58 L${cx + 32} 30 L${cx + 9} 12`],
  };
  return (
    <g>
      <circle cx={cx} cy={arms === 'up' ? 36 : 34} r={11} {...STROKE} />
      <path d={torso} {...STROKE} />
      {/* Two short arcs mark the chest — the area she is looking at — without drawing a body. */}
      <path d={`M${cx - 16} 80 q7 7 13 0`} stroke={ACCENT} strokeWidth={1.4} strokeLinecap="round" fill="none" />
      <path d={`M${cx + 3} 80 q7 7 13 0`} stroke={ACCENT} strokeWidth={1.4} strokeLinecap="round" fill="none" />
      {ARM_PATHS[arms].map(d => <path key={d} d={d} {...STROKE} />)}
    </g>
  );
}

/** Step 1 — the three positions in front of a mirror. */
function MirrorPosesIllustration({ labels, caption }) {
  const xs = inReadingOrder([55, 160, 265]);
  const poses = [
    { cx: xs[0], arms: 'down', label: labels.armsDown },
    { cx: xs[1], arms: 'hips', label: labels.handsOnHips },
    { cx: xs[2], arms: 'up', label: labels.armsUp },
  ];
  return (
    <Frame caption={caption}>
      <svg viewBox="0 0 320 150" style={SVG_STYLE} aria-hidden="true" focusable="false">
        {poses.map(p => (
          <g key={p.arms}>
            <Figure cx={p.cx} arms={p.arms} />
            <text x={p.cx} y={142} textAnchor="middle" {...LABEL}>{p.label}</text>
          </g>
        ))}
      </svg>
    </Frame>
  );
}

// Serpentine strip pattern across the area: down one strip, up the next.
function stripPath(x0, x1, yTop, yBottom, strips) {
  const step = (x1 - x0) / (strips - 1);
  let d = `M${x0} ${yTop}`;
  for (let i = 0; i < strips; i++) {
    const x = x0 + i * step;
    const goingDown = i % 2 === 0;
    d += ` L${x} ${goingDown ? yBottom : yTop}`;
    if (i < strips - 1) d += ` L${x + step} ${goingDown ? yBottom : yTop}`;
  }
  return d;
}

/** Step 2 — the area to cover and the vertical-strip pattern, on one side of a torso outline. */
function CoverageIllustration({ labels, caption }) {
  // Area: collarbone (top) to bra line (bottom), armpit (outer edge) to the middle of the chest.
  const area = { x0: 70, x1: 150, y0: 52, y1: 150 };
  return (
    <Frame caption={caption}>
      <svg viewBox="0 0 320 196" style={SVG_STYLE} aria-hidden="true" focusable="false">
        <defs>
          <marker id="bc-arrow" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0 L8 4 L0 8 Z" fill={ACCENT} />
          </marker>
        </defs>
        {/* torso outline, arms slightly away from the body */}
        <path d="M130 24 Q160 32 190 24 L246 44 Q262 52 262 70 L240 186 L80 186 L58 70 Q58 52 74 44 Z" {...STROKE} />
        <line x1="160" y1="40" x2="160" y2="182" stroke="var(--line-strong)" strokeWidth={1} strokeDasharray="3 4" />
        {/* collarbone */}
        <path d="M78 48 Q112 40 154 46" stroke="var(--text-dim)" strokeWidth={1.2} fill="none" strokeLinecap="round" />
        {/* the area */}
        <rect x={area.x0 - 6} y={area.y0 - 4} width={area.x1 - area.x0 + 12} height={area.y1 - area.y0 + 8} rx={14}
          fill="var(--signal-soft)" stroke="var(--signal-line)" strokeWidth={1.2} strokeDasharray="4 3" />
        <path d={stripPath(area.x0 + 4, area.x1 - 4, area.y0 + 6, area.y1 - 6, 6)} stroke={ACCENT} strokeWidth={1.6}
          fill="none" strokeLinejoin="round" markerEnd="url(#bc-arrow)" />
        {/* labels, each tied to its edge by a short leader */}
        <text x={110} y={18} textAnchor="middle" {...LABEL}>{labels.collarbone}</text>
        <line x1="110" y1="22" x2="110" y2="44" stroke="var(--line-strong)" strokeWidth={1} />
        <text x={110} y={176} textAnchor="middle" {...LABEL}>{labels.braLine}</text>
        <line x1="110" y1="160" x2="110" y2="164" stroke="var(--line-strong)" strokeWidth={1} />
        <text x={30} y={96} textAnchor="middle" {...LABEL}>{labels.armpit}</text>
        <line x1="44" y1="92" x2="62" y2="92" stroke="var(--line-strong)" strokeWidth={1} />
        <text x={206} y={104} textAnchor="middle" {...LABEL}>{labels.sternum}</text>
        <line x1="184" y1="100" x2="164" y2="100" stroke="var(--line-strong)" strokeWidth={1} />
      </svg>
    </Frame>
  );
}

/** Step 2 — three pressures: light, medium, firm, each reaching a little deeper. */
function PressureIllustration({ labels, caption }) {
  const xs = inReadingOrder([60, 160, 260]);
  const levels = [
    { x: xs[0], depth: 30, label: labels.light },
    { x: xs[1], depth: 56, label: labels.medium },
    { x: xs[2], depth: 82, label: labels.firm },
  ];
  const surface = 34;
  return (
    <Frame caption={caption}>
      <svg viewBox="0 0 320 170" style={SVG_STYLE} aria-hidden="true" focusable="false">
        {/* tissue band, skin line on top, ribs along the bottom */}
        <rect x="16" y={surface} width="288" height="90" rx="10" fill="var(--surface)" />
        <line x1="16" y1={surface} x2="304" y2={surface} stroke="var(--text)" strokeWidth={1.6} strokeLinecap="round" />
        {[40, 88, 136, 184, 232, 280].map(x => (
          <ellipse key={x} cx={x} cy={surface + 98} rx="20" ry="7" fill="none" stroke="var(--line-strong)" strokeWidth={1.2} />
        ))}
        {levels.map(l => (
          <g key={l.x}>
            {/* fingertip pad with its small circular motion */}
            <ellipse cx={l.x} cy={surface - 12} rx="13" ry="8" fill="var(--surface)" stroke="var(--text)" strokeWidth={1.4} />
            <path d={`M${l.x - 20} ${surface - 22} a20 9 0 1 1 6 12`} stroke={ACCENT} strokeWidth={1.2} fill="none"
              strokeLinecap="round" markerEnd="url(#bc-arrow-sm)" />
            <line x1={l.x} y1={surface + 2} x2={l.x} y2={surface + l.depth} stroke={ACCENT} strokeWidth={2}
              strokeLinecap="round" markerEnd="url(#bc-arrow-sm)" />
            <text x={l.x} y={162} textAnchor="middle" {...LABEL} fontWeight="600" fill="var(--text)">{l.label}</text>
          </g>
        ))}
        <defs>
          <marker id="bc-arrow-sm" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M0 0 L8 4 L0 8 Z" fill={ACCENT} />
          </marker>
        </defs>
      </svg>
    </Frame>
  );
}

export { MirrorPosesIllustration, CoverageIllustration, PressureIllustration };
