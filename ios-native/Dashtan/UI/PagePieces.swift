import SwiftUI

// The building blocks of the archive pages (breast check, doctor, tests, the report): one set, so the
// four pages read as one kind of page. Twin of PagePieces.kt. Settings keeps its own, older private copies.

struct PageTitle: View {
    let text: String
    var icon: String? = nil
    @Environment(\.dashtanColors) private var c
    var body: some View {
        HStack(spacing: 6) {
            if let icon { DIcon(name: icon, size: 18).foregroundStyle(c.signalText) }
            Text(text).font(.dashtan(DashtanDimens.fsMd, .bold)).foregroundStyle(c.text)
        }
        .padding(.top, 8)
    }
}

/// .notif-page-head: `flex-direction:row-reverse; justify-content:space-between`, so the title sits at the
/// start (.notif-page-title: --fs-lg, weight 800, letter-spacing -.3px) and the close button at the far
/// end (.iconbtn as .notif-page overrides it: 44pt, borderless, round, the page's text colour), 10pt above
/// what follows. The glyph is the PWA's own, through i18n (`glyphKey`). Twin of NotifPageHead in
/// android-native's ReportControls.kt.
struct NotifPageHead: View {
    let title: String
    let closeAria: String
    let glyphKey: String
    let onClose: () -> Void
    @Environment(\.dashtanColors) private var c

    var body: some View {
        HStack(spacing: 0) {
            Text(title).font(.dashtan(DashtanDimens.fsLg, .heavy)).tracking(-0.3).foregroundStyle(c.text)
                .fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader)
            Spacer(minLength: 8)
            Button(action: onClose) {
                Text(tr(glyphKey)).font(.dashtan(22)).foregroundStyle(c.text).frame(width: 44, height: 44).contentShape(Circle())
            }
            .buttonStyle(.plain).accessibilityLabel(closeAria)
        }
        .padding(.bottom, 10)
    }
}

struct PageHeading: View {
    let text: String
    @Environment(\.dashtanColors) private var c
    var body: some View { Text(text).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text) }
}

struct PageText: View {
    let text: String
    var dim = false
    @Environment(\.dashtanColors) private var c
    var body: some View {
        Text(text).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(dim ? c.textDim : c.text).lineSpacing(4)
            .fixedSize(horizontal: false, vertical: true)
    }
}

struct PageBullets: View {
    let points: [String]
    var body: some View { ForEach(points, id: \.self) { PageText(text: "• \($0)") } }
}

/// A card (.bc-card / .card): the outlined block a section sits in.
/// `tinted` fills it --surface-2; `fill` names another fill (it wins over `tinted`).
struct PageCard<Content: View>: View {
    var tinted = false
    var fill: Color? = nil
    @ViewBuilder let content: () -> Content
    @Environment(\.dashtanColors) private var c
    var body: some View {
        VStack(alignment: .leading, spacing: 10) { content() }
            .padding(16).frame(maxWidth: .infinity, alignment: .leading)
            .background(fill ?? (tinted ? c.surface2 : Color.clear), in: RoundedRectangle(cornerRadius: 17))
            .overlay(RoundedRectangle(cornerRadius: 17).stroke(c.line, lineWidth: 1))
    }
}

/// A full-width pill button: filled when primary, outlined otherwise.
struct PageButton: View {
    let label: String
    var primary = false
    var enabled = true
    var icon: String? = nil
    let action: () -> Void
    @Environment(\.dashtanColors) private var c
    var body: some View {
        let filled = primary && enabled
        Button(action: action) {
            HStack(spacing: 6) {
                if let icon { DIcon(name: icon, size: 16) }
                Text(label).font(.dashtan(DashtanDimens.fsBase, .medium))
            }
            .foregroundStyle(filled ? c.ctaText : enabled ? c.text : c.textDim)
            .frame(maxWidth: .infinity, minHeight: 46)
            .background(filled ? c.cta : Color.clear, in: Capsule())  // .btn-signal is the CTA pill since the redesign
            .overlay(Capsule().stroke(filled ? Color.clear : c.line, lineWidth: 1))
        }
        .buttonStyle(.plain).disabled(!enabled)
    }
}

