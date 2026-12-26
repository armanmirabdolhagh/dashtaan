import SwiftUI

/// View-local state (no `@State`: see ios-native/AGENTS.md).
@MainActor final class AnalysisViewState: ObservableObject {
    @Published var activeBar: Int? = nil
    @Published var openExplainers: Set<String> = []
    @Published var guideOpen = false
    /// Cycle starts whose skipped-cycle question she answered "yes" (the hint shows instead).
    @Published var saidYes: Set<String> = []
}

/// «تحلیل کامل سیکل», painted to src/tabs/CycleAnalysis.jsx + index.css .analysis-*. Every block, its
/// order and every sentence come from `AnalysisModel` (golden-tested against the rendered PWA); this
/// file only lays them out. Twin of android-native's `ui/AnalysisScreen.kt`.
struct CycleAnalysisScreen: View {
    let blocks: [AnalysisModel.Block]
    let calSystem: String
    /// Saves `noMissedPeriod` on a cycle start (AppNavigationState.saveDay). nil: nothing is offered.
    var onNoMissedPeriod: ((String, Bool) -> Void)? = nil
    @StateObject private var s = AnalysisViewState()
    @Environment(\.dashtanColors) private var c
    @Environment(\.shellInsets) private var insets
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                titleRow
                ForEach(Array(blocks.enumerated()), id: \.offset) { _, b in block(b) }
                Color.clear.frame(height: navClearance)
            }
            // .insights-page.analysis-page: the page column, then `padding-inline:clamp(4px, calc(10vw - 16px), 24px)`.
            .padding(.horizontal, insets.gutter + insets.insightsInline)
        }
        .background(c.bg)
        #if os(iOS)
        .toolbar(.hidden, for: .navigationBar)
        #endif
    }

    /// .analysis-title-row: the back chevron points to the start edge, then the title.
    private var titleRow: some View {
        HStack(spacing: 4) {
            Button { dismiss() } label: {
                DIcon(name: "chevron_left", size: 20).foregroundStyle(c.text).pointing(.start).frame(width: 44, height: 44)
            }
            .buttonStyle(.plain).padding(.leading, -12).accessibilityLabel(tr("insights.analysis.backAria"))
            Text(tr("insights.fullAnalysis.title")).font(.dashtan(DashtanDimens.fsMd, .bold)).foregroundStyle(c.text)
                .accessibilityAddTraits(.isHeader)
        }
        .padding(.top, 2).padding(.bottom, 18)
    }

    @ViewBuilder private func block(_ b: AnalysisModel.Block) -> some View {
        switch b.kind {
        case .note:
            // .analysis-note: the signal-coloured line with an info icon, no card.
            HStack(alignment: .top, spacing: 8) {
                DIcon(name: "info", size: 14).foregroundStyle(c.signalText).padding(.top, 3)
                VStack(alignment: .leading, spacing: 0) { ForEach(Array(b.items.enumerated()), id: \.offset) { _, i in item(i, tint: c.signalText) } }
            }
            .padding(.bottom, 28)
        case .box:
            VStack(alignment: .leading, spacing: 6) { ForEach(Array(b.items.enumerated()), id: \.offset) { _, i in item(i) } }
                .padding(.vertical, 12).padding(.horizontal, 14).frame(maxWidth: .infinity, alignment: .leading)
                .background(c.surface2, in: RoundedRectangle(cornerRadius: 12)).padding(.bottom, 32)
        case .section, .guide:
            VStack(alignment: .leading, spacing: 0) { ForEach(Array(b.items.enumerated()), id: \.offset) { _, i in item(i) } }
                .frame(maxWidth: .infinity, alignment: .leading).padding(.bottom, 32)
        }
    }

    @ViewBuilder private func item(_ i: AnalysisModel.Item, tint: Color? = nil) -> some View {
        switch i {
        case .head(let text, let icon):
            HStack(spacing: 8) {
                if let icon { DIcon(name: icon, size: 22).foregroundStyle(c.signal) }
                Text(text).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text)
            }
            .padding(.bottom, 14).accessibilityAddTraits(.isHeader)
        case .text(let text, let style): styled(text, style, tint: tint)
        case .rich(let runs):
            runs.reduce(Text("")) { acc, r in acc + Text(r.text).bold(r.bold) }
                .font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(tint ?? c.text).cssLine(DashtanDimens.fsSm, 1.8).fixedSize(horizontal: false, vertical: true)
        case .lineBreak: EmptyView()
        case .tiles(let tiles): tilesView(tiles)
        case .bars(let aria, let bars, let average): barsView(aria, bars, average)
        case .intensity(let aria, let values, let axis):
            VStack(spacing: 0) {
                AnalysisArea(values: values, maxValue: 4).fill(c.signal).frame(height: 110)
                    .flipsForRightToLeftLayoutDirection(true)
                    .overlay(alignment: .bottom) { c.text.frame(height: 1) }
                    .accessibilityElement().accessibilityLabel(aria)
                axisView(axis)
            }
            .padding(.top, 4)
        case .energy(let aria, let values, let axis):
            VStack(spacing: 0) {
                HStack(alignment: .bottom, spacing: 3) {
                    ForEach(Array(values.enumerated()), id: \.offset) { _, v in
                        VStack(spacing: 0) {
                            Spacer(minLength: 0)
                            if let v { Capsule().fill(c.pms).frame(height: max(8, 96 * CGFloat(v / 5))) }
                        }
                        .frame(maxWidth: .infinity)
                    }
                }
                .frame(height: 96).overlay(alignment: .bottom) { c.text.frame(height: 1) }
                .accessibilityElement().accessibilityLabel(aria)
                axisView(axis)
            }
            .padding(.top, 4)
        case .chips(let chips):
            InsightsFlowLayout(spacing: 8) {
                ForEach(chips, id: \.self) { ch in
                    Text(ch).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text).padding(.vertical, 3).padding(.horizontal, 16)
                        .background(c.line, in: Capsule())
                }
            }
        case .chart(let chart):
            switch chart {
            case .chart(let ch): AnalysisBbtChart(chart: ch)
            case .note(let text): styled(text, .subnote)
            default: EmptyView()
            }
        case .meter(let m): meterView(m)
        case .row(let label, let count):
            HStack {
                Text(label).font(.dashtan(13, .medium)).foregroundStyle(c.text)
                Spacer()
                Text(count).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
            }
            .padding(.bottom, 10)
        case .guide(let header, let body, let adolescent): guideView(header, body, adolescent)
        case .skippedQuestion(let start, let text, let yes, let yesHint, let no): skippedQuestion(start, text, yes, yesHint, no)
        }
    }

    @ViewBuilder private func styled(_ text: String, _ style: AnalysisModel.Style, tint: Color? = nil) -> some View {
        let (size, weight, color, bottom): (CGFloat, Font.Weight, Color, CGFloat) = switch style {
        case .note: (DashtanDimens.fsSm, .regular, c.textDim, 14)
        case .subnote: (DashtanDimens.fsXs, .regular, c.textDim, 10)
        case .sectionTitle: (13, .bold, c.text, 10)
        case .boxTitle: (13, .medium, c.text, 0)
        case .boxText: (DashtanDimens.fsSm, .regular, c.textDim, 0)
        case .safety: (DashtanDimens.fsSm, .regular, c.text, 14)
        case .plain: (DashtanDimens.fsSm, .regular, tint ?? c.text, 0)
        }
        // CycleAnalysis.jsx's rules: .note / .subnote 1.8, .analysis-box 1.65, .analysis-note (safety) 1.7.
        let line: CGFloat = switch style {
        case .boxTitle, .boxText: 1.65
        case .safety: 1.7
        default: 1.8
        }
        let t = Text(text).font(.dashtan(size, weight)).foregroundStyle(color).cssLine(size, line).fixedSize(horizontal: false, vertical: true)
        if style == .safety {
            t.padding(.vertical, 10).padding(.horizontal, 12).frame(maxWidth: .infinity, alignment: .leading)
                .overlay(RoundedRectangle(cornerRadius: 8).stroke(c.line, lineWidth: 1)).padding(.bottom, bottom)
        } else {
            t.padding(.bottom, bottom)
        }
    }

    private func tilesView(_ tiles: [AnalysisModel.Tile]) -> some View {
        HStack(spacing: 10) {
            ForEach(Array(tiles.enumerated()), id: \.offset) { _, t in
                VStack(spacing: 4) {
                    // S7 (2026-12-04): at the largest sizes the value ended in «…» («نامش…») and the unit broke inside
                    // its words. The value shrinks further on its one line; the unit wraps between words only.
                    Text(t.value).font(.dashtan(t.numeric ? DashtanDimens.fsLg : DashtanDimens.fsBase, .semibold)).foregroundStyle(c.text)
                        .lineLimit(1).minimumScaleFactor(0.4)
                    WordSafeText(text: t.unit, size: DashtanDimens.fs2xs).foregroundStyle(c.textDim)
                }
                .frame(maxWidth: .infinity, minHeight: 68).padding(.vertical, 12).padding(.horizontal, 6)
                .background(c.surface2, in: RoundedRectangle(cornerRadius: 17))
            }
        }
    }

    /// .cycle-bars: grey pills over a baseline, her average as a red rule; a tap opens that cycle's dates.
    @ViewBuilder private func barsView(_ aria: String, _ bars: [AnalysisModel.Bar], _ average: Int) -> some View {
        let maxLen = CGFloat(max(average, bars.map(\.length).max() ?? average))
        let plot: CGFloat = 130
        VStack(spacing: 8) {
            ZStack(alignment: .bottom) {
                HStack(alignment: .bottom, spacing: 8) {
                    ForEach(Array(bars.enumerated()), id: \.offset) { i, bar in
                        Button { s.activeBar = s.activeBar == i ? nil : i } label: {
                            VStack(spacing: 0) {
                                Spacer(minLength: 0)
                                // At least 3:1 against the page in both themes (AnalysisModel.barFill*, 2026-12-25).
                                Capsule().fill(Color.hex(c.isDark ? AnalysisModel.barFillDark : AnalysisModel.barFillLight))
                                    .overlay(Capsule().stroke(c.text, lineWidth: s.activeBar == i ? 1.5 : 0))
                                    .frame(height: max(16, plot * CGFloat(bar.length) / maxLen))
                            }
                            .frame(maxWidth: 46).frame(maxWidth: .infinity).contentShape(Rectangle())
                        }
                        .buttonStyle(.plain).accessibilityLabel(bar.aria).accessibilityAddTraits(s.activeBar == i ? .isSelected : [])
                    }
                }
                c.signal.frame(height: 1).offset(y: -plot * CGFloat(average) / maxLen).allowsHitTesting(false)
            }
            .frame(height: plot).overlay(alignment: .bottom) { c.line.frame(height: 1) }
            .accessibilityElement(children: .contain).accessibilityLabel(aria)
            HStack(spacing: 8) {
                ForEach(Array(bars.enumerated()), id: \.offset) { _, bar in
                    Text(LocaleDigits.toLocaleDigits(bar.length)).font(.dashtan(DashtanDimens.fsXs, .light)).foregroundStyle(c.text)
                        .frame(maxWidth: 46).frame(maxWidth: .infinity)
                }
            }
            .accessibilityHidden(true)
            // `.cycle-bars-months`: the month each cycle began in, 2 below the numbers. A name is wider than a bar once
            // there are many, so it may spill past its slot (no wrap), and the model leaves some out.
            HStack(spacing: 8) {
                ForEach(Array(bars.enumerated()), id: \.offset) { _, bar in
                    Color.clear.frame(height: 18).frame(maxWidth: 46).frame(maxWidth: .infinity)
                        .overlay {
                            Text(bar.month ?? "").font(.dashtan(DashtanDimens.fsXs)).foregroundStyle(c.textDim)
                                .lineLimit(1).fixedSize()
                        }
                }
            }
            .padding(.top, -6)
            .accessibilityHidden(true)
        }
        .padding(.bottom, 16)
        if let i = s.activeBar, i < bars.count { barDetail(bars[i]) }
    }

    private func barDetail(_ bar: AnalysisModel.Bar) -> some View {
        let range = tr("cycleHistoryChart.detail.dateRange", ["from": DateText.format(bar.start, calSystem: calSystem, withYear: true),
                                                             "to": DateText.format(DateCore.addISO(bar.start, bar.length), calSystem: calSystem, withYear: true)])
        let lens = tr("cycleHistoryChart.detail.cycleLength", ["n": bar.length, "count": bar.length]) + " · " + tr("cycleHistoryChart.detail.periodLength", ["n": bar.periodLen, "count": bar.periodLen])
        return VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text(range)
                Spacer()
                Button { s.activeBar = nil } label: { Text("×").font(.dashtan(DashtanDimens.fsMd)).foregroundStyle(c.textDim).frame(width: 44, height: 44) }
                    .buttonStyle(.plain).padding(-12).accessibilityLabel(tr("cycleHistoryChart.detail.closeAriaLabel"))
            }
            Text(lens)
            if bar.confirmed, let save = onNoMissedPeriod {
                HStack(spacing: 4) {
                    Text(tr("cycleHistoryChart.detail.lengthConfirmed")).foregroundStyle(c.textDim)
                    Button { save(bar.start, false) } label: {
                        Text(tr("cycleHistoryChart.detail.undoLengthConfirmed")).underline().foregroundStyle(c.signalText).frame(minHeight: 44)
                    }
                    .buttonStyle(.plain)
                }
                .padding(.top, 6)
            }
        }
        .font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text).cssLine(DashtanDimens.fsSm, 1.8)
        .padding(.vertical, 9).padding(.horizontal, 11).background(c.surface2, in: RoundedRectangle(cornerRadius: 12))
        .padding(.top, -6).padding(.bottom, 16)
    }

    /// The skipped-cycle question (CycleAnalysis.jsx SkippedCycleQuestion). "Yes" only reveals what to log:
    /// the split happens when she logs that period. "No" saves `noMissedPeriod` on the cycle's start.
    /// Without a writer nothing is offered: a button that cannot save is a dead button.
    @ViewBuilder private func skippedQuestion(_ start: String, _ text: String, _ yes: String, _ yesHint: String, _ no: String) -> some View {
        if let save = onNoMissedPeriod {
            VStack(alignment: .leading, spacing: 12) {
                Text(text).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text).cssLine(DashtanDimens.fsSm, 1.8)
                if s.saidYes.contains(start) {
                    Text(yesHint).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text).cssLine(DashtanDimens.fsSm, 1.8)
                } else {
                    answerButton(yes) { s.saidYes.insert(start) }
                    answerButton(no) { save(start, true) }
                }
            }
        }
    }

    /// .btn.btn-ghost: full width, surface-2, line border, 44pt minimum.
    private func answerButton(_ label: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(label).font(.dashtan(DashtanDimens.fsBase, .medium)).foregroundStyle(c.text)
                .frame(maxWidth: .infinity, minHeight: 48)
                .background(c.surface2, in: RoundedRectangle(cornerRadius: 10))
                .overlay(RoundedRectangle(cornerRadius: 10).stroke(c.line, lineWidth: 1))
        }
        .buttonStyle(.plain)
    }

    private func axisView(_ axis: [String]) -> some View {
        HStack {
            ForEach(Array(axis.enumerated()), id: \.offset) { i, a in
                if i > 0 { Spacer() }
                Text(a).font(.dashtan(DashtanDimens.fsXs, .light)).foregroundStyle(c.text)
            }
        }
        .padding(.top, 8)
    }

    @ViewBuilder private func meterView(_ m: AnalysisModel.Meter) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text(m.label).font(.dashtan(13, .medium)).foregroundStyle(c.text)
                Spacer()
                Text(m.count).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
            }
            .padding(.bottom, 6)
            GeometryReader { g in
                ZStack(alignment: .leading) {
                    c.signal.opacity(0.75).frame(width: g.size.width * CGFloat(min(1, m.fill)))
                        .clipShape(RoundedRectangle(cornerRadius: 3))
                }
                .frame(width: g.size.width, height: 6, alignment: .leading)
            }
            .frame(height: 6)
            .background(c.surface2, in: RoundedRectangle(cornerRadius: 3))
            .overlay(RoundedRectangle(cornerRadius: 3).stroke(c.line, lineWidth: 1))
            .padding(.bottom, 6)
            if let explainer = m.explainer {
                let open = s.openExplainers.contains(m.label)
                Button {
                    if open { s.openExplainers.remove(m.label) } else { s.openExplainers.insert(m.label) }
                } label: {
                    Text(open ? tr("insights.symptomPattern.toggleOpen") : (m.toggle ?? "")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.signal)
                        .frame(minHeight: 32)
                }
                .buttonStyle(.plain)
                if open {
                    Text(explainer).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text).cssLine(DashtanDimens.fsSm, 1.7).fixedSize(horizontal: false, vertical: true)
                        .padding(.vertical, 12).padding(.horizontal, 14).frame(maxWidth: .infinity, alignment: .leading)
                        .background(c.surface2, in: RoundedRectangle(cornerRadius: 12)).padding(.top, 8)
                }
            }
        }
        .padding(.bottom, 18)
    }

    /// GuideCard: an outlined row that opens the irregular-cycle guide in place.
    private func guideView(_ header: String, _ g: AnalysisModel.IrregularGuide, _ adolescent: Bool) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Button { s.guideOpen.toggle() } label: {
                HStack {
                    Text(header).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
                    Spacer()
                    DisclosureChevron(open: s.guideOpen, tint: c.textDim)
                }
                .frame(minHeight: 44).contentShape(Rectangle())
            }
            .buttonStyle(.plain).accessibilityAddTraits(s.guideOpen ? .isSelected : [])
            if s.guideOpen {
                VStack(alignment: .leading, spacing: 0) {
                    Text(g.title).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text).padding(.bottom, 10)
                    TranslationBadge() // Urdu/Pashto: «آزمایشی» (translationReview.js)
                    guideText(g.intro, dim: true).padding(.bottom, 10)
                    guideText(adolescent ? g.adolescentNote : g.adultRange, dim: adolescent).padding(.bottom, adolescent ? 10 : 6)
                    Text(tr("irregularCycleGuide.flagPoints.heading")).font(.dashtan(13, .medium)).foregroundStyle(c.text).padding(.bottom, 6)
                    VStack(alignment: .leading, spacing: 6) {
                        ForEach(adolescent ? g.adolescentFlagPoints : g.flagPoints, id: \.self) { guideText("• " + $0, dim: true) }
                    }
                    .padding(.bottom, 10)
                    Text(adolescent ? g.adolescentClosing : g.closing).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.signal)
                        .cssLine(DashtanDimens.fsSm, 1.7).fixedSize(horizontal: false, vertical: true)
                }
                .padding(.bottom, 12)
            }
        }
        .padding(.horizontal, 14)
        .background(c.surface2, in: RoundedRectangle(cornerRadius: 12))
    }

    private func guideText(_ s: String, dim: Bool) -> some View {
        Text(s).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(dim ? c.textDim : c.text).cssLine(DashtanDimens.fsSm, 1.7).fixedSize(horizontal: false, vertical: true)
    }
}

