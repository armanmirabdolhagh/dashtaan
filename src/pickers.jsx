// JalaliPicker and SelectableCard, moved VERBATIM out of components.jsx on 2026-11-17.
//
// WHY: they are the only two parts of components.jsx that onboarding uses, and onboarding is now
// drawn on a first visit BEFORE App.jsx and components.jsx have loaded (src/Root.jsx). Importing
// them from components.jsx would put that whole 200 kB file back in front of the first paint;
// vite.config.js's guardFirstPaint fails the build if it is. components.jsx re-exports both.
// Keep this file's imports to the small, early modules (format, i18n, icon-base).
import React, { useEffect } from 'react';
import { monthNames, jalali, pad, toLocaleDigits } from './format.js';
import { t } from './i18n.js';
import { I, IcoCheck } from './icon-base.jsx';

// `bordered` (added 2026-08-08) — opt-in variant for DoctorPage/TestsPage's archive forms, whose
// mockup draws the day/month/year selects as ONE unified tangerine-outlined pill with "/"
// separators, not three individually-bordered pills with gaps between them (this component's
// existing default, still used as-is by PostpartumSettings/Onboarding/DataTab's doctor-visit-due
// picker — none of those are part of the archive-form redesign, so the default stays untouched).
// startEmpty / maxToday (2026-11-29, onboarding only; every other caller keeps the old behaviour):
//   startEmpty — an empty value stays EMPTY, shown as «—», instead of filling in today on mount.
//     Onboarding's «آخرین پریودت کِی شروع شد؟» and «زایمانت کِی بود؟» both gate «بعدی» on a date
//     being present, and the mount fill made that gate dead: tapping «بعدی» without touching the
//     picker saved TODAY as her period start, or as the birth date. Her first tap on any of the
//     three fields fills the other two from today, so picking a day this month is still one tap.
//   maxToday — no date after today: next year is not offered, later months/days of this year are
//     disabled, and a combination that would land after today (changing the year back to this one)
//     is clamped to today rather than emitted.
//   While EMPTY every day and month can be tapped (2026-12-25). They used to follow today's month, so
//   on the 4th of دی only days 1-4 were tappable and 31 was missing until she had picked a month. Her
//   first tap now means the most recent such date: day 20 on 4 دی is 20 آذر, day 31 is 31 شهریور.

// A select with its name above it: a plain noun (jalaliPicker.label.*). The aria-label stays on the select itself,
// from the jalaliPicker.aria.* keys, which may be a verb («Select day»).
function PickerColumn({ label, style, children }) {
  return <label className="picker-col" style={style}><span className="picker-col-label">{label}</span>{children}</label>;
}

