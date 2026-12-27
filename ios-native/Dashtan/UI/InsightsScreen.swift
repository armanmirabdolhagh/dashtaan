import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

/// Where a note's button leads; the screen itself never decides navigation.
struct InsightsActions {
    let onDismissNote: (String) -> Void
    let onOpenTab: (String) -> Void
    /// Deletes a year's days and returns how many went; nil under decoy, so the trashcan is absent there.
    var onDeleteYear: ((Int) -> Int)? = nil
    var onPing: (String, [String: Any?]) -> Void = { _, _ in }
    /// The analysis page's skipped-cycle answer: `noMissedPeriod` on that cycle's start.
    var onNoMissedPeriod: ((String, Bool) -> Void)? = nil
    /// «سؤال داری؟»: opens the wiki page with the caret in its search box. Nil while the wiki tab is on, and under decoy.
    var onOpenWikiSearch: (() -> Void)? = nil
}

/// View-local state (no `@State`: see ios-native/AGENTS.md, CommandLineTools builds).
@MainActor final class InsightsViewState: ObservableObject {
    @Published var historyExpanded = false
    @Published var explainerOpen = false
    /// PhaseChip's «؟» tooltip (2026-11-24); closed again whenever the phase changes.
    @Published var phaseOpenFor: String? = nil
    @Published var openRow: String? = nil
    @Published var selectedYear: Int? = nil
    @Published var briefYear: Int? = nil
    @Published var confirmDeleteYear: Int? = nil
}

/// The Insights tab, painted to the PWA's frames (src/tabs/Insights.jsx + index.css .insights-page).
/// Every word and every which-card-when decision comes from `InsightsModel`, whose golden test replays
/// the rendered PWA; this file only lays it out. Twin of android-native's `ui/InsightsScreen.kt`.
struct InsightsScreenView: View {
    let request: InsightsModel.Request
    let catalog: Catalog
    let actions: InsightsActions
    @StateObject private var state = InsightsViewState()
    @Environment(\.dashtanColors) private var c

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                if let empty = InsightsModel.empty(request.a) {
                    InsightsEmptyCard(empty: empty) { actions.onOpenTab("calendar") }
                } else {
                    page(builtPage)
                }
                Color.clear.frame(height: navClearance)
            }
            .padding(.horizontal, DashtanDimens.gutter)
        }
        .background(c.bg)
    }

    private var builtPage: InsightsModel.Page {
        var r = request
        r.historyExpanded = state.historyExpanded
        return InsightsModel.build(r)
    }

    @ViewBuilder private func page(_ p: InsightsModel.Page) -> some View {
        Text(p.title).font(.dashtan(DashtanDimens.fsMd, .bold)).foregroundStyle(c.text)
            .frame(maxWidth: .infinity).padding(.top, 8).padding(.bottom, 30).accessibilityAddTraits(.isHeader)
        // The one way into the wiki for a woman who never turns the tab on (Insights.jsx, 2026-11-01).
        InsightsWikiEntry(onSearch: actions.onOpenWikiSearch)
        HStack(spacing: 9) { ForEach(p.chips, id: \.first) { InsightsHeroChip(value: $0.first, label: $0.second) } }
            .padding(.bottom, 10)
        InsightsPhaseCard(page: p, state: state, usualLine: InsightsModel.usualSymptomsLine(p, catalog), onOpenTab: actions.onOpenTab)
        Text(p.summaryTitle).font(.dashtan(DashtanDimens.fsMd, .bold)).foregroundStyle(c.text)
            .padding(.top, 27).padding(.bottom, 29).accessibilityAddTraits(.isHeader)
        InsightsTiles(tiles: p.tiles).padding(.bottom, 24)
        NavigationLink {
            CycleAnalysisScreen(blocks: AnalysisModel.build(.init(a: request.a, days: request.days, calSystem: request.calSystem,
                drspEnabled: request.drspEnabled, catalog: catalog, guide: AnalysisModel.guide(for: I18n.locale))), calSystem: request.calSystem,
                onNoMissedPeriod: actions.onNoMissedPeriod)
        } label: {
            InsightsFullAnalysisLabel(text: p.fullAnalysis)
        }
        .buttonStyle(.plain).padding(.bottom, 28)
        ForEach(p.notes) { InsightsNoteCard(note: $0, actions: actions) }
        InsightsHistoryCard(page: p, request: request, catalog: catalog, state: state)
        InsightsYearReports(request: request, actions: actions, state: state)
        InsightsDisclaimer(page: p)
    }
}

// MARK: - Hero chips and the phase card (.cycle-chip, .cycle-card)

private struct InsightsHeroChip: View {
    let value: String
    let label: String
    @Environment(\.dashtanColors) private var c
    var body: some View {
        VStack(spacing: 1) {
            Text(value).font(.dashtan(DashtanDimens.fsLg, .semibold)).foregroundStyle(c.text)
            Text(label).font(.dashtan(DashtanDimens.fsXs)).foregroundStyle(c.text.opacity(0.7))
        }
        .frame(maxWidth: .infinity, minHeight: 53)
        .background(c.surface2, in: RoundedRectangle(cornerRadius: 17))
        .overlay(RoundedRectangle(cornerRadius: 17).stroke(c.isDark ? c.signalLine : c.line, lineWidth: 1))
    }
}

