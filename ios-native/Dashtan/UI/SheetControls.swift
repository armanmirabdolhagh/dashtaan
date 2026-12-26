import SwiftUI

/*
 * The day sheet's controls, ported from index.css (the design 2026-10-13..16 frames) so the sheet lays out like the
 * PWA's: glyph bands (.glyph-row), outlined pills three to a row (.sheet-pills / .symptom-grid.is-pills), the sex
 * panel's options (.sex-grid), hint lines (.sheet-hint), the BBT line (.clin-bbt), the divider (.clin-divider) and
 * the rows (.day-row). Every inset is the CSS clamp() on the screen width (Model/SheetInsets.swift). Twin of
 * android-native's SheetControls.kt (7ad338e, with adac2c9, 5bc5b61, a02c658, aeede39 and 8f2c614 on top).
 */

extension EnvironmentValues {
    /// The day sheet's insets for the screen on show, from the shell's measured width.
    var sheetInsets: SheetInsets { SheetInsets.forWidth(shellInsets.vw * 100) }
}

/// The day sheet's palette (index.css `.day-sheet`): black, with the DARK tokens in BOTH themes, so the sheet looks
/// the same whatever the app theme is (a523d8e).
extension DashtanColors {
    static let daySheet = DashtanColors(
        bg: .black, surface: .black, surface2: DashtanColors.dark.surface2,
        text: DashtanColors.dark.text, textDim: DashtanColors.dark.textDim, line: DashtanColors.dark.line,
        cta: DashtanColors.dark.cta, ctaText: DashtanColors.dark.ctaText,
        signal: DashtanColors.dark.signal, signalText: DashtanColors.dark.signalText, signalSoft: DashtanColors.dark.signalSoft,
        signalLine: DashtanColors.dark.signalLine, pms: DashtanColors.dark.pms, pmsSoft: DashtanColors.dark.pmsSoft,
        fertileLine: DashtanColors.dark.fertileLine, fertileSoft: DashtanColors.dark.fertileSoft, isDark: true)
}

/// `.sheet-hint`: the 16pt hint mark, then short dim 11pt text (at 1.7), kept off both edges; `top` above it.
struct SheetHintLine: View {
    let text: String
    var top: CGFloat = 22
    @Environment(\.dashtanColors) private var c
    @Environment(\.sheetInsets) private var i

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            DIcon(name: "hint_mark", size: 16).foregroundStyle(c.textDim).padding(.top, 2).accessibilityHidden(true)
            Text(text).font(.dashtan(11)).foregroundStyle(c.textDim).cssLine(11, 1.7)
                .fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.top, top).padding(.leading, i.hintStart).padding(.trailing, i.hintEnd)
    }
}

/// `.glyph-group-title`: bold 11pt on the glyph band's start edge.
struct GlyphGroupTitle: View {
    let text: String
    var top: CGFloat = 30
    @Environment(\.dashtanColors) private var c
    @Environment(\.sheetInsets) private var i

    var body: some View {
        Text(text).font(.dashtan(11, .bold)).foregroundStyle(c.text)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.top, top).padding(.leading, i.glyphTitle)
            .accessibilityAddTraits(.isHeader)
    }
}

/// One `.glyph-btn`: its picture (drawn in the tint it is given) and a small label under it.
struct BandItem: Identifiable {
    let id: String
    let label: String
    let on: Bool
    let onTap: () -> Void
    let picture: (Color) -> AnyView
}

/// A generated glyph at its drawn size (the band items' usual picture).
func iconPicture(_ name: String, size: CGFloat = 28) -> (Color) -> AnyView {
    { tint in AnyView(DIcon(name: name, size: size).foregroundStyle(tint)) }
}

/// `.glyph-row`: a centred band of borderless glyphs, ~72pt each (82 when there are three), no tile; the chosen one
/// in --signal with its label bold.
struct GlyphBand: View {
    let items: [BandItem]
    let groupLabel: String?
    var top: CGFloat = 22
    @Environment(\.dashtanColors) private var c
    @Environment(\.sheetInsets) private var i

