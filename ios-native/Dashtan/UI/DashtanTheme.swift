import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

/// The PWA's design system (src/index.css `:root` and `[data-theme="dark"]`) as SwiftUI
/// tokens. Flat and minimal: no shadows, thin outlines, full-pill radii, tangerine for the period,
/// cobalt for PMS, violet for the fertile window. Twin of android-native's `ui/theme/DashtanTheme.kt`;
/// when a token changes in index.css, change it in both.
struct DashtanColors: Equatable {
    let bg: Color
    let surface: Color
    let surface2: Color
    let text: Color
    let textDim: Color
    let line: Color
    let cta: Color
    let ctaText: Color
    /// A FILL colour (period cells, the period legend dot). For text use `signalText`.
    let signal: Color
    let signalText: Color
    let signalSoft: Color
    let signalLine: Color
    let pms: Color
    let pmsSoft: Color
    let fertileLine: Color
    let fertileSoft: Color
    let isDark: Bool
    /// --line-strong: the text ink in both themes (index.css), as Android's `lineStrong`.
    var lineStrong: Color { text }
    /// The page palette of a `.notif-page` (almond in light, #1A150E in dark): Android's PageSurface.Cream.
    var cream: Color { isDark ? .hex(0x1A150E) : .hex(0xEDDCC6) }
    /// The Settings page palette (`.full-cream-theme.settings-white`): white in light, the same warm #1A150E in dark.
    /// Android's PageSurface.Settings.
    var settingsPage: Color { isDark ? .hex(0x1A150E) : .white }
    /// Text on a `signalSoft` fill (index.css --signal-on-soft, aeede39): `signalText` measured 4.2:1 there.
    var signalOnSoft: Color { isDark ? .hex(0xFF6A4D) : .hex(0xB83C24) }

    static let light = DashtanColors(
        bg: .hex(0xFFFFFF), surface: .hex(0xFFFFFF), surface2: .hex(0xF5F5F5),
        text: .hex(0x141414), textDim: .hex(0x626262), line: .hex(0xE4E4E4),
        cta: .hex(0x141414), ctaText: .hex(0xFFFFFF),
        signal: .hex(0xCC4429), signalText: .hex(0xC74228), signalSoft: .hex(0xF9E9E4), signalLine: .hex(0xCC4429),
        pms: .hex(0x1A69C9), pmsSoft: .hex(0xE9F1FB),
        fertileLine: .hex(0x9717EC), fertileSoft: .hex(0xF2EAFE),
        isDark: false
    )

    static let dark = DashtanColors(
        bg: .hex(0x141414), surface: .hex(0x141414), surface2: .hex(0x242424),
        text: .hex(0xF5F5F5), textDim: .hex(0x9DA1A6), line: .hex(0x333333),
        cta: .hex(0xF5F5F5), ctaText: .hex(0x141414),
        signal: .hex(0xCC4429), signalText: .hex(0xF55231), signalSoft: .hex(0x3B221B), signalLine: .hex(0xCC4429),
        pms: .hex(0x5E97DD), pmsSoft: .hex(0x182A40),
        fertileLine: .hex(0xB07FF7), fertileSoft: .hex(0x2A2144),
        isDark: true
    )

    /// `theme` is the vault's display preference: "light", or anything else (dark-first).
    static func of(_ theme: String) -> DashtanColors { theme == "light" ? .light : .dark }
}

/// The PWA's type scale (--fs-*) and radii (--r-*).
enum DashtanDimens {
    static let fs2xs: CGFloat = 10, fsXs: CGFloat = 11, fsSm: CGFloat = 12, fsBase: CGFloat = 14
    static let fsMd: CGFloat = 16, fsLg: CGFloat = 20, fsXl: CGFloat = 26, fs2xl: CGFloat = 34
    static let rSm: CGFloat = 9, rMd: CGFloat = 14, rCard: CGFloat = 24, rSheet: CGFloat = 28
    static let gutter: CGFloat = 16
    /// Vazirmatn's own line, as a multiple of the size: hhea ascent 2100 + descent 1100 over 2048 units. It is what
    /// SwiftUI draws one line of text in, and what Chromium's `line-height: normal` is for this face (a <button>'s
    /// text, which does not inherit the body's 1.8).
    static let naturalLine: CGFloat = 3200.0 / 2048.0
}

extension View {
    /// CSS `line-height: line` for text at `size` (3c15cc9). SwiftUI's `lineSpacing` is added ON TOP of the face's
    /// own line, not to 1.0 of the size, so the extra over `naturalLine` goes between lines, and half of it above and
    /// below, as CSS's half-leading does, so one line takes the CSS box too. A line under the natural one (a title's
    /// 1.4) cannot pull lines together in SwiftUI; it only trims the box.
    func cssLine(_ size: CGFloat, _ line: CGFloat) -> some View {
        let extra = (line - DashtanDimens.naturalLine) * size
        return lineSpacing(max(0, extra)).padding(.vertical, extra / 2)
    }
}

extension Color {
    static func hex(_ rgb: UInt32) -> Color {
        Color(red: Double((rgb >> 16) & 0xFF) / 255, green: Double((rgb >> 8) & 0xFF) / 255, blue: Double(rgb & 0xFF) / 255)
    }
}