private struct InsightsPhaseCard: View {
    let page: InsightsModel.Page
    @ObservedObject var state: InsightsViewState
    /// Her usual premenstrual symptoms under the PMS explanation (InsightsModel.usualSymptomsLine).
    let usualLine: String?
    let onOpenTab: (String) -> Void
    @Environment(\.dashtanColors) private var c

    private var phaseOpen: Bool { page.phaseExplanation != nil && state.phaseOpenFor == page.phaseId }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            // The chip and the confidence badge on one line while both fit whole; else the badge goes under the chip
            // (S11, 2026-12-04: at the largest sizes the badge broke inside its word, «اطمینا ن»).
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 8) { chipRow; Spacer(); confidenceBadge }
                VStack(alignment: .leading, spacing: 4) { chipRow; confidenceBadge }
            }
            // PhaseChip's «؟» tooltip (.phase-tooltip): the phase explanation, and under the PMS one her
            // own usual premenstrual symptoms (2026-11-24). Inline here rather than a floating overlay.
            if phaseOpen, let explanation = page.phaseExplanation {
                VStack(alignment: .leading, spacing: 8) {
                    Text(explanation).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
                    if let usualLine { Text(usualLine).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 16).padding(.vertical, 14)
                .background(c.surface, in: RoundedRectangle(cornerRadius: 12))
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(c.lineStrong, lineWidth: 1))
                .padding(.top, 12)
            }
            if state.explainerOpen {
                VStack(alignment: .leading, spacing: 6) {
                    ForEach(page.confidenceExplainer, id: \.self) { Text($0).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim) }
                    // «ثبت پریودهای قبلی» (.conf-past-periods): opens the Calendar to log what she remembers.
                    if let pp = page.confidencePastPeriods {
                        Text(pp.hint).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).padding(.top, 4)
                        PageButton(label: pp.action) { onOpenTab(pp.opensTab) }
                    }
                }
                .padding(.top, 12)
            }
            InsightsPhaseTrack(track: page.track).padding(.top, 26)
            InsightsLegend(labels: page.legend).padding(.top, 27)
        }
        .padding(.horizontal, 20).padding(.top, 17).padding(.bottom, 28)
        .overlay(RoundedRectangle(cornerRadius: 17).stroke(c.line, lineWidth: 1))
    }

    /// .phase-info-btn: a 20pt «؟» disc with a 44pt hit area.
    private var phaseInfoButton: some View {
        Button { state.phaseOpenFor = phaseOpen ? nil : page.phaseId } label: {
            Text(isRtlLocale(I18n.locale) ? "؟" : "?")
                .font(.dashtan(DashtanDimens.fsXs)).foregroundStyle(c.textDim)
                .frame(width: 20, height: 20)
                .background(c.surface2, in: Circle()).overlay(Circle().stroke(c.lineStrong, lineWidth: 1))
                .frame(width: 44, height: 44).contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(tr("phaseChip.info.ariaLabel"))
    }

    @ViewBuilder private var chipRow: some View {
        if let chip = page.phaseChip {
            HStack(spacing: 8) {
                Text(chip).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text).fixedSize()
                    .padding(.horizontal, 12).padding(.vertical, 6).overlay(Capsule().stroke(c.line, lineWidth: 1))
                if page.phaseExplanation != nil { phaseInfoButton }
            }
        }
    }

    private var confidenceBadge: some View {
        // .conf-high / .conf-mid / .conf-low: violet when high, PMS blue when middling, dim when low.
        let (tint, border, fill): (Color, Color, Color) = switch page.confidenceTier {
        case "high": (c.fertileLine, c.fertileLine, c.fertileSoft)
        case "mid": (c.pms, c.pms, c.pmsSoft)
        default: (c.textDim, c.line, c.surface2)
        }
        return Button { state.explainerOpen.toggle() } label: {
            HStack(spacing: 4) {
                Text(page.confidence)
                Text(isRtlLocale(I18n.locale) ? "؟" : "?")
            }
            .fixedSize()
            .font(.dashtan(DashtanDimens.fsXs, .medium)).foregroundStyle(tint)
            .padding(.horizontal, 9).padding(.vertical, 3)
            .background(fill, in: Capsule()).overlay(Capsule().stroke(border, lineWidth: 1))
            .frame(minHeight: 44)
        }
        .buttonStyle(.plain)
    }
}

/// The segmented cycle bar with today's caret. Percentages run from the start edge (right in RTL);
/// drawn in a left-to-right frame with the positions mirrored by hand, so nothing depends on how
/// offsets behave under a flipped layout.
private struct InsightsPhaseTrack: View {
    let track: InsightsModel.PhaseTrack
    @Environment(\.dashtanColors) private var c
    @Environment(\.layoutDirection) private var direction

