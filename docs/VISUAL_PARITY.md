# Visual parity: PWA vs Android vs iOS, side by side

Read this before comparing how a screen looks in the PWA and in `android-native/`, or before adding
a state to compare (the iOS column since 2026-12-04, batch Z1). The always-loaded summary is one router row in `../AGENTS.md`; this file is the
long form. The tool draws pictures. It never judges or changes a design. The differences it has
found so far, grouped into fix batches, are in the Android parity audit.

## One command

```bash
node scripts/visual-parity.mjs                      # every state, all three apps
node scripts/visual-parity.mjs --list               # the state ids
node scripts/visual-parity.mjs --only=day-sheet-past-bleed,day-sheet-today-fastlog
node scripts/visual-parity.mjs --skip-android       # PWA only (no JDK/SDK needed)
node scripts/visual-parity.mjs --skip-pwa           # Android only
node scripts/visual-parity.mjs --skip-ios           # PWA and Android (iOS is skipped by itself off macOS)
VISUAL_PARITY_SIM="<small-screen simulator>" node scripts/visual-parity.mjs --skip-pwa --skip-android --only=app-calendar
node scripts/visual-parity.mjs --probe=<id>         # PWA only: after the state's steps, list every
                                                    # visible control's label, its i18n key, and the fields
```

A one-side run keeps the other side's last pictures, so you can re-check a fix on its own side.

Output goes to `visual-parity-out/` (gitignored, cleared per state on every run):

