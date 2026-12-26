// «تحلیل کامل سیکل» — the full-analysis page opened from the Insights tab's red button
// (2026-10-16, Figma frames). It replaced the collapsed "تحلیل کامل" disclosure card.
//
// Layout follows the frames top to bottom: red info notes, 3-cycle tiles, the cycle-length bars
// with their average line, a shortest/average/longest tile row, the period-intensity area, the
// energy bars and the most-logged symptoms. The material the frames do not draw (BBT chart,
// symptom patterns, DRSP findings, cluster notes, the irregular-cycle guide) follows underneath,
// unchanged in content.
//
// Charts are HTML flex rows where possible so they follow the document direction for free: in
// RTL, day 1 and the oldest cycle sit on the right, as the frames draw them. The one SVG (the
// intensity area) is mirrored explicitly for the same reason.
//
// Every read is from `days` (displayDays) and `a` (analyze() over displayDays), so nothing here
// can surface a field the decoy view strips. Flow and energy are not stripped under decoy.
import React, { useState } from 'react';
import { addISO, diff, fmtDate, fmtMonth, isRtl, toLocaleDigits } from '../format.js';
import { canonSym, detectThermalShift } from '../engine.js';
import { IcoBattery, IcoBleeding, IcoChevronLeft, IcoDrop, IcoInfo, IcoThermo } from '../icons.jsx';
import { BBTChart, pickChartCycle } from '../components.jsx';
import { IrregularCycleGuide } from '../deferredPanels.jsx';
import { symptomLabel } from '../symptoms.jsx';
import { SYMPTOM_CLUSTER_NOTES, SYMPTOM_METABOLIC_NOTE, regularityLabel } from '../content.jsx';
import { T } from '../T.jsx';
import { t } from '../i18n.js';
import { summarizeCycleAccuracy } from '../cycle-accuracy.js';
import { DRSP_DOMAIN_LABEL_KEYS, DRSP_ITEMS, summarizeDrspItems } from '../drsp.jsx';

// Sensiplan's coverline is DEFINED as the maximum of the 6 clean readings before the rise, so a
// confirmation computed off fewer than 6 is weaker for a reason worth naming separately from an
// exception rule. The engine enforces the floor; this is only the number the caption reports.
const SENSIPLAN_BASELINE_READINGS = 6;

// Keyed by detectThermalShift's `rule`. The keys are LITERALS in the data rather than a dynamic
// t(`insights.bbtChart.rule${x}`) so test/i18n.test.js's scanner can still see them — the same
// reason symptoms.jsx carries `labelKey` instead of building the key at the call site.
// 'standard' is deliberately absent: the standard rule firing needs no explanation.
const SHIFT_RULE_NOTE_KEYS = {
  lowThirdValue: 'insights.bbtChart.ruleLowThird',
  transientDrop: 'insights.bbtChart.ruleTransientDrop',
};

const CYCLE_BARS_MAX = 12;          // the bar chart's history depth (was the same 12 before)
const CYCLE_BARS_MONTH_LABELS = 4;  // month names that fit side by side under the bars
const INTENSITY_PERIODS = 6;        // periods averaged into the intensity area
const INTENSITY_MAX_DAYS = 10;      // a longer bleed is drawn to day 10; the tail adds no shape
const TOP_SYMPTOMS_COUNT = 6;       // chips in «بیشترین علائم» (two rows in the frame)
const ENERGY_MAX = 5;               // ENERGY_LEVELS runs 1..5
const FLOW_LEVEL = { spotting: 1, light: 2, medium: 3, heavy: 4 };
const FLOW_MAX = 4;

const hasMucusLogged = (days, start, end) => {
  for (let d = start; d < end; d = addISO(d, 1)) if (typeof days[d]?.mucus === 'string') return true;
  return false;
};

const mean = values => values.reduce((s, v) => s + v, 0) / values.length;

// Mean flow tier on each period day (1-based index → tier, null where nothing was logged), across
// her last few real periods. A bleed that ended a pregnancy is not a period and is left out.
// Averaging ordinal tiers is a display heuristic, not a volume claim — the same one the summary
// tile «شدت قاعدگی» already uses for her latest period.
function periodIntensityByDay(a, days) {
  const skip = new Set(a.pregnancyEndBleedStarts || []);
  const periods = a.starts
    .map((start, i) => ({ start, len: a.lens?.[i] }))
    .filter(p => typeof p.len === 'number' && !skip.has(p.start))
    .slice(-INTENSITY_PERIODS);
  if (!periods.length) return [];
  const span = Math.min(INTENSITY_MAX_DAYS, Math.max(...periods.map(p => p.len)));
  const byDay = Array.from({ length: span }, (_, d) => periods
    .map(p => (d < p.len ? FLOW_LEVEL[days[addISO(p.start, d)]?.flow] : undefined))
    .filter(Boolean));
  return byDay.map(tiers => (tiers.length ? mean(tiers) : null));
}

