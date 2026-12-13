import Foundation

/// When the app pulses, and how strongly: the PWA's `haptic(ms)` calls (lib.js), as rules (batch B3 of
/// the iOS parity audit, 2026-12-04). The pulse itself is `Haptics.pulse` (UI/Haptics.swift); this file holds only
/// the decisions, so they are tested without a device. Durations are the PWA's milliseconds; the player maps them to
/// an iOS impact.
public enum HapticRule {
    /// App.jsx: 18 when the period flow is logged or changed, 8 on a delete (toggleDay, deleteDays), on every symptom
    /// change (setSymptomLevel), on the energy picker, and when a notification is marked read.
    public static let flow = 18
    public static let tick = 8
    /// components.jsx PbacCounterRow's − and +.
    public static let stepper = 6
    /// lib.js's default: a copy to the clipboard.
    public static let copy = 10

    /// The pulse for one day write, as App.jsx would have given it: nothing for a write the PWA does not pulse
    /// (BBT, notes, LH and the rest), so a BBT typed digit by digit is silent.
    public static func forDayWrite(old: DayEntry?, new: DayEntry?) -> Int? {
        guard let new else { return old == nil ? nil : tick }               // the day removed
        let before = old ?? DayEntry()
        if before.flow != new.flow { return flow }
        if before.pbac != new.pbac { return stepper }
        if before.energy != new.energy { return tick }
        if before.symptoms != new.symptoms || before.sympLevels != new.sympLevels
            || before.pmsSymptoms != new.pmsSymptoms || before.postSymptoms != new.postSymptoms { return tick }
        return nil
    }

    /// Games (games/*.jsx): a move, a box closed or a pair matched, the end of a round.
    public enum Game {
        public static let move = 8
        public static let tap = 10
        public static let reset = 6
        public static let box = 20
        public static let match = 20
        public static let draw = 12
        public static let win = 24
        /// BreathingGuide.jsx: each new phase; Grounding.jsx: each step.
        public static let phase = 8
    }
}
