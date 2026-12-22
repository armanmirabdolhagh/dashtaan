// src/calendarMonth.js — which month the calendar shows, and where prev/next go (2026-09-25).
// Expectations come from ICU (Intl) and plain Date arithmetic, never from the module's own helpers.
const test = require('node:test');
const assert = require('node:assert/strict');

const load = () => import('../src/calendarMonth.js');
const fmtH = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' });
const icuHijri = iso => { const p = Object.fromEntries(fmtH.formatToParts(new Date(iso + 'T00:00:00Z')).map(x => [x.type, x.value])); return [parseInt(p.year), +p.month, +p.day]; };
const isoOf = t => new Date(t).toISOString().slice(0, 10);
const days = (from, to) => { const out = []; for (let t = Date.parse(from + 'T00:00:00Z'); t <= Date.parse(to + 'T00:00:00Z'); t += 864e5) out.push(isoOf(t)); return out; };

test('every calendar OPENS on the month holding today, on every day of two years', async () => {
  // Negative control: the pre-2026-09-24 sample (the Gregorian 15th of the month holding the Jalali
  // 15th) fails the Gregorian case on ~114 days a year.
  const { monthView } = await load();
  const { jalali } = await import('../src/format.js');
  const bad = [];
  for (const today of days('2026-01-01', '2027-12-31')) {
    const [vy, vm] = jalali.g2j(...today.split('-').map(Number));
    for (const calSystem of ['jalali', 'gregorian', 'hijri']) {
      const v = monthView({ calSystem, vy, vm, vNative: null, today });
      const hit = Array.from({ length: v.total }, (_, i) => v.cellIso(i + 1)).includes(today);
      if (!hit) bad.push(`${calSystem} ${today}`);
    }
  }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length} opening days miss today`);
});

test('every column label names the weekday of the dates in that column, in all three calendars', async () => {
  // Negative control (run): using weekdayNames() unrotated fails Gregorian and Hijri on every day.
  const { monthView, toGridWeekdays } = await load();
  const { jalali, weekdayNames, getLocale } = await import('../src/format.js');
  const { t } = await import('../src/i18n.js');
  const narrow = new Intl.DateTimeFormat(getLocale(), { calendar: 'gregory', weekday: 'narrow', timeZone: 'UTC' });
  const jalaliNarrow = iso => t(`weekday.jalali.${(new Date(iso + 'T00:00:00Z').getUTCDay() + 1) % 7}`);
  const bad = [];
  for (const today of ['2026-09-24', '2027-03-21', '2028-02-29']) {
    const [vy, vm] = jalali.g2j(...today.split('-').map(Number));
    for (const calSystem of ['jalali', 'gregorian', 'hijri']) {
      const v = monthView({ calSystem, vy, vm, vNative: null, today });
      const labels = toGridWeekdays(v.kind, weekdayNames(v.kind));
      for (let d = 1; d <= 7; d++) {
        const iso = v.cellIso(d);
        const want = v.kind === 'jalali' ? jalaliNarrow(iso) : narrow.format(new Date(iso + 'T00:00:00Z'));
        if (labels[(v.firstDow + d - 1) % 7] !== want) bad.push(`${calSystem} ${iso}`);
      }
    }
  }
  assert.deepEqual(bad.slice(0, 5), [], `${bad.length} columns carry another weekday's label`);
});

test('the Gregorian grid starts on Sunday, Jalali and Hijri on Saturday', async () => {
  // 2026-12-22. Negative control (run): weekStart() returning 6 for every kind fails the
  // Gregorian half on every month; the label test above cannot see this, it only checks that labels
  // and columns agree.
  const { monthView, weekStart } = await load();
  const { jalali } = await import('../src/format.js');
  const dowOfColumn0 = v => (new Date(v.firstIso + 'T00:00:00Z').getUTCDay() - v.firstDow + 7) % 7;
  for (const today of ['2026-09-24', '2026-12-21', '2027-03-21', '2028-02-29']) {
    const [vy, vm] = jalali.g2j(...today.split('-').map(Number));
    for (const [calSystem, want] of [['gregorian', 0], ['jalali', 6], ['hijri', 6]]) {
      const v = monthView({ calSystem, vy, vm, vNative: null, today });
      assert.equal(weekStart(v.kind), want, `${calSystem} weekStart`);
      assert.equal(dowOfColumn0(v), want, `${calSystem} ${today} column 0`);
    }
  }
});

