/* The Calendar's «روزِ N سیکل» headline stays on ONE line and shrinks to fit beside the mascot
  . CSS alone could only scale it with the viewport (`min(--fs-2xl, 8.6vw)`),
   which ignores how long the sentence is: Persian and English fit, but Arabic «اليوم ١٩ من الدورة»,
   Urdu and French ran under the mascot (2026-12-06). This measures the line and shrinks it to the
   width it has, the same rule as the Android port (CalendarScreen.kt CycleDayTitle,
   MinHeadlineScale): never below 0.6 of the CSS size, and if it still does not fit there it wraps
   rather than overlap. A sentence that already fits is left exactly as CSS draws it. */
export const MIN_HEADLINE_SCALE = 0.6;

export function fitOneLine(el, getStyle) {
  el.style.fontSize = '';
  el.style.whiteSpace = '';
  const avail = el.clientWidth, need = el.scrollWidth;
  if (!avail || need <= avail) return 1;   // no layout (jsdom, hidden) or it fits: leave CSS alone
  // Resolved only here, past the no-layout return: a bare `getComputedStyle` default would throw
  // in a test harness that sets `window` but not the global.
  const base = parseFloat((getStyle || el.ownerDocument.defaultView.getComputedStyle)(el).fontSize);
  if (!(base > 0)) return 1;
  // 0.98: a little slack, so sub-pixel rounding cannot leave the last glyph a pixel over.
  const scale = Math.max(MIN_HEADLINE_SCALE, (avail / need) * 0.98);
  el.style.fontSize = `${base * scale}px`;
  if (el.scrollWidth > el.clientWidth) el.style.whiteSpace = 'normal';
  return scale;
}
