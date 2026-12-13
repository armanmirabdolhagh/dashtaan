import SwiftUI

/*
 * The Data tab's shared pieces, each a port of one index.css rule, named after it. Twin of android-native's
 * DataControls.kt:
 *   DataRow / DataRowBody / DataRowSubtitle   .data-row, -head, -title-line, -icon, -chevron, -subtitle(-badge),
 *                                             .data-row.expanded, .data-row.danger, .data-row-body
 *   DataNote                                  .note, and `.data-row-body .note`
 *   SelectField                               select.field, `.data-row-body select.field`
 *   ProfileNameInput                          .data-profile-name-input
 *   VisitPrepLink / VisitPrepFacts / VisitPrepQTitle / VisitPrepQuestion / RingCheck / VisitPrepQNote
 *                                             .visitprep-link, -facts, -q-title, -q, -q-ring (= .danger-check-ring), -q-note
 * An open row is the ink card in both themes (var(--ink) is not theme-adaptive), so everything inside a
 * DataRowBody reads `\.dataOnInk` and takes the `.data-row-body …` colours, as the CSS descendant rules do.
 * Buttons are ButtonControls.swift's `PwaButton`, which reads the same flag.
 */

// MARK: Inks

/// var(--ink): the open row's card in either theme, and the white-alpha inks drawn on it.
enum DataInk {
    static let card = Color.hex(0x141414)
    static let text = Color.white
    /// rgba(255,255,255,.65): `.data-row.expanded .data-row-subtitle`, `.data-row-body .note`, the chevron.
    static let dim = Color.white.opacity(0.65)
}

private struct DataOnInkKey: EnvironmentKey { static let defaultValue = false }

extension EnvironmentValues {
    /// True inside an open row's body: the pieces below take their `.data-row-body …` colours (Android's LocalOnInk).
    var dataOnInk: Bool {
        get { self[DataOnInkKey.self] }
        set { self[DataOnInkKey.self] = newValue }
    }
}

/// --r-lg: select.field's corner.
private let rLg: CGFloat = 20

// MARK: .data-row

/// How a .data-row opens: a page (‹, never expanded), or its body in place (⌄, turned over when open).
enum RowOpen {
    case page(() -> Void)
    case inPlace(expanded: Bool, toggle: () -> Void)
}

/// One row's head: the icon, the title and the subtitle under them.
struct DataRowHead {
    let icon: String
    let title: String
    let subtitle: String?
    var badge = false
    var danger = false
}

/// .data-row: a --surface-2 card (r-card) with its head as one button. Open, it turns into the ink card (white
/// title, signal icon, dimmed subtitle and chevron) and shows `content` in a DataRowBody. The danger row is
/// transparent with a 1.5px signal outline while closed, and its title stays --signal-text in both states.
struct DataRow<Content: View>: View {
    let head: DataRowHead
    let open: RowOpen
    /// `.data-row-visitprep.expanded .data-row-subtitle{display:none}`: open, the title stands alone.
    var hideSubtitleWhenOpen = false
    @ViewBuilder var content: () -> Content
    @Environment(\.dashtanColors) private var c

    private var expanded: Bool { if case .inPlace(let e, _) = open { return e }; return false }

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: DashtanDimens.rCard)
        VStack(alignment: .leading, spacing: 0) {
            Button(action: tap) { headView.contentShape(Rectangle()) }
                .buttonStyle(.plain).accessibilityLabel(head.title)
            if expanded {
                // .data-row-body: `padding:4px 20px 20px`, on the ink card in both themes.
                VStack(alignment: .leading, spacing: 0) { content() }
                    .padding(.horizontal, 20).padding(.top, 4).padding(.bottom, 20)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .environment(\.dataOnInk, true)
                    .environment(\.dashtanColors, .dark)
            }
        }
        .background(expanded ? DataInk.card : head.danger ? Color.clear : c.surface2, in: shape)
        .overlay(shape.stroke(head.danger && !expanded ? c.signalLine : .clear, lineWidth: 1.5))
        // `.data-row.danger{margin-top:26px}`: the wipe row stands apart from the list.
        .padding(.top, head.danger ? 26 : 0).padding(.bottom, 14)
    }

    private func tap() {
        switch open {
        case .page(let go): go()
        case .inPlace(_, let toggle): toggle()
        }
    }

    private var headView: some View {
        // Open, the row is the ink card in both themes, so its red title takes the dark theme's --signal-text (5.4:1 on the
        // ink; the light one measured 3.71:1 there, 8f2c614).
        let title = head.danger ? (expanded ? DashtanColors.dark.signalText : c.signalText) : expanded ? DataInk.text : c.text
        let chevron = expanded ? DataInk.dim : c.textDim
        return VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 8) {
                DIcon(name: head.icon, size: 18).foregroundStyle(expanded ? c.signal : c.text)
                Text(head.title).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(title)
                    .cssLine(DashtanDimens.fsBase, 1.8).frame(maxWidth: .infinity, alignment: .leading)
                if case .page = open {
                    // ‹ points to the outer edge: flipped in a left-to-right interface.
                    DIcon(name: "chevron_left", size: 16).foregroundStyle(chevron).pointing(.end)
                } else {
                    DIcon(name: "chevron_down", size: 16).foregroundStyle(chevron).rotationEffect(.degrees(expanded ? 180 : 0))
                }
            }
            if let subtitle = head.subtitle, !(expanded && hideSubtitleWhenOpen) {
                DataRowSubtitle(text: subtitle, badge: head.badge, expanded: expanded)
            }
        }
        .padding(.horizontal, 20).padding(.vertical, 18).frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
    }
}