/// A selectable chip (.symp-chip); selection is announced, not only coloured.
struct PageChip: View {
    let label: String
    let on: Bool
    let action: () -> Void
    @Environment(\.dashtanColors) private var c
    var body: some View {
        Button(action: action) {
            Text(label).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(on ? Color.white : c.text)
                .padding(.horizontal, 12).frame(maxWidth: .infinity, minHeight: 44)
                .background(on ? c.signal : c.surface2, in: Capsule())
        }
        .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// A .notif-row: label, description and a switch; the whole row toggles.
struct PageSwitchRow: View {
    let label: String
    let desc: String
    let on: Bool
    let onChange: (Bool) -> Void
    @Environment(\.dashtanColors) private var c
    var body: some View {
        Button { onChange(!on) } label: {
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    Text(label).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text)
                    PageText(text: desc, dim: true)
                }
                Spacer()
                CssToggle(on: on, label: label, colors: ToggleColors(trackOff: c.surface2, trackOn: c.signal, thumbOff: c.text, thumbOn: .white),
                          onChange: onChange)
            }
            .frame(minHeight: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain).accessibilityLabel(label)
    }
}

/// Which on-screen keypad a field asks for. iOS only: `swift build` compiles these screens for macOS,
/// where `keyboardType` does not exist, so there the modifier does nothing.
enum Keypad { case decimal, number, phone, text }

extension View {
    @ViewBuilder func keypad(_ kind: Keypad) -> some View {
        #if os(iOS)
        switch kind {
        case .decimal: keyboardType(.decimalPad)
        case .number: keyboardType(.numberPad)
        case .phone: keyboardType(.phonePad)
        // Free text with no capitalisation (the backup passphrase).
        case .text: keyboardType(.default).textInputAutocapitalization(.never)
        }
        #else
        self
        #endif
    }
}

/// A 44pt icon button with a spoken label (the × / trash of a history row).
struct PageIconButton: View {
    let icon: String
    let aria: String
    let action: () -> Void
    @Environment(\.dashtanColors) private var c
    var body: some View {
        Button(action: action) { DIcon(name: icon, size: 18).foregroundStyle(c.text).frame(width: 44, height: 44) }
            .buttonStyle(.plain).accessibilityLabel(aria)
    }
}

/// .archive-toolbar: the page's intro (or its sub-tabs) with the round «+» on the far side. The «+» submits
/// the form below it, as the PWA's `<button form=…>` does; the form has no add button of its own.
struct ArchiveToolbar<Leading: View>: View {
    let fabLabel: String
    let onAdd: () -> Void
    @ViewBuilder let leading: () -> Leading
    /// .archive-add-fab: --almond with an --ink cross, the same in both themes.
    private static var fill: Color { Color(red: 0xED / 255, green: 0xDC / 255, blue: 0xC6 / 255) }
    private static var ink: Color { Color(red: 0x14 / 255, green: 0x14 / 255, blue: 0x14 / 255) }

    var body: some View {
        HStack(spacing: 12) {
            leading()
            Button(action: onAdd) {
                DIcon(name: "plus", size: 22).foregroundStyle(Self.ink).frame(width: 44, height: 44).background(Self.fill, in: Circle())
            }
            .buttonStyle(.plain).accessibilityLabel(fabLabel)
        }
        .padding(.bottom, 4)
    }
}

/// .archive-form .field-text: --surface fill, a 1pt tangerine edge (the notes area's --line-strong), the 20pt r-pill,
/// 11/13 padding, 14pt. `ltrWhenFilled`: the phone input's `dir="ltr"` once it holds a number (start-aligned, so left).
/// Twin of FieldText in android-native's FormControls.kt.
struct ArchiveField: View {
    let placeholder: String
    @Binding var text: String
    var multiline = false
    var keypad: Keypad? = nil
    var ltrWhenFilled = false
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 20)
        Group {
            if multiline { TextField("", text: $text, axis: .vertical).lineLimit(4...8) }
            else if let keypad { TextField("", text: $text).keypad(keypad) }
            else { TextField("", text: $text) }
        }
        .fieldPlaceholder(placeholder, showing: text.isEmpty, color: c.textDim, alignment: multiline ? .topLeading : .leading)
        .accessibilityLabel(placeholder)
        .font(.dashtan(DashtanDimens.fsBase)).foregroundStyle(c.text).tint(c.signal)
        .environment(\.layoutDirection, ltrWhenFilled && !text.isEmpty ? .leftToRight : layoutDirection)
        .padding(.horizontal, 13).padding(.vertical, 11).frame(minHeight: 48)
        .background(c.surface, in: shape)
        .overlay(shape.stroke(multiline ? c.lineStrong : c.signalLine, lineWidth: 1))
    }

    @Environment(\.layoutDirection) private var layoutDirection
}