| File | What |
|---|---|
| `<id>.png` | the three side by side (PWA, Android, iOS), with the state's id, note, locale, theme and dates |
| `<id>.pwa.png` | the PWA alone |
| `<id>.android.png` | Android alone |
| `<id>.ios.png` | iOS alone (the simulator's whole screen) |

A side that fails is drawn as a dashed box saying why. The command then exits 1 and lists what was
not rendered.

## Requirements

- **Playwright with Chromium, installed outside the repo**:
  `npm i -g playwright && npx playwright install chromium`. It is not a repo dependency, the same as
  for `scripts/native-wiki-illustrations.mjs`. The script looks in the repo first, then in
  `npm root -g`. To use another Chrome, set `VISUAL_PARITY_CHROME=/path/to/chrome`.
- **Android side**: a JDK (17+) and the Android SDK (`android-native/local.properties` or
  `ANDROID_HOME`). The first run downloads Robolectric's Android runtime jars, which are large.
- Run it on the machine whose `node_modules` you installed: it runs `vite build` and Gradle
  against them. In a
  cloud workspace, Maven Central may answer 429. Then point Gradle at a mirror with an init script
  **outside the repo** (`~/.gradle/init.d/`; its `Test` tasks can also set the system property
  `robolectric.dependency.repo.url` to the mirror), or pre-fetch Robolectric's `android-all-instrumented`
  jars into `~/.m2/repository`. Neither change belongs in the repo.
- **iOS side**: macOS with Xcode and a simulator named by `VISUAL_PARITY_SIM` (default "Dashtan
  Audit"; create one under that name or set the variable, and use a small device for the small screen). The tool never creates, erases or
  deletes a simulator: without that device every iOS state says so and the run fails. Off macOS the
  iOS side is skipped by itself. The Debug build goes to `$TMPDIR/dashtan-visual-parity-ios`
  (incremental after the first run) and is installed over whatever is on the device.

## How the iOS side works

The simulator cannot be tapped from the command line, so the iOS side first reaches what it can with the
DEBUG-only launch arguments of `ContentView.swift`, `NativeScreens.swift` and `UITestLaunchHooks.swift`.
For each state it:

1. stops the app (`xcrun simctl terminate`) and looks the data container up again
   (`xcrun simctl get_app_container <udid> app.dashtaan data`), because a reinstall moves it;
2. replaces `Library/Application Support/vault/` with one `primary.json`: `{"_rev": 1, "doc": …}`, the
   state's vault as a PWA backup document (postpartum nested, as the backup has it) plus a `"native"`
   section with the goal, `cycleStage`, theme, calendar, language and seen tours
   (`iosVaultDocument()`). A `fresh` state gets no vault, so the app opens on onboarding;
3. launches with `-dashtanToday <today>` first, then `iosLaunch()`'s arguments: `-dashtanOpenDay <date>
   -dashtanSheetLarge [-dashtanOpenRow <panel>]` for a day sheet; `-dashtanOpenTab`, `-dashtanOpenPage
   settings|notifications|privacy` and `-dashtanSettingsCard lock|profile|notif|language` for a step list
   that is just one of those taps; `-dashtanOpenDay <iso>` for a single `{"day"}` step;
4. waits `VISUAL_PARITY_IOS_WAIT_MS` (default 8000: at 4000 `settings-profile` was still the launch splash) and takes `xcrun simctl io <udid> screenshot`.

A state whose steps need real taps (typing a PIN, a dialog, a tour, a first run, a page two taps deep) or
that is a widget is **driven by XCUITest** instead (2026-12-04, before that it was skipped):
`ios-native/UITests/VisualParityCaptureTests.swift`, one `xcodebuild test
-only-testing:DashtanUITests/VisualParityCaptureTests` for all of them, after the launch-argument states.
The script writes them to a JSON file (`iosXcuiState()`: the launch arguments, the vault or null, the locale,
the widget, the steps) and passes its path and an output folder as `TEST_RUNNER_DASHTAN_VP_STATES` /
`TEST_RUNNER_DASHTAN_VP_OUT`; without them the test skips, so the full scheme stays fast. For each state the
test:

1. launches with the state's arguments and the vault in `DASHTAN_UITEST_VAULT`
   (`UITestLaunchHooks.swift`; an EMPTY value is a first install: the vault folder removed, nothing written);
2. replays the steps as BatchYTests drives the app: a `tap` finds its words in the app's own bundle
   (`Dashtan/Resources/i18n/<locale>.json`, `{name}`s filled from `params`; the PWA's words only if the key
   is missing there), scrolling up to four times to bring it into reach. `nth` 0 is the first hittable match;
   a higher `nth` counts by layer, on every side: covered matches first, the one on top last (the confirm
   drawer's «ذخیره» is the second; the panel's is under the dim). Android's tree order gives that by itself;
   the PWA driver hit-tests, because the dialog's host comes first in App.jsx's DOM. `type` goes
   into the nth text or secure field once it has keyboard focus; `waitFor` waits up to 60 s; `day` steps the
   month back `monthsBack` times and taps `calendar.day.<iso>`; `pick` taps the select labelled «<words>: …»
   (`MenuField`), comparing without the bidi isolates SwiftUI's interpolation puts in the label («⁨روز⁩: ⁨—⁩»),
   and then the menu row labelled `optionLabel` (the number in her digits, from the script);
3. writes the screen to `<id>.png`, or `<id>.error.txt` and the screen it stopped on (copied to
   `<id>.ios-stopped.png`), and goes on to the next state.

A **widget** state launches the app on its vault (so the App Group file the widget reads is written), goes
home and adds the widget through SpringBoard's own gallery (long press, Edit › Add Widget, search «دشتان», swipe
to the widget's English gallery name from `DashtanWidget/en.lproj`, Add Widget, Done), photographs the home
screen, then removes the widget. It depends on SpringBoard's English words: on a simulator in another
language those lookups fail and the state says so.

A state the test cannot finish is **not rendered** and fails the run, with the step and its words. One is
expected: `data-backup` (Data › «پشتیبان آفلاین») has no iOS counterpart, because neither native app offers a
plain backup (`PLATFORM_PARITY.md`, C1). `test/visual-parity-states.test.js` checks that every argument
`iosLaunch()` emits is read somewhere in the iOS app, with a tab, Settings card or page value the app knows,
and that every field `iosXcuiState()` writes is one `VisualParityCaptureTests.swift` reads.

## How a state is drawn

Both sides read **one file**, `test/fixtures/visual-parity/states.json`:

- `defaults`: the fields every state has unless it overrides them.
- `profiles`: named «پروفایل من» objects, sanitized on both sides (`sanitizeProfile` /
  `PwaBackupCodec.sanitizeProfile`).
- `datasets`: named day histories in the backup's `days` format. **Fake data only. Never a real
  backup.** This repo has a public remote.
- `datasets` may also name a patient of the engine's rich golden by seed (`"richGoldenSeed": 12`).
- `states`: `id`, `screen`, `note`, `heightDp` (the window height), plus any default overridden, and:
  - `daySheet`: `date`, optional `entry` (that date's log, replacing the dataset's), optional
    `extraDays`, optional `panel` (a `DAY_TAB_IDS` row to open).
  - `app`: `steps`, optional `vault` (a patch in the PWA's vault field names, e.g. `enabledTabs`,
    `notifSettings`), optional `fresh: true` (nothing stored: a first run).
  - `widget`: `widget` (`quicklog` or `cycle`). Android only; the PWA side says it has no counterpart.

The script **resolves** the file once: the days (dataset, then `extraDays`, then `entry` on `date`)
and the whole seeded vault. It writes the resolved states to
`android-native/app/build/visual-parity-states.json` and passes that path to Gradle
(`-PvisualParityStates`), so the Android test never merges anything itself.

**Steps name i18n keys, not selectors.** Both apps label their controls with the same keys, so one
list drives both:

| Step | PWA | Android |
|---|---|---|
| `{"tap": key}` | the visible control whose aria-label/title or text is `t(key)`, climbing from the text to its clickable ancestor | `(hasContentDescription or hasText) and hasClickAction`, scrolled to, clicked; a control left in the bottom 110dp (under the floating nav or a ping) is first scrolled to the window's middle |
| `{"type": text, "field": n}` | the nth visible text input | the nth `hasSetTextAction` node |
| `{"waitFor": key}` | until that label is on screen (60 s) | the same |
| `{"day": iso}` | month arrows back, then the date's cell | the same, from `calendarPosition()` in the script |
| `{"wait": ms}` | a pause | a pause, and the same span on Compose's virtual clock (a sleep alone never moves it, so timers such as a ping's never ran out) |
| `{"pick": key, "option": n}` | the visible `<select>` whose aria-label is `t(key)`, set to `n` (`selectOption`, which fires React's change) | the `Select` labelled «`t(key)`: …» opened, then the menu row drawn as `n` in her digits (the last such clickable node: the menu is a Popup, a root of its own) |

`pick` exists for the date pickers (added 2026-12-04): on an empty JalaliPicker, choosing the day alone fills the
current month and year on all three, so `{"pick": "jalaliPicker.aria.day", "option": 1}` gives a valid past date
(`onboarding-4-period-length`). A `tap` or `waitFor` may add `nth`, `params` (the key's `{name}`s) or `"prefix": true` (the label only
starts with the key's words, e.g. the bell's unread count). A `tap` may add `"optional": true`: it is
skipped when absent. Use it only where the two apps genuinely take different paths (Android asks
with its drawer where the PWA asks in `ConfirmDialog.jsx`, under different keys), and record that path difference as a gap.
Write a new step with `--probe=<id>`: it prints what can be tapped and the key behind each label.
Unknown keys fail at load (`loadStates`).

**PWA.** A production `vite build` of this tree into a temp dir, served on 127.0.0.1. For each state, a
fresh browser context at 411×891 CSS px and 2x. Service workers are blocked, the timezone is
Asia/Tehran, and the clock is fixed to `today` at 12:00. `navigator.storage.persist()` reports granted,
as on an installed PWA; headless Chromium never grants it, and the app's warning banner would cover
every screen. The vault is written straight into
IndexedDB (`dashtan` / `vault` / key `profile`) before the app opens. It describes an onboarded user,
no PIN, the Calendar tour already seen and the push relay off (there is no server, and its failure
toast would sit over the sheet). A `daySheet` state then works the UI like a person: month arrows back
to the date, the date's cell, the row (through «بیشتر» if hidden, never a second tap that closes it),
and the handle if the sheet is still the peek. An `app` state runs its steps and screenshots the
411 × `heightDp` window. Capture-only changes: animations and transitions take zero time (so an
element that fades in still reaches its end state); for `daySheet`, the full sheet grows to its
content instead of 85vh with a scrolling body, so one picture holds every control. Native browser
dialogs (`alert`/`confirm`/`prompt`) are accepted and listed in red on the composite, because a
screenshot cannot show them.

**Android.** `VisualParityCaptureTest` (Robolectric + Roborazzi), parameterized by the resolved
file and opt-in like `ScreensCaptureTest` (`-Pcapture`). Each state sets its qualifiers
(`w411dp-h<heightDp>dp-xhdpi`, 2x) and then launches its own activity (`createEmptyComposeRule`).
- `daySheet` draws `DaySheetChrome { DaySheet(...) }` as `MainActivity` does and captures it at its
  natural height. `CycleEngine.analyze` gets the days, `trackingGoal` and the profile's
  `menarcheApprox` and `intents`.
- `app` stores the vault through `PwaBackupCodec.applyDocument` (plus theme, locale, calendar, seen
  tours, the daily-quote/daily-log toggles and `onboarded:false`), runs `DashtanRootApp`, then the
  steps, and captures the whole window with `captureScreenRoboImage`, so dialogs are included.
- `widget` inflates the provider's `RemoteViews` at the `minWidth` × `minHeight` its provider info
  declares.

A failing state writes its reason to `<id>.error.txt`, and the composite shows it. The script runs
`./gradlew :app:testDebugUnitTest --rerun --tests …VisualParityCaptureTest -Pcapture
-PvisualParityStates=<file>` and copies `app/build/visual-parity/<id>.png`.

**The `sample` dataset is past its expected date** (cycle day 40 of a 29-day average on the default today,
2026-10-03, prediction pending). Since `forecast.js` `daysPastExpectedDate`,
no app paints a current-cycle PMS band once the expected date has passed, so every `app-calendar*` state shows
no PMS tint on the days before today; only the next cycles' bands remain.

**Spotting days** are their own Calendar style on all three sides: a
`--signal-soft` fill with `--signal-on-soft` digits instead of the period fill, the fertile overlay kept (inset),
and a «لکه‌بینی» legend item on the extra line only in a month that has one. The `sample` dataset logs no
spotting, so no existing state shows it; add a state with a spotting day before comparing it.

## Adding a state

Add an object to `states` (and a dataset or profile if needed). For an `app` state, write the steps
with `--probe=<id>`, then run with `--only=<id>`. `test/visual-parity-states.test.js` validates the
file in `npm test`. It checks unique kebab-case ids, known dataset/profile/panel/widget, real i18n
keys in steps, real dates, and no future date (the calendar will not open one). A new screen kind
needs a branch in `renderPwa`, `VisualParityCaptureTest.capture()` and `iosLaunch()`. Each side refuses an
unknown screen rather than drawing something else.

## Limits (known, not bugs in the tool)

- The PWA's peek (a short non-modal sheet over the month) has no Android counterpart: Android's
  sheet is a `ModalBottomSheet` (rejected for change on 2026-11-07). So every state is the **full**
  sheet.
- A `daySheet` state is the sheet's content, not the phone screen around it (on iOS it is the whole screen,
  the sheet at its large detent).
- The iOS picture is the simulator's own screen, not `heightDp` tall: a `-full` state shows only its top.
- A tall `app` frame (`heightDp` well above 891) stretches the PWA's viewport-relative sizes (vh), so
  the PWA shows large gaps a phone would not. Judge content and order there; judge spacing at 891.
- A `fresh` state cannot seed the push relay off, so the PWA shows its "relay failed" banner.
- Every side reads the same vault. Android maps the PWA's field names in `seededVault()` and iOS in
  `iosVaultDocument()`; a new top-level field a state sets needs mapping on both (`cycleStage`,
  `perimenopauseFlag` and postpartum were added 2026-12-04, when the life-stage states needed them).
- `--ios-scroll` gets no second frame on a Calendar state: its drag starts at 0.78 of the screen, on the month, and on
  iOS a vertical drag that starts on the month does not scroll the page (L7 of the iOS parity audit, 2026-12-16). Until
  that is fixed, see the lower half by hand (drag from the headline) or treat it as not seen.
- `npm test` does not run the tool (it needs Chromium, the SDK and a simulator). Pixels are compared by a person.
