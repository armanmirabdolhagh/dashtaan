// The tangerine splash, as React draws it. index.html paints the same markup statically before any
// script runs (and inlines its CSS); this is what replaces it while App.jsx or the full Persian
// bundle is still on its way, so the hand-over is invisible. Keep the two in step.
export function BootSplash() {
  return <div className="boot"><div className="boot-mark"><svg className="boot-logo" viewBox="240 255 544 490" aria-hidden="true" focusable="false"><path d="M568.2 331 L668.8 478.8 C746.4 592.9 706.2 669 568.2 669 L498.2 669" fill="none" stroke="#FFF" strokeWidth="128" strokeLinecap="round" strokeLinejoin="round"/><circle cx="316.2" cy="669" r="64" fill="#141414"/></svg>DASHTAAN</div><div className="boot-sub">by dashtaan team</div></div>;
}
