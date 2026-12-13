import SwiftUI

/// The PWA's header (App.jsx `.head`): the «دشتان» wordmark with DASHTAAN under it at the inline
/// start, round icon actions at the inline end. The wordmark is the brand, not copy, so it is not a
/// message key (App.jsx writes it literally too). Twin of android-native's `ui/AppShell.kt`.
struct AppHeaderView: View {
    let onNotifications: () -> Void
    let onSettings: () -> Void
    /// Only with a PIN set (App.jsx `lock?.enabled`): without one it locked into a screen any input opened.
    let onQuickLock: (() -> Void)?
    /// The bell's own accent circle fills tangerine while anything is unread (icons.jsx IcoBell `dot`).
    var unreadNotifs: Int = 0
    /// The header `?`: the tour of the screen on show (App.jsx openHelpGuide).
    var onHelp: (() -> Void)? = nil
    @Environment(\.dashtanColors) private var c
    @Environment(\.shellInsets) private var insets

    /// `.head-actions svg`: the header glyphs are 20pt in their 44pt buttons.
    private static let glyph: CGFloat = 20

    /// index.css `.head` (22 / 6% / 20 padding, at least 10vh), `.brand`, `.wordmark` (--fs-2xl, 700, .02em),
    /// `.wordmark-en` (a quarter of that size, 500, .2em, 8pt under it with the brand's gap) and `.head-actions`
    /// (8pt apart, 44pt buttons, 20pt glyphs).
    var body: some View {
        HStack(alignment: .center) {
            VStack(alignment: .leading, spacing: 8) {
                Text("دشتان").font(.dashtan(DashtanDimens.fs2xl, .bold)).tracking(DashtanDimens.fs2xl * 0.02).foregroundColor(c.text)
                Text("DASHTAAN").font(.dashtan(DashtanDimens.fs2xl * 0.25, .medium)).tracking(DashtanDimens.fs2xl * 0.25 * 0.2).foregroundColor(c.text)
                    .environment(\.layoutDirection, .leftToRight)
            }
            Spacer()
            HStack(spacing: 8) {
                if let help = onHelp { action("help", tr("helpGuide.header.helpBtnAria"), help) }
                action("bell", unreadNotifs > 0 ? tr("app.nav.notifsUnreadAria", ["count": unreadNotifs]) : tr("app.nav.notifsAria"), onNotifications, dot: unreadNotifs > 0)
                action("settings", tr("app.nav.settingsAria"), onSettings)
                // V2 (2026-12-06): the quick-lock last, at the far end, as the PWA and Android: the control she reaches
                // for in a hurry is in the same place on every platform.
                if let lock = onQuickLock { action("lock", tr("app.nav.quickLockAria"), lock) }
            }
        }
        .padding(.horizontal, insets.gutter + insets.headInline)
        .padding(.top, 14)
        .padding(.bottom, 20)
        .frame(minHeight: insets.headMinHeight)
    }

    private func action(_ icon: String, _ label: String, _ run: @escaping () -> Void, dot: Bool = false) -> some View {
        Button(action: run) {
            DIcon(name: icon, size: Self.glyph).foregroundColor(c.text)
                // Over the glyph's circle (cx 19.5, cy 5.5, r 2.5 of a 24 viewBox), the #CC4429 of the reference SVG, scaled
                // with the glyph. Physical, not start-relative: the glyph is not mirrored in RTL, so neither is its accent.
                .overlay(alignment: .topLeading) {
                    if dot {
                        let unit = Self.glyph / 24
                        Circle().fill(Color(red: 0xCC / 255, green: 0x44 / 255, blue: 0x29 / 255)).frame(width: 5 * unit, height: 5 * unit)
                            .offset(x: 17 * unit, y: 3 * unit).environment(\.layoutDirection, .leftToRight)
                    }
                }
                .environment(\.layoutDirection, .leftToRight)
                .frame(width: 44, height: 44)
        }
            .buttonStyle(.plain)
            .accessibilityLabel(label)
            // DashtanUITests finds the header buttons by this (the bell's label carries a count).
            .accessibilityIdentifier("header.\(icon)")
    }
}

