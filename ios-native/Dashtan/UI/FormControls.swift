import SwiftUI

/*
 * The PWA's form controls (index.css), shared by every screen that ports them. Twin of android-native's
 * FormControls.kt:
 *   CssToggle / ToggleColors   .toggle (44×26 track, 20pt thumb 3pt in; 21pt across when on)
 *   HourSelectField            select.field.notif-hour-select (pill, 8/14 padding, 15pt, min 112, a chevron)
 *   BulletList / BulletItem    a `<ul>` of `<li><b>lead</b> — text</li>` (disc markers, 18pt inset)
 *   LabInput                   TestsPage.jsx's lab input (60pt wide, 4/8 padding, 4pt corners, 13pt centred)
 *   ArchiveSubtab(s)           .archive-subtabs button (--cta pill; .on is --signal)
 *   IconEyebrow                .eyebrow with its leading glyph
 * The archive form's .field-text is PagePieces.swift's ArchiveField.
 */

/// A .toggle's four colours.
struct ToggleColors {
    let trackOff: Color, trackOn: Color, thumbOff: Color, thumbOn: Color
    /// The shared .toggle: --line-strong off, --signal on, a white thumb.
    static func standard(_ c: DashtanColors) -> ToggleColors { ToggleColors(trackOff: c.lineStrong, trackOn: c.signal, thumbOff: .white, thumbOn: .white) }
    /// `.settings-page .toggle` / `.notification-settings-page .toggle`: one track colour (ink in light, the text at 28%
    /// in dark), only the thumb changes: almond off, --signal on. Android's ToggleColors.settingsPage().
    static func settingsPage(_ c: DashtanColors) -> ToggleColors {
        let track = c.isDark ? c.text.opacity(0.28) : Color.hex(0x141414)
        return ToggleColors(trackOff: track, trackOn: track, thumbOff: .hex(0xEDDCC6), thumbOn: c.signal)
    }
}

/// .toggle: a 44×26 track (r-md) and a 20pt round thumb 3pt in from the start, sliding to 21pt when on (.2s). The hit
/// area is 44pt tall around it. `enabled` false dims it (`.toggle input:disabled`). Replaces the system Toggle.
extension View {
    /// A text field's placeholder drawn by SwiftUI, at the field's start edge in HER language's direction (S20, S22,
    /// 2026-12-04). The field's own placeholder (`TextField`'s title or `prompt:`) is drawn by UIKit, which places it by
    /// the app's development language (Persian) whatever SwiftUI's layout direction says, so every English placeholder
    /// sat on the right. Use it with an empty title and no prompt; it inherits the field's font. The field keeps its
    /// spoken name through its own `accessibilityLabel`.
    func fieldPlaceholder(_ text: String, showing: Bool, color: Color, alignment: Alignment = .leading) -> some View {
        overlay(alignment: alignment) {
            if showing {
                Text(text).foregroundStyle(color).lineLimit(alignment == .topLeading ? nil : 1).allowsHitTesting(false).accessibilityHidden(true)
            }
        }
    }
}

struct CssToggle: View {
    let on: Bool
    let label: String
    var colors: ToggleColors? = nil
    var enabled = true
    let onChange: (Bool) -> Void
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let k = colors ?? .standard(c)
        Button { onChange(!on) } label: {
            ZStack(alignment: .leading) {
                RoundedRectangle(cornerRadius: DashtanDimens.rMd).fill(on ? k.trackOn : k.trackOff)
                Circle().fill(on ? k.thumbOn : k.thumbOff).frame(width: 20, height: 20).padding(.leading, on ? 21 : 3)
            }
            .frame(width: 44, height: 26)
            .motionAnimation(.easeInOut(duration: 0.2), value: on)
            .frame(height: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain).disabled(!enabled).opacity(enabled ? 1 : 0.5)
        .accessibilityLabel(label).accessibilityValue(on ? "1" : "0").accessibilityAddTraits(.isToggle)
    }
}

/// select.field.notif-hour-select: the pill, --surface-2 with a --line edge, 8/14 padding, 15pt in the interface face,
/// at least 112pt wide. Like Chromium's closed select it is as wide as its longest option, with the arrow at the left
/// and the value just after it. Opens a menu.
struct HourSelectField: View {
    let shown: String
    let aria: String
    let options: [(Int, String)]
    let onPick: (Int) -> Void
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 20)
        Menu {
            ForEach(options.indices, id: \.self) { i in Button(options[i].1) { onPick(options[i].0) } }
        } label: {
            HStack(spacing: 12) {
                DIcon(name: "chevron_down", size: 16).foregroundStyle(c.text)
                // Every option laid in the same place, unseen, so the box takes the longest one's width.
                ZStack(alignment: .leading) {
                    ForEach(options.indices, id: \.self) { i in Text(options[i].1).font(.dashtan(15)).lineLimit(1).hidden() }
                    Text(shown).font(.dashtan(15)).foregroundStyle(c.text).lineLimit(1)
                }
            }
            .padding(.horizontal, 14).padding(.vertical, 8)
            .frame(minWidth: 112, minHeight: 44)
            .background(c.surface2, in: shape).overlay(shape.stroke(c.line, lineWidth: 1))
            .environment(\.layoutDirection, .leftToRight)
        }
        .accessibilityLabel("\(aria): \(shown)")
    }
}

/// One `<li><b>lead</b> — text</li>`.
struct BulletItem: Hashable {
    let lead: String
    let text: String
}