    /// Each glyph takes an equal share of the width the band is really given, up to its basis (82pt for three, else
    /// 72pt), the HStack doing the sharing. Row S2 of the iOS parity audit: the share used to be worked out from the
    /// screen less the sheet's padding, which is wrong inside the fast-log panel (16pt more padding each side), so the
    /// band came out 32pt too wide and pushed the whole day sheet past both edges of an iPhone SE.
    var body: some View {
        let basis: CGFloat = items.count == 3 ? 82 : 72
        HStack(alignment: .top, spacing: 0) {
            ForEach(items) { g in
                Button(action: g.onTap) {
                    VStack(spacing: 8) {
                        g.picture(g.on ? c.signal : c.text)
                        // Between words only (S9, 2026-12-04): «خو/ب», «خیل/ی کم» at the largest sizes.
                        WordSafeText(text: g.label, size: 10, weight: g.on ? .bold : .regular).foregroundStyle(g.on ? c.text : c.textDim)
                            .cssLine(10, 1.5)
                    }
                    .padding(.horizontal, 2).padding(.vertical, 4)
                    .frame(maxWidth: basis).frame(minHeight: 44)
                    .contentShape(RoundedRectangle(cornerRadius: 8))
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(g.on ? [.isButton, .isSelected] : .isButton)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.top, top).padding(.horizontal, i.glyph)
        .accessibilityElement(children: .contain).accessibilityLabel(groupLabel ?? "")
    }
}

/// `.dc-swatch`: the colour of the appearance the label names; a ring marks the chosen one.
struct DischargeSwatch: View {
    let id: String
    let on: Bool
    @Environment(\.dashtanColors) private var c

    var body: some View {
        swatch
            .overlay {
                if on { Capsule().stroke(c.signal, lineWidth: 1.5).padding(-3.5) }
            }
            .accessibilityHidden(true)
    }

    @ViewBuilder private var swatch: some View {
        switch id {
        // Physical left/right, as the CSS gradients draw it: cream on the left, over green on the right.
        case "frothy_yellow_green":
            ZStack(alignment: .leading) {
                Circle().fill(Color.hex(0x6EA96B)).frame(width: 21, height: 21).offset(x: 8)
                Circle().fill(Color.hex(0xEDDCC6)).frame(width: 21, height: 21)
            }
            .frame(width: 29, height: 21, alignment: .leading)
            .environment(\.layoutDirection, .leftToRight)
        case "thick_curd_white": Circle().fill(Color.white).overlay(Circle().stroke(c.line, lineWidth: 1)).frame(width: 21, height: 21)
        case "thin_gray": Circle().fill(Color.hex(0x707070)).frame(width: 21, height: 21)
        default: Circle().stroke(on ? c.signal : c.text, lineWidth: 1).frame(width: 21, height: 21)
        }
    }
}

/// One `.sheet-pill` / `.symp-chip`: outlined, 12pt corners, at least 33 tall, 8/4 padding plus the border (CSS counts
/// it inside the box, aeede39), an optional 15pt glyph 6 before an 11pt label. `light` is the symptom group's
/// hairline (8f2c614: a .5 line, weight 300); chosen, the edge and the text are --signal and the label bold.
struct SheetPill: View {
    let pill: Glyph
    let on: Bool
    var light = false
    var centred = false
    var state: String? = nil
    let onTap: () -> Void
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let ink = on ? c.signalText : c.text
        let line: CGFloat = on || !light ? 1 : 0.5
        let shape = RoundedRectangle(cornerRadius: 12)
        Button(action: onTap) {
            HStack(spacing: 6) {
                if let icon = pill.icon { DIcon(name: icon, size: 15).foregroundStyle(ink).accessibilityHidden(true) }
                // A label never breaks inside a word (CSS's `min-width:auto` and `overflow-wrap:normal`; «تحریک‌پذیری»: a
                // ZWNJ is no break point, Android gaps row F4). A word wider than the column shrinks the label instead:
                // a one-word label held at full width made the day sheet wider than the phone (S2), and a long English
                // word broke into pieces («Mitte/lschm/erz», S15, 2026-12-04).
                WordSafeText(text: pill.label, size: 11, weight: on ? .bold : light ? .light : .regular,
                             alignment: centred ? .center : .leading, minScale: 0.4)
                    .foregroundStyle(ink).cssLine(11, 1.3)
            }
            .frame(maxWidth: .infinity, alignment: centred ? .center : .leading)
            .padding(.horizontal, 8 + line).padding(.vertical, 4 + line)
            .frame(minHeight: 33)
            .overlay(shape.inset(by: line / 2).stroke(on ? c.signal : c.text,
                                                      style: StrokeStyle(lineWidth: line, dash: pill.dashed ? [4, 3] : [])))
            .contentShape(shape)
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? [.isButton, .isSelected] : .isButton)
        .accessibilityLabel(pill.aria ?? pill.label)
        .accessibilityValue(on && pill.aria == nil ? (state ?? "") : "")
    }
}

/// `.sheet-pills` / `.symptom-grid.is-pills`: outlined pills `columns` to a row, 10 apart (13 between rows, 10 for the
/// hairline group), between the pill insets. Rows share one height, as a CSS grid row does.
struct SheetPillGrid: View {
    let pills: [Glyph]
    let isOn: (String) -> Bool
    let onTap: (String) -> Void
    var columns = 3
    var light = false
    var centred = false
    var top: CGFloat = 20
    var groupLabel: String? = nil
    /// A chosen pill's spoken state (a symptom's level); nil says nothing beyond "selected".
    var stateLabel: ((String) -> String?)? = nil
    @Environment(\.sheetInsets) private var i
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        // Two to a row at an accessibility text size: three columns of 30pt words do not fit a phone (row S2).
        // index.css `.sheet-pills:lang(hy)`: Armenian words run about a third longer, so two to a row there too (2026-12-26).
        let armenian = I18n.baseLanguage(I18n.locale) == "hy"
        let columns = typeSize.isAccessibilitySize || (armenian && self.columns == 3) ? min(self.columns, 2) : self.columns
        let rows = stride(from: 0, to: pills.count, by: columns).map { Array(pills[$0..<min($0 + columns, pills.count)]) }
        VStack(spacing: light ? 10 : 13) {
            ForEach(rows.indices, id: \.self) { r in
                HStack(alignment: .top, spacing: 10) {
                    ForEach(rows[r]) { p in
                        SheetPill(pill: p, on: isOn(p.id), light: light, centred: centred, state: stateLabel?(p.id)) { onTap(p.id) }
                            .frame(maxHeight: .infinity)
                    }
                    ForEach(0..<(columns - rows[r].count), id: \.self) { _ in Color.clear.frame(maxWidth: .infinity) }
                }
                .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(.top, top).padding(.leading, i.pillStart).padding(.trailing, i.pillEnd)
        .accessibilityElement(children: .contain).accessibilityLabel(groupLabel ?? "")
    }
}

/// `.sex-grid`: a centred band like the other logs' glyph rows, always ONE row (a02c658: a wrapping band stacked the
/// two EC pills). Each option is as wide as its content (5bc5b61), 16 apart; only on a phone too narrow for that
/// does an option shrink and its label wrap inside it. A glyph at each option's start, a light 14pt label.
struct SexGrid: View {
    let items: [BandItem]
    let groupLabel: String
    var top: CGFloat = 22
    @Environment(\.dashtanColors) private var c
    @Environment(\.sheetInsets) private var i

