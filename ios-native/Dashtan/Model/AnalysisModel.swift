import Foundation

/// «تحلیل کامل سیکل» (src/tabs/CycleAnalysis.jsx) as an ordered list of blocks: the red notes, each
/// section and the irregular-cycle guide's trigger, in the PWA's order and under its rules — which
/// section appears when, and every sentence in it. Golden-tested against the rendered PWA page
/// (analysis-golden.json): each block's `tokens` are what the golden records. The screen paints the
/// blocks; it decides nothing. Twin of `AnalysisModel.kt`.
public enum AnalysisModel {
    /// One piece of a block. `tokens` are the strings she reads and the spoken labels («@…»), in order.
    public enum Item: Equatable, Sendable {
        case head(text: String, icon: String?)
        case text(String, Style)
        /// Text with bold runs (the trend sentence): each run is its own token.
        case rich([Run])
        case tiles([Tile])
        case bars(aria: String, bars: [Bar], average: Int)
        case intensity(aria: String, values: [Double?], axis: [String])
        case energy(aria: String, values: [Double?], axis: [String])
        case chips([String])
        /// The BBT chart: its spoken summary and the points, or the sentence shown under three readings.
        case chart(ReportModel.Block)
        /// A labelled meter (symptom pattern, DRSP item): label, count line, fill 0…1, and «چرا؟» when an explainer exists.
        case meter(Meter)
        case row(label: String, count: String)
        /// The skipped-cycle question: the sentence, both answers, and the hint "yes" reveals.
        case skippedQuestion(start: String, text: String, yes: String, yesHint: String, no: String)
        /// The irregular-cycle guide: the trigger line, and what it opens (adolescent variant when developmentally normal).
        case guide(header: String, body: IrregularGuide, adolescent: Bool)
        case lineBreak

        var tokens: [String] {
            switch self {
            case .head(let t, _): return [t]
            case .text(let t, _): return [t]
            case .rich(let runs): return runs.map(\.text)
            case .tiles(let tiles): return tiles.flatMap { [$0.value, $0.unit] }
            case .bars(let aria, let bars, _): return ["@" + aria] + bars.map { "@" + $0.aria }
            case .intensity(let aria, _, let axis), .energy(let aria, _, let axis): return ["@" + aria] + axis
            case .chips(let c): return c
            case .chart(let b):
                switch b {
                case .chart(let c): return ["@" + c.label]
                case .note(let s): return [s]
                default: return []
                }
            case .meter(let m): return [m.label, m.count] + (m.toggle.map { [$0] } ?? [])
            case .row(let l, let c): return [l, c]
            case .skippedQuestion(_, let text, let yes, _, let no): return [text, yes, no]
            case .guide(let g, _, _): return [g]
            case .lineBreak: return []
            }
        }
    }

    public enum Style: Equatable, Sendable { case note, subnote, sectionTitle, boxTitle, boxText, safety, plain }
    public struct Run: Equatable, Sendable { public let text: String; public let bold: Bool }
    public struct Tile: Equatable, Sendable { public let value: String; public let unit: String; public let numeric: Bool }
    /// `confirmed`: she said this cycle really was this long (`noMissedPeriod`); its detail offers the undo.
    /// `month`: the month the cycle began in, drawn under its bar; nil where it is left out to fit (2026-12-25).
    public struct Bar: Equatable, Sendable { public let aria: String; public let length: Int; public let start: String; public let periodLen: Int?; public var confirmed: Bool = false; public var month: String? = nil }

    /// CycleAnalysis.jsx CYCLE_BARS_MONTH_LABELS: the month names that fit side by side under the bars.
    static let cycleBarsMonthLabels = 4

    /// CycleAnalysis.jsx `showsMonth` (2026-12-25): every bar names its month while they fit, then every second or
    /// third, always counting from the NEWEST one so the latest month is always named.
    static func barShowsMonth(_ i: Int, count: Int) -> Bool {
        let step = (count + cycleBarsMonthLabels - 1) / cycleBarsMonthLabels
        return step > 0 && (count - 1 - i) % step == 0
    }