extension Font {
    /// Vazirmatn, the PWA's --fa face (Resources/Fonts, registered in Info.plist `UIAppFonts`; OFL 1.1).
    /// Sizes scale with Dynamic Type relative to the system style of about the same size (`scalingStyle`).
    /// `scale` shrinks the type while keeping the scaling style of `size` (WordSafeText's fit).
    static func dashtan(_ size: CGFloat, _ weight: Font.Weight = .regular, scale: CGFloat = 1) -> Font {
        let name: String
        switch weight {
        case .black, .heavy: name = "Vazirmatn-Black"
        case .bold, .semibold: name = "Vazirmatn-Bold"
        case .medium: name = "Vazirmatn-Medium"
        default: name = "Vazirmatn-Regular"
        }
        return .custom(name, size: size * scale, relativeTo: scalingStyle(size))
    }

    /// L6 (2026-12-19): Vazirmatn has no arrows (U+2190–U+21FF), so «بعدی ←» or «رفتن به تقویم ←» fell back to a
    /// thin, long glyph where the PWA's stack (`--fa`: …, Tahoma, system-ui) draws a short, bold one. Of the faces on
    /// iOS that carry U+2190, SF (the system font) has the PWA's shape: short, open head; Arial's and Hiragino's are
    /// as long as the fallback. Bold from medium up, as on the PWA. `Font.system(size:)` does not follow Dynamic
    /// Type, so the size is scaled here, along the same curve as `dashtan` (`scalingStyle`), for `typeSize`.
    static func dashtanArrow(_ size: CGFloat, _ weight: Font.Weight, typeSize: DynamicTypeSize) -> Font {
        let heavy: Set<Font.Weight> = [.medium, .semibold, .bold, .heavy, .black]
        return .system(size: scaledSize(size, typeSize), weight: heavy.contains(weight) ? .bold : .regular)
    }

    private static func scaledSize(_ size: CGFloat, _ typeSize: DynamicTypeSize) -> CGFloat {
        #if canImport(UIKit)
        let style: UIFont.TextStyle
        switch scalingStyle(size) {
        case .caption2: style = .caption2
        case .caption: style = .caption1
        case .footnote: style = .footnote
        case .subheadline: style = .subheadline
        case .callout: style = .callout
        case .title3: style = .title3
        case .title2: style = .title2
        case .title: style = .title1
        case .largeTitle: style = .largeTitle
        default: style = .body
        }
        let traits = UITraitCollection(preferredContentSizeCategory: UIContentSizeCategory(typeSize))
        return UIFontMetrics(forTextStyle: style).scaledValue(for: size, compatibleWith: traits)
        #else
        return size
        #endif
    }

    /// The system text style whose default size is nearest `size` (a tie goes to the larger style).
    ///
    /// Every size used to scale as `.body` does (S5–S14, 2026-12-04): at the largest accessibility size that is ×3.1,
    /// so the 34pt wordmark and Calendar headline came out over 100pt on an SE and were cut to «د…» and «روز ۳۰…».
    /// iOS's own styles grow less the larger they start (largeTitle ×1.4 where body is ×1.9 at accessibility2), as
    /// Android's non-linear font scale does from Android 14; this gives the app's sizes the same curve.
    /// The ceiling on the whole scale is ContentView's `maxTypeSize`.
    static func scalingStyle(_ size: CGFloat) -> Font.TextStyle {
        let styles: [(CGFloat, Font.TextStyle)] = [
            (11, .caption2), (12, .caption), (13, .footnote), (15, .subheadline), (16, .callout), (17, .body),
            (20, .title3), (22, .title2), (28, .title), (34, .largeTitle),
        ]
        var best = styles[0]
        for s in styles where abs(s.0 - size) <= abs(best.0 - size) { best = s }
        return best.1
    }
}

/// `text` with each run of arrows (U+2190–U+21FF) in `Font.dashtanArrow`; every other run keeps the font set on the
/// Text. One string, one Text, so the key stays whole and the word order is the bundle's.
func withArrowFont(_ text: String, size: CGFloat, weight: Font.Weight, typeSize: DynamicTypeSize) -> AttributedString {
    func isArrow(_ ch: Character) -> Bool { ch.unicodeScalars.allSatisfy { (0x2190...0x21FF).contains($0.value) } }
    var out = AttributedString()
    var run = ""
    var runIsArrow = false
    func flush() {
        guard !run.isEmpty else { return }
        var piece = AttributedString(run)
        if runIsArrow { piece.font = .dashtanArrow(size, weight, typeSize: typeSize) }
        out += piece
        run = ""
    }
    for ch in text {
        if isArrow(ch) != runIsArrow { flush(); runIsArrow.toggle() }
        run.append(ch)
    }
    flush()
    return out
}

private struct DashtanColorsKey: EnvironmentKey {
    static let defaultValue = DashtanColors.dark
}

private struct ProfileNameKey: EnvironmentKey {
    static let defaultValue = ""
}

extension EnvironmentValues {
    var dashtanColors: DashtanColors {
        get { self[DashtanColorsKey.self] }
        set { self[DashtanColorsKey.self] = newValue }
    }
    /// Her Data-tab name (`profileName`), set once by ContentView for the screens that greet her
    /// (Android's LocalProfileName).
    var profileName: String {
        get { self[ProfileNameKey.self] }
        set { self[ProfileNameKey.self] = newValue }
    }
}
