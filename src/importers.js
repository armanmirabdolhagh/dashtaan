/* =============================================================================
   Third-party import parsers — pure, framework-free (no React), mirroring the
   engine.js convention so these can be unit-tested standalone.

   Each parser takes the raw text of a foreign app's export and returns:
     { days: { [iso]: partialEntry, ... }, report: { periodsCount, daysWithSymptoms,
       unmapped: [{token,count}], weightSkipped, malformedLines } }

   `days` entries are NOT run through engine.js's sanitizeEntry/sanitizeDays here —
   the caller (DataTab.jsx import flow) does that, same as it does for a native
   Dashtan backup file, so a bug in a parser can never smuggle an invalid shape
   past the one sanitizer the rest of the app already trusts.

   All parsing happens on-device in memory. No network calls, nothing written to
   disk except what the user explicitly exports afterward — consistent with the
   rest of Dashtan.
   ============================================================================= */
import { t } from './i18n.js';   // pure and React-free, so this file stays framework-free

const MONTHS = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};
const pad = n => String(n).padStart(2, '0');

// "Feb 9, 2026" -> "2026-02-09". Pure string/number math, deliberately not routed
// through a local Date object at all (no timezone/DST surface to get wrong).
function parseMyCalDate(str) {
  const m = /^([A-Za-z]{3})[a-z]*\s+(\d{1,2}),\s*(\d{4})$/.exec(str.trim());
  if (!m) return null;
  const mo = MONTHS[m[1].slice(0, 3).toLowerCase()];
  if (!mo) return null;
  const day = Number(m[2]), year = Number(m[3]);
  // The month's own length, not 31 (2026-11-14): «Feb 31» became the key 2026-02-31, which sanitizeDays
  // keeps (it checks the shape only) and date arithmetic reads as early March.
  const daysInMonth = new Date(Date.UTC(year, mo, 0)).getUTCDate();
  if (!(day >= 1 && day <= daysInMonth)) return null;
  return `${year}-${pad(mo)}-${pad(day)}`;
}

// One ISO day forward — plain calendar arithmetic via Date.UTC (no local-timezone
// construction), same anchoring approach as engine.js's addISO.
function nextISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d) + 86400000);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

// Symptom/mood name (as My Calendar writes it, lowercase) -> Dashtan's canonical
// unified symptom id (see src/symptoms.jsx SYMPTOMS). Only mapped where the meaning
// is genuinely close — anything not listed here is surfaced to the user rather than
// guessed at, per Dashtan's "never fabricate clinical data" rule.
const MYCAL_SYMPTOM_MAP = {
  'acne': 'acne',
  'pelvic pain': 'pelvic_heavy',
  'abdominal cramps': 'cramps',
  'cramps': 'cramps',
  // "Muscle pain" has no dedicated id in Dashtan's catalog. In a menstrual-symptom context
  // this near-always means uterine/pelvic muscle cramping, which is exactly what 'cramps'
  // (گرفتگی عضلانی — literally "muscular cramping") means — a defensible, not a guessed, match.
  'muscle pain': 'cramps',
  'headache': 'headache',
  'backache': 'backache',
  'backaches': 'backache',
  'back pain': 'backache',
  'low back pain': 'backache',
  'bloating': 'bloating',
  'nausea': 'nausea',
  'fatigue': 'fatigue',
  'tender breasts': 'breast_tender',
  'breast tenderness': 'breast_tender',
  'breast sensitivity': 'breast_tender',
  'sore breasts': 'breast_tender',
  'insomnia': 'insomnia',
  'food cravings': 'food_craving',
  'cravings': 'food_craving',
  'dizziness': 'dizziness',
  'ovulation pain': 'ovulation_pain',
  'hot flashes': 'hot_flash',
};
const MYCAL_MOOD_MAP = {
  'angry': 'irritability',
  'irritable': 'irritability',
  'irritated': 'irritability',
  'anxious': 'anxiety',
  'stressed': 'anxiety',
  'tense': 'anxiety',
  'sad': 'depression',
  'depressed': 'depression',
  'blue': 'depression',
  'miserable': 'depression',
  'disappointed': 'depression',
  // Deliberately NOT mapped, even though they're common in real exports (seen: Horny, Bored,
  // Distrustful, Indifferent, Sleepy, Emotional): Dashtan has no libido/energy-valence/affect
  // catalog id that means the same thing, and forcing one would misrepresent the entry rather
  // than just omit it. These fall through to the unmapped path and are kept verbatim in that
  // day's notes instead of being guessed at.
};
// "Flow"/"Spotting" inside a Symptoms: line are NOT noise duplicating Period Starts/Ends —
// in real exports they also show up on days with NO surrounding Period Starts/Ends at all
// (breakthrough bleeding / spotting between confirmed periods, exactly the signal an
// irregular-cycle user needs). So these are handled specially as a flow-tier signal rather
// than ignored or treated as an unmapped symptom.
const FLOW_TIER_ORDER = ['spotting', 'light', 'medium', 'heavy'];
// 'spotting' (index 0) is only assigned when the item key is literally "spotting" — never
// via severity. 'Flow' events use indices 1-3 (light/medium/heavy) mapped from severity 1-3.
// parseSeverityGroups caps severity at 3, so: +→light, ++→medium, +++→heavy.
const flowTierFromSeverity = sev => FLOW_TIER_ORDER[Math.min(Math.max(sev, 1), 3)];
const maxFlowTier = (a, b) => {
  if (!a) return b; if (!b) return a;
  return FLOW_TIER_ORDER.indexOf(a) >= FLOW_TIER_ORDER.indexOf(b) ? a : b;
};