    var body: some View {
        // `.sex-opt:lang(hy){font-size:var(--fs-sm);gap:8px}` (2026-12-26).
        let armenian = I18n.baseLanguage(I18n.locale) == "hy"
        HStack(spacing: 16) {
            ForEach(items) { g in
                let ink = g.on ? c.signalText : c.text
                Button(action: g.onTap) {
                    HStack(spacing: armenian ? 8 : 10) {
                        g.picture(ink)
                        Text(g.label).font(.dashtan(armenian ? 12 : 14, g.on ? .bold : .light)).foregroundStyle(ink)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                    .frame(minHeight: 44)
                    .contentShape(RoundedRectangle(cornerRadius: 8))
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(g.on ? [.isButton, .isSelected] : .isButton)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.top, top).padding(.leading, i.pillStart).padding(.trailing, i.pillEnd)
        .accessibilityElement(children: .contain).accessibilityLabel(groupLabel)
    }
}

/// `.ec-disc`: the emergency pill's coloured disc with its slash; a ring when chosen (components.jsx EC_DISC_COLOR).
struct EcDisc: View {
    let type: String
    let on: Bool
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let fill = type == "lng" ? Color.hex(0x2F68FA) : type == "upa" ? Color.hex(0x9832DC) : c.text
        Circle().fill(fill)
            .overlay {
                Path { p in p.move(to: CGPoint(x: 22 * 0.95, y: 22 * 0.1)); p.addLine(to: CGPoint(x: 22 * 0.05, y: 22 * 0.9)) }
                    .stroke(Color.black, lineWidth: 2)
            }
            .frame(width: 22, height: 22)
            .overlay { if on { Circle().stroke(c.signal, lineWidth: 1.5).padding(-3.5) } }
            .environment(\.layoutDirection, .leftToRight)
            .accessibilityHidden(true)
    }
}

/// `.clin-divider`: a #D9D9D9 hairline between the pill insets, 26 above.
struct ClinDivider: View {
    @Environment(\.sheetInsets) private var i

    var body: some View {
        Rectangle().fill(Color.hex(0xD9D9D9)).frame(height: 1)
            .padding(.top, 26).padding(.leading, i.pillStart).padding(.trailing, i.pillEnd)
            .accessibilityHidden(true)
    }
}

/// One `.day-row`: at least 54 tall, the chevron (always pointing down) at the row inset, 17 more after it, then 14
/// between the parts. `open` turns label and chevron --signal-text (`.day-row.is-open`). The row is a <button> on
/// the PWA, so its label sits on SwiftUI's own line (Chromium's `normal`).
struct DayRow<Content: View>: View {
    let open: Bool
    let onTap: () -> Void
    @ViewBuilder let content: () -> Content
    @Environment(\.dashtanColors) private var c
    @Environment(\.sheetInsets) private var i

    var body: some View {
        Button(action: onTap) {
            HStack(spacing: 14) {
                DIcon(name: "chevron_down", size: 22).padding(.trailing, 17).accessibilityHidden(true)
                content()
                Spacer(minLength: 0)
            }
            .foregroundStyle(open ? c.signalText : c.text)
            .padding(.leading, i.rowStart).padding(.vertical, 4)
            .frame(minHeight: 54)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}
