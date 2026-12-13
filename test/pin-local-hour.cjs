// Pins Date#getHours for notification tests, leaving the date itself (todayISO) untouched.
// notifEngine.check sends nothing outside her hours (09:00–22:00 by default, reminderHours()), so any
// test that expects a push is clock-dependent without this (it would fail on a CI run at night).
// Returns the restore function.
function pinLocalHour(hour) {
  const realGetHours = Date.prototype.getHours;
  Date.prototype.getHours = function pinnedGetHours() { return hour; };
  return () => { Date.prototype.getHours = realGetHours; };
}
module.exports = { pinLocalHour };