/// The header's quick-lock inside a sheet. Every sheet (Settings, the notification centre, the day sheet) covers the
/// header and with it the only quick-lock, so from inside one she could not lock in a hurry (batch Y8; the maintainers,
/// 2026-12-01). Same glyph, words and action as the header's; shown only when a PIN is set, as the header's is.
/// Locking closes every sheet itself (AppNavigationState.isLocked).
struct SheetQuickLockButton: View {
    let action: () -> Void
    /// "drawer.lock" for a drawer's, which sits above any sheet's: the UI tests tell the top one apart by it.
    var identifier = "sheet.lock"
    @Environment(\.dashtanColors) private var c

    var body: some View {
        Button(action: action) {
            DIcon(name: "lock", size: 20).foregroundColor(c.text).environment(\.layoutDirection, .leftToRight)
                .frame(width: 44, height: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(tr("app.nav.quickLockAria"))
        .accessibilityIdentifier(identifier)
    }
}

/// The quick-lock action for whatever covers the header: nil without a PIN (as the header's button is). Set once at the
/// root (ContentView) and carried into every sheet, so a presenter never has to remember it: `pwaDrawer` draws the
/// button itself, and a plain sheet adds `.quickLockBar(lock, background:)`. `QuickLockCoverageTests` (UITests) opens every
/// presenter in the code and fails on one without the button.
private struct QuickLockActionKey: EnvironmentKey {
    // Always nil (the value comes from the root), so sharing it is safe.
    nonisolated(unsafe) static let defaultValue: (() -> Void)? = nil
}
extension EnvironmentValues {
    var quickLockAction: (() -> Void)? {
        get { self[QuickLockActionKey.self] }
        set { self[QuickLockActionKey.self] = newValue }
    }
}

extension View {
    /// A bar above the page holding the quick-lock (nothing without a PIN), on the same side as the header's lock.
    /// A `safeAreaInset` only moves where the content STARTS: a ScrollView still scrolls up through the inset, so a
    /// bar with no fill drew Settings' toggles under the lock (iOS gaps V4, 2026-12-04). The bar is therefore filled
    /// with the page's own `background`, which every caller must name, and content scrolls away under it, as under a
    /// toolbar. `QuickLockBarTests` scrolls Settings and checks that nothing is drawn in the bar.
    func quickLockBar(_ action: (() -> Void)?, background: Color) -> some View {
        safeAreaInset(edge: .top, spacing: 0) {
            if let action {
                HStack { Spacer(); SheetQuickLockButton(action: action) }.padding(.horizontal, 12).padding(.top, 6)
                    .frame(maxWidth: .infinity).background(background)
            }
        }
    }
}

/// The floating pill nav (index.css `.nav`): icons only, 44×48 tap cells, the active tab in the
/// signal text colour. Each button's label stays as its accessibility name.
struct FloatingNavView: View {
    let tabs: [AppNavigationState.TabItem]
    @Binding var active: AppNavigationState.TabItem
    @Environment(\.dashtanColors) private var c

    var body: some View {
        HStack(spacing: 14) {
            ForEach(tabs) { tab in
                let on = tab == active
                Button { active = tab } label: {
                    DIcon(name: tab.iconName, size: 24).foregroundColor(on ? c.signalText : c.text).frame(width: 44, height: 48)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(tab.title)
                .accessibilityAddTraits(on ? [.isSelected, .isButton] : .isButton)
            }
        }
        .padding(.horizontal, 20)
        .accessibilityElement(children: .contain)
        .accessibilityLabel(tr("app.nav.mainAria"))  // App.jsx `<nav aria-label>`
        .background(Capsule().fill(c.surface2))
        .overlay(Capsule().stroke(c.isDark ? c.line : .clear, lineWidth: 1))
        .padding(.bottom, 8)
    }
}
