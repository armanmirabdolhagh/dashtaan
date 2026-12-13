import Foundation

/// Narengi from the CLOCK and the DATE alone (row E1's mascot widget, 2026-12-04; Android `core/NarengiWidget.kt`
/// `dayLook` and `Narengi.clockState`). Foundation only, compiled into the app and the widget extension; the app's
/// NotificationsAndWidgets.computeNarengiState / computeNarengiVariant / narengiOccasionLook delegate here, so the
/// widget and the Calendar mascot cannot drift apart.
///
/// 🔴 The mascot widget reads nothing else: no day, no entry. On the home screen she is seen by whoever sees the
/// phone, so a pose that followed her data (`rest` on bleeding days, `comfort` on hard days, `logged` after a log)
/// would become a record of it. Hence only `clockState`'s states, and the variant the DECOY view would pick (the
/// decoy-hidden looks are never drawn on the home screen).
public enum NarengiClock {
    public static let NIGHT_FROM_HOUR = 22
    public static let NIGHT_UNTIL_HOUR = 6
    public static let MORNING_UNTIL_HOUR = 11
    public static let EVENING_FROM_HOUR = 18

    /// Every state the widget can draw. A test pins it; adding one is a decision, not a refactor.
    public static let WIDGET_STATES: Set<String> = ["night", "morning", "nudge", "evening"]
    /// The hours at which the clock state, or the date and so the day's variant, can change.
    public static let BOUNDARY_HOURS = [0, NIGHT_UNTIL_HOUR, MORNING_UNTIL_HOUR, EVENING_FROM_HOUR, NIGHT_FROM_HOUR]

    // A holiday does not overrule how her day is going.
    private static let OCCASION_KEEPS_OWN_LOOK: Set<String> = ["comfort", "rest"]

    public static func isNight(_ hour: Int) -> Bool { hour >= NIGHT_FROM_HOUR || hour < NIGHT_UNTIL_HOUR }

    /// morning / nudge / evening: the state of a day with nothing logged, by the clock.
    public static func waitingState(_ hour: Int) -> String {
        if hour < MORNING_UNTIL_HOUR { return "morning" }
        if hour >= EVENING_FROM_HOUR { return "evening" }
        return "nudge"
    }

    public static func clockState(_ hour: Int) -> String {
        precondition((0...23).contains(hour), "narengiClockState: bad hour \(hour)")
        return isNight(hour) ? "night" : waitingState(hour)
    }

    private static func requireState(_ state: String, _ fn: String) {
        precondition(NarengiLooks.dailyLooks[state] != nil, "\(fn): unknown state \(state)")
    }

    private static func requireIso(_ iso: String, _ fn: String) {
        precondition(DateBasics.isValidIsoDate(iso), "\(fn): bad date \(iso)")
    }

    /// Deterministic per date and state, never from her data. `decoy` skips the decoy-hidden looks.
    public static func variant(_ state: String, _ dateIso: String, decoy: Bool) -> Int {
        requireState(state, "narengiVariant")
        requireIso(dateIso, "narengiVariant")
        let count = NarengiLooks.dailyLooks[state]!.count
        let allowed = decoy ? (count - (NarengiLooks.decoyHidden[state] ?? 0)) : count
        let h = DateBasics.computeSeededHash32("\(dateIso):\(state)")
        return Int(h % Int64(allowed))
    }

    /// The occasion (a NarengiLooks.occasions key) whose Jalali date this is, or nil.
    public static func occasion(_ dateIso: String) -> String? {
        requireIso(dateIso, "narengiOccasion")
        let j = JalaliCalendar.g2jFromISO(dateIso)
        return NarengiLooks.occasions.first { $0.value.jalaliMonth == j.month && $0.value.jalaliDay == j.day }?.key
    }

    /// The look an occasion puts on her today in `state`, or nil for her ordinary look. Date-only: safe under decoy.
    public static func occasionLook(_ state: String, _ dateIso: String) -> String? {
        requireState(state, "narengiOccasionLook")
        guard let id = occasion(dateIso), let o = NarengiLooks.occasions[id],
              !OCCASION_KEEPS_OWN_LOOK.contains(state) else { return nil }
        return state == "evening" || state == "night" ? o.evening : o.day
    }

    /// The widget's look: from the clock and the date alone (an occasion's look on its date).
    public static func dayLook(hour: Int, today: String) -> String {
        let st = clockState(hour)
        if let o = occasionLook(st, today) { return o }
        let looks = NarengiLooks.dailyLooks[st]!
        return looks[variant(st, today, decoy: true)]
    }

    // MARK: The tap sequence (narengi.js narengiTapStep), shared by the Calendar mascot and the mascot widget

    /// What a tap does: she reacts standing, sits down (tap 3), or goes deadpan, still seated (tap 4, never on
    /// comfort, rest or night). Here, not in NotificationsAndWidgets, so the widget extension compiles the same rule;
    /// `NotificationsAndWidgets.narengiTapStep` delegates.
    public enum TapStep: Equatable, Sendable {
        case stand(reaction: String)
        case sit(look: String)
        case deadpan(look: String)
    }
    private static let NO_DEADPAN_STATES: Set<String> = ["comfort", "rest", "night"]
    private static let SIT_TAP = 3