/// IntensityArea: a smooth area through the per-day means; an unlogged day is bridged, never dropped to zero.
struct AnalysisArea: Shape {
    let values: [Double?]
    let maxValue: Double

    func path(in r: CGRect) -> Path {
        let top: CGFloat = 6
        let pts: [CGPoint] = values.enumerated().compactMap { i, v in
            guard let v else { return nil }
            let x = values.count == 1 ? r.width / 2 : CGFloat(i) / CGFloat(values.count - 1) * r.width
            return CGPoint(x: r.minX + x, y: r.minY + r.height - CGFloat(v / maxValue) * (r.height - top))
        }
        var p = Path()
        guard let first = pts.first, let last = pts.last else { return p }
        p.move(to: first)
        for (p0, p1) in zip(pts, pts.dropFirst()) {
            let mx = (p0.x + p1.x) / 2
            p.addCurve(to: p1, control1: CGPoint(x: mx, y: p0.y), control2: CGPoint(x: mx, y: p1.y))
        }
        p.addLine(to: CGPoint(x: last.x, y: r.maxY))
        p.addLine(to: CGPoint(x: first.x, y: r.maxY))
        p.closeSubpath()
        return p
    }
}

/// The three inks a report chart is drawn in: the highlight (high readings, coverline), the readings and labels, the gridlines.
struct ChartInk { let accent: Color; let dim: Color; let rule: Color }