// Mean logged energy (1..5) on each cycle day across every cycle she has logged. Each cycle is
// walked only up to the next period's start: a short cycle must not lend the next cycle's first
// days to its own day 27-30 (the old mood chart did, by walking a fixed length from every start).
function energyByCycleDay(a, days) {
  const length = a.cycleLength;
  const byDay = Array.from({ length }, () => []);
  a.starts.forEach((start, i) => {
    const next = a.starts[i + 1];
    const own = next ? Math.min(length, diff(start, next)) : length;
    for (let cd = 0; cd < own; cd++) {
      const energy = days[addISO(start, cd)]?.energy;
      if (typeof energy === 'number') byDay[cd].push(energy);
    }
  });
  return byDay.map(values => (values.length ? mean(values) : null));
}

function topSymptoms(days) {
  const counts = {};
  Object.values(days).forEach(d => {
    [...(d.symptoms || []), ...(d.pmsSymptoms || []), ...(d.postSymptoms || [])]
      .forEach(id => { counts[id] = (counts[id] || 0) + 1; });
  });
  // Ties by id (2026-10-22): otherwise they fell in the order days were first written, so the same
  // history could show different chips after a restore, and the native ports could not match it.
  return Object.entries(counts).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0)).slice(0, TOP_SYMPTOMS_COUNT).map(([id]) => id);
}

// How wrong this engine's own predictions have been for her (2026-09-21). Three states, and the
// copy for each is about THE APP's accuracy, never her regularity. While a confirmed thermal shift
// anchors the prediction, summarizeCycleAccuracy scores a different estimator than the one in use,
// so that row names the estimator and makes no accuracy claim. cycleHeadline.js's accuracy floor
// splits on the same condition; if this condition changes, that one changes with it.
function accuracyNote(a) {
  const accuracy = summarizeCycleAccuracy(a.cycleIntervals);
  if (!accuracy.enoughData) return { title: t('insights.accuracy.learningTitle'), sub: t('insights.accuracy.learningSub') };
  if (!a.predictionPending) return { title: t('insights.accuracy.anchoredTitle'), sub: t('insights.accuracy.anchoredSub', { days: accuracy.meanAbsError, count: accuracy.meanAbsError }) };
  if (!accuracy.canPredict) return { title: t('insights.accuracy.unreliableTitle'), sub: t('insights.accuracy.unreliableSub', { days: accuracy.meanAbsError, count: accuracy.meanAbsError }) };
  return { title: t('insights.accuracy.title', { days: accuracy.meanAbsError, count: accuracy.meanAbsError }), sub: t('insights.accuracy.sub', { count: accuracy.cycles, tight: accuracy.withinTight }) };
}

// Same compact text toggle as the one in components.jsx (a plain text button, no icon), so
// tap-to-expand content reads consistently across the app.
function ExpandToggle({ open, onToggle, openLabel, closedLabel }) {
  const resolvedOpen = openLabel || t('insights.action.less');
  const resolvedClosed = closedLabel || t('insights.action.more');
  return (
    <button type="button" onClick={onToggle} aria-expanded={open}
      style={{ fontSize: 12, color: 'var(--signal)', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'var(--fa)', padding: 0 }}>
      {open ? resolvedOpen : resolvedClosed}
    </button>
  );
}

function AnalysisNote({ children }) {
  return (
    <div className="analysis-note" role="note">
      <IcoInfo size={16} aria-hidden="true"/>
      <div>{children}</div>
    </div>
  );
}

function SectionHead({ Icon, color, children }) {
  return (
    <div className="analysis-head" role="heading" aria-level="2">
      {Icon && <Icon size={22} color={color} aria-hidden="true"/>}
      <span>{children}</span>
    </div>
  );
}

