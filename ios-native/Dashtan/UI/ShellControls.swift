import SwiftUI

/*
 * The app shell's CSS on iOS: ShellInsets (Model/ShellInsets.swift) for the screen on show, read from the
 * environment, and Eyebrow (.eyebrow). Twin of android-native's ShellControls.kt. Android's cssLine is
 * `View.cssLine` in DashtanTheme.swift (3c15cc9): SwiftUI draws a line at Vazirmatn's own 1.5625, not at CSS's.
 */

private struct ShellInsetsKey: EnvironmentKey {
    /// An iPhone-sized default until ContentView measures the real screen.
    static let defaultValue = ShellInsets.forScreen(width: 393, height: 852)
}

extension EnvironmentValues {
    /// index.css's insets for the screen on show, set once by ContentView around the tabs.
    var shellInsets: ShellInsets {
        get { self[ShellInsetsKey.self] }
        set { self[ShellInsetsKey.self] = newValue }
    }
}

private struct NotifPageTopKey: EnvironmentKey { static let defaultValue: CGFloat = 14 }

extension EnvironmentValues {
    /// `.notif-page`'s top inside the safe area: `max(env(safe-area-inset-top) + 14px, 56px)` less the inset, so 14 on a
    /// phone whose top inset is 42 or more and up to 36 on an iPhone SE. ContentView sets it on the app; a page in a
    /// sheet keeps the default 14 (the sheet already sits below the status bar).
    var notifPageTop: CGFloat {
        get { self[NotifPageTopKey.self] }
        set { self[NotifPageTopKey.self] = newValue }
    }
}

/// .eyebrow: the small dim label over a card (--fs-sm, weight 500, .05em tracking, upper case by the app's
/// language). Its 16pt bottom margin is the caller's, since `.personal-answer-head .eyebrow` drops it.
struct Eyebrow: View {
    let text: String
    var color: Color? = nil
    @Environment(\.dashtanColors) private var c

    var body: some View {
        Text(ShellInsets.uppercase(text, locale: I18n.locale)).font(.dashtan(DashtanDimens.fsSm, .medium))
            .tracking(DashtanDimens.fsSm * 0.05).foregroundStyle(color ?? c.textDim).accessibilityAddTraits(.isHeader)
    }
}