    var body: some View {
        let rtl = direction == .rightToLeft
        GeometryReader { geo in
            let w = geo.size.width
            let x: (Double) -> CGFloat = { pct in
                let v = w * CGFloat(pct / 100)
                return rtl ? w - v : v
            }
            ZStack(alignment: .topLeading) {
                caret.position(x: x(track.todayPct), y: 26)
                Capsule().fill(c.surface2).frame(width: w, height: 16).offset(y: 52)
                segment(x, track.fertileStart, track.fertileW, c.fertileLine)
                segment(x, track.pmsStart, track.pmsW, c.pms)
                segment(x, 0, track.periodW, c.signal)
                openSegment(x)
                ForEach(track.ticks.indices, id: \.self) { i in
                    Text(track.ticks[i].label).font(.dashtan(12, .semibold)).foregroundStyle(c.text)
                        .position(x: min(max(x(track.ticks[i].pct), 8), w - 8), y: 86)
                }
            }
            .environment(\.layoutDirection, .leftToRight)
        }
        .frame(height: 96)
    }

    private var caret: some View {
        VStack(spacing: 0) {
            // Shrinks inside its 32pt circle rather than becoming «…» (S11, 2026-12-04).
            Text(track.todayLabel).font(.dashtan(DashtanDimens.fsSm, .bold)).foregroundStyle(c.bg)
                .lineLimit(1).minimumScaleFactor(0.3).padding(.horizontal, 3)
                .frame(width: 32, height: 32).background(c.text, in: Circle())
            Rectangle().fill(c.text).frame(width: 2, height: 20)
        }
    }

    private func segment(_ x: (Double) -> CGFloat, _ start: Double, _ width: Double, _ color: Color) -> some View {
        let a = x(start), b = x(start + width)
        return Capsule().fill(color).frame(width: max(0, abs(b - a)), height: 16).offset(x: min(a, b), y: 52).opacity(width > 0 ? 1 : 0)
    }

    private func openSegment(_ x: (Double) -> CGFloat) -> some View {
        let a = x(track.fertileOpenStart), b = x(track.fertileOpenStart + track.fertileOpenW)
        return Capsule().stroke(c.fertileLine, style: StrokeStyle(lineWidth: 1.5, dash: [4, 3]))
            .frame(width: max(0, abs(b - a)), height: 16).offset(x: min(a, b), y: 52).opacity(track.fertileOpenW > 0 ? 1 : 0)
    }
}

private struct InsightsLegend: View {
    let labels: [String]
    @Environment(\.dashtanColors) private var c

    // One row while every label fits whole; else two to a row (S11, 2026-12-04: at the largest sizes the row split
    // «P M S» and «امروز» across lines).
    var body: some View {
        ViewThatFits(in: .horizontal) {
            row(Array(labels.enumerated()))
            VStack(alignment: .leading, spacing: 8) {
                ForEach(Array(stride(from: 0, to: labels.count, by: 2)), id: \.self) { k in
                    row(Array(labels.enumerated()).filter { $0.offset >= k && $0.offset < k + 2 })
                }
            }
        }
    }

    private func row(_ items: [(offset: Int, element: String)]) -> some View {
        HStack(spacing: 8) {
            ForEach(items, id: \.offset) { item in
                if item.offset != items.first?.offset { Spacer(minLength: 4) }
                HStack(spacing: 6) {
                    mark(for: item.element).frame(width: 16, height: 16)
                    Text(item.element).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text).fixedSize()
                }
            }
        }
    }

    @ViewBuilder private func mark(for label: String) -> some View {
        if label == tr("calendar.legend.pms") { Circle().fill(c.pms) }
        else if label == tr("insights.legend.period") { Circle().fill(c.signal) }
        else if label == tr("insights.legend.today") { Circle().stroke(c.text, lineWidth: 1.5) }
        else if label == tr("insights.legend.fertileOpen") { Circle().stroke(c.fertileLine, style: StrokeStyle(lineWidth: 1.5, dash: [3, 2])) }
        else { Circle().fill(c.fertileLine) }
    }
}

// MARK: - Summary tiles and the analysis CTA (.cycle-tile, .full-analysis-btn)

private struct InsightsTiles: View {
    let tiles: [InsightsModel.Labelled]
    /// L5 (2026-12-19): Insights.jsx's tiles draw IcoBleeding (--signal), IcoPms (--pms-color), IcoOvulation
    /// (--ovulation, the same violet as --fertile-line in both themes) and IcoBolt (--pms-color), at 22px.
    private static let icons = ["bleeding", "pms", "ovulation", "bolt"]
    @Environment(\.dashtanColors) private var c