function classifyMyCalEvent(raw) {
  const str = raw.trim();
  if (str === 'Period Starts') return { type: 'periodStart' };
  if (str === 'Period Ends') return { type: 'periodEnd' };
  if (/^Intercourse/i.test(str)) {
    const protectedFlag = /without condom/i.test(str) ? false
      : /with condom/i.test(str) ? true : null;
    return { type: 'sex', protectedFlag };
  }
  let m;
  if ((m = /^Weight:\s*([\d.]+)\s*(kg|lb)?/i.exec(str))) return { type: 'weight', value: parseFloat(m[1]), unit: (m[2] || 'kg').toLowerCase() };
  if ((m = /^Temperature:\s*([\d.]+)\s*(℉|°F|F|℃|°C|C)?/.exec(str))) {
    // Case-sensitive on purpose: the Fahrenheit glyph ℉ has no ASCII "f" inside it, so a
    // case-insensitive substring test against the raw unit silently mis-detected it as
    // Celsius before this fix. Match the small fixed set of unit spellings explicitly instead.
    const unitRaw = m[2] || '';
    const isF = unitRaw === '℉' || /^°?F$/.test(unitRaw);
    return { type: 'temperature', value: parseFloat(m[1]), isF };
  }
  if (str.startsWith('Symptoms:')) return { type: 'symptoms', raw: str.slice(9) };
  if (str.startsWith('Moods:')) return { type: 'moods', raw: str.slice(6) };
  if (str.startsWith('Medicine:')) return { type: 'medicine', raw: str.slice(9) };
  if (str.startsWith('Note:')) return { type: 'note', raw: str.slice(5) };
  return { type: 'unknown', raw: str };
}

// "+++Flow,Acne,Pelvic pain,Spotting;++Abdominal cramps;" -> [{severity:3, items:[...]}, {severity:2, items:[...]}]
function parseSeverityGroups(raw) {
  return raw.split(';').map(s => s.trim()).filter(Boolean).map(seg => {
    const m = /^(\++)(.*)$/.exec(seg);
    const severity = m ? Math.min(m[1].length, 3) : 1;
    const body = m ? m[2] : seg;
    const items = body.split(',').map(s => s.trim()).filter(Boolean);
    return { severity, items };
  });
}

