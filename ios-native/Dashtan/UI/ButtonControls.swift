import SwiftUI

/// The .btn variants. `plain` is a bare `.btn`: the class sets no background, so Chromium's own button face
/// shows (#EFEFEF, black text), as on the lock screen's unlock button.
enum BtnKind { case plain, signal, ghost, quiet, danger }

/// .btn: a pill, 15pt padding, 14pt weight 500, a 16pt icon 8pt before the label; full width unless `fill` is
/// false (`.lock-inline-btn`) or it is `small` (.btn-sm: 9/14 padding, 12pt). Signal is the CTA fill (ink on
/// light, smoke on dark), ghost is filled (--surface-2, --line), quiet is an outline (--line-strong), danger an
/// outline in the signal colour, so a destructive action never reads as the main one. In an open Data row ghost
/// and quiet take their white-alpha `.data-row-body` inks (`\.dataOnInk`). `ink` recolours the label alone
/// (`.lock-danger-text`). Disabled is `.btn[disabled]`. Twin of android-native's ButtonControls.kt.
struct PwaButton: View {
    let label: String
    let icon: String?
    let kind: BtnKind
    var enabled = true
    var small = false
    var fill = true
    var ink: Color? = nil
    let action: () -> Void
    @Environment(\.dashtanColors) private var c
    @Environment(\.dataOnInk) private var onInk
    /// The (clamped) text size, for the arrow run in `withArrowFont`, which `Font.system(size:)` does not scale itself.
    @Environment(\.dynamicTypeSize) private var typeSize

    /// Chromium's default button colours (ButtonFace / ButtonText in its light scheme), which a bare `.btn` keeps.
    private static let uaFace = Color.hex(0xEFEFEF)
    private static let uaText = Color.black

    private var inks: (fill: Color, edge: Color, ink: Color) {
        if !enabled { return (c.surface2, c.lineStrong, c.textDim) }
        switch kind {
        case .plain: return (Self.uaFace, .clear, Self.uaText)
        case .signal: return (c.cta, c.cta, c.ctaText)
        // On the open Data row's ink card the label takes the dark theme's --signal-text (8f2c614: AA there).
        case .danger: return (.clear, c.signalLine, onInk ? DashtanColors.dark.signalText : c.signal)
        case .ghost: return onInk ? (Color.white.opacity(0.1), Color.white.opacity(0.25), DataInk.text) : (c.surface2, c.line, c.text)
        case .quiet: return onInk ? (.clear, Color.white.opacity(0.4), DataInk.text) : (.clear, c.lineStrong, c.text)
        }
    }

    var body: some View {
        let k = inks
        let tint = enabled ? ink ?? k.ink : k.ink
        Button(action: action) {
            HStack(spacing: 8) {
                if let icon { DIcon(name: icon, size: 16).foregroundStyle(tint) }
                // `text-align:center`: a label that wraps keeps every line centred.
                Text(withArrowFont(label, size: small ? DashtanDimens.fsSm : DashtanDimens.fsBase, weight: .medium, typeSize: typeSize))
                    .font(.dashtan(small ? DashtanDimens.fsSm : DashtanDimens.fsBase, .medium)).foregroundStyle(tint)
                    .multilineTextAlignment(.center).fixedSize(horizontal: !fill || small, vertical: true)
            }
            .padding(.horizontal, small ? 14 : 15).padding(.vertical, small ? 9 : 15)
            .frame(maxWidth: fill && !small ? .infinity : nil, minHeight: 44)
            .background(k.fill, in: Capsule())
            .overlay(Capsule().stroke(k.edge, lineWidth: 1))
            .contentShape(Capsule())
        }
        .buttonStyle(.plain).disabled(!enabled).opacity(enabled ? 1 : 0.6)
    }
}