    var body: some View {
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 9), GridItem(.flexible(), spacing: 9)], spacing: 10) {
            ForEach(tiles.indices, id: \.self) { i in tile(Self.icons[min(i, Self.icons.count - 1)], tiles[i]) }
        }
    }

    private func tint(_ icon: String) -> Color {
        switch icon {
        case "bleeding": return c.signal
        case "ovulation": return c.fertileLine
        default: return c.pms
        }
    }

    private func tile(_ icon: String, _ t: InsightsModel.Labelled) -> some View {
        VStack(spacing: 8) {
            HStack(spacing: 6) {
                DIcon(name: icon, size: 22).foregroundStyle(tint(icon))
                Text(t.first).font(.dashtan(DashtanDimens.fsXs)).foregroundStyle(c.text)
            }
            Text(t.second).font(.dashtan(DashtanDimens.fsLg, .semibold)).foregroundStyle(c.text).multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity, minHeight: 104)
        .background(c.surface2, in: RoundedRectangle(cornerRadius: 17))
    }
}

private struct InsightsFullAnalysisLabel: View {
    let text: String
    @Environment(\.dashtanColors) private var c
    var body: some View {
        HStack {
            Text(text).font(.dashtan(DashtanDimens.fsMd, .bold)).foregroundStyle(.white)
            Spacer()
            DIcon(name: "chevron_left", size: 20).foregroundStyle(.white).pointing(.end)
        }
        .padding(.horizontal, 24).frame(minHeight: 53)
        .background(c.signal, in: RoundedRectangle(cornerRadius: 17))
    }
}

// MARK: - Note cards

private struct InsightsCard<Content: View>: View {
    @ViewBuilder let content: Content
    @Environment(\.dashtanColors) private var c
    var body: some View {
        VStack(alignment: .leading, spacing: 10) { content }
            .padding(20).frame(maxWidth: .infinity, alignment: .leading)
            .overlay(RoundedRectangle(cornerRadius: DashtanDimens.rCard).stroke(c.line, lineWidth: 1))
            .padding(.bottom, 16)
    }
}

private struct InsightsNoteButton: View {
    let label: String
    let primary: Bool
    let action: () -> Void
    @Environment(\.dashtanColors) private var c
    var body: some View {
        Button(action: action) {
            Text(label).font(.dashtan(DashtanDimens.fsSm, .medium)).foregroundStyle(primary ? c.ctaText : c.text)
                .padding(.horizontal, 16).frame(minHeight: 44)
                .background(primary ? c.cta : Color.clear, in: Capsule())
                .overlay(Capsule().stroke(primary ? Color.clear : c.line, lineWidth: 1))
        }
        .buttonStyle(.plain)
    }
}

/// `.eyebrow` with its 14pt icon before the words, 8 apart; the 16pt margin under it is 10 of the card's spacing + 6.
private struct InsightsEyebrow: View {
    let icon: String
    let text: String
    @Environment(\.dashtanColors) private var c
    var body: some View {
        HStack(spacing: 8) {
            DIcon(name: icon, size: 14).foregroundStyle(c.textDim)
            Eyebrow(text: text)
        }
        .padding(.bottom, 6)
    }
}

private struct InsightsNoteCard: View {
    let note: InsightsModel.Note
    let actions: InsightsActions
    @Environment(\.dashtanColors) private var c

    var body: some View {
        InsightsCard {
            // L2 (2026-12-06): every note's title is an `.eyebrow` with IcoBell (Insights.jsx), its body a dim `.note` at 1.9.
            InsightsEyebrow(icon: "bell", text: note.title)
            if let total = note.pbacTotal { InsightsPbacBar(total: total) }
            ForEach(note.lines, id: \.self) { Text($0).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).cssLine(DashtanDimens.fsSm, 1.9) }
            ForEach(note.items, id: \.self) { Text("• \($0)").font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).cssLine(DashtanDimens.fsSm, 1.9) }
            if !note.buttons.isEmpty {
                HStack(spacing: 8) {
                    ForEach(note.buttons.indices, id: \.self) { i in
                        let b = note.buttons[i]
                        InsightsNoteButton(label: b.label, primary: b.kind != .dismiss) { perform(b.kind) }
                    }
                }
            }
        }
    }

    private func perform(_ kind: InsightsModel.ActionKind) {
        switch kind {
        case .dismiss: actions.onDismissNote(note.id)
        case .screening: actions.onOpenTab("screening")
        // No native doctor report yet: the nearest real place is Data (export).
        case .doctor: actions.onOpenTab("data")
        case .settings: actions.onOpenTab("settings")
        }
    }
}

/// PBAC score on a 0–200 bar with the 100 line (Higham's threshold) marked.
private struct InsightsPbacBar: View {
    let total: Int
    private static let threshold = 100.0
    private static let scaleMax = 200.0
    @Environment(\.dashtanColors) private var c

    var body: some View {
        GeometryReader { geo in
            let w = geo.size.width
            let fill = w * CGFloat(min(max(Double(total) / Self.scaleMax, 0), 1))
            let mark = w * CGFloat(Self.threshold / Self.scaleMax)
            ZStack(alignment: .leading) {
                Capsule().fill(c.surface2)
                Capsule().fill(Double(total) >= Self.threshold ? c.signal : c.pms).frame(width: fill)
                Rectangle().fill(c.text).frame(width: 2, height: 14).padding(.leading, max(0, mark - 1)) // leading follows RTL; offset would not
            }
        }
        .frame(height: 10)
        .accessibilityLabel("PBAC \(total)")
    }
}