function parseMyCalendar(text) {
  const lines = String(text || '').split(/\r?\n/);
  const events = []; // {iso, event}
  let malformedLines = 0;

  // Free-text Note: entries can contain literal newlines — the export just breaks the line,
  // with no tab and no date on the continuation lines. A continuation line therefore has no
  // way to stand on its own; it belongs to whichever record most recently started. Track that
  // record and append to it, rather than counting every continuation line as malformed (which
  // silently threw away real user-written notes before this fix).
  let current = null;
  for (const line of lines) {
    if (!line.trim()) continue;
    const parts = line.split('\t');
    let dateStr, eventStr, isNewRecord = false;
    if (parts.length >= 3 && /^\d+$/.test(parts[0].trim())) {
      dateStr = parts[1]; eventStr = parts.slice(2).join('\t'); isNewRecord = true;
    } else if (parts.length === 2) {
      dateStr = parts[0]; eventStr = parts[1]; isNewRecord = true;
    }
    const iso = isNewRecord ? parseMyCalDate(dateStr) : null;
    if (isNewRecord && !iso && /^[A-Za-z]{3}[a-z]*\s+\d{1,2},\s*\d{4}$/.test(dateStr.trim())) {
      // A record whose date is shaped right but does not exist («Feb 31»): skip it, and do not glue
      // it or the lines after it onto the previous record (2026-11-14).
      malformedLines++; current = null; continue;
    }
    if (isNewRecord && iso && eventStr && eventStr.trim()) {
      current = { iso, event: eventStr.trim() };
      events.push(current);
    } else if (current) {
      // continuation of the previous record's free text (typically a Note:)
      current.event += '\n' + line.trim();
    } else {
      malformedLines++;
    }
  }

  // Pair Period Starts/Ends chronologically to build flow ranges. Sort first —
  // the source file is normally date-ordered but this makes pairing correct
  // even if it isn't.
  events.sort((a, b) => (a.iso < b.iso ? -1 : a.iso > b.iso ? 1 : 0));

  const days = {};
  const ensure = iso => { if (!days[iso]) days[iso] = {}; return days[iso]; };
  const unmapped = new Map(); // token -> count
  const bumpUnmapped = tok => unmapped.set(tok, (unmapped.get(tok) || 0) + 1);
  let periodsCount = 0, weightSkipped = 0, orphanEnds = 0;
  const sympDaysSeen = new Set(); // track unique ISO dates to avoid double-counting
  const flowFromSymptom = {}; // iso -> tier, reconciled against period ranges after the main loop

  let openStart = null;
  for (const { iso, event } of events) {
    const ev = classifyMyCalEvent(event);
    if (ev.type === 'periodStart') {
      openStart = iso; // a new Start before a matching End overrides an unterminated one
      continue;
    }
    if (ev.type === 'periodEnd') {
      if (openStart == null) { orphanEnds++; continue; }
      // My Calendar exports only start/end, no daily intensity — every day in the
      // range gets the same 'medium' flow. This is a deliberate, disclosed default
      // (surfaced in the import preview), not a guess dressed up as real data; the
      // user can edit any individual day afterward in DayEditor.
      let d = openStart;
      periodsCount++;
      while (true) {
        ensure(d).flow = 'medium';
        if (d >= iso) break; // >= instead of === so a malformed export (openStart > iso)
        d = nextISO(d);      // still terminates — overshoot breaks immediately
      }
      openStart = null;
      continue;
    }
    if (ev.type === 'sex') {
      ensure(iso).sex = { happened: true, protected: ev.protectedFlag };
      continue;
    }
    if (ev.type === 'weight') {
      weightSkipped++; // no weight field in Dashtan's schema — reported, not fabricated into notes
      continue;
    }
    if (ev.type === 'temperature') {
      const c = ev.isF ? (ev.value - 32) * 5 / 9 : ev.value;
      const rounded = Math.round(c * 100) / 100;
      // Only accept a plausible basal-body-temperature reading (matches sanitizeEntry's own
      // 30-45°C gate). A wildly out-of-range value is more likely a unit mixup than a real BBT,
      // so it's reported as unmapped rather than silently written (and silently dropped later).
      if (rounded >= 30 && rounded <= 45) {
        ensure(iso).bbt = rounded;
      } else {
        bumpUnmapped(t('importers.temperature.outOfRangeToken', { value: String(ev.value), unit: ev.isF ? '℉' : '℃' }));
      }
      continue;
    }
    if (ev.type === 'note') {
      const text = ev.raw.trim();
      if (text) {
        const entry = ensure(iso);
        entry.notes = entry.notes ? `${entry.notes}\n${text}` : text;
      }
      continue;
    }
    if (ev.type === 'symptoms' || ev.type === 'moods') {
      const map = ev.type === 'symptoms' ? MYCAL_SYMPTOM_MAP : MYCAL_MOOD_MAP;
      const groups = parseSeverityGroups(ev.raw);
      const entry = ensure(iso);
      let hadAny = false;
      for (const { severity, items } of groups) {
        for (const item of items) {
          const key = item.toLowerCase();
          if (ev.type === 'symptoms' && (key === 'flow' || key === 'spotting')) {
            const tier = key === 'spotting' ? 'spotting' : flowTierFromSeverity(severity);
            flowFromSymptom[iso] = maxFlowTier(flowFromSymptom[iso], tier);
            continue;
          }
          const id = map[key];
          if (id) {
            entry.symptoms = entry.symptoms || [];
            if (!entry.symptoms.includes(id)) entry.symptoms.push(id);
            entry.sympLevels = entry.sympLevels || {};
            entry.sympLevels[id] = Math.max(entry.sympLevels[id] || 0, severity);
            hadAny = true;
          } else {
            bumpUnmapped(item);
            entry.notes = entry.notes ? `${entry.notes}${t('importers.myCalendar.noteSeparator')}${item}` : t('importers.myCalendar.notImportedNote', { item });
          }
        }
      }
      if (hadAny) sympDaysSeen.add(iso);
      continue;
    }
    if (ev.type === 'medicine') {
      const meds = ev.raw.split(',').map(s => s.trim()).filter(Boolean);
      if (meds.length) {
        const entry = ensure(iso);
        const note = t('importers.myCalendar.medicineNote', { meds: meds.join(t('importers.myCalendar.listSeparator')) });
        entry.notes = entry.notes ? `${entry.notes}${t('importers.myCalendar.noteSeparator')}${note}` : note;
      }
      continue;
    }
    // unknown token type entirely
    bumpUnmapped(ev.raw);
  }

  // Reconcile per-day Flow/Spotting severity against the period-range fill above: a specific
  // logged tier is more accurate than the range's blind 'medium' default, so it wins even for
  // days inside a period. For days with a Flow/Spotting tag but no surrounding Period
  // Starts/Ends at all, this is what creates the entry in the first place (real breakthrough
  // bleeding / spotting the app would otherwise have dropped entirely).
  // The LAST Start with no End (2026-11-14): an export taken while she is bleeding has no End yet. It
  // was dropped, so her current cycle vanished and the import ended a cycle early. Its start day is
  // kept as a period day: the start is what the cycle arithmetic needs; the length is not invented.
  // (A Start overridden by a later Start stays dropped: two Starts days apart read as a correction.)
  if (openStart != null) { ensure(openStart).flow = 'medium'; periodsCount++; }

  for (const iso in flowFromSymptom) {
    ensure(iso).flow = flowFromSymptom[iso];
  }

  return {
    days,
    report: {
      periodsCount,
      daysWithSymptoms: sympDaysSeen.size,
      weightSkipped,
      malformedLines,
      orphanEnds,
      unmapped: [...unmapped.entries()].map(([token, count]) => ({ token, count })).sort((a, b) => b.count - a.count),
    },
  };
}

// Registry — one entry per supported source app. DataTab.jsx renders its picker
// from this list, so adding a future app (Clue, Flo, ...) is one new entry here,
// not a UI change.
const IMPORTERS = [
  { id: 'mycalendar', label: 'My Calendar', parse: parseMyCalendar },
];

export { IMPORTERS, parseMyCalendar };
