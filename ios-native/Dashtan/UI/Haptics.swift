import SwiftUI
#if os(iOS)
import UIKit
#endif

/// The app's one haptic helper (batch B3 of the iOS parity audit, 2026-12-04): the PWA's `haptic(ms)` (lib.js)
/// on iOS. Every pulse in the app goes through `pulse`, with the PWA's duration; `HapticRule` says when.
@MainActor
enum Haptics {
    /// A PWA duration as an iOS impact: a light tick up to 8 ms, a medium tap to 12, a firmer one for 18 and up
    /// (the flow logged, a box closed, a round won).
    nonisolated static func feel(_ ms: Int) -> (style: Feel, intensity: Double) {
        if ms <= 8 { return (.light, ms <= 6 ? 0.6 : 0.8) }
        if ms <= 12 { return (.medium, ms <= 10 ? 0.7 : 0.8) }
        return (.heavy, ms >= 24 ? 0.9 : 0.75)
    }

    enum Feel: Sendable, Equatable { case light, medium, heavy }

    static func pulse(_ ms: Int = HapticRule.copy) {
        #if os(iOS)
        let f = feel(ms)
        let style: UIImpactFeedbackGenerator.FeedbackStyle = switch f.style {
        case .light: .light
        case .medium: .medium
        case .heavy: .heavy
        }
        UIImpactFeedbackGenerator(style: style).impactOccurred(intensity: CGFloat(f.intensity))
        #endif
    }

    /// The pulse for a day write, if the PWA gives one.
    static func dayWrite(old: DayEntry?, new: DayEntry?) {
        if let ms = HapticRule.forDayWrite(old: old, new: new) { pulse(ms) }
    }
}