// MARK: - Cycle history (.hist-card)

private struct InsightsHistoryCard: View {
    let page: InsightsModel.Page
    let request: InsightsModel.Request
    let catalog: Catalog
    @ObservedObject var state: InsightsViewState
    @Environment(\.dashtanColors) private var c

    var body: some View {
        InsightsCard {
            Text(page.historyTitle).font(.dashtan(DashtanDimens.fsMd, .bold)).foregroundStyle(c.text).accessibilityAddTraits(.isHeader)
            ForEach(Array(page.history.enumerated()), id: \.element.id) { i, row in
                if i > 0 { Rectangle().fill(c.line).frame(height: 1) }
                InsightsHistoryRowView(row: row, request: request, catalog: catalog, isOpen: state.openRow == row.start) {
                    state.openRow = state.openRow == row.start ? nil : row.start
                }
            }
            if let toggle = page.historyToggle {
                InsightsNoteButton(label: toggle, primary: false) { state.historyExpanded.toggle() }
            }
        }
    }
}

private struct InsightsHistoryRowView: View {
    let row: InsightsModel.HistoryRow
    let request: InsightsModel.Request
    let catalog: Catalog
    let isOpen: Bool
    let onTap: () -> Void
    @Environment(\.dashtanColors) private var c

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Button(action: onTap) {
                // L6 (2026-12-19): `.hist-row-btn` holds only the chevron and the date, so the chevron (16px in a 4px
                // pad) is level with the date line, not with the middle of the row; the stats sit under both.
                VStack(alignment: .leading, spacing: 7) {
                    HStack {
                        Text(row.title).font(.dashtan(DashtanDimens.fsMd, .bold)).foregroundStyle(c.text)
                        Spacer()
                        DIcon(name: "chevron_down", size: 16).padding(4).foregroundStyle(c.text).rotationEffect(.degrees(isOpen ? 180 : 0))
                    }
                    HStack(spacing: 20) { ForEach(row.stats.indices, id: \.self) { stat(row.stats[$0]) } }
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if isOpen { detail.padding(.top, 19) }
        }
        .padding(.vertical, 12)
    }

    private func stat(_ s: InsightsModel.Stat) -> some View {
        Text(s.text).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text)
    }

    private var detail: some View {
        let d = InsightsModel.historyDetail(row, request.days)
        return VStack(alignment: .leading, spacing: 6) {
            Text(tr("insights.history.symptomsLabel")).font(.dashtan(DashtanDimens.fsSm, .medium)).foregroundStyle(c.text)
            if d.symptoms.isEmpty {
                Text(tr("insights.history.noSymptoms")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
            } else {
                InsightsFlowLayout(spacing: 6) {
                    ForEach(d.symptoms, id: \.self) { id in
                        Text(catalog.symptomLabelKey(catalog.canonSym(id)).map { tr($0) } ?? id)
                            .font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text)
                            .padding(.horizontal, 12).padding(.vertical, 4).background(c.surface2, in: Capsule())
                    }
                }
            }
            Text(tr("insights.history.notesLabel")).font(.dashtan(DashtanDimens.fsSm, .medium)).foregroundStyle(c.text)
            if d.notes.isEmpty {
                Text(tr("insights.history.noNotes")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
            }
            ForEach(d.notes, id: \.self) { Text($0).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text) }
        }
    }
}

/// Wrapping row (the PWA's flex-wrap chips). An item wider than the row is offered the row's width, so its text
/// wraps rather than running past the edge (2026-12-26: an Armenian screening filter at 375pt; `max-width:100%`
/// on the web). Items that fit keep their natural size.
struct InsightsFlowLayout: Layout {
    var spacing: CGFloat

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        rows(proposal.width ?? .infinity, subviews).size
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let r = rows(bounds.width, subviews)
        for (i, p) in r.origins.enumerated() {
            subviews[i].place(at: CGPoint(x: bounds.minX + p.x, y: bounds.minY + p.y), proposal: r.proposals[i])
        }
    }

    private func rows(_ width: CGFloat, _ subviews: Subviews) -> (origins: [CGPoint], proposals: [ProposedViewSize], size: CGSize) {
        var origins: [CGPoint] = []
        var proposals: [ProposedViewSize] = []
        var x: CGFloat = 0, y: CGFloat = 0, rowH: CGFloat = 0, maxX: CGFloat = 0
        for s in subviews {
            var proposal = ProposedViewSize.unspecified
            var size = s.sizeThatFits(proposal)
            if width.isFinite && size.width > width {
                proposal = ProposedViewSize(width: width, height: nil)
                size = s.sizeThatFits(proposal)
            }
            if x > 0 && x + size.width > width { x = 0; y += rowH + spacing; rowH = 0 }
            origins.append(CGPoint(x: x, y: y))
            proposals.append(proposal)
            x += size.width + spacing
            rowH = max(rowH, size.height)
            maxX = max(maxX, x - spacing)
        }
        return (origins, proposals, CGSize(width: maxX, height: y + rowH))
    }
}