test('every cell is the date its number says, in all three calendars', async () => {
  // Negative control: the old per-loop `jalali.j2g(vy,vm,d)` mapping fails every Hijri cell.
  const { monthView } = await load();
  const { jalali } = await import('../src/format.js');
  for (const today of ['2026-09-24', '2027-03-21', '2028-02-29']) {
    const [vy, vm] = jalali.g2j(...today.split('-').map(Number));
    const h = monthView({ calSystem: 'hijri', vy, vm, vNative: null, today });
    for (let d = 1; d <= h.total; d++) assert.deepEqual(icuHijri(h.cellIso(d)).slice(1), [h.month, d], `hijri ${today} day ${d}`);
    const g = monthView({ calSystem: 'gregorian', vy, vm, vNative: null, today });
    for (let d = 1; d <= g.total; d++) assert.equal(g.cellIso(d), `${g.year}-${String(g.month).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    const j = monthView({ calSystem: 'jalali', vy, vm, vNative: null, today });
    for (let d = 1; d <= j.total; d++) assert.deepEqual(jalali.g2j(...j.cellIso(d).split('-').map(Number)), [vy, vm, d]);
    assert.equal(g.firstDow, new Date(g.year, g.month - 1, 1).getDay(), 'Sunday-first column of day 1');
    assert.equal(j.firstDow, (new Date(...j.firstIso.split('-').map((n, i) => i === 1 ? n - 1 : +n)).getDay() + 1) % 7, 'Saturday-first column of day 1');
  }
});

test('prev/next step exactly one month in the calendar on screen, 60 steps each way, never skipping', async () => {
  // Negative control: stepping the Jalali cursor in Hijri mode (the pre-2026-09-24 behaviour)
  // skips a Hijri month about every two and a half years.
  const { monthView, stepMonth } = await load();
  const { jalali } = await import('../src/format.js');
  const today = '2026-09-24';
  const [ty, tm] = jalali.g2j(2026, 9, 24);
  for (const calSystem of ['jalali', 'gregorian', 'hijri']) {
    for (const dir of [1, -1]) {
      let cur = { vy: ty, vm: tm, native: null };
      let v = monthView({ calSystem, vy: cur.vy, vm: cur.vm, vNative: cur.native, today });
      for (let i = 0; i < 60; i++) {
        const idx = v.year * 12 + v.month;
        cur = stepMonth(v, cur, dir);
        v = monthView({ calSystem, vy: cur.vy, vm: cur.vm, vNative: cur.native, today });
        assert.equal(v.year * 12 + v.month - idx, dir, `${calSystem} step ${i + 1} (${dir}) moved ${v.year * 12 + v.month - idx}`);
        assert.equal(v.kind, calSystem);
      }
    }
  }
});

test('a native Hijri/Gregorian month is ignored by the other calendars, and the cursor follows it', async () => {
  const { monthView, stepMonth } = await load();
  const v = monthView({ calSystem: 'hijri', vy: 1405, vm: 7, vNative: null, today: '2026-09-24' });
  const c = stepMonth(v, { vy: 1405, vm: 7 }, 1);
  assert.equal(c.native.cal, 'hijri');
  const asJalali = monthView({ calSystem: 'jalali', vy: c.vy, vm: c.vm, vNative: c.native, today: '2026-09-24' });
  assert.equal(asJalali.kind, 'jalali');
  const mid = asJalali.cellIso(15);
  assert.ok(Math.abs(Date.parse(mid) - Date.parse(monthView({ calSystem: 'hijri', vy: c.vy, vm: c.vm, vNative: c.native, today: '2026-09-24' }).cellIso(15))) < 20 * 864e5,
    'switching calendar lands near the month she was looking at');
});

// 2026-10-11: the first and last week rows show the neighbouring months' day numbers. Each number
// must be the real day-of-month of the date that cell stands for, in the calendar on screen.
// Negative control (run): returning `prev.total - firstDow + i` (off by one) fails every month.
test('the neighbouring-month numbers are the real dates around the month, in all three calendars', async () => {
  const { monthView, adjacentDays } = await load();
  const { jalali } = await import('../src/format.js');
  const domOf = (cal, iso) => {
    if (cal === 'hijri') return icuHijri(iso)[2];
    if (cal === 'gregorian') return +iso.slice(8, 10);
    return jalali.g2j(...iso.split('-').map(Number))[2];
  };
  const addDays = (iso, n) => isoOf(Date.parse(iso + 'T00:00:00Z') + n * 864e5);
  const bad = [];
  for (const today of days('2026-01-01', '2027-12-31').filter(d => d.endsWith('-10'))) {
    const [vy, vm] = jalali.g2j(...today.split('-').map(Number));
    for (const calSystem of ['jalali', 'gregorian', 'hijri']) {
      const v = monthView({ calSystem, vy, vm, vNative: null, today });
      const { lead, trail } = adjacentDays(v, { vy, vm, calSystem, today });
      lead.forEach((n, i) => { const want = domOf(v.kind, addDays(v.firstIso, i - lead.length)); if (n !== want) bad.push(`${calSystem} ${today} lead[${i}]=${n} want ${want}`); });
      const last = v.cellIso(v.total);
      trail.forEach((n, i) => { const want = domOf(v.kind, addDays(last, i + 1)); if (n !== want) bad.push(`${calSystem} ${today} trail[${i}]=${n} want ${want}`); });
      if ((v.firstDow + v.total + trail.length) % 7 !== 0) bad.push(`${calSystem} ${today} last row not full`);
    }
  }
  assert.deepEqual(bad.slice(0, 5), []);
});