    /// The bars' fill (index.css `.cycle-bar-fill`, 2026-12-25): at least 3:1 against the page in both themes
    /// (WCAG 1.4.11). They were --surface-2 / #333, about 1.1:1 light and 1.5:1 dark.
    static let barFillLight: UInt32 = 0x8A8A8A
    static let barFillDark: UInt32 = 0x757575

    /// WCAG contrast ratio of two opaque RGB colours.
    static func contrast(_ a: UInt32, _ b: UInt32) -> Double {
        func lum(_ c: UInt32) -> Double {
            func ch(_ v: UInt32) -> Double { let x = Double(v) / 255; return x <= 0.03928 ? x / 12.92 : pow((x + 0.055) / 1.055, 2.4) }
            return 0.2126 * ch((c >> 16) & 0xFF) + 0.7152 * ch((c >> 8) & 0xFF) + 0.0722 * ch(c & 0xFF)
        }
        let (x, y) = (lum(a), lum(b))
        return (max(x, y) + 0.05) / (min(x, y) + 0.05)
    }
    public struct Meter: Equatable, Sendable { public let label: String; public let count: String; public let fill: Double; public let warning: Bool; public let toggle: String?; public let explainer: String? }

    public enum Kind: String, Sendable { case note, section, box, guide }
    public struct Block: Equatable, Sendable {
        public let kind: Kind
        public let items: [Item]
        public var tokens: [String] { items.flatMap(\.tokens).map(norm).filter { !$0.isEmpty } }
    }

    /// content.<l>.js IRREGULAR_CYCLE_GUIDE (Resources/content/irregularGuide.<l>.json).
    public struct IrregularGuide: Decodable, Equatable, Sendable {
        public let title: String, intro: String, adultRange: String, adolescentNote: String
        public let flagPoints: [String], closing: String, adolescentFlagPoints: [String], adolescentClosing: String
    }

    /// The locale's guide, falling back to Persian as the PWA's content loader does.
    public static func guide(for locale: String) -> IrregularGuide? {
        (WikiModel.shippedData("irregularGuide.\(I18n.baseLanguage(locale))") ?? WikiModel.shippedData("irregularGuide.fa"))
            // The copy drawn: Latin runs isolated in RTL (Bidi.swift, the twin of src/bidi.js).
            .flatMap { try? JSONDecoder().decode(IrregularGuide.self, from: Bidi.isolateJSON($0, rtl: isRtlLocale(locale))) }
    }

    public struct Request {
        public let a: AnalyzeResult
        public let days: [String: DayEntry]
        public let calSystem: String
        public let drspEnabled: Bool
        public let catalog: Catalog
        public let guide: IrregularGuide?
        public init(a: AnalyzeResult, days: [String: DayEntry], calSystem: String, drspEnabled: Bool, catalog: Catalog, guide: IrregularGuide?) {
            self.a = a; self.days = days; self.calSystem = calSystem; self.drspEnabled = drspEnabled; self.catalog = catalog; self.guide = guide
        }
    }

    /// CycleAnalysis.jsx constants.
    static let cycleBarsMax = 12
    static let sensiplanBaselineReadings = 6
    static let shiftRuleNoteKeys = ["lowThirdValue": "insights.bbtChart.ruleLowThird", "transientDrop": "insights.bbtChart.ruleTransientDrop"]