// MARK: - Disclaimer and the empty state

/// The safety line (Insights.jsx `.safety-note`, 2026-12-25): a box with its own title, because 11px grey text under
/// the last card was easy to miss and this is the one sentence here that prevents harm. 1pt --signal-line edge, --r-md,
/// --surface-2, 16 inside, 20 above and 24 below; the info icon at 20 in --signal, 10 before the text; the title on its
/// own line at --fs-base bold, the body 13 at 1.9. The body is the full text, unchanged.
private struct InsightsDisclaimer: View {
    let page: InsightsModel.Page
    @Environment(\.dashtanColors) private var c
    var body: some View {
        let shape = RoundedRectangle(cornerRadius: DashtanDimens.rMd)
        HStack(alignment: .top, spacing: 10) {
            DIcon(name: "info", size: 20).foregroundStyle(c.signal).padding(.top, 2).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 0) {
                Text(page.disclaimerTitle).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text)
                    .fixedSize(horizontal: false, vertical: true)
                Text(page.disclaimerBody).font(.dashtan(13)).foregroundStyle(c.text).cssLine(13, 1.9)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(17)
        .background(c.surface2, in: shape)
        .overlay(shape.stroke(c.signalLine, lineWidth: 1))
        .accessibilityElement(children: .combine)
        .padding(.top, 20).padding(.bottom, 24)
    }
}

private struct InsightsEmptyCard: View {
    let empty: InsightsModel.Empty
    let onGoToCalendar: () -> Void
    @Environment(\.dashtanColors) private var c
    var body: some View {
        InsightsCard {
            // .insights-empty-row: the text, then Narengi «thinking» at 96 (A1, 2026-12-04; Insights.jsx StillCharacter).
            HStack(alignment: .center, spacing: 12) {
                // L3 (2026-12-06): «تحلیل» as an `.eyebrow` with IcoInsight; the body at `.empty` (--fs-base, dim, centred,
                // 1.9); then a full-width `.btn.btn-ghost`, 12 under the row, as the PWA.
                VStack(alignment: .leading, spacing: 0) {
                    InsightsEyebrow(icon: "insight", text: empty.title).padding(.bottom, 10)
                    Text(empty.body).font(.dashtan(DashtanDimens.fsBase)).foregroundStyle(c.textDim)
                        .multilineTextAlignment(.center).cssLine(DashtanDimens.fsBase, 1.9)
                        .frame(maxWidth: .infinity).padding(.top, 14).padding(.bottom, 8)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                NarengiStill(look: "thinking", height: 96)
            }
            PwaButton(label: empty.button, icon: nil, kind: .ghost, action: onGoToCalendar).padding(.top, 2)
        }
        .padding(.top, 24)
    }
}

// MARK: - Years reports (Insights.jsx «گزارش‌های سالانه», FileCard)

/// A folder stack: one card per year, the chosen one in front with its summary, «مشاهده گزارش» and the
/// trashcan; the others show only their tabs above it. The words and the year rule are YearReportModel's.
private struct InsightsYearReports: View {
    let request: InsightsModel.Request
    let actions: InsightsActions
    @ObservedObject var state: InsightsViewState
    @Environment(\.dashtanColors) private var c
    @Environment(\.quickLockAction) private var quickLock
    private static let tabStep: CGFloat = 30

    var body: some View {
        let years = YearReportModel.years(request.a, calSystem: request.calSystem)
        if let newest = years.first {
            let active = years.contains(state.selectedYear ?? -1) ? state.selectedYear! : newest
            let back = years.filter { $0 != active }.sorted()
            VStack(alignment: .leading, spacing: 0) {
                // .insights-page .yr-title{line-height:21px}: the same 21 its -21 margin and the tabs' offset are measured in.
                Text(tr("insights.annualReports.title")).font(.dashtan(DashtanDimens.fsMd, .bold)).foregroundStyle(c.text)
                    .cssLine(DashtanDimens.fsMd, 21 / DashtanDimens.fsMd)
                    .frame(maxWidth: .infinity, alignment: back.isEmpty ? .leading : .trailing)
                    .padding(.bottom, back.isEmpty ? 8 : -21).zIndex(30).accessibilityAddTraits(.isHeader)
                ZStack(alignment: .top) {
                    ForEach(Array(back.enumerated()), id: \.element) { i, y in
                        Button { state.selectedYear = y } label: { backCard(y) }
                            .buttonStyle(.plain).yearCardRiseIn(i).offset(y: CGFloat(i) * Self.tabStep).zIndex(Double(i))
                            .accessibilityLabel(tr("insights.annualReports.viewYearAria", ["year": LocaleDigits.toLocaleDigits(String(y))]))
                    }
                    // yr-card-in: back to front, 70 ms apart (C4).
                    frontCard(active).yearCardRiseIn(back.count).padding(.top, CGFloat(back.count) * Self.tabStep).zIndex(Double(back.count + 2))
                }
            }
            .padding(.top, 36).padding(.bottom, 16)
            .sheet(isPresented: Binding(get: { state.briefYear != nil }, set: { if !$0 { state.briefYear = nil } })) {
                if let y = state.briefYear, let b = brief(y) { YearBriefSheet(brief: b.brief) { state.briefYear = nil }
                    .environment(\.quickLockAction, quickLock).quickLockBar(quickLock, background: c.bg) }
            }
            .pwaDrawer(isPresented: Binding(get: { state.confirmDeleteYear != nil }, set: { if !$0 { state.confirmDeleteYear = nil } })) {
                ConfirmDrawer(question: ConfirmQuestion(message: confirmText,
                                                        confirmLabel: tr("insights.annualReports.deleteYearAria", ["year": state.confirmDeleteYear ?? 0]),
                                                        cancelLabel: tr("lockSettings.panel.cancelButton"), destructive: true),
                              onConfirm: { delete() }, onCancel: { state.confirmDeleteYear = nil })
            }
        }
    }