function JalaliPicker({ valueIso, onChangeIso, calSystem='jalali', bordered=false, startEmpty=false, maxToday=false }) {
  const greg = calSystem === 'gregorian';
  const today = new Date();
  const [ty, tm, td] = greg
    ? [today.getFullYear(), today.getMonth() + 1, today.getDate()]
    : jalali.g2j(today.getFullYear(), today.getMonth() + 1, today.getDate());

  // Current ISO value expressed in the active calendar, or today's date in that calendar.
  const [iy, im, id] = valueIso
    ? (greg ? valueIso.split('-').map(Number) : jalali.g2j(...valueIso.split('-').map(Number)))
    : [ty, tm, td];

  const daysIn = (y, m) => greg ? new Date(y, m, 0).getDate() : jalali.daysIn(y, m);

  const afterToday = (y, m, d) => maxToday && (y > ty || (y === ty && (m > tm || (m === tm && d > td))));
  const empty = startEmpty && !valueIso;
  const shown = x => empty ? '' : x;
  const blank = empty ? <option value="" disabled>—</option> : null;
  const years = maxToday ? [ty-1, ty] : [ty-1, ty, ty+1];

  const update = (y, m, d) => {
    // Clamp the day to the month's length (e.g. Esfand 30, or Feb 29 on a non-leap year).
    let safeD = Math.min(d, daysIn(y, m));
    if (afterToday(y, m, safeD)) { y = ty; m = tm; safeD = td; }
    if (greg) { onChangeIso(`${y}-${pad(m)}-${pad(safeD)}`); }
    else { const [gy, gm, gd] = jalali.j2g(y, m, safeD); onChangeIso(`${gy}-${pad(gm)}-${pad(gd)}`); }
  };

  // First tap on an empty picker: walk back from today to the latest month where this day exists
  // and is not in the future.
  const pickFirstDay = d => {
    let y = ty, m = tm;
    while (d > daysIn(y, m) || afterToday(y, m, d)) { m -= 1; if (m < 1) { m = 12; y -= 1; } }
    update(y, m, d);
  };
  const pickFirstMonth = m => update(afterToday(ty, m, 1) ? ty - 1 : ty, m, td);

  // Initialize value if empty
  useEffect(() => {
    if (!valueIso && !startEmpty) update(ty, tm, td);
  }, []);

  const months = monthNames(greg ? 'gregorian' : 'jalali');
  const fmtN = n => greg ? n : toLocaleDigits(n);
  const daysInMonth = empty ? 31 : daysIn(iy, im);

  if (bordered) {
    const segClass = 'jalali-picker-seg';
    return (
      <div className="jalali-picker-pill">
        <select className={segClass} style={{ width: '54px' }} value={shown(id)} onChange={e => update(iy, im, +e.target.value)} aria-label={t('jalaliPicker.aria.day')}>
          {blank}{Array.from({length: daysInMonth}, (_,i) => i+1).map(d => <option key={d} value={d} disabled={afterToday(iy, im, d)}>{fmtN(d)}</option>)}
        </select>
        <span className="jalali-picker-sep" aria-hidden="true">/</span>
        <select className={segClass} style={{ flex: 1 }} value={shown(im)} onChange={e => update(iy, +e.target.value, id)} aria-label={t('jalaliPicker.aria.month')}>
          {blank}{months.map((m, i) => <option key={i+1} value={i+1} disabled={afterToday(iy, i+1, 1)}>{m}</option>)}
        </select>
        <span className="jalali-picker-sep" aria-hidden="true">/</span>
        <select className={segClass} style={{ width: '68px' }} value={shown(iy)} onChange={e => update(+e.target.value, im, id)} aria-label={t('jalaliPicker.aria.year')}>
          {blank}{years.map(y => <option key={y} value={y}>{fmtN(y)}</option>)}
        </select>
      </div>
    );
  }

  const field = { padding: '12px 8px', textAlign: 'center', appearance: 'none' };
  return (
    // The row follows the page (2026-12-26): day at the start side in every language. A forced `direction: 'rtl'`
    // put the year first in English, French, Spanish and Armenian.
    <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
      <PickerColumn label={t('jalaliPicker.label.day')} style={{ width: 65 }}>
        <select className="field" style={field} value={shown(id)} onChange={e => empty ? pickFirstDay(+e.target.value) : update(iy, im, +e.target.value)} aria-label={t('jalaliPicker.aria.day')}>
          {blank}{Array.from({length: daysInMonth}, (_,i) => i+1).map(d => <option key={d} value={d} disabled={!empty && afterToday(iy, im, d)}>{fmtN(d)}</option>)}
        </select>
      </PickerColumn>
      <PickerColumn label={t('jalaliPicker.label.month')} style={{ flex: 1 }}>
        <select className="field" style={{ ...field, fontSize: 16 }} value={shown(im)} onChange={e => empty ? pickFirstMonth(+e.target.value) : update(iy, +e.target.value, id)} aria-label={t('jalaliPicker.aria.month')}>
          {blank}{months.map((m, i) => <option key={i+1} value={i+1} disabled={!empty && afterToday(iy, i+1, 1)}>{m}</option>)}
        </select>
      </PickerColumn>
      <PickerColumn label={t('jalaliPicker.label.year')} style={{ width: 80 }}>
        <select className="field" style={field} value={shown(iy)} onChange={e => update(+e.target.value, im, id)} aria-label={t('jalaliPicker.aria.year')}>
          {blank}{years.map(y => <option key={y} value={y}>{fmtN(y)}</option>)}
        </select>
      </PickerColumn>
    </div>
  );
}

// SelectableCard — a full-width selectable row: icon (optional), title, optional sub-line, and an
// explicit checkmark badge when chosen. Lived in components.jsx, moved out with Onboarding on
// 2026-08-16 because nothing else used it, and moved back the same day once «پروفایل من» needed the
// identical control for the identical question («مرحلهٔ زندگی» is asked in both places and must not
// look like two different things). Renamed from OnboardCard on the way back — it is no longer an
// onboarding-specific component.
// The 2026-08-12 UI audit's finding stands: selection needs fill + border + an explicit checkmark,
// not fill+border alone.
// `multi` (2026-12-25): a question that takes several answers shows an empty square on every card, so
// it no longer looks like the one-answer questions before it, whose mark appears only when chosen.
function SelectableCard({selected, icon, title, sub, onClick, multi=false}){
  return (
    <button onClick={onClick} aria-pressed={selected} style={{
      display:'flex', alignItems:'center', gap:12, padding:14, textAlign:'start',
      background:selected?'var(--signal-soft)':'var(--surface-2)',
      border:`1px solid ${selected?'var(--signal)':'var(--line)'}`,
      borderRadius:10, cursor:'pointer', fontFamily:'var(--fa)', transition:'all .15s',
    }}>
      {icon && <div aria-hidden="true" style={{display:'flex',color:selected?'var(--signal)':'var(--text-dim)'}}><I d={icon} size={24}/></div>}
      <div style={{flex:1}}>
        <div style={{fontSize:14, fontWeight:500, color:'var(--text)', marginBottom:sub?2:0}}>{title}</div>
        {sub && <div style={{fontSize:12, color:'var(--text-dim)'}}>{sub}</div>}
      </div>
      {(selected || multi) && (
        <div aria-hidden="true" data-mark={multi?'checkbox':'check'} style={{width:20,height:20,boxSizing:'border-box',borderRadius:multi?6:'50%',
          background:selected?'var(--signal)':'transparent',border:selected?'none':'1.5px solid var(--text-dim)',
          display:'flex',alignItems:'center',justifyContent:'center',color:'#fff',flexShrink:0}}>
          {selected && <IcoCheck size={12}/>}
        </div>
      )}
    </button>
  );
}

export { JalaliPicker, PickerColumn, SelectableCard };
