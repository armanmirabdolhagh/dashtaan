import SwiftUI

/*
 * The fast log's pieces (FastLog.jsx), each a port of one index.css rule, named after it. Twin of
 * android-native's FastLogControls.kt:
 *   FastLogPanelBox   .quicklog-panel + .quicklog-head (.quicklog-title, .quicklog-saves)
 *   FastLogRow        .quicklog-row + .quicklog-row-label (a --line rule under every row but the last)
 *   FastLogBbt        .quicklog-bbt + .ql-unit
 *   FastLogNote       .quicklog-note
 *   FastLogSetup      .quicklog-setup, -title, -text (its button is a .btn-ghost PwaButton)
 *   FieldText         `.field-text` as a one-line input (the pain card's note)
 * The controls inside the rows are the day sheet's own, as the PWA's fast log reuses its day-editor components.
 */

/// .quicklog-panel: a 1.5pt --signal-line outline, 22pt corners, 14/16/12 padding, 22pt below; its head is the title
/// (14pt, 800) and «خودکار ذخیره می‌شه» (10pt dim) on one baseline.
struct FastLogPanelBox<Content: View>: View {
    let title: String
    let saves: String
    @ViewBuilder let content: () -> Content
    @Environment(\.dashtanColors) private var c

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .lastTextBaseline, spacing: 12) {
                Text(title).font(.dashtan(DashtanDimens.fsBase, .heavy)).foregroundStyle(c.text).frame(maxWidth: .infinity, alignment: .leading)
                Text(saves).font(.dashtan(DashtanDimens.fs2xs)).foregroundStyle(c.textDim)
            }
            .padding(.bottom, 2)
            content()
        }
        .padding(.horizontal, 16).padding(.top, 14).padding(.bottom, 12)
        .overlay(RoundedRectangle(cornerRadius: 22).stroke(c.signalLine, lineWidth: 1.5))
        .accessibilityElement(children: .contain).accessibilityLabel(title)
        .padding(.bottom, 22)
    }
}

/// .quicklog-row: 16pt above and below, a --line rule under it unless it is the `last`; its label (12pt, 500, --text)
/// 10pt above the control.
struct FastLogRow<Content: View>: View {
    let label: String
    let last: Bool
    @ViewBuilder let content: () -> Content
    @Environment(\.dashtanColors) private var c

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            VStack(alignment: .leading, spacing: 0) {
                Text(label).font(.dashtan(DashtanDimens.fsSm, .medium)).foregroundStyle(c.text).padding(.bottom, 10)
                content()
            }
            .padding(.vertical, 16)
            if !last { c.line.frame(height: 1) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// .quicklog-bbt: the temperature field, then its unit hint (12pt dim), 10pt apart.
struct FastLogBbt<Field: View>: View {
    let unit: String
    @ViewBuilder let field: () -> Field
    @Environment(\.dashtanColors) private var c

    var body: some View {
        HStack(spacing: 10) {
            field()
            Text(unit).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
        }
    }
}

/// .quicklog-note: 12pt dim at 1.85, 10pt under the control (2pt in from either side).
struct FastLogNote: View {
    let text: String
    @Environment(\.dashtanColors) private var c

    var body: some View {
        Text(text).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).cssLine(DashtanDimens.fsSm, 1.85)
            .fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
            .padding(.top, 10).padding(.horizontal, 2)
    }
}

/// .quicklog-setup: --surface-2 with a --line edge, 12pt corners, 14pt padding, 14pt above; the title (12pt, 500), the
/// text (12.5pt dim at 1.9, 12pt above the button), then `button`.
struct FastLogSetup<Action: View>: View {
    let title: String
    let text: String
    @ViewBuilder let button: () -> Action
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 12)
        VStack(alignment: .leading, spacing: 0) {
            Text(title).font(.dashtan(DashtanDimens.fsSm, .medium)).foregroundStyle(c.text).padding(.bottom, 6)
            Text(text).font(.dashtan(12.5)).foregroundStyle(c.textDim).cssLine(12.5, 1.9)
                .fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading).padding(.bottom, 12)
            button()
        }
        .padding(14)
        .background(c.surface2, in: shape).overlay(shape.stroke(c.line, lineWidth: 1))
        .padding(.top, 14)
    }
}

/// The look of a FieldText: `.field-text` (14pt, 11/13 padding) or an inline override of it.
struct FieldTextStyle {
    let fontSize: CGFloat
    let padH: CGFloat
    let padV: CGFloat
    static let base = FieldTextStyle(fontSize: 14, padH: 13, padV: 11)
    /// PainCard's note: `fontSize:13, padding:'8px 12px'`.
    static let painNote = FieldTextStyle(fontSize: 13, padH: 12, padV: 8)
}

/// `.field-text` as a one-line input: --surface-2 with a --line edge (--line-strong while focused), a pill, the
/// placeholder dim. When it writes is the caller's (the binding); the look is this view's.
struct FieldText: View {
    @Binding var text: String
    let placeholder: String
    var style: FieldTextStyle = .base
    @FocusState private var focused: Bool
    @Environment(\.dashtanColors) private var c

    var body: some View {
        TextField("", text: $text).fieldPlaceholder(placeholder, showing: text.isEmpty, color: c.textDim)
            .font(.dashtan(style.fontSize)).foregroundStyle(c.text).tint(c.text)
            .focused($focused).submitLabel(.done)
            .padding(.horizontal, style.padH).padding(.vertical, style.padV)
            .background(c.surface2, in: Capsule())
            .overlay(Capsule().stroke(focused ? c.lineStrong : c.line, lineWidth: 1))
            .accessibilityLabel(placeholder)
    }
}