    public static func tapStep(_ state: String, _ look: String, _ tapInRun: Int) -> TapStep {
        requireState(state, "narengiTapStep")
        precondition(tapInRun >= 1, "narengiTapStep: bad tap \(tapInRun)")
        guard let entry = NarengiLooks.tapLooks[look] else { preconditionFailure("narengiTapStep: no tap looks for \(look)") }
        guard let next = entry else {
            return .stand(reaction: state == "night" ? NarengiLooks.NIGHT_TAP_REACTION : NarengiLooks.SEATED_TAP_REACTION)
        }
        if tapInRun < SIT_TAP {
            return .stand(reaction: state == "night" ? NarengiLooks.NIGHT_TAP_REACTION : NarengiLooks.REACTIONS[tapInRun - 1])
        }
        if tapInRun > SIT_TAP, let d = next.deadpan, !NO_DEADPAN_STATES.contains(state) { return .deadpan(look: d) }
        return .sit(look: next.sit)
    }

    // MARK: The mascot widget's taps and log reaction (Android core/NarengiWidget.kt frame / tap)

    /// How long a tap's blink stays up. The app's blink is 140ms; a home-screen redraw needs longer to be seen.
    public static let WIDGET_REACTION_MS: Int64 = 600
    /// How long the reaction to her own log tap stays up: exactly as long as the log button's «در صف».
    public static let WIDGET_LOG_REACTION_MS: Int64 = 3000
    /// The reaction look to a log tap (a `logged` look); never at night, where the app only peeks.
    public static let WIDGET_LOG_LOOK = "happy"

    /// The widget's tap run: the day look it began on, how many taps, the last one (ms since 1970).
    public struct TapRun: Codable, Equatable, Sendable {
        public var look: String
        public var count: Int
        public var lastAtMs: Int64
        public init(look: String, count: Int, lastAtMs: Int64) { self.look = look; self.count = count; self.lastAtMs = lastAtMs }
    }

    /// What the widget draws at `nowMs`, and when it changes next (nil: not until the clock does).
    public struct Frame: Equatable, Sendable {
        public let look: String
        public let redrawInMs: Int64?
    }

    /// Everything a frame depends on: the clock, the date, the tap run and the last log tap. Nothing of hers.
    public struct WidgetMoment: Sendable {
        public let hour: Int
        public let today: String
        public let run: TapRun?
        public let logAtMs: Int64?
        public let nowMs: Int64
        public init(hour: Int, today: String, run: TapRun?, logAtMs: Int64?, nowMs: Int64) {
            self.hour = hour; self.today = today; self.run = run; self.logAtMs = logAtMs; self.nowMs = nowMs
        }
    }

    /// A widget cannot animate on its own, so each change is a redraw: taps 1–2 a blink (where the look has one; a
    /// widget cannot play the jump or wiggle), tap 3 she sits, tap 4 the deadpan where the look has one, then she
    /// stands again after the app's own holds. A log tap gets `WIDGET_LOG_LOOK` for a moment that fades by itself:
    /// she sees it, the next person to see the phone does not. A tap run outranks the log reaction, as on Android.
    public static func widgetFrame(_ m: WidgetMoment) -> Frame {
        let st = clockState(m.hour)
        let day = dayLook(hour: m.hour, today: m.today)
        if let run = m.run, run.look == day, m.nowMs >= run.lastAtMs {
            let since = m.nowMs - run.lastAtMs
            switch tapStep(st, day, run.count) {
            case .stand:
                if let b = NarengiLooks.blinkLooks[day], since < WIDGET_REACTION_MS { return Frame(look: b, redrawInMs: WIDGET_REACTION_MS - since) }
            case .sit(let look):
                let hold = Int64(NarengiLooks.SIT_HOLD_MS)
                if since < hold { return Frame(look: look, redrawInMs: hold - since) }
            case .deadpan(let look):
                let hold = Int64(NarengiLooks.DEADPAN_HOLD_MS)
                if since < hold { return Frame(look: look, redrawInMs: hold - since) }
            }
        }
        if let at = m.logAtMs, st != "night", m.nowMs >= at, m.nowMs - at < WIDGET_LOG_REACTION_MS {
            return Frame(look: WIDGET_LOG_LOOK, redrawInMs: WIDGET_LOG_REACTION_MS - (m.nowMs - at))
        }
        return Frame(look: day, redrawInMs: nil)
    }

    /// The run after a tap on the widget's mascot. As in the app: the deadpan ignores you; a tap while seated
    /// continues the run; a standing tap continues it only within `TAP_RUN_GAP_MS`; once she has stood up again
    /// after sitting, the run starts over.
    public static func widgetTap(_ m: WidgetMoment) -> TapRun {
        let st = clockState(m.hour)
        let day = dayLook(hour: m.hour, today: m.today)
        if let run = m.run, run.look == day, m.nowMs >= run.lastAtMs {
            let shown = widgetFrame(m).look
            switch tapStep(st, day, run.count) {
            case .deadpan(let look): if shown == look { return run }
            case .sit(let look): if shown == look { return TapRun(look: day, count: run.count + 1, lastAtMs: m.nowMs) }
            case .stand:
                if m.nowMs - run.lastAtMs <= Int64(NarengiLooks.TAP_RUN_GAP_MS) { return TapRun(look: day, count: run.count + 1, lastAtMs: m.nowMs) }
            }
        }
        return TapRun(look: day, count: 1, lastAtMs: m.nowMs)
    }

    /// The next moment after `now` the look can change (one timeline entry each, no polling).
    public static func nextBoundary(after now: Date, calendar: Calendar = .current) -> Date {
        let day = calendar.startOfDay(for: now)
        for h in BOUNDARY_HOURS {
            if let at = calendar.date(byAdding: .hour, value: h, to: day), at > now { return at }
        }
        return calendar.date(byAdding: .day, value: 1, to: day) ?? now.addingTimeInterval(3600)
    }
}