    private func brief(_ year: Int) -> YearReportModel.YearBrief? {
        YearReportModel.brief(.init(a: request.a, days: request.days, year: year, calSystem: request.calSystem))
    }

    private var confirmText: String {
        guard let y = state.confirmDeleteYear else { return "" }
        let count = YearReportModel.datesInYear(request.days, year: y, calSystem: request.calSystem).count
        return tr("insights.annualReports.deleteYearConfirm", ["year": y, "count": count])
    }

    /// The refusal under decoy lives in the action (nil there); 0 is a real answer and never reads as success.
    private func delete() {
        guard let y = state.confirmDeleteYear, let onDelete = actions.onDeleteYear else { return }
        let n = onDelete(y)
        if n > 0 {
            actions.onPing("insights.annualReports.deleteYearDone", ["year": y, "count": n])
            state.selectedYear = nil
        } else {
            actions.onPing("insights.annualReports.deleteYearNothing", [:])
        }
    }

    private func backCard(_ year: Int) -> some View {
        FileTabShape(stretch: false).fill(c.surface)
            .overlay(FileTabShape(stretch: false).stroke(c.line, lineWidth: 1))
            .aspectRatio(295.0 / 181.0, contentMode: .fit)
            .flipsForRightToLeftLayoutDirection(true)
            .overlay(alignment: .topLeading) {
                // Insights.jsx FileCard (back): 11px on a 14px line, top 8.
                Text(LocaleDigits.toLocaleDigits(String(year))).font(.dashtan(DashtanDimens.fsXs)).foregroundStyle(c.textDim)
                    .cssLine(DashtanDimens.fsXs, 14 / DashtanDimens.fsXs).padding(.leading, 16).padding(.top, 8)
            }
    }

    private func frontCard(_ year: Int) -> some View {
        let b = brief(year)
        return VStack(alignment: .leading, spacing: 0) {
            if let b {
                Text(tr("insights.annualReports.doctorReport")).font(.dashtan(DashtanDimens.fsMd, .bold)).foregroundStyle(c.text).padding(.bottom, 6)
                Text(b.summary).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text).cssLine(DashtanDimens.fsSm, 1.6).fixedSize(horizontal: false, vertical: true)
                    .padding(.bottom, 12)
                HStack(spacing: 10) {
                    Spacer()
                    trash(year)
                    Button { state.briefYear = year } label: {
                        Text(tr("insights.annualReports.viewReport")).font(.dashtan(DashtanDimens.fsSm, .medium)).foregroundStyle(c.ctaText)
                            .padding(.horizontal, 22).frame(height: 32).background(c.cta, in: Capsule()).frame(minHeight: 44)
                    }
                    .buttonStyle(.plain)
                }
            } else {
                Text(tr("insights.annualReports.noData")).font(.dashtan(13)).foregroundStyle(c.textDim)
                HStack { Spacer(); trash(year) }.padding(.top, 14)
            }
        }
        .padding(.top, 70).padding(.horizontal, 18).padding(.bottom, 16)
        .frame(maxWidth: .infinity, minHeight: 190, alignment: .topLeading)
        .background {
            FileTabShape(stretch: true).fill(c.surface)
                .overlay(FileTabShape(stretch: true).stroke(c.text, lineWidth: 1))
                .flipsForRightToLeftLayoutDirection(true)
        }
        .overlay(alignment: .topLeading) {
            // Insights.jsx FileCard (front): 14px bold on an 18px line, top 18.
            Text(LocaleDigits.toLocaleDigits(String(year))).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text)
                .cssLine(DashtanDimens.fsBase, 18 / DashtanDimens.fsBase).padding(.leading, 16).padding(.top, 18)
        }
    }

    @ViewBuilder private func trash(_ year: Int) -> some View {
        if actions.onDeleteYear != nil {
            let label = tr("insights.annualReports.deleteYearAria", ["year": year])
            Button { state.confirmDeleteYear = year } label: {
                DIcon(name: "trash", size: 16).foregroundStyle(c.textDim).frame(width: 44, height: 44)
                    .background(c.surface2, in: Circle())
            }
            .buttonStyle(.plain).accessibilityLabel(label)
        }
    }
}