    private static func t(_ key: String, _ v: [String: Any?] = [:]) -> String { I18n.t(key, v) }
    private static func digits(_ v: Any) -> String { LocaleDigits.toLocaleDigits("\(v)", locale: I18n.locale) }
    static func norm(_ s: String) -> String { s.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ") }
    private static func mean(_ xs: [Int]) -> Double { Double(xs.reduce(0, +)) / Double(xs.count) }

    public static func symptomLabel(_ id: String, _ catalog: Catalog) -> String { catalog.symptomLabelKey(id).map { I18n.t($0) } ?? id }

    public static func build(_ req: Request) -> [Block] {
        let a = req.a, days = req.days, catalog = req.catalog
        var out: [Block] = []
        let completed = a.cycles.filter { $0.cycleLen != nil }
        // CycleAnalysis.jsx 2026-10-31: an unanswered skip-looking cycle stays out of the summary.
        let unconfirmedStarts = Set(a.unconfirmedSkippedCycles.map(\.start))
        let last3 = Array(completed.filter { !unconfirmedStarts.contains($0.start) }.suffix(3))
        let last3Periods = last3.compactMap(\.periodLen)
        let barRows = Array(completed.suffix(cycleBarsMax))
        let cyc = ReportModel.pickChartCycle(a, days: days, today: DateCore.todayISO())
        let showOvulatory = a.priorCycles >= 2 && cyc != nil

        if a.cycleTrend != nil || showOvulatory {
            var items: [Item] = []
            if let trend = a.cycleTrend { items.append(.rich(trendRuns(trend, regularity: a.regularity))) }
            if a.cycleTrend != nil && showOvulatory { items.append(.lineBreak) }
            if showOvulatory {
                items.append(.text(t("insights.cycleTrends.priorOvulatorySummary", ["prior": a.priorCycles, "ovulatory": a.ovulatoryCycles, "count": a.priorCycles]), .plain))
            }
            out.append(Block(kind: .note, items: items))
        }

        if last3.count >= 2 {
            let avgCL = CycleEngine.jsRound(mean(last3.compactMap(\.cycleLen)))
            let avgPL = last3Periods.isEmpty ? nil : CycleEngine.jsRound(mean(last3Periods))
            out.append(Block(kind: .section, items: [
                .head(text: t("insights.summary3Cycles.title"), icon: nil),
                .tiles([Tile(value: digits(avgCL), unit: t("insights.summary3Cycles.unitCycle"), numeric: true),
                        Tile(value: avgPL.map { digits($0) } ?? "—", unit: t("insights.summary3Cycles.unitPeriod"), numeric: avgPL != nil),
                        Tile(value: SettingsModel.regularityLabel(a.regularity), unit: t("insights.summary3Cycles.unitRegularity"), numeric: false)]),
            ]))
        }

        if barRows.count >= 2 {
            let lens = barRows.compactMap(\.cycleLen)
            let bars = barRows.enumerated().map { i, r in
                Bar(aria: t("cycleHistoryChart.bar.ariaLabel", ["index": i + 1, "days": r.cycleLen ?? 0, "count": r.cycleLen ?? 0]), length: r.cycleLen ?? 0, start: r.start, periodLen: r.periodLen,
                    confirmed: days[r.start]?.noMissedPeriod == true,
                    month: barShowsMonth(i, count: barRows.count) ? DateText.month(r.start, calSystem: req.calSystem) : nil)
            }
            out.append(Block(kind: .section, items: [
                .head(text: t("insights.cycleLength.title"), icon: "drop"),
                .bars(aria: t("cycleHistoryChart.svg.ariaLabel", ["avg": a.cycleLength, "count": a.cycleLength]), bars: bars, average: a.cycleLength),
                .tiles([Tile(value: digits(lens.min()!), unit: t("insights.analysis.shortestUnit"), numeric: true),
                        Tile(value: digits(a.cycleLength), unit: t("insights.analysis.averageUnit"), numeric: true),
                        Tile(value: digits(lens.max()!), unit: t("insights.analysis.longestUnit"), numeric: true)]),
            ]))
        }

        // A cycle the engine sets aside as a probable missed log is ASKED about, newest first, between
        // the cycle-length section and the accuracy note (CycleAnalysis.jsx SkippedCycleQuestion).
        for s in a.unconfirmedSkippedCycles.reversed() {
            out.append(Block(kind: .section, items: [
                .head(text: t("insights.skippedCycle.title"), icon: nil),
                .skippedQuestion(start: s.start,
                    text: t("insights.skippedCycle.text", ["from": DateText.format(s.start, calSystem: req.calSystem, withYear: true), "days": s.length, "multiple": s.multiple, "count": s.length]),
                    yes: t("insights.skippedCycle.yes"), yesHint: t("insights.skippedCycle.yesHint"), no: t("insights.skippedCycle.no")),
            ]))
        }

        let acc = accuracyNote(a)
        out.append(Block(kind: .note, items: [.rich([Run(text: acc.title, bold: true)]), .lineBreak, .text(acc.sub, .plain)]))

        let intensity = CycleAnalysisModel.periodIntensityByDay(a, days)
        if intensity.compactMap({ $0 }).count >= 2 {
            out.append(Block(kind: .section, items: [
                .head(text: t("insights.summary.periodIntensityLabel"), icon: "bleeding"),
                .intensity(aria: t("insights.analysis.intensityAria"), values: intensity, axis: [digits(1), digits(intensity.count)]),
            ]))
        }

        let energy = a.hasData ? CycleAnalysisModel.energyByCycleDay(a, days) : []
        if energy.contains(where: { $0 != nil }) {
            let mid = CycleEngine.jsRound(Double(energy.count) / 2)
            out.append(Block(kind: .section, items: [
                .head(text: t("insights.analysis.energyTitle"), icon: "battery"),
                .energy(aria: t("insights.analysis.energyAria"), values: energy, axis: [digits(1), digits(mid), digits(energy.count)]),
            ]))
        }

        let top = CycleAnalysisModel.topSymptoms(days)
        if !top.isEmpty {
            out.append(Block(kind: .section, items: [.head(text: t("insights.analysis.topSymptomsTitle"), icon: nil), .chips(top.map { symptomLabel($0, catalog) })]))
        }

        if let cyc { out.append(bbtSection(days, cyc, req.calSystem)) }

        let drsp = req.drspEnabled ? VisitBriefModel.summarizeDrsp(a.drspItems, catalog: catalog) : []
        let judged = Set(drsp.filter { ["pattern", "persistent", "no-pattern"].contains($0.state) }.flatMap { s in
            catalog.symptoms.drspIdToN.filter { $0.value == s.n }.map(\.key)
        })
        let chipPatterns = a.symptomPatterns.filter { !judged.contains(CycleEngine.canonSym($0.id)) }
        if !chipPatterns.isEmpty { out.append(patternSection(chipPatterns, catalog)) }
        if req.drspEnabled && !drsp.isEmpty { out.append(drspSection(drsp, lastSpan: a.drspSpans.last, catalog)) }
        if !a.symptomPatterns.isEmpty, let clusters = clusterSection(a.symptomPatterns, catalog) { out.append(clusters) }
        if let g = req.guide {
            out.append(Block(kind: .guide, items: [.guide(header: g.title + " " + t("irregularCycleGuide.trigger.suffix"), body: g, adolescent: a.developmentallyNormal)]))
        }
        return out
    }

    /// TrendSentence: the template with its numbers as bold runs, split where the placeholders sit.
    static func trendRuns(_ trend: CycleTrend, regularity: String) -> [Run] {
        let marker = "\u{E000}"
        let from = digits(trend.olderAvg), to = digits(trend.newerAvg)
        let (key, values): (String, [String]) = switch trend.dir {
        case "shortening": ("insights.trend.shortening", [from, to])
        case "lengthening": ("insights.trend.lengthening", [from, to])
        default: (regularity == "irregular" ? "insights.trend.stableIrregular" : "insights.trend.stable", [to])
        }
        let sentence = values.count == 2 ? t(key, ["from": marker + "0" + marker, "to": marker + "1" + marker, "count": trend.newerAvg]) : t(key, ["avg": marker + "0" + marker, "count": trend.newerAvg])
        return sentence.components(separatedBy: marker).enumerated().compactMap { i, part in
            if i % 2 == 1, let k = Int(part), k < values.count { return Run(text: values[k], bold: true) }
            return part.isEmpty ? nil : Run(text: part, bold: false)
        }
    }

    /// accuracyNote: three states, about THE APP's accuracy, never her regularity.
    static func accuracyNote(_ a: AnalyzeResult) -> (title: String, sub: String) {
        let acc = ForecastAndProfile.summarizeCycleAccuracy(a.cycleIntervals)
        let err = acc.meanAbsError ?? 0
        if !acc.enoughData { return (t("insights.accuracy.learningTitle"), t("insights.accuracy.learningSub")) }
        if !a.predictionPending { return (t("insights.accuracy.anchoredTitle"), t("insights.accuracy.anchoredSub", ["days": err, "count": err])) }
        if !acc.canPredict { return (t("insights.accuracy.unreliableTitle"), t("insights.accuracy.unreliableSub", ["days": err, "count": err])) }
        return (t("insights.accuracy.title", ["days": err, "count": err]), t("insights.accuracy.sub", ["count": acc.cycles, "tight": acc.withinTight]))
    }

    private static func bbtSection(_ days: [String: DayEntry], _ cyc: (start: String, end: String), _ calSystem: String) -> Block {
        let sh = CycleEngine.detectThermalShift(days: days, start: cyc.start, end: cyc.end)
        var notes: [Item] = [.text(sh.map { t("insights.bbtChart.shiftConfirmedNote", ["strength": t($0.strength == "clear" ? "insights.bbtChart.shiftConfirmedClear" : "insights.bbtChart.shiftConfirmedWeak")]) }
                                    ?? t("insights.bbtChart.shiftPendingNote"), .subnote)]
        if let key = sh.flatMap({ shiftRuleNoteKeys[$0.rule] }) { notes.append(.text(t(key), .subnote)) }
        if let sh, sh.baselineDates.count < sensiplanBaselineReadings {
            notes.append(.text(t("insights.bbtChart.ruleThinBaseline", ["count": sh.baselineDates.count]), .subnote))
        }
        var d = cyc.start
        var mucus = false
        while d < cyc.end { if days[d]?.mucus != nil { mucus = true; break }; d = DateCore.addISO(d, 1) }
        if mucus { notes.append(.text(t("insights.bbtChart.mucusHint"), .subnote)) }
        return Block(kind: .section, items: [
            .head(text: t("insights.bbtChart.title"), icon: "thermo"),
            .text(t("insights.bbtChart.cycleStart", ["date": DateText.format(cyc.start, calSystem: calSystem, withYear: true)]), .subnote),
            .chart(ReportModel.bbtChart(days, start: cyc.start, end: cyc.end)),
        ] + notes)
    }

    private static func patternSection(_ patterns: [SymptomPattern], _ catalog: Catalog) -> Block {
        let prem = patterns.filter { $0.pattern == "premenstrual" }
        let mid = patterns.filter { $0.pattern == "midcycle" }
        let recur = patterns.filter { $0.pattern == "recurring" }
        var items: [Item] = [.head(text: t("insights.symptomPattern.title"), icon: nil), .text(t("insights.symptomPattern.note"), .note)]
        if !prem.isEmpty {
            items.append(.text(t("insights.symptomPattern.premTitle"), .sectionTitle))
            for p in prem {
                let meta = catalog.symptomMetabolicNoteKeys?[p.id].map { I18n.t($0) }
                let fill = Double(max(8, CycleEngine.jsRound((p.premMean ?? 0) * 100))) / 100
                items.append(.meter(Meter(label: symptomLabel(p.id, catalog), count: t("insights.symptomPattern.inCycles", ["count": p.cycles]),
                                          fill: fill, warning: false, toggle: meta.map { _ in t("insights.symptomPattern.toggleClose") }, explainer: meta)))
            }
        }
        if !mid.isEmpty {
            items.append(.text(t("insights.symptomPattern.midTitle"), .sectionTitle))
            items.append(.text(t("insights.symptomPattern.midNote"), .note))
            for p in mid { items.append(.row(label: symptomLabel(p.id, catalog), count: t("insights.symptomPattern.inCycles", ["count": p.cycles]))) }
        }
        if !recur.isEmpty {
            items.append(.text(t("insights.symptomPattern.recurringTitle"), .sectionTitle))
            items.append(.text(t("insights.symptomPattern.recurringNote"), .note))
            for p in recur { items.append(.row(label: symptomLabel(p.id, catalog), count: t("insights.symptomPattern.inCycles", ["count": p.cycles]))) }
        }
        // every symptom "insufficient" (CycleAnalysis.jsx, 2026-11-24)
        if prem.isEmpty && mid.isEmpty && recur.isEmpty { items.append(.text(t("insights.symptomPattern.notYetNote"), .note)) }
        return Block(kind: .section, items: items)
    }

    private static func drspSection(_ summaries: [VisitBriefModel.DrspSummary], lastSpan: DrspSpanMeta?, _ catalog: Catalog) -> Block {
        let pattern = summaries.filter { $0.state == "pattern" }
        let persistent = summaries.filter { $0.state == "persistent" }
        let noPattern = summaries.filter { $0.state == "no-pattern" }
        if pattern.isEmpty && persistent.isEmpty && noPattern.isEmpty {
            var items: [Item] = [.text(t("insights.drsp.moreDetailsTitle"), .boxTitle), .text(t("insights.drsp.moreDetailsBody"), .boxText)]
            if let s = lastSpan, !s.adherent {
                items.append(.text(t("insights.drsp.progressPrem", ["rated": s.premRatedDays, "required": s.premRequired, "count": s.premRequired]) + " "
                                   + t("insights.drsp.progressPost", ["rated": s.postRatedDays, "required": s.postRequired, "count": s.postRequired]), .boxText))
            }
            return Block(kind: .box, items: items)
        }
        let flagged = Set((pattern + persistent).compactMap(\.domain))
        var clear: [String] = []
        for d in noPattern.compactMap(\.domain) where !flagged.contains(d) && !clear.contains(d) { clear.append(d) }
        var items: [Item] = [.head(text: t("insights.drsp.title"), icon: nil), .text(t("insights.drsp.note"), .note)]
        if !pattern.isEmpty || !persistent.isEmpty { items.append(.text(t("insights.drsp.safetyNote"), .safety)) }
        for s in pattern {
            items.append(.meter(Meter(label: t(s.labelKey), count: t("insights.drsp.patternCount", ["passed": s.passed, "evaluated": digits(s.evaluated), "count": s.passed]),
                                      fill: Double(max(8, CycleEngine.jsRound(Double(s.passed) / Double(s.evaluated) * 100))) / 100, warning: false, toggle: nil, explainer: nil)))
        }
        for s in persistent {
            items.append(.meter(Meter(label: t(s.labelKey), count: t("insights.drsp.persistentCount", ["persistent": digits(s.persistent), "evaluated": s.evaluated, "count": s.evaluated]),
                                      fill: Double(max(8, CycleEngine.jsRound(Double(s.persistent) / Double(s.evaluated) * 100))) / 100, warning: true, toggle: nil, explainer: nil)))
        }
        if !persistent.isEmpty { items.append(.text(t("insights.drsp.persistentAdvice"), .note)) }
        if !clear.isEmpty {
            let sep = ["fa", "ar", "ur", "ps"].contains(I18n.baseLanguage(I18n.locale)) ? "، " : ", "
            let names = clear.map { d in catalog.drspDomainLabelKeys?[d].map { I18n.t($0) } ?? d }
            items.append(.text(t("insights.drsp.noPatternSummary", ["domains": names.joined(separator: sep)]), .note))
        }
        let scale = Dictionary(catalog.drspScale.map { ($0.v, $0.labelKey) }, uniquingKeysWith: { l, _ in l })
        for s in noPattern {
            items.append(.text(t("insights.drsp.noPatternItem", ["name": t(s.labelKey), "premLevel": s.typicalPremLevel.flatMap { scale[$0] }.map { t($0) } ?? "",
                                                                 "postLevel": s.typicalPostLevel.flatMap { scale[$0] }.map { t($0) } ?? ""]), .note))
            items.append(.text(t("insights.drsp.noPatternBasis", ["premDays": s.typicalPremRatedDays ?? 0, "postDays": digits(s.typicalPostRatedDays ?? 0), "count": s.typicalPremRatedDays ?? 0]), .subnote))
        }
        if summaries.contains(where: { $0.state == "insufficient" }) { items.append(.text(t("insights.drsp.insufficient"), .note)) }
        return Block(kind: .section, items: items)
    }

    /// ClusterNotes: a cluster shows once two or more of its symptoms have any cycle pattern on record.
    private static func clusterSection(_ patterns: [SymptomPattern], _ catalog: Catalog) -> Block? {
        let logged = Set(patterns.map(\.id))
        let matches = (catalog.symptomClusterNotes ?? []).filter { c in c.symptomIds.filter { logged.contains($0) }.count >= 2 }
        guard !matches.isEmpty else { return nil }
        return Block(kind: .section, items: matches.flatMap { [Item.text(t($0.labelKey), .boxTitle), .text(t($0.textKey), .boxText)] })
    }
}
