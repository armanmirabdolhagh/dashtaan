import SwiftUI

/*
 * The app lock's pieces (LockSettings.jsx inline in Settings, and components.jsx LockScreen), each a port of
 * one index.css rule or inline style, named after it. Twin of android-native's LockControls.kt:
 *   SettingsDisclosurePanel        .settings-disclosure-panel (the 2px rule along the start edge)
 *   LockIntro                      .notif-desc.notif-page-intro inside it
 *   LockStatus / LockStatusIcon    .lock-status, .lock-status-icon(.is-on), .notif-desc(.lock-status-active)
 *   LockFields / LockWarn / LockActions   .lock-fields, .lock-warn, .lock-actions
 *   PinField                       .field as a PIN input (masked, digits, LTR value, the placeholder at the start)
 *   LockDecoyCard / LockDecoyActive   `.lock-settings-inline .lock-card-decoy`, .lock-decoy-head/-desc/-active
 *   LockScreenGlyph                LockScreen's 56pt round glyph
 * Buttons are ButtonControls.swift's `PwaButton`.
 */

/// --panel-rule: color-mix(currentColor 18%), the hairline tint the Settings panels use.
private func panelRule(_ c: DashtanColors) -> Color { c.text.opacity(0.18) }

/// .settings-disclosure-panel: a 2pt rule on the start edge, the content 14pt in from it, 14pt below.
struct SettingsDisclosurePanel<Content: View>: View {
    @ViewBuilder let content: () -> Content
    @Environment(\.dashtanColors) private var c

    var body: some View {
        VStack(alignment: .leading, spacing: 0) { content() }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.leading, 2 + 14)
            .overlay(alignment: .leading) { panelRule(c).frame(width: 2) }
            .padding(.bottom, 14)
    }
}

/// `.settings-disclosure-panel .notif-page-intro`: 12pt dim, 1.8, 10pt above the status.
struct LockIntro: View {
    let text: String
    @Environment(\.dashtanColors) private var c

    var body: some View {
        Text(text).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).cssLine(DashtanDimens.fsSm, 1.8)
            .fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading).padding(.bottom, 10)
    }
}

/// .lock-status-icon: a 38pt round chip, --surface-2 and dim; on, the signal tints (`.is-on`). The glyph at 20pt.
struct LockStatusIcon: View {
    let on: Bool
    @Environment(\.dashtanColors) private var c

    var body: some View {
        DIcon(name: "lock", size: 20).foregroundStyle(on ? c.signalOnSoft : c.textDim)
            .frame(width: 38, height: 38).background(on ? c.signalSoft : c.surface2, in: Circle()).accessibilityHidden(true)
    }
}

/// .lock-status: the chip, the state line (.notif-desc, the signal colour when on), then `action` at the end edge.
struct LockStatus<Action: View>: View {
    let on: Bool
    let text: String
    @ViewBuilder let action: () -> Action
    @Environment(\.dashtanColors) private var c
    @Environment(\.dynamicTypeSize) private var typeSize

    // At accessibility sizes the action goes under the chip and its line (2026-12-04): beside «فعال‌سازی قفل» on an SE
    // the line was a word wide and broke «غیرف/عاله», as the lock actions did (S24).
    var body: some View {
        if typeSize.isAccessibilitySize {
            VStack(alignment: .leading, spacing: 12) {
                HStack(spacing: 12) { LockStatusIcon(on: on); line }
                action()
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            HStack(spacing: 12) {
                LockStatusIcon(on: on)
                line
                action()
            }
        }
    }

    private var line: some View {
        Text(text).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(on ? c.signal : c.textDim)
            .fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading).padding(.top, 2)
    }
}

/// .lock-fields: a column, 12pt between children and 12pt above.
struct LockFields<Content: View>: View {
    @ViewBuilder let content: () -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: 12) { content() }.frame(maxWidth: .infinity, alignment: .leading).padding(.top, 12)
    }
}

/// .lock-warn: an outline in the warning colour (no fill), 8pt corners, 10/12 padding, 12pt text at 1.8.
struct LockWarn<Content: View>: View {
    @ViewBuilder let content: () -> Content
    @Environment(\.dashtanColors) private var c

    var body: some View {
        content().cssLine(DashtanDimens.fsSm, 1.8).fixedSize(horizontal: false, vertical: true)
            .padding(.horizontal, 12).padding(.vertical, 10).frame(maxWidth: .infinity, alignment: .leading)
            .overlay(RoundedRectangle(cornerRadius: 8).stroke(c.signal, lineWidth: 1))
    }
}

/// .lock-actions: the buttons side by side, 8pt apart, each taking an equal share (`.lock-actions .btn{flex:1}`).
struct LockActions<Content: View>: View {
    @ViewBuilder let content: () -> Content

    // Side by side while both labels fit whole; else one under the other (S24, 2026-12-04): at the largest text sizes
    // «انصراف» broke inside the word beside «ذخیره». ViewThatFits measures each label at its one-line width.
    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 8) { content() }
            VStack(spacing: 8) { content() }
        }
    }
}

