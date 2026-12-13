// The day sheet (2026-10-11, black since 2026-10-12) — the bottom sheet the Calendar's day editor
// lives in, built to the design Figma frames. It has TWO states:
//
//   PEEK — tapping a date. A short sheet docks at the bottom with the date and a ×; there is
//   NO backdrop, so the month above stays visible and tappable (tap another date and the sheet just
//   changes date). Its content scrolls inside it.
//   FULL — swiping the peek up, tapping its handle, or opening from the fast-log pill / a deep link.
//   A dark, blurring backdrop covers the page and the sheet rises to most of the screen. A tap on the
//   backdrop or a swipe down returns to the peek; × closes the sheet entirely.
//
// In the PEEK the whole sheet takes the vertical swipe and the body does NOT scroll (the maintainers,
// 2026-11-07): a drag up on the rows opens the sheet rather than scrolling a 34vh strip. The body
// keeps `touch-action:pan-x`, so its horizontally-draggable controls still work. In FULL only the
// head (handle + date row) takes the swipe; the body scrolls normally there.
//
// Not history-backed: like the app's other overlays, it owns its own close (×, Escape).
import React, { useEffect, useRef } from 'react';
import { useFocusTrap } from './lib.js';
import { IcoCal, IcoClose } from './icons.jsx';
import { t } from './i18n.js';

const SWIPE_MIN_PX = 40;   // a deliberate drag, well past an imprecise tap's wobble

function DaySheet({ title, ariaLabel, full, expandRequest, onExpand, onCollapse, onClose, children }) {
  // The trap (focus kept inside + Escape) only while FULL: the peek is deliberately not modal.
  const trap = useFocusTrap(full, onClose);
  const startY = useRef(null);

  // A deep link (a fast-log "open the full form" tap, DataTab's jump, a notification) asks for a
  // specific section — that is a request to work in the sheet, so it opens full.
  useEffect(() => { if (expandRequest && !full) onExpand(); }, [expandRequest, full, onExpand]);

  // In the peek, the date she tapped can sit underneath the sheet (a date in the last week row).
  // Bring it above the sheet once, on opening. getBoundingClientRect is all zeros in jsdom, so this
  // is a no-op there.
  useEffect(() => {
    if (full) return;
    const cell = document.querySelector('.cal-grid .cell.sel');
    const sheet = trap.current;
    if (!cell || !sheet || typeof window.scrollBy !== 'function') return;
    const overlap = cell.getBoundingClientRect().bottom - sheet.getBoundingClientRect().top + 12;
    if (overlap > 12) window.scrollBy({ top: overlap, behavior: 'smooth' });
  }, [title, full, trap]);

  const onPointerDown = e => {
    if (full && !e.target.closest('.day-sheet-grab')) return;
    startY.current = e.clientY;
  };
  const onPointerUp = e => {
    if (startY.current == null) return;
    const dy = e.clientY - startY.current;
    startY.current = null;
    if (dy <= -SWIPE_MIN_PX && !full) onExpand();
    else if (dy >= SWIPE_MIN_PX) (full ? onCollapse : onClose)();
  };
  // A mouse wheel / trackpad scroll over the peek opens it, as a touch drag does.
  const onWheel = e => { if (!full && e.deltaY > 0) onExpand(); };
  const onKeyDown = e => { if (!full && e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); onClose(); } };

  return (
    <>
      {full && <div className="day-sheet-backdrop" aria-hidden="true" onClick={onCollapse}/>}
      <section ref={trap} className={'day-sheet' + (full ? ' is-full' : ' is-peek')}
        role={full ? 'dialog' : 'region'} aria-modal={full || undefined} aria-label={ariaLabel}
        onKeyDown={onKeyDown} onWheel={onWheel}
        onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => { startY.current = null; }}>
        <div className="day-sheet-grab">
          <button type="button" className="day-sheet-handle" aria-expanded={full}
            aria-label={full ? t('calendar.daySheet.collapseAriaLabel') : t('calendar.daySheet.expandAriaLabel')}
            onClick={full ? onCollapse : onExpand}>
            <span aria-hidden="true"/>
          </button>
          <div className="day-sheet-head">
            <h2 className="day-sheet-title">
              <IcoCal size={24} className="day-sheet-cal" aria-hidden="true"/>
              <span>{title}</span>
            </h2>
            <button type="button" className="day-sheet-close" aria-label={t('calendar.daySheet.closeAriaLabel')} onClick={onClose}>
              <IcoClose size={28} aria-hidden="true"/>
            </button>
          </div>
        </div>
        <div className="day-sheet-body">{children}</div>
      </section>
    </>
  );
}

export { DaySheet };
