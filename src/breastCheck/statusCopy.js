// The breast-check status card's words for a schedule from breastCheckSchedule() (2026-09-26).
// Split out of tabs/BreastCheckPage.jsx so node tests can pin every state's copy without mounting
// React, and so the page file exports only its component.
import { fmtDate } from '../format.js';
import { t } from '../i18n.js';

/** The status card's two lines for a schedule from breastCheckSchedule(). */
export function statusCopy(schedule, calSystem) {
  const date = iso => fmtDate(iso, calSystem);
  const cycle = schedule.mode === 'cycle';
  switch (schedule.state) {
    case 'bleeding': return { line: t('breastCheck.status.bleeding') };
    case 'upcoming': return { line: cycle
      ? t('breastCheck.status.upcomingCycle', { date: date(schedule.windowStart) })
      : t('breastCheck.status.upcomingMonthly', { date: date(schedule.windowStart) }) };
    case 'due': return { line: t('breastCheck.status.due'), sub: t('breastCheck.status.dueSub') };
    case 'done': return { line: cycle
      ? t('breastCheck.status.doneCycle', { date: date(schedule.lastCheck) })
      : t('breastCheck.status.doneMonthly', { date: date(schedule.lastCheck), next: date(schedule.nextDate) }) };
    case 'missed': return { line: cycle
      ? t('breastCheck.status.missedCycle')
      : t('breastCheck.status.missedMonthly', { next: date(schedule.nextDate) }) };
    default: return { line: t('breastCheck.status.anytime') };
  }
}