/// .data-row-subtitle (6pt under the title, 12/19.2) and its opt-in status pill, .data-row-subtitle-badge.
private struct DataRowSubtitle: View {
    let text: String
    let badge: Bool
    let expanded: Bool
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let label = Text(text).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(expanded ? DataInk.dim : c.textDim)
            .cssLine(DashtanDimens.fsSm, 1.6).fixedSize(horizontal: false, vertical: true)
        Group {
            if badge {
                label.padding(.horizontal, 11).padding(.vertical, 4)  // 10/3 + the 1pt border
                    .background(expanded ? Color.white.opacity(0.1) : c.surface, in: Capsule())
                    .overlay(Capsule().stroke(expanded ? Color.white.opacity(0.25) : c.line, lineWidth: 1))
            } else {
                label
            }
        }
        .padding(.top, 6)
    }
}

// MARK: .note

/// .note: 12pt, line-height 1.8, dim (white .65 on the ink card). `top` is its margin-top (12 unless the call
/// site sets 0).
struct DataNote: View {
    let text: String
    var top: CGFloat = 12
    var bottom: CGFloat = 0
    var color: Color? = nil
    @Environment(\.dashtanColors) private var c
    @Environment(\.dataOnInk) private var onInk

    var body: some View {
        Text(text).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(color ?? (onInk ? DataInk.dim : c.textDim))
            .cssLine(DashtanDimens.fsSm, 1.8).fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading).padding(.top, top).padding(.bottom, bottom)
    }
}

// MARK: select.field

/// select.field: a 20pt-radius field (13pt padding, 14pt text) showing the chosen option, with the select's
/// chevron at the end edge. Tapping opens the options as a menu. On the ink card it takes
/// `.data-row-body select.field`'s white-alpha fill and edge.
struct SelectField: View {
    let options: [(id: String, label: String)]
    let selectedId: String
    let ariaLabel: String
    let onSelect: (String) -> Void
    @Environment(\.dashtanColors) private var c
    @Environment(\.dataOnInk) private var onInk

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: rLg)
        let ink = onInk ? DataInk.text : c.text
        let label = options.first { $0.id == selectedId }?.label ?? options.first?.label ?? ""
        Menu {
            ForEach(options, id: \.id) { o in
                Button { onSelect(o.id) } label: {
                    if o.id == selectedId { Label(o.label, systemImage: "checkmark") } else { Text(o.label) }
                }
            }
        } label: {
            HStack(spacing: 12) {
                Text(label).font(.dashtan(DashtanDimens.fsBase)).foregroundStyle(ink).frame(maxWidth: .infinity, alignment: .leading)
                DIcon(name: "chevron_down", size: 14).foregroundStyle(ink)
            }
            .padding(.leading, 13).padding(.trailing, 6).padding(.vertical, 13).frame(minHeight: 44)
            .background(onInk ? Color.white.opacity(0.08) : c.surface2, in: shape)
            .overlay(shape.stroke(onInk ? Color.white.opacity(0.2) : c.line, lineWidth: 1))
            .contentShape(shape)
        }
        .accessibilityLabel(ariaLabel).accessibilityValue(label)
    }
}

// MARK: .data-profile-name-input

/// .data-profile-name-input: --surface-2, a --line-strong edge, r-sm, 10/13 padding, 20pt bold; the placeholder
/// in the same face, dim.
struct ProfileNameInput: View {
    @Binding var text: String
    let placeholder: String
    let onDone: () -> Void
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: DashtanDimens.rSm)
        TextField("", text: $text).fieldPlaceholder(placeholder, showing: text.isEmpty, color: c.textDim)
            .font(.dashtan(DashtanDimens.fsLg, .bold)).foregroundStyle(c.text).tint(c.text)
            .submitLabel(.done).onSubmit(onDone)
            .padding(.horizontal, 13).padding(.vertical, 10)
            .background(c.surface2, in: shape).overlay(shape.stroke(c.lineStrong, lineWidth: 1))
            .accessibilityLabel(placeholder)
    }
}

// MARK: «آماده‌سازی برای ویزیت» (.visitprep-*)

/// .visitprep-link: a 22pt white glyph, then the label in bold 12pt signal, underlined by a 1px signal rule 6pt below.
struct VisitPrepLink: View {
    let label: String
    let icon: String
    let action: () -> Void
    @Environment(\.dashtanColors) private var c