/// The folder silhouette (Insights.jsx FILE_TAB_PATH, viewBox 295×181): a tab on the leading top edge.
/// Stretched, the tab and corners keep their size and only the body grows, so a tall card is not distorted.
struct FileTabShape: Shape {
    let stretch: Bool

    func path(in r: CGRect) -> Path {
        let s = r.width / 295
        let grow = stretch ? max(0, r.height - 181 * s) : 0
        func p(_ x: CGFloat, _ y: CGFloat) -> CGPoint { CGPoint(x: r.minX + x * s, y: r.minY + y * s + (y > 60 ? grow : 0)) }
        var path = Path()
        path.move(to: p(0.5, 166.5))
        path.addLine(to: p(0.5, 14.5))
        path.addCurve(to: p(14.5, 0.5), control1: p(0.5, 6.768), control2: p(6.768, 0.5))
        path.addLine(to: p(86.4651, 0.5))
        path.addCurve(to: p(98.7472, 7.78062), control1: p(91.5821, 0.5), control2: p(96.2914, 3.29159))
        path.addLine(to: p(113.78, 35.2589))
        path.addCurve(to: p(126.062, 42.5395), control1: p(116.236, 39.7479), control2: p(120.945, 42.5395))
        path.addLine(to: p(280.5, 42.5395))
        path.addCurve(to: p(294.5, 56.5395), control1: p(288.232, 42.5395), control2: p(294.5, 48.8075))
        path.addLine(to: p(294.5, 166.5))
        path.addCurve(to: p(280.5, 180.5), control1: p(294.5, 174.232), control2: p(288.232, 180.5))
        path.addLine(to: p(14.5, 180.5))
        path.addCurve(to: p(0.5, 166.5), control1: p(6.768, 180.5), control2: p(0.5, 174.232))
        path.closeSubpath()
        return path
    }
}

/// VisitBrief (deferredPanels.jsx) for a year: the facts, the numbered questions with their evidence,
/// where the full report lives, copy and close.
private struct YearBriefSheet: View {
    let brief: VisitBriefModel.Brief
    let onClose: () -> Void
    @Environment(\.dashtanColors) private var c

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                Text(tr("visitBrief.dialog.title")).font(.dashtan(DashtanDimens.fsMd, .bold)).foregroundStyle(c.text).padding(.bottom, 14)
                ForEach(Array(brief.facts.enumerated()), id: \.offset) { _, f in
                    HStack(alignment: .top) {
                        Text(f.label).foregroundStyle(c.textDim)
                        Spacer(minLength: 8)
                        Text(f.value).foregroundStyle(c.text)
                    }
                    // V7 (2026-12-06): `.kv`, 10 above and below and a --line rule under every row, the last included
                    // (the facts are followed by other divs, so the CSS's last-of-type exemption never matches).
                    .font(.dashtan(DashtanDimens.fsSm)).padding(.vertical, 10)
                    .overlay(alignment: .bottom) { Rectangle().fill(c.line).frame(height: 1) }
                }
                Text(tr("visitBrief.panel.questionsHeading")).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text)
                    .padding(.top, 16).padding(.bottom, 8)
                ForEach(Array(brief.questions.enumerated()), id: \.offset) { i, q in
                    VStack(alignment: .leading, spacing: 4) {
                        Text("\(LocaleDigits.toLocaleDigits(String(i + 1))). \(q.text)").font(.dashtan(13, .bold)).foregroundStyle(c.text)
                        if let ev = q.evidence {
                            Text(tr("visitBrief.panel.evidence", ["ev": ev])).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
                        }
                    }
                    .fixedSize(horizontal: false, vertical: true).padding(.bottom, 12)
                }
                Text(tr("visitBrief.panel.pointerNote", ["reportTab": tr("insights.annualReports.dataTabLabel")]))
                    .font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).cssLine(DashtanDimens.fsSm, 1.7).fixedSize(horizontal: false, vertical: true)
                    .padding(.vertical, 8)
                HStack(spacing: 8) {
                    PageButton(label: tr("visitBrief.actions.copyButton")) { copy() }
                    PageButton(label: tr("visitBrief.actions.closeButton"), action: onClose)
                }
            }
            .padding(DashtanDimens.gutter)
        }
        .background(c.bg)
    }

    /// The same text the PWA copies: header, facts, then the numbered questions and their evidence.
    private func copy() {
        var lines = [tr("visitBrief.copy.header", ["date": DateCore.todayISO()]), ""]
        lines += brief.facts.map { "\($0.label): \($0.value)" }
        lines += ["", tr("visitBrief.copy.questionsHeader")]
        for (i, q) in brief.questions.enumerated() {
            lines.append("\(LocaleDigits.toLocaleDigits(String(i + 1))). \(q.text)")
            if let ev = q.evidence { lines.append(tr("visitBrief.copy.evidence", ["ev": ev])) }
        }
        #if canImport(UIKit)
        UIPasteboard.general.string = lines.joined(separator: "\n")
        #endif
        Haptics.pulse(HapticRule.copy)
    }
}