/// A report chart on screen (BBT or a DRSP item), as BBTChart draws it: NOT mirrored in RTL (day 1 on the
/// left, values on the left, a gridline every 0.2), readings joined by a line, those above the coverline in
/// the accent, the coverline dashed.
struct AnalysisBbtChart: View {
    let chart: ReportModel.Chart
    var ink: ChartInk? = nil
    @Environment(\.dashtanColors) private var c
    private static let tick = 0.2, plotHeight: CGFloat = 150

    var body: some View {
        // The BBT chart has its own full drawing (the PWA's BBTChart); the DRSP charts use the simple one below.
        if let plot = chart.bbt { BbtPlotChart(plot: plot, label: chart.label, ink: ink) } else { simple }
    }

    @ViewBuilder private var simple: some View {
        let ink = self.ink ?? ChartInk(accent: c.signal, dim: c.textDim, rule: c.line)
        let lastDay = chart.lastDay ?? max(chart.points.map(\.day).max() ?? 1, 2)
        let lo = chart.low, hi = chart.high
        let step = chart.tick ?? Self.tick
        let ticks = stride(from: (lo * 10 - 1e-6).rounded(.up) / 10, through: hi + 1e-6, by: step).map { $0 }
        VStack(spacing: 4) {
            HStack(alignment: .top, spacing: 6) {
                ZStack(alignment: .topLeading) {
                    ForEach(ticks, id: \.self) { v in
                        Text(digits(v)).font(.dashtan(DashtanDimens.fs2xs)).foregroundStyle(ink.dim)
                            .offset(y: Self.plotHeight * CGFloat((hi - v) / (hi - lo)) - 7)
                    }
                }
                .frame(width: 26, height: Self.plotHeight, alignment: .topLeading)
                Canvas { ctx, size in
                    func y(_ v: Double) -> CGFloat { size.height - CGFloat((v - lo) / (hi - lo)) * size.height }
                    func pt(_ day: Int, _ v: Double) -> CGPoint { CGPoint(x: CGFloat(day - 1) / CGFloat(lastDay - 1) * size.width, y: y(v)) }
                    // DrspCoreDomainChart's shaded windows (postmenstrual, and premenstrual once the cycle has ended).
                    for b in chart.bands {
                        guard let fill = ReportModel.DrspPaper.fill(b.phase) else { continue }
                        let x0 = pt(b.from, lo).x, x1 = pt(b.to, lo).x
                        ctx.fill(Path(CGRect(x: min(x0, x1), y: 0, width: abs(x1 - x0), height: size.height)), with: .color(Color.hex(fill)))
                    }
                    for v in ticks {
                        var g = Path(); g.move(to: CGPoint(x: 0, y: y(v))); g.addLine(to: CGPoint(x: size.width, y: y(v)))
                        ctx.stroke(g, with: .color(ink.rule), lineWidth: 1)
                    }
                    if let line = chart.line {
                        var dash = Path(); dash.move(to: CGPoint(x: 0, y: y(line))); dash.addLine(to: CGPoint(x: size.width, y: y(line)))
                        ctx.stroke(dash, with: .color(ink.accent), style: StrokeStyle(lineWidth: 1.5, dash: [6, 4]))
                    }
                    var path = Path()
                    for (i, p) in chart.points.enumerated() { i == 0 ? path.move(to: pt(p.day, p.value)) : path.addLine(to: pt(p.day, p.value)) }
                    ctx.stroke(path, with: .color(ink.dim), lineWidth: 1.5)
                    for p in chart.points {
                        let high = chart.line.map { p.value > $0 } ?? false
                        let at = pt(p.day, p.value)
                        ctx.fill(Path(ellipseIn: CGRect(x: at.x - 4, y: at.y - 4, width: 8, height: 8)), with: .color(high ? ink.accent : ink.dim))
                    }
                }
                .frame(height: Self.plotHeight)
            }
            HStack { Text(LocaleDigits.toLocaleDigits(1)); Spacer(); Text(LocaleDigits.toLocaleDigits(lastDay)) }
                .font(.dashtan(DashtanDimens.fs2xs)).foregroundStyle(ink.dim).padding(.leading, 32)
            // The words beside the dashed line (drsp.coreChart.cpassThreshold).
            if let label = chart.lineLabel {
                Text(label).font(.dashtan(DashtanDimens.fs2xs)).foregroundStyle(ink.accent).frame(maxWidth: .infinity, alignment: .trailing)
            }
        }
        .environment(\.layoutDirection, .leftToRight)
        .padding(.bottom, 10)
        .accessibilityElement().accessibilityLabel(chart.label)
    }

    private func digits(_ v: Double) -> String { LocaleDigits.toLocaleDigits(String(format: "%.1f", v)) }
}
