import React from 'react';
import { fitOneLine } from './fitOneLine.js';

/* The Calendar's one-line cycle-day headline: the rule and why are in ./fitOneLine.js. */
export function OneLineHeadline({ className, children }) {
  const ref = React.useRef(null);
  // Every render: the text (locale, cycle day) may have changed. A few layout reads, nothing more.
  React.useLayoutEffect(() => { if (ref.current) fitOneLine(ref.current); });
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let live = true;
    const run = () => { if (live) fitOneLine(el); };
    // Observe the ROW, whose width comes from the page, not the text block, whose width follows
    // the headline's own font size and would feed the fit back into itself.
    const row = el.closest('.cycle-headline-row') || el.parentElement;
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(run) : null;
    if (ro && row) ro.observe(row);
    // The web font can land after first paint and change the width.
    document.fonts?.ready?.then(run);
    return () => { live = false; ro?.disconnect(); };
  }, []);
  return <h2 ref={ref} className={className}>{children}</h2>;
}
