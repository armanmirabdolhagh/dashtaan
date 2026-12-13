import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { t } from './i18n.js';
import { IcoCheck, IcoBowl, IcoCup, IcoBattery, IcoLeaf, IcoMoon, IcoBreath, IcoRing } from './icons.jsx';
import { getTodayActions } from './digital-twin.js';
import { getTwinState, setTwinState } from './twin-storage.js';

// ---------------------------------------------------------------------------
// DailyHabitCard — today's micro-habits, on the Calendar
// ---------------------------------------------------------------------------
// WHERE THIS CAME FROM (2026-09-22). This was the Twin tab, which is gone. Of everything on it,
// the habit engine is the part that earned its place: computeHabitWeights -> selectDailyActions ->
// computeHourAffinity reads what she actually DID, changes over time, can be wrong, and hands her
// something she can do in five minutes. The four scores it sat beside could not be checked against
// anything she reported, and the cards around it were either broken or made claims the app cannot
// support (2026-09-21/22).
//
// WHY THE CALENDAR AND NOT THE DAILY FEED. The plan said "the feed she already reads", and that was
// wrong about this codebase: generateDailyFeed is exported and called by nothing, and the items that
// do render live in NotifCenter, behind the bell. A daily habit behind a badge is a habit she sees
// when something else is wrong. The Calendar is pinned, is the default tab, and is where she already
// is — so the card sits under the phase note, above the share block.
//
// THREE ACTIONS, NOT ONE, and that is a constraint rather than a layout preference.
// computeHabitWeights decays an action that was OFFERED and not completed. Rendering one of three
// would decay the other two for not being done, when she was never shown them — the feedback loop
// would be quietly measuring the UI instead of her.
//
// ABSENCE IS THE SIGNAL. Under decoy, while loading, or with nothing to offer, this renders
// NOTHING — not a placeholder, not an empty state on the busiest surface in the app. Same rule as
// the fast log's empty state.

const HEADING_ID = 'daily-habit-heading';

// Category -> glyph. Visual only: the category is already in the action data, so this adds no copy
// and no claim. Unknown categories fall back to the leaf rather than rendering an empty chip.
// The bowl / cup / battery trio is the 2026-10-11 reference's Food / Drink / Energy; movement reads
// as "energy" there.
const CATEGORY_ICON = {
  movement: IcoBattery,
  nutrition: IcoBowl,
  sleep: IcoMoon,
  stress: IcoBreath,
  hydration: IcoCup,
  cycle: IcoRing,
};

// One row: an <li> holding one full-row button with role="checkbox", so the whole row is tappable.
// 2026-10-11 reference layout: plain line icon at the inline start, title over description, no
// visible checkbox. Done state is a small check badge on the icon plus the struck-through text —
// the toggle has to stay, because computeHabitWeights learns from what she marks done.
//
// The guided-exercise link that used to sit under the breathing habits was REMOVED 2026-09-27
//: the habit's own instructions and the Rest tab's guided exercise are not the same
// exercise, so the link sent her to something other than what the card offered.
function ActionRow({ action, completed, onToggle }) {
  const CategoryIcon = CATEGORY_ICON[action.category] || IcoLeaf;
  return (
    <li className={`habit-row${completed ? ' is-done' : ''}`}>
      <button
        type="button"
        role="checkbox"
        aria-checked={completed}
        className="habit-toggle"
        onClick={onToggle}
      >
        <span className="habit-cat" aria-hidden="true">
          <CategoryIcon size={26} />
          <span className="habit-check"><IcoCheck size={10} strokeWidth={3} /></span>
        </span>
        <span className="habit-text">
          <span className="habit-title">{t(action.titleKey)}</span>
          <span className="habit-desc">{t(action.descKey)}</span>
        </span>
      </button>
    </li>
  );
}


/**
 * Today's micro-habits. Loads the twin key itself rather than taking it as a prop: it is the only
 * consumer on this surface, the read is async, and threading it through Calendar would put a
 * health-data load in the path of every calendar render.
 */
export function DailyHabitCard({ a, days, today, isDecoy }) {
  const [twinState, setLocalTwinState] = useState(null);
  const [completedActions, setCompletedActions] = useState(new Set());

  // 🔴 The decoy gate is FIRST and it gates the LOAD, not just the render. Under decoy this must
  // not touch the twin key at all: an hourly pattern of her habits is exactly the kind of inference
  // that must not reach a surface while decoy mode is showing.
  useEffect(() => {
    if (isDecoy) { setLocalTwinState(null); setCompletedActions(new Set()); return undefined; }
    let cancelled = false;
    getTwinState().then(state => {
      if (cancelled) return;
      setLocalTwinState(state);
      if (Array.isArray(state.actionHistory)) {
        const todayEntry = state.actionHistory.find(e => e.date === today);
        if (todayEntry && Array.isArray(todayEntry.actions)) {
          setCompletedActions(new Set(todayEntry.actions.filter(x => x.completed).map(x => x.id)));
        }
      }
    });
    return () => { cancelled = true; };
  }, [today, isDecoy]);

  const actions = useMemo(() => {
    if (isDecoy || !twinState || !a) return [];
    // The hour is read here and passed in; digital-twin.js never touches a clock itself.
    return getTodayActions({ twinState, analyzeResult: a, days, today, hour: new Date().getHours() });
  }, [twinState, a, days, today, isDecoy]);

  const toggleAction = useCallback((actionId) => {
    setCompletedActions(prev => {
      const next = new Set(prev);
      if (next.has(actionId)) next.delete(actionId); else next.add(actionId);
      if (twinState) {
        const updated = { ...twinState };
        if (!Array.isArray(updated.actionHistory)) updated.actionHistory = [];
        // Hour only, never minutes — see computeHourAffinity's header. Read once here so every
        // action written in this tick carries the same hour.
        const nowHour = new Date().getHours();
        const todayActions = actions.map(x => ({
          id: x.id,
          completed: next.has(x.id),
          ...(next.has(x.id) ? { hour: nowHour } : {}),
        }));
        const existingIdx = updated.actionHistory.findIndex(e => e.date === today);
        if (existingIdx >= 0) {
          updated.actionHistory = [...updated.actionHistory];
          updated.actionHistory[existingIdx] = { date: today, actions: todayActions };
        } else {
          updated.actionHistory = [...updated.actionHistory, { date: today, actions: todayActions }];
        }
        if (updated.actionHistory.length > 90) updated.actionHistory = updated.actionHistory.slice(-90);
        setLocalTwinState(updated);
        setTwinState(updated);
      }
      return next;
    });
  }, [twinState, actions, today]);

  if (isDecoy || !twinState || actions.length === 0) return null;


  return (
    <section className="micro-section habit-section" aria-labelledby={HEADING_ID}>
      <div className="habit-heading" id={HEADING_ID} role="heading" aria-level="2">
        {t('twin.actions.title')}
      </div>
      <ul className="habit-list">
        {actions.map(action => (
          <ActionRow
            key={action.id}
            action={action}
            completed={completedActions.has(action.id)}
            onToggle={() => toggleAction(action.id)}
          />
        ))}
      </ul>
      {/* Rest mode (Grace Mode) had its switch removed 2026-11-19 and is always off (twin-storage.js). */}
    </section>
  );
}
