import Foundation

/// index.css's shell insets and minimum heights for a screen of `width` × `height` points (`vw`/`vh` = 1% of it),
/// so the tabs sit on the PWA's column. Twin of `shellInsetsFor` in android-native's ShellControls.kt.
public struct ShellInsets: Equatable, Sendable {
    /// `.app{padding:0 var(--md)}`: the page column's side padding.
    public let gutter: Double
    /// `.head{padding:… 6% …}`: 6% of the page column, inside the gutter.
    public let headInline: Double
    /// `.cycle-headline-block` / `.cal-section` `padding-inline`: 28, 12 up to 380 wide.
    public let blockInline: Double
    /// `.insights-page{padding-inline:clamp(4px, calc(10vw - 16px), 24px)}`.
    public let insightsInline: Double
    /// `.head{min-height:10vh}`.
    public let headMinHeight: Double
    /// `.cycle-headline-block{min-height:17vh}`.
    public let headlineMinHeight: Double
    /// `.cal-section{min-height:42vh}`.
    public let monthMinHeight: Double
    /// 1vw, for the clamps a screen computes itself (the month legend).
    public let vw: Double
    /// 1vh.
    public let vh: Double
    /// `.narengi{height:112px}`, 96 up to 380 wide (`@media(max-width:380px)`; Android's `narengiHeight()`).
    public let narengiHeight: Double

    public static let gutterPt = 16.0
    static let narrowScreen = 380.0

    public static func forScreen(width: Double, height: Double) -> ShellInsets {
        let vw = width / 100, vh = height / 100
        return ShellInsets(
            gutter: gutterPt,
            headInline: (width - 2 * gutterPt) * 0.06,
            blockInline: width <= narrowScreen ? 12 : 28,
            insightsInline: min(max(10 * vw - 16, 4), 24),
            headMinHeight: 10 * vh,
            headlineMinHeight: 17 * vh,
            monthMinHeight: 42 * vh,
            vw: vw,
            vh: vh,
            narengiHeight: width <= narrowScreen ? 96 : 112)
    }

    /// CSS `clamp(lo, k·vw, hi)` on this screen.
    public func clampVw(_ lo: Double, _ k: Double, _ hi: Double) -> Double { min(max(k * vw, lo), hi) }

    /// `text-transform:uppercase` in the app's language (a no-op for Persian, Arabic, Urdu and Pashto).
    public static func uppercase(_ text: String, locale: String) -> String { text.uppercased(with: Locale(identifier: locale)) }
}
