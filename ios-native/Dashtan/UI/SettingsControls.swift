import SwiftUI

/*
 * Settings pieces ported from index.css, one view per rule. Twin of android-native's SettingsControls.kt.
 */

/// The ink of an open language card: `.settings-row-language.is-open` turns the card black.
enum LangPanelInk {
    static let fill = Color.black
    static let text = Color.white
    /// `.settings-lang-local` inside the open card: rgba(255,255,255,.6).
    static let local = Color.white.opacity(0.6)
}

/// `.settings-lang-option` inside the open language card (index.css "Language, open"): the language named in
/// itself (`.settings-lang-native`, fs-base 500, 700 when chosen), her interface's name for it underneath
/// (`.settings-lang-local`, fs-sm) only when that differs, and a 20pt signal radio ring
/// (`.settings-lang-radio`, 1.5px), filled when chosen. 44pt tall, 6pt block padding, no dividers.
struct LangOption: View {
    let nativeName: String
    let localName: String?
    let on: Bool
    let onTap: () -> Void

    var body: some View {
        Button(action: onTap) {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(nativeName).font(.dashtan(DashtanDimens.fsBase, on ? .bold : .medium)).foregroundStyle(LangPanelInk.text)
                    if let localName { Text(localName).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(LangPanelInk.local) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                LangRadio(on: on)
            }
            .padding(.vertical, 6).frame(minHeight: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// `.settings-lang-radio`: a 20pt ring in the signal colour (1.5px), filled with it when chosen.
struct LangRadio: View {
    let on: Bool
    @Environment(\.dashtanColors) private var c

    var body: some View {
        Circle().fill(on ? c.signal : .clear).overlay(Circle().stroke(c.signal, lineWidth: 1.5))
            .frame(width: 20, height: 20).accessibilityHidden(true)
    }
}

/// settingsRows.jsx PageLinkRow as a bare `.notif-row.settings-row-link` inside an open panel (10pt block
/// padding, 12pt gap): `.notif-label` (fs-base 500) over `.notif-desc` (fs-sm dim, 2pt above, line-height
/// 1.5), then a 20pt ‹ that flips in a left-to-right interface.
struct NotifLinkRow: View {
    let label: String
    let desc: String?
    let onTap: () -> Void
    @Environment(\.dashtanColors) private var c

    var body: some View {
        Button(action: onTap) {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(label).font(.dashtan(DashtanDimens.fsBase, .medium)).foregroundStyle(c.text)
                    if let desc {
                        Text(desc).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).cssLine(DashtanDimens.fsSm, 1.5)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                DIcon(name: "chevron_left", size: 20).foregroundStyle(c.text).pointing(.end)
            }
            .padding(.vertical, 10).frame(minHeight: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain).accessibilityLabel(label)
    }
}