    var body: some View {
        Button(action: action) {
            HStack(spacing: 12) {
                DIcon(name: icon, size: 22).foregroundStyle(DataInk.text)
                Text(label).font(.dashtan(DashtanDimens.fsSm, .bold)).foregroundStyle(c.signal)
                    .padding(.bottom, 6).overlay(alignment: .bottom) { c.signal.frame(height: 1) }
            }
            .padding(.top, 6).padding(.bottom, 10).frame(minHeight: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain).accessibilityLabel(label).padding(.bottom, 14)
    }
}

/// .visitprep-facts: label/value lines in a white .07 inset box (12pt radius, 10/12 padding, 6pt apart), 18pt
/// above the questions.
struct VisitPrepFacts: View {
    let facts: [VisitBriefModel.Fact]

    var body: some View {
        if !facts.isEmpty {
            VStack(alignment: .leading, spacing: 6) {
                ForEach(facts.indices, id: \.self) { i in
                    HStack(alignment: .top, spacing: 12) {
                        Text(facts[i].label).font(.dashtan(DashtanDimens.fsXs)).foregroundStyle(DataInk.dim)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        Text(facts[i].value).font(.dashtan(DashtanDimens.fsXs, .medium)).foregroundStyle(DataInk.text)
                            .multilineTextAlignment(.trailing)
                    }
                }
            }
            .padding(.horizontal, 12).padding(.vertical, 10).frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.white.opacity(0.07), in: RoundedRectangle(cornerRadius: 12))
            .padding(.bottom, 18)
        }
    }
}

/// .visitprep-q-title: a 22pt #DFDFEC glyph, then the heading in bold 14pt white; 12pt above the list.
struct VisitPrepQTitle: View {
    let text: String
    let icon: String

    var body: some View {
        HStack(spacing: 12) {
            DIcon(name: icon, size: 22).foregroundStyle(Color.hex(0xDFDFEC))
            Text(text).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(DataInk.text).accessibilityAddTraits(.isHeader)
        }
        .padding(.bottom, 12)
    }
}

/// .visitprep-q: a RingCheck, then the question (12pt, 1.6; white .55 once asked) and its evidence line (11pt, white .6).
struct VisitPrepQuestion: View {
    let question: String
    let evidence: String?
    let asked: Bool
    let onToggle: () -> Void

    var body: some View {
        Button(action: onToggle) {
            HStack(alignment: .top, spacing: 12) {
                RingCheck(on: asked)
                VStack(alignment: .leading, spacing: 2) {
                    Text(question).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(asked ? Color.white.opacity(0.55) : DataInk.text)
                        .cssLine(DashtanDimens.fsSm, 1.6).fixedSize(horizontal: false, vertical: true)
                    if let evidence {
                        Text(evidence).font(.dashtan(DashtanDimens.fsXs)).foregroundStyle(Color.white.opacity(0.6))
                            .cssLine(DashtanDimens.fsXs, 1.6).fixedSize(horizontal: false, vertical: true)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .frame(minHeight: 32).contentShape(Rectangle())
        }
        .buttonStyle(.plain).accessibilityLabel(question).accessibilityAddTraits(asked ? .isSelected : [])
    }
}

/// .visitprep-q-ring / .danger-check-ring: a 20pt circle with a 1.5px signal edge (1pt inline margin); ticked,
/// it fills with the signal colour and shows the ::after tick, a 5×9 white L with a 2px stroke, turned 45° and
/// lifted 1pt.
struct RingCheck: View {
    let on: Bool
    @Environment(\.dashtanColors) private var c

    var body: some View {
        ZStack {
            if on {
                Circle().fill(c.signal)
                RingTick().stroke(Color.white, style: StrokeStyle(lineWidth: 2, lineCap: .butt, lineJoin: .miter))
                    .frame(width: 5, height: 9).rotationEffect(.degrees(45)).offset(y: -1)
            } else {
                Circle().strokeBorder(c.signal, lineWidth: 1.5)
            }
        }
        .frame(width: 20, height: 20).padding(.horizontal, 1).accessibilityHidden(true)
    }
}

/// The tick: the ::after box's right and bottom borders (an L), inset by half the stroke.
private struct RingTick: Shape {
    func path(in r: CGRect) -> Path {
        var p = Path()
        p.move(to: CGPoint(x: r.maxX - 1, y: r.minY))
        p.addLine(to: CGPoint(x: r.maxX - 1, y: r.maxY - 1))
        p.addLine(to: CGPoint(x: r.minX, y: r.maxY - 1))
        return p
    }
}

/// .visitprep-q-note: 11pt, white .5, 14pt under the list.
struct VisitPrepQNote: View {
    let text: String

    var body: some View {
        Text(text).font(.dashtan(DashtanDimens.fsXs)).foregroundStyle(Color.white.opacity(0.5))
            .cssLine(DashtanDimens.fsXs, 1.6).fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading).padding(.top, 14)
    }
}
