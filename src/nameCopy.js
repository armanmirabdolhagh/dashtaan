// Her display name (the Data tab's «اسمت رو وارد کن» field, `profileName`) in a few warm places:
// the Calendar greeting, the gentle notification bodies, and the games' results and turns.
// Deliberately NOT in clinical copy, the doctor PDF, or share messages.
//
// THE NO-NAME FALLBACK: a named string is a separate whole key (`<plain key>.named`, a full
// sentence with {name}), never a name glued onto another key. tName() uses it when there is a
// name and the plain key when there is none, so no call site needs its own empty-name branch.
import { t } from './i18n.js';

const MAX_NAME_CHARS = 20;

// First word, capped: a full name or a long nickname must not wreck a notification line or a
// game's status row.
export function shortName(profileName) {
  if (typeof profileName !== 'string') return '';
  const first = profileName.trim().split(/\s+/)[0] || '';
  return [...first].slice(0, MAX_NAME_CHARS).join('');
}

export function tName(namedKey, plainKey, profileName, values) {
  const name = shortName(profileName);
  return name ? t(namedKey, { ...values, name }) : t(plainKey, values);
}

// The Calendar greeting has no plain version: with no name there is no greeting at all.
export function greetingKey(hour) {
  if (hour >= 5 && hour < 12) return 'calendar.greeting.morning';
  if (hour >= 12 && hour < 17) return 'calendar.greeting.afternoon';
  if (hour >= 17 && hour < 21) return 'calendar.greeting.evening';
  return 'calendar.greeting.night';
}
