// The icons the first-run onboarding screen needs (2026-11-17): the base <svg> wrapper, the
// checkmark SelectableCard draws on a chosen row, and the install banner's phone. Moved VERBATIM out
// of icons.jsx, which re-exports them, so that src/Root.jsx's first paint does not pull in the whole icon set (~21 kB
// gzip). Same conventions as icons.jsx: pure presentational, currentColor only, no app deps.
const I=({d,size=20,...p})=>(
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
       strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" {...p}>{d}</svg>);
const IcoCheck=p=><I {...p} d={<polyline points="4 12 10 18 20 6"/>}/>;

const IcoPhone=p=><I {...p} d={<><rect x="7" y="3" width="10" height="18" rx="2"/><line x1="10" y1="18" x2="14" y2="18"/></>}/>;

export { I, IcoCheck, IcoPhone };
