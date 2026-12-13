// Settings-style row primitives (2026-09-23), shared by tabs/Settings.jsx and ProfileSettings.jsx.
//
// The glyph is the contract: ⌄ = opens IN PLACE (DisclosureRow), ‹ = goes to a separate page
// (PageLinkRow). Before this split every row carried ⌄ and every one of them opened a page, so the
// arrow told her nothing. Keep the two apart: a row that navigates must not use DisclosureRow, and
// a row that expands must not use PageLinkRow.
import React from 'react';
import { IcoChevronDown, IcoChevronLeft } from './icons.jsx';

// The left-hand half of every row: an optional glyph, the label, an optional current value (bold,
// directly under the label) and an optional description. Spans, so it is valid inside a <button>.
// Rows without `icon` render exactly as before (ProfileSettings uses these primitives too).
function RowHead({ icon, label, labelId, value, valueLang, desc }) {
  return (
    <span className="notif-info settings-row-head">
      {icon && <span className="settings-row-icon" aria-hidden="true">{icon}</span>}
      <span className="settings-row-text">
        <span className="notif-label" id={labelId}>{label}</span>
        {value && <span className="settings-disclosure-value" lang={valueLang}>{value}</span>}
        {desc && <span className="notif-desc">{desc}</span>}
      </span>
    </span>
  );
}

// A row that expands in place. The summary looks like every other row — label and description at
// inline-start — with an optional current value and a ⌄ that flips when open. In place rather than
// a sub-page means no history entry to manage (playbook §7) and no overlay (§6b). Collapsed by
// default, and the panel is not rendered at all until opened.
//
// Uncontrolled by default. Pass `open` + `onOpenChange` when something other than the summary
// must open it — ProfileSettings opens «بارداری و پس از زایمان» itself when she picks postpartum
// without a delivery date, because that state suspends nothing until the date is set.
function DisclosureRow({ id, className, icon, label, desc, value, valueLang, open: openProp, onOpenChange, children }) {
  const [openState, setOpenState] = React.useState(false);
  const isControlled = openProp !== undefined;
  const open = isControlled ? openProp : openState;
  const toggle = () => { if (isControlled) onOpenChange(!open); else setOpenState(!open); };
  const panelId = `settings-${id}-panel`;
  const labelId = `settings-${id}-label`;
  return (
    <div className={'notif-row settings-row-disclosure' + (open ? ' is-open' : '') + (className ? ` ${className}` : '')} data-setting={id}>
      <button type="button" className="settings-disclosure-summary" aria-expanded={open} aria-controls={panelId} onClick={toggle}>
        <RowHead icon={icon} label={label} labelId={labelId} value={value} valueLang={valueLang} desc={desc} />
        <IcoChevronDown size={20} aria-hidden="true" className="settings-disclosure-chevron" />
      </button>
      {open && (
        <div id={panelId} className="settings-disclosure-panel" role="group" aria-labelledby={labelId}>
          {children}
        </div>
      )}
    </div>
  );
}

// A row that opens a full-screen sub-page — ‹ at inline-end, mirrored by CSS under an LTR locale.
// Only for content too long to open in place (a form, a questionnaire, a document).
function PageLinkRow({ icon, label, desc, onClick, className }) {
  return (
    <div className={'notif-row settings-row-link' + (className ? ` ${className}` : '')} onClick={onClick}
      role="button" tabIndex={0}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } }}>
      <RowHead icon={icon} label={label} desc={desc} />
      <IcoChevronLeft size={20} aria-hidden="true" className="settings-link-chevron" />
    </div>
  );
}

export { DisclosureRow, PageLinkRow, RowHead };