// tiles: [{ value, unit, numeric }]
function TileRow({ tiles }) {
  return (
    <div className="analysis-tiles">
      {tiles.map(({ value, unit, numeric }) => (
        <div className="analysis-tile" key={unit}>
          <div className={numeric ? 'analysis-tile-val num' : 'analysis-tile-val analysis-tile-val-text'}>{numeric ? toLocaleDigits(value) : value}</div>
          <div className="analysis-tile-unit">{unit}</div>
        </div>
      ))}
    </div>
  );
}

// Cycle lengths as pill bars over a zero baseline, her average as the red line (frame 2). Tapping
// a bar opens that cycle's dates and lengths — the detail CycleHistoryChart used to give.
function CycleBars({ rows, avgLen, calSystem, days, onLogDay }) {
  const [activeIdx, setActiveIdx] = useState(null);
  const maxLen = Math.max(avgLen, ...rows.map(r => r.cycleLen));
  const heightPct = len => (len / maxLen) * 100;
  const active = activeIdx != null ? rows[activeIdx] : null;
  // Every bar names its month while they fit, then every second or third, always the newest one.
  const monthStep = Math.ceil(rows.length / CYCLE_BARS_MONTH_LABELS);
  const showsMonth = i => (rows.length - 1 - i) % monthStep === 0;
  return (
    <>
      <div className="cycle-bars" role="group" aria-label={t('cycleHistoryChart.svg.ariaLabel', { avg: avgLen, count: avgLen })}>
        <div className="cycle-bars-plot">
          <span className="cycle-bars-avg" style={{ bottom: heightPct(avgLen) + '%' }} aria-hidden="true"/>
          {rows.map((r, i) => (
            <button type="button" key={r.start} className={'cycle-bar' + (activeIdx === i ? ' on' : '')}
              aria-pressed={activeIdx === i}
              aria-label={t('cycleHistoryChart.bar.ariaLabel', { index: i + 1, days: r.cycleLen, count: r.cycleLen })}
              onClick={() => setActiveIdx(idx => (idx === i ? null : i))}>
              <span className="cycle-bar-fill" style={{ height: heightPct(r.cycleLen) + '%' }}/>
            </button>
          ))}
        </div>
        <div className="cycle-bars-labels" aria-hidden="true">
          {rows.map(r => <span key={r.start} className="num">{toLocaleDigits(r.cycleLen)}</span>)}
        </div>
        <div className="cycle-bars-months" aria-hidden="true">
          {rows.map((r, i) => <span key={r.start}>{showsMonth(i) ? fmtMonth(r.start, calSystem) : ''}</span>)}
        </div>
      </div>
      {active && (
        <div className="cycle-bars-detail">
          <div className="cycle-bars-detail-head">
            <span className="num">{t('cycleHistoryChart.detail.dateRange', { from: fmtDate(active.start, calSystem, { withYear: true }), to: fmtDate(addISO(active.start, active.cycleLen), calSystem, { withYear: true }) })}</span>
            <button type="button" className="cycle-bars-detail-close" onClick={() => setActiveIdx(null)} aria-label={t('cycleHistoryChart.detail.closeAriaLabel')}>×</button>
          </div>
          <T id="cycleHistoryChart.detail.cycleLength" values={{ n: <span className="num">{toLocaleDigits(active.cycleLen)}</span>, count: active.cycleLen }}/> ·{' '}
          <T id="cycleHistoryChart.detail.periodLength" values={{ n: <span className="num">{toLocaleDigits(active.periodLen)}</span>, count: active.periodLen }}/>
          {onLogDay && days?.[active.start]?.noMissedPeriod === true && (
            <div className="cycle-bars-detail-confirmed">
              {t('cycleHistoryChart.detail.lengthConfirmed')}{' '}
              <button type="button" className="linkbtn" onClick={() => onLogDay(active.start, { noMissedPeriod: false })}>
                {t('cycleHistoryChart.detail.undoLengthConfirmed')}
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}

// Smooth area through the per-day means (frame 3, «شدت»). Missing days are bridged by the curve
// rather than dropped to zero: an unlogged day is not a dry day.
function IntensityArea({ values }) {
  const W = 300, H = 110, TOP = 6;
  const pts = values
    .map((v, i) => (v == null ? null : { x: values.length === 1 ? W / 2 : (i / (values.length - 1)) * W, y: H - (v / FLOW_MAX) * (H - TOP) }))
    .filter(Boolean);
  let line = `M${pts[0].x},${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const p0 = pts[i - 1], p1 = pts[i], mx = (p0.x + p1.x) / 2;
    line += ` C${mx},${p0.y} ${mx},${p1.y} ${p1.x},${p1.y}`;
  }
  const area = `${line} L${pts[pts.length - 1].x},${H} L${pts[0].x},${H} Z`;
  return (
    <div className="analysis-chart">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="intensity-svg"
        style={isRtl() ? { transform: 'scaleX(-1)' } : undefined}
        role="img" aria-label={t('insights.analysis.intensityAria')}>
        <path d={area} fill="var(--signal)"/>
      </svg>
      <div className="analysis-axis">
        <span className="num">{toLocaleDigits(1)}</span>
        <span className="num">{toLocaleDigits(values.length)}</span>
      </div>
    </div>
  );
}

// One pill per cycle day (frame 3, «انرژی»); a day with no energy logged keeps its slot, empty.
function EnergyBars({ values }) {
  const mid = Math.round(values.length / 2);
  return (
    <div className="analysis-chart">
      <div className="energy-bars" role="img" aria-label={t('insights.analysis.energyAria')}>
        {values.map((v, i) => (
          <span key={i} className="energy-bar-slot">
            {v != null && <span className="energy-bar" style={{ height: (v / ENERGY_MAX) * 100 + '%' }}/>}
          </span>
        ))}
      </div>
      <div className="analysis-axis">
        <span className="num">{toLocaleDigits(1)}</span>
        <span className="num">{toLocaleDigits(mid)}</span>
        <span className="num">{toLocaleDigits(values.length)}</span>
      </div>
    </div>
  );
}

function TrendSentence({ a }) {
  const from = <b className="num">{toLocaleDigits(a.cycleTrend.olderAvg)}</b>;
  const to = <b className="num">{toLocaleDigits(a.cycleTrend.newerAvg)}</b>;
  if (a.cycleTrend.dir === 'shortening') return <T id="insights.trend.shortening" values={{ from, to, count: a.cycleTrend.newerAvg }}/>;
  if (a.cycleTrend.dir === 'lengthening') return <T id="insights.trend.lengthening" values={{ from, to, count: a.cycleTrend.newerAvg }}/>;
  return <T id={a.regularity === 'irregular' ? 'insights.trend.stableIrregular' : 'insights.trend.stable'} values={{ avg: to, count: a.cycleTrend.newerAvg }}/>;
}

function BbtSection({ days, calSystem, cyc }) {
  const sh = detectThermalShift(days, cyc.start, cyc.end);
  // Which of Sensiplan's three confirmation paths actually fired: an exception is a property of
  // THIS cycle's curve, a thin baseline is a property of how much she logged — named separately.
  const shiftRuleNoteKey = sh ? SHIFT_RULE_NOTE_KEYS[sh.rule] ?? null : null;
  const thinBaselineCount = sh && sh.baselineDates && sh.baselineDates.length < SENSIPLAN_BASELINE_READINGS ? sh.baselineDates.length : null;
  return (
    <section className="analysis-section">
      <SectionHead Icon={IcoThermo} color="var(--signal)">{t('insights.bbtChart.title')}</SectionHead>
      <div className="subnote" style={{ marginBottom: 10 }}>{t('insights.bbtChart.cycleStart', { date: fmtDate(cyc.start, calSystem, { withYear: true }) })}</div>
      <BBTChart days={days} start={cyc.start} end={cyc.end}/>
      <div className="subnote" style={{ marginTop: 10 }}>
        {sh
          ? t('insights.bbtChart.shiftConfirmedNote', { strength: sh.strength === 'clear' ? t('insights.bbtChart.shiftConfirmedClear') : t('insights.bbtChart.shiftConfirmedWeak') })
          : t('insights.bbtChart.shiftPendingNote')}
        {shiftRuleNoteKey && <><br/>{t(shiftRuleNoteKey)}</>}
        {thinBaselineCount != null && <><br/>{t('insights.bbtChart.ruleThinBaseline', { count: thinBaselineCount })}</>}
        {hasMucusLogged(days, cyc.start, cyc.end) && <><br/>{t('insights.bbtChart.mucusHint')}</>}
      </div>
    </section>
  );
}

// Symptom patterns — derived from real bleed dates across ≥2 completed cycles. Premenstrual,
// mid-cycle and "recurring, not cycle-linked" come from rate-in-window comparison, never from a
// single occurrence or predicted cycle-day math.
function SymptomPatternSection({ patterns }) {
  const [tipOpen, setTipOpen] = useState({}); // per-symptom-id toggle for the metabolic-explainer boxes
  const prem = patterns.filter(p => p.pattern === 'premenstrual');
  const mid = patterns.filter(p => p.pattern === 'midcycle');
  const recur = patterns.filter(p => p.pattern === 'recurring');
  const metaFor = id => { const k = SYMPTOM_METABOLIC_NOTE[id]; return k ? t(k) : ''; };
  return (
    <section className="analysis-section">
      <SectionHead>{t('insights.symptomPattern.title')}</SectionHead>
      <p className="note" style={{ marginTop: 0, marginBottom: 14 }}>{t('insights.symptomPattern.note')}</p>

      {prem.length > 0 && <>
        <div className="section-title" style={{ marginBottom: 10 }}>{t('insights.symptomPattern.premTitle')}</div>
        {prem.map(({ id, cycles, premMean }) => {
          const meta = metaFor(id);
          const pct = Math.max(8, Math.round(premMean * 100));
          const open = !!tipOpen[id];
          return (
            <div key={id} style={{ marginBottom: 18 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                <span style={{ fontWeight: 500 }}>{symptomLabel(id)}</span>
                <span style={{ fontSize: 12, color: 'var(--text-dim)' }} className="num">{t('insights.symptomPattern.inCycles', { count: cycles })}</span>
              </div>
              <div className="analysis-meter"><div style={{ width: pct + '%', background: 'var(--signal)' }}/></div>
              {meta && (
                <>
                  <ExpandToggle open={open} onToggle={() => setTipOpen(m => ({ ...m, [id]: !m[id] }))} openLabel={t('insights.symptomPattern.toggleOpen')} closedLabel={t('insights.symptomPattern.toggleClose')}/>
                  {open && <div className="analysis-box" style={{ marginTop: 8 }}>{meta}</div>}
                </>
              )}
            </div>
          );
        })}
      </>}

      {mid.length > 0 && <>
        <div className="section-title" style={{ margin: '18px 0 8px' }}>{t('insights.symptomPattern.midTitle')}</div>
        <p className="note" style={{ marginTop: 0, marginBottom: 10 }}>{t('insights.symptomPattern.midNote')}</p>
        {mid.map(({ id, cycles }) => (
          <div key={id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 10 }}>
            <span style={{ fontWeight: 500 }}>{symptomLabel(id)}</span>
            <span style={{ fontSize: 12, color: 'var(--text-dim)' }} className="num">{t('insights.symptomPattern.inCycles', { count: cycles })}</span>
          </div>
        ))}
      </>}

      {recur.length > 0 && <>
        <div className="section-title" style={{ margin: '18px 0 8px' }}>{t('insights.symptomPattern.recurringTitle')}</div>
        <p className="note" style={{ marginTop: 0, marginBottom: 10 }}>{t('insights.symptomPattern.recurringNote')}</p>
        {recur.map(({ id, cycles }) => (
          <div key={id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 10 }}>
            <span style={{ fontWeight: 500 }}>{symptomLabel(id)}</span>
            <span style={{ fontSize: 12, color: 'var(--text-dim)' }} className="num">{t('insights.symptomPattern.inCycles', { count: cycles })}</span>
          </div>
        ))}
      </>}

      {/* Every symptom is 'insufficient' (2026-11-24): say so, rather than a heading over nothing. */}
      {prem.length === 0 && mid.length === 0 && recur.length === 0 &&
        <p className="note" style={{ marginTop: 0, marginBottom: 0 }}>{t('insights.symptomPattern.notYetNote')}</p>}
    </section>
  );
}

// DRSP/C-PASS findings. Only ever rendered when drspEnabled; summarizeDrspItems is a pure join
// against the catalog over a.drspItems, which App computes from displayDays (drsp stripped under
// decoy), so this stays decoy-safe.
function DrspSection({ summaries, lastSpan }) {
  const pattern = summaries.filter(s => s.state === 'pattern');
  // 'persistent' — severe but never fully clearing after menses. Its own bucket: routing it into
  // "no pattern" was the exact false-reassurance bug. Describes the record only, names no condition.
  const persistent = summaries.filter(s => s.state === 'persistent');
  const noPattern = summaries.filter(s => s.state === 'no-pattern');
  const anyInsufficient = summaries.some(s => s.state === 'insufficient');
  // A domain with any flagged item is not listed as clear (2026-09-30).
  const flaggedDomains = new Set([...pattern, ...persistent].map(s => s.domain));
  const clearDomains = [...new Set(noPattern.map(s => s.domain))].filter(d => !flaggedDomains.has(d));

  if (!pattern.length && !persistent.length && !noPattern.length) {
    return (
      <section className="analysis-section analysis-box">
        <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', marginBottom: 6 }}>{t('insights.drsp.moreDetailsTitle')}</div>
        <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7 }}>{t('insights.drsp.moreDetailsBody')}</div>
        {/* Task 22: concrete day-count progress for the current/most-recent span. Numbers go to
            t() raw (auto-localized digits, never pre-wrapped). */}
        {lastSpan && !lastSpan.adherent && (
          <div className="num" style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7, marginTop: 8 }}>
            {t('insights.drsp.progressPrem', { rated: lastSpan.premRatedDays, required: lastSpan.premRequired, count: lastSpan.premRequired })}
            {' '}
            {t('insights.drsp.progressPost', { rated: lastSpan.postRatedDays, required: lastSpan.postRequired, count: lastSpan.postRequired })}
          </div>
        )}
      </section>
    );
  }

  const listSep = isRtl() ? '، ' : ', ';
  return (
    <section className="analysis-section">
      <SectionHead>{t('insights.drsp.title')}</SectionHead>
      <p className="note" style={{ marginTop: 0, marginBottom: 14 }}>{t('insights.drsp.note')}</p>
      {/* Safety line (2026-09-29): a premenstrual pattern in DRSP means she has rated
          hopelessness / loss of control / depressed mood as severe on some days, and PMDD
          carries raised suicidality. Shown with any pattern or persistent item. */}
      {(pattern.length > 0 || persistent.length > 0) && (
        <div className="note" role="note" style={{ marginTop: 0, marginBottom: 14, padding: '10px 12px', border: '1px solid var(--line)', borderRadius: 8, lineHeight: 1.8 }}>
          {t('insights.drsp.safetyNote')}
        </div>
      )}

      {pattern.map(({ n, labelKey, passed, evaluated }) => (
        <div key={'drsp-' + n} style={{ marginBottom: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
            <span style={{ fontWeight: 500 }}>{t(labelKey)}</span>
            <span style={{ fontSize: 12, color: 'var(--text-dim)' }} className="num">{t('insights.drsp.patternCount', { passed: passed, evaluated: toLocaleDigits(evaluated), count: passed })}</span>
          </div>
          <div className="analysis-meter"><div style={{ width: Math.max(8, Math.round(passed / evaluated * 100)) + '%', background: 'var(--signal)' }}/></div>
        </div>
      ))}

      {persistent.map(({ n, labelKey, persistent: count, evaluated }) => (
        <div key={'drsp-persist-' + n} style={{ marginBottom: 18 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
            <span style={{ fontWeight: 500 }}>{t(labelKey)}</span>
            <span style={{ fontSize: 12, color: 'var(--text-dim)' }} className="num">{t('insights.drsp.persistentCount', { persistent: toLocaleDigits(count), evaluated: evaluated, count: evaluated })}</span>
          </div>
          <div className="analysis-meter"><div style={{ width: Math.max(8, Math.round(count / evaluated * 100)) + '%', background: 'var(--warning)' }}/></div>
        </div>
      ))}

      {persistent.length > 0 && (
        <p className="note" style={{ marginTop: pattern.length > 0 ? 10 : 0, marginBottom: noPattern.length > 0 ? 10 : 0 }}>
          {t('insights.drsp.persistentAdvice')}
        </p>
      )}

      {clearDomains.length > 0 && (
        <p className="note" style={{ marginTop: (pattern.length > 0 || persistent.length > 0) ? 10 : 0, marginBottom: 0 }}>
          {t('insights.drsp.noPatternSummary', { domains: clearDomains.map(d => (DRSP_DOMAIN_LABEL_KEYS[d] ? t(DRSP_DOMAIN_LABEL_KEYS[d]) : d)).join(listSep) })}
        </p>
      )}

      {noPattern.map(({ n, labelKey, typicalPremLevel, typicalPostLevel, typicalPremRatedDays, typicalPostRatedDays }) => (
        <div key={'drsp-nopattern-' + n} style={{ marginTop: 10 }}>
          <p className="note" style={{ margin: 0 }}>
            {t('insights.drsp.noPatternItem', { name: t(labelKey), premLevel: t(typicalPremLevel.labelKey), postLevel: t(typicalPostLevel.labelKey) })}
          </p>
          <p className="note" style={{ fontSize: 11, margin: '2px 0 0' }}>
            {t('insights.drsp.noPatternBasis', { premDays: typicalPremRatedDays, postDays: typicalPostRatedDays, count: typicalPremRatedDays })}
          </p>
        </div>
      ))}

      {anyInsufficient && <p className="note" style={{ marginTop: 10, marginBottom: 0 }}>{t('insights.drsp.insufficient')}</p>}
    </section>
  );
}

function ClusterNotes({ patterns }) {
  const loggedIds = new Set(patterns.map(p => p.id));
  const matches = SYMPTOM_CLUSTER_NOTES.filter(c => c.symptomIds.filter(id => loggedIds.has(id)).length >= 2);
  if (!matches.length) return null;
  return (
    <section className="analysis-section">
      {matches.map(c => (
        <div key={c.key} className="analysis-box" style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)', marginBottom: 6 }}>{t(c.labelKey)}</div>
          <div style={{ fontSize: 12, color: 'var(--text-dim)', lineHeight: 1.7 }}>{t(c.textKey)}</div>
        </div>
      ))}
    </section>
  );
}

// A cycle the engine sets aside as a probable missed log (engine.js detectSkippedIntervals) is
// ASKED about rather than silently decided (2026-10-28). "Yes" only explains what to log: the split
// happens when she logs that period. "No" writes `noMissedPeriod` on the cycle's start, which
// returns the cycle to her statistics; the cycle's bar detail carries the undo.
function SkippedCycleQuestion({ cycle, calSystem, onLogDay }) {
  const [saidYes, setSaidYes] = useState(false);
  return (
    <section className="analysis-section skipped-cycle-question" data-cycle-start={cycle.start}>
      <SectionHead>{t('insights.skippedCycle.title')}</SectionHead>
      <p className="skipped-cycle-text">
        {t('insights.skippedCycle.text', { from: fmtDate(cycle.start, calSystem, { withYear: true }), days: cycle.length, multiple: cycle.multiple, count: cycle.length })}
      </p>
      {saidYes
        ? <p className="skipped-cycle-text">{t('insights.skippedCycle.yesHint')}</p>
        : (
          <div className="skipped-cycle-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setSaidYes(true)}>{t('insights.skippedCycle.yes')}</button>
            <button type="button" className="btn btn-ghost" onClick={() => onLogDay(cycle.start, { noMissedPeriod: true })}>{t('insights.skippedCycle.no')}</button>
          </div>
        )}
    </section>
  );
}

function CycleAnalysis({ a, days, calSystem, drspEnabled, onBack, onLogDay }) {
  // Last three COMPLETED real cycles (engine `cycles`): a pregnancy or a pill bleed is not a cycle.
  const completed = (a.cycles || []).filter(c => c.cycleLen != null);
  // An unanswered skip-looking cycle is set aside here as in the engine's statistics (2026-10-31);
  // the bars still show it, and the question below asks about it.
  const unconfirmedStarts = new Set((a.unconfirmedSkippedCycles || []).map(c => c.start));
  const last3 = completed.filter(c => !unconfirmedStarts.has(c.start)).slice(-3);
  const last3Periods = last3.filter(c => c.periodLen != null);
  const avg3CL = last3.length ? Math.round(mean(last3.map(c => c.cycleLen))) : null;
  const avg3PL = last3Periods.length ? Math.round(mean(last3Periods.map(c => c.periodLen))) : null;
  const barRows = completed.slice(-CYCLE_BARS_MAX);
  const barLens = barRows.map(r => r.cycleLen);

  const intensity = periodIntensityByDay(a, days);
  const intensityPoints = intensity.filter(v => v != null).length;
  const energy = energyByCycleDay(a, days);
  const symptomIds = topSymptoms(days);
  const accuracy = accuracyNote(a);
  const cyc = pickChartCycle(a, days); // null when she has never logged a temperature
  // «N of the last cycles had a thermal shift» only means something to someone taking her
  // temperature; for everyone else it read as «0 ovulations» (2026-10-16).
  const showOvulatory = a.priorCycles >= 2 && cyc != null;

  // Once DRSP has judged a symptom prospectively, its chip-pattern twin is not shown (2026-09-30):
  // the two data sources described the same symptom with two different counts.
  const drspSummaries = drspEnabled ? summarizeDrspItems(a.drspItems) : [];
  const drspJudgedChipIds = new Set(drspSummaries
    .filter(s => s.state === 'pattern' || s.state === 'persistent' || s.state === 'no-pattern')
    .map(s => DRSP_ITEMS.find(it => it.n === s.n)?.id).filter(Boolean));
  const chipPatterns = (a.symptomPatterns || []).filter(p => !drspJudgedChipIds.has(canonSym(p.id)));
  const lastDrspSpan = a.drspSpans && a.drspSpans.length ? a.drspSpans[a.drspSpans.length - 1] : null;

  return (
    <div className="insights-page analysis-page">
      <div className="analysis-title-row">
        <button type="button" className="analysis-back-btn" onClick={onBack} aria-label={t('insights.analysis.backAria')}>
          <IcoChevronLeft size={22} aria-hidden="true"/>
        </button>
        <h1 className="analysis-title">{t('insights.fullAnalysis.title')}</h1>
      </div>

      {(a.cycleTrend || showOvulatory) && (
        <AnalysisNote>
          {a.cycleTrend && <TrendSentence a={a}/>}
          {a.cycleTrend && showOvulatory && <br/>}
          {showOvulatory && t('insights.cycleTrends.priorOvulatorySummary', { prior: a.priorCycles, ovulatory: a.ovulatoryCycles, count: a.priorCycles })}
        </AnalysisNote>
      )}

      {last3.length >= 2 && (
        <section className="analysis-section">
          <SectionHead>{t('insights.summary3Cycles.title')}</SectionHead>
          <TileRow tiles={[
            { value: avg3CL, unit: t('insights.summary3Cycles.unitCycle'), numeric: true },
            { value: avg3PL ?? '—', unit: t('insights.summary3Cycles.unitPeriod'), numeric: avg3PL != null },
            { value: regularityLabel(a.regularity), unit: t('insights.summary3Cycles.unitRegularity'), numeric: false },
          ]}/>
        </section>
      )}

      {barRows.length >= 2 && (
        <section className="analysis-section">
          <SectionHead Icon={IcoDrop} color="var(--signal)">{t('insights.cycleLength.title')}</SectionHead>
          <CycleBars rows={barRows} avgLen={a.cycleLength} calSystem={calSystem} days={days} onLogDay={onLogDay}/>
          <TileRow tiles={[
            { value: Math.min(...barLens), unit: t('insights.analysis.shortestUnit'), numeric: true },
            { value: a.cycleLength, unit: t('insights.analysis.averageUnit'), numeric: true },
            { value: Math.max(...barLens), unit: t('insights.analysis.longestUnit'), numeric: true },
          ]}/>
        </section>
      )}

      {onLogDay && [...(a.unconfirmedSkippedCycles || [])].reverse().map(c => (
        <SkippedCycleQuestion key={c.start} cycle={c} calSystem={calSystem} onLogDay={onLogDay}/>
      ))}

      <AnalysisNote><b>{accuracy.title}</b><br/>{accuracy.sub}</AnalysisNote>

      {intensityPoints >= 2 && (
        <section className="analysis-section">
          <SectionHead Icon={IcoBleeding} color="var(--signal)">{t('insights.summary.periodIntensityLabel')}</SectionHead>
          <IntensityArea values={intensity}/>
        </section>
      )}

      {energy.some(v => v != null) && (
        <section className="analysis-section">
          <SectionHead Icon={IcoBattery} color="var(--signal)">{t('insights.analysis.energyTitle')}</SectionHead>
          <EnergyBars values={energy}/>
        </section>
      )}

      {symptomIds.length > 0 && (
        <section className="analysis-section">
          <SectionHead>{t('insights.analysis.topSymptomsTitle')}</SectionHead>
          <div className="analysis-chips">
            {symptomIds.map(id => <span key={id} className="analysis-chip">{symptomLabel(id)}</span>)}
          </div>
        </section>
      )}

      {cyc && <BbtSection days={days} calSystem={calSystem} cyc={cyc}/>}
      {chipPatterns.length > 0 && <SymptomPatternSection patterns={chipPatterns}/>}
      {drspEnabled && drspSummaries.length > 0 && <DrspSection summaries={drspSummaries} lastSpan={lastDrspSpan}/>}
      {a.symptomPatterns && a.symptomPatterns.length > 0 && <ClusterNotes patterns={a.symptomPatterns}/>}
      <IrregularCycleGuide developmentallyNormal={a.developmentallyNormal}/>
    </div>
  );
}

export { CycleAnalysis, periodIntensityByDay, energyByCycleDay, topSymptoms };