/// A `<ul>` (disc markers, `padding-inline-start:18px`) of BulletItems, `size` pt at `line` × size, items `gap` apart;
/// each 5pt disc sits on its item's first line, 10pt before the text.
struct BulletList: View {
    let items: [BulletItem]
    let size: CGFloat
    let line: CGFloat
    let gap: CGFloat
    @Environment(\.dashtanColors) private var c

    var body: some View {
        VStack(alignment: .leading, spacing: gap) {
            ForEach(items, id: \.self) { item in
                HStack(alignment: .top, spacing: 0) {
                    // Centred on the first CSS line box: `line` × size tall, so its middle is half of that down.
                    Circle().fill(c.text).frame(width: 5, height: 5).frame(width: 18, alignment: .center)
                        .padding(.top, size * line / 2 - 2.5).accessibilityHidden(true)
                    (Text(item.lead).bold() + Text(" — ") + Text(item.text))
                        .font(.dashtan(size)).foregroundStyle(c.text).cssLine(size, line)
                        .fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
                }
            }
        }
    }
}

/// TestsPage.jsx's lab input: 60pt wide, 4/8 padding, 4pt corners, a --line edge, no fill, 13pt centred, decimals.
struct LabInput: View {
    @Binding var text: String
    let aria: String
    @Environment(\.dashtanColors) private var c

    var body: some View {
        TextField("", text: $text).keypad(.decimal)
            .font(.dashtan(13)).foregroundStyle(c.text).tint(c.text).multilineTextAlignment(.center)
            .padding(.horizontal, 8).padding(.vertical, 4).frame(width: 60)
            .overlay(RoundedRectangle(cornerRadius: 4).stroke(c.line, lineWidth: 1))
            .accessibilityLabel(aria)
    }
}

/// .archive-subtabs button: the --cta pill (white in dark, ink in light), 10/22 padding, 12pt weight 600, 44pt tall;
/// .on is --signal with white.
struct ArchiveSubtab: View {
    let label: String
    let on: Bool
    let action: () -> Void
    @Environment(\.dashtanColors) private var c

    var body: some View {
        Button(action: action) {
            // One line that shrinks rather than ending in «…» (S12, 2026-12-04: «پزشک…», «ویزی…» at the largest sizes).
            Text(label).font(.dashtan(DashtanDimens.fsSm, .semibold)).foregroundStyle(on ? Color.white : c.ctaText)
                .lineLimit(1).minimumScaleFactor(0.5)
                .padding(.horizontal, 22).padding(.vertical, 10).frame(minHeight: 44)
                .background(on ? c.signal : c.cta, in: Capsule())
        }
        .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// .eyebrow with a leading glyph (`display:flex; gap:8px`), the glyph at `iconSize` (`<IcoTwin size={14}/>`).
struct IconEyebrow: View {
    let icon: String
    let text: String
    var iconSize: CGFloat = 14
    @Environment(\.dashtanColors) private var c

    var body: some View {
        HStack(spacing: 8) {
            DIcon(name: icon, size: iconSize).foregroundStyle(c.textDim).accessibilityHidden(true)
            Eyebrow(text: text)
        }
    }
}

/// `.seg-toggle`: one pill-shaped row (--surface-2, a --line edge) split by hairlines; the chosen segment is --signal
/// with white text (500), the others dim 12pt; at least 40pt tall. Twin of Android's SheetControls.kt SegToggle.
struct SegToggle: View {
    let options: [Glyph]
    let isOn: (String) -> Bool
    let onTap: (String) -> Void
    var groupLabel: String? = nil
    @Environment(\.dashtanColors) private var c
    @Environment(\.dynamicTypeSize) private var typeSize

    /// At the accessibility text sizes the segments stack, one under another (row S2 of the iOS parity audit): side
    /// by side, each is at least as wide as its longest word, and the four LH results together pushed the day sheet
    /// past both edges of an iPhone SE.
    var body: some View {
        if typeSize.isAccessibilitySize {
            VStack(spacing: 0) { segments(vertical: true) }
                .background(c.surface2)
                .clipShape(RoundedRectangle(cornerRadius: 20))
                .overlay(RoundedRectangle(cornerRadius: 20).stroke(c.line, lineWidth: 1))
                .accessibilityElement(children: .contain)
                .accessibilityLabel(groupLabel ?? "")
        } else {
            HStack(spacing: 0) { segments(vertical: false) }
                .fixedSize(horizontal: false, vertical: true)
                .background(c.surface2)
                .clipShape(Capsule())
                .overlay(Capsule().stroke(c.line, lineWidth: 1))
                .accessibilityElement(children: .contain)
                .accessibilityLabel(groupLabel ?? "")
        }
    }

    @ViewBuilder private func segments(vertical: Bool) -> some View {
        ForEach(Array(options.enumerated()), id: \.element.id) { idx, o in
            let on = isOn(o.id)
            if idx > 0 {
                if vertical { Rectangle().fill(c.line).frame(height: 1) } else { Rectangle().fill(c.line).frame(width: 1) }
            }
            Button { onTap(o.id) } label: {
                Text(o.label).font(.dashtan(12, on ? .medium : .regular)).foregroundStyle(on ? Color.white : c.textDim)
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: vertical)
                    .padding(.horizontal, 8).padding(.vertical, 11)
                    .frame(maxWidth: .infinity, minHeight: 40)
                    .background(on ? c.signal : Color.clear)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityAddTraits(on ? [.isButton, .isSelected] : .isButton)
        }
    }
}
