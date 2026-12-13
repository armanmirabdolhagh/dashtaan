// An onboarding finished before App.jsx had loaded (2026-11-17).
//
// On a clean first run, src/Root.jsx draws Onboarding itself while App.jsx is still loading, and
// App.jsx is not mounted until she has finished. Saving the result is App.jsx's job alone — its
// five-place saveAll rule and its wipe and decoy handling live there and nowhere else — so Root parks
// the result here and App.jsx, once mounted, applies it through the same handler its own Onboarding
// uses.
//
// Memory only, never storage: nothing is written until App.jsx saves it, exactly as before.
let completed = null;   // { seedDays, writes }

export function parkCompletedOnboarding(result) {
  completed = result;
}

export const hasParkedOnboarding = () => completed !== null;

export function takeParkedOnboarding() {
  const result = completed;
  completed = null;
  return result;
}