/// The look of a PinField: the settings field, or LockScreen's inline style (22pt, 8pt tracking, centred, 12pt padding).
struct PinFieldStyle {
    let fontSize: CGFloat
    let tracking: CGFloat
    let padding: CGFloat
    let centred: Bool
    /// .field: 14pt, .05em tracking, 13pt padding.
    static let settings = PinFieldStyle(fontSize: 14, tracking: 0.7, padding: 13, centred: false)
    static let lockScreen = PinFieldStyle(fontSize: 22, tracking: 8, padding: 12, centred: true)
}

/// .field as a PIN input: --surface-2 with a --line edge (--line-strong while focused), the 20pt pill radius, masked
/// digits written left to right, and the placeholder sentence in the interface face at the START edge while empty
/// (`.field::placeholder`), so it reads in her direction while the digits stay LTR. The caller normalises digits.
struct PinField: View {
    @Binding var text: String
    let placeholder: String?
    var style: PinFieldStyle = .settings
    var autoFocus = false
    /// The backup passphrase uses this field too (9af49f2): the same masked .field, any characters.
    var keypad: Keypad = .number
    var ariaLabel: String? = nil
    var onDone: () -> Void = {}
    @FocusState private var focused: Bool
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 20)
        ZStack {
            if text.isEmpty, let placeholder {
                Text(placeholder).font(.dashtan(style.fontSize)).foregroundStyle(c.textDim).lineLimit(1)
                    .frame(maxWidth: .infinity, alignment: style.centred ? .center : .leading)
                    .accessibilityHidden(true)
            }
            // The mask is drawn as plain text, one • per character, and the SecureField's own glyphs are clear (it
            // still takes the input and draws the caret). A SecureField stops drawing its dots when a drawer is
            // presented over it (the enable confirm, `pwaDrawer`), focused or not, so she saw two EMPTY fields under
            // the dim while both held her PIN (iOS gaps V9, 2026-12-05; `PinFieldMaskTests`). Only the length shows,
            // as the system's mask shows it; the system's brief flash of the last typed character is gone, which
            // only helps against someone reading over her shoulder.
            if !text.isEmpty {
                Text(String(repeating: "\u{2022}", count: text.count))
                    .font(.system(size: style.fontSize)).tracking(style.tracking).foregroundStyle(c.text).lineLimit(1)
                    .frame(maxWidth: .infinity, alignment: style.centred ? .center : .leading)
                    .environment(\.layoutDirection, .leftToRight)
                    .accessibilityHidden(true)
            }
            SecureField("", text: $text)
                .keypad(keypad).autocorrectionDisabled().font(.system(size: style.fontSize)).tracking(style.tracking)
                .foregroundStyle(Color.clear).tint(c.text)
                .multilineTextAlignment(style.centred ? .center : .leading)
                .focused($focused).submitLabel(.done).onSubmit(onDone)
                .environment(\.layoutDirection, .leftToRight)
                .accessibilityLabel(ariaLabel ?? placeholder ?? "")
        }
        .padding(style.padding)
        .background(c.surface2, in: shape)
        .overlay(shape.stroke(focused ? c.lineStrong : c.line, lineWidth: 1))
        // The whole pill takes focus, as the PWA's <input> does: the SecureField is only its text line (17pt of a
        // ~43pt pill), so a tap on the padding above or below it did nothing (the audit's "focus stall", 2026-12-01).
        .contentShape(shape)
        .onTapGesture { focused = true }
        .onAppear { if autoFocus { focused = true } }
    }
}

/// `.lock-settings-inline .lock-card-decoy`: a rule above (the panel tint), 14pt either side of it; the heading
/// (13pt, 600), the description (.notif-desc at 1.8, 12pt below), then `content`.
struct LockDecoyCard<Desc: View, Content: View>: View {
    let heading: String
    @ViewBuilder let desc: () -> Desc
    @ViewBuilder let content: () -> Content
    @Environment(\.dashtanColors) private var c

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(heading).font(.dashtan(13, .semibold)).foregroundStyle(c.text).accessibilityAddTraits(.isHeader).padding(.bottom, 6)
            desc().cssLine(DashtanDimens.fsSm, 1.8).fixedSize(horizontal: false, vertical: true).padding(.bottom, 12)
            content()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.top, 14)
        .overlay(alignment: .top) { panelRule(c).frame(height: 1) }
        .padding(.top, 14)
    }
}

/// .lock-decoy-active: the dim 13pt label at the start, the action at the end.
struct LockDecoyActive<Action: View>: View {
    let label: String
    @ViewBuilder let action: () -> Action
    @Environment(\.dashtanColors) private var c

    var body: some View {
        HStack(spacing: 8) {
            Text(label).font(.dashtan(13)).foregroundStyle(c.textDim).frame(maxWidth: .infinity, alignment: .leading)
            action()
        }
    }
}

/// LockScreen's glyph: a 56pt circle in --surface (the page itself in dark, so it reads bare) holding the lock at
/// 26pt in the signal colour.
struct LockScreenGlyph: View {
    @Environment(\.dashtanColors) private var c

    var body: some View {
        DIcon(name: "lock", size: 26).foregroundStyle(c.signal).frame(width: 56, height: 56).background(c.surface, in: Circle())
            .accessibilityHidden(true)
    }
}
