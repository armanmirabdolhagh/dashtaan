import Foundation

/// The doctor report (components.jsx MedicalReport and its tables: PbacReportTable, MrsReportTable,
/// DrspSummaryTable, DrspReportGrid, BBTChart's summary) as an ordered list of `Block`s — the same blocks
/// scripts/native-parity-report-golden.mjs reads off the rendered PWA report. Every rule about WHAT the
/// report says lives here and is golden-tested; the PDF only lays the blocks out on paper. The sensitive
/// parts (sex column, DRSP) appear only when switched on in the preview. Twin of `ReportModel.kt`.
public enum ReportModel {
    public struct Point: Equatable, Sendable { public let day: Int; public let value: Double }

    public enum Block: Equatable, Sendable {
        case title(String)
        case meta(String)
        /// (value, label) pairs.
        case stats([Stat])
        case alert(String)
        case heading(String)
        case subheading(String)
        case note(String)
        /// A table. The DRSP grid also carries each column's phase («pre» / «post» / «mid», nil for the item and
        /// domain columns: the column fill) and each cell's mark («threshold» / «clear» / «midElevated»: bold or
        /// tinted text), components.jsx DrspReportGrid's classes. Nil for every other table.
        case table(head: [String], rows: [[String]], phases: [String?]? = nil, marks: [[String?]]? = nil)
        /// A chart: its spoken summary (the golden compares this), and the points to draw.
        case chart(Chart)
        /// DrspLegend: each item with the phase its swatch shows (nil for the scale line, which has none).
        case legend([LegendItem])
    }
    public struct Stat: Equatable, Sendable { public let value: String; public let label: String }
    public struct LegendItem: Equatable, Sendable { public let phase: String?; public let text: String }
    /// A shaded window on a DRSP chart, days `from`...`to` of the cycle.
    public struct Band: Equatable, Sendable { public let phase: String; public let from: Int; public let to: Int }
    public struct Chart: Equatable, Sendable {
        public let label: String; public let points: [Point]; public let low: Double; public let high: Double; public let line: Double?
        /// DrspCoreDomainChart: the words beside `line`, the shaded windows, the gridline step, the last day on the axis.
        public var lineLabel: String? = nil
        public var bands: [Band] = []
        public var tick: Double? = nil
        public var lastDay: Int? = nil
        /// BBTChart's full picture (nil for the DRSP charts): what the PWA's SVG draws, so the screen and PDF can.
        public var bbt: BbtPlot? = nil
    }

    /// BBTChart's readings: a disturbed one (a logged disturbance or hormonal pill day) is drawn hollow under a ×.
    public struct BbtRead: Equatable, Sendable { public let day: Int; public let temp: Double; public let disturbed: Bool }
    /// BBTChart's words, through t(): the baseline band, the coverline, the mucus lane, the axis ends, the × mark.
    public struct BbtWords: Equatable, Sendable {
        public let baseline: String, cover: String, mucus: String, dayOne: String, dayN: String, disturbedMark: String
    }
    /// What components.jsx BBTChart draws (Android's ReportModel.BbtPlot).
    public struct BbtPlot: Equatable, Sendable {
        public let reads: [BbtRead]
        /// (day, rung): dry 0 … eggwhite 4.
        public let mucus: [MucusMark]
        public let cover: Double?
        public let firstHighDay: Int?
        public let baselineDays: [Int]
        public let lo: Double, hi: Double
        public let maxDay: Int
        public let words: BbtWords
    }
    public struct MucusMark: Equatable, Sendable { public let day: Int; public let rung: Int }
    /// BBTChart's x axis is at least two weeks long.
    public static let bbtMinDays = 14

    /// DrspReportGrid's colours (index.css .drsp-report-*), shared by the screen and the PDF. RGB.
    public enum DrspPaper {
        public static let pre: UInt32 = 0xFFF7F0, post: UInt32 = 0xF0F4FF, mid: UInt32 = 0xF2F2F0
        public static let threshold: UInt32 = 0xB04000, clear: UInt32 = 0x4A7A4A, midElevated: UInt32 = 0x6B5B00
        public static func fill(_ phase: String?) -> UInt32? { phase == "pre" ? pre : phase == "post" ? post : phase == "mid" ? mid : nil }
        public static func ink(_ mark: String?) -> UInt32? { mark == "threshold" ? threshold : mark == "clear" ? clear : mark == "midElevated" ? midElevated : nil }
        /// Bold for the two flagged marks; «clear» is tinted only.
        public static func bold(_ mark: String?) -> Bool { mark == "threshold" || mark == "midElevated" }
    }

    /// DrspReportGrid's cell emphasis: «pre» flags >=4 (C-PASS dimension 1/2); «post» flags >=4 (no clearance)
    /// and tints <=3 (cleared); «mid» is not part of C-PASS, so >=4 gets its OWN mark, never «threshold».
    public static func drspCellMark(_ phase: String, _ rating: Int?) -> String? {
        guard let r = rating else { return nil }
        switch phase {
        case "pre": return r >= 4 ? "threshold" : nil
        case "post": return r <= 3 ? "clear" : "threshold"
        default: return r >= 4 ? "midElevated" : nil
        }
    }

    private static func drspLegend() -> Block {
        .legend([LegendItem(phase: "pre", text: t("drsp.reportGrid.legend.pre")), LegendItem(phase: "post", text: t("drsp.reportGrid.legend.post")),
                 LegendItem(phase: "mid", text: t("drsp.reportGrid.legend.mid")), LegendItem(phase: nil, text: t("drsp.reportGrid.legend.scale"))])
    }

    /// ReportPreview.jsx's switches: everything sensitive is off unless she turns it on.
    public struct Include: Equatable, Sendable {
        public var sex = false, drsp = false, drspDetail = false
        public init(sex: Bool = false, drsp: Bool = false, drspDetail: Bool = false) { self.sex = sex; self.drsp = drsp; self.drspDetail = drspDetail }
    }

    public struct Request {
        public let a: AnalyzeResult
        public let days: [String: DayEntry]
        public let today: String
        public let calSystem: String
        public let include: Include
        public let drspEnabled: Bool
        public let mrs: [MrsArchive.Assessment]
        public let catalog: Catalog
        public init(a: AnalyzeResult, days: [String: DayEntry], today: String, calSystem: String, include: Include,
                    drspEnabled: Bool, mrs: [MrsArchive.Assessment], catalog: Catalog) {
            self.a = a; self.days = days; self.today = today; self.calSystem = calSystem; self.include = include
            self.drspEnabled = drspEnabled; self.mrs = mrs; self.catalog = catalog
        }
    }

    /// components.jsx: how much of the daily log and pain history the report carries.
    public static let logWindowCycles = 2
    public static let logRowCap = 45
    public static let painWindowCycles = 3
    public static let painRowCap = 30
    public static let pbacReportPeriods = 6
    public static let mrsReportRows = 4
    public static let historyRows = 6
    public static let drspReportSpans = 4
    public static let drspBlockDays = 14
    /// engine.js ADOLESCENT_CYCLE_MIN_DAYS / MAX_DAYS.
    public static let adolescentCycleMinDays = 21
    public static let adolescentCycleMaxDays = 45

    private static func t(_ key: String, _ v: [String: Any?] = [:]) -> String { I18n.t(key, v) }
    private static func digits(_ v: Any) -> String { LocaleDigits.toLocaleDigits("\(v)", locale: I18n.locale) }
    /// A number as JS prints it: 36.6, not 36.60; 37, not 37.0.
    private static func jsNumber(_ d: Double) -> String { d == d.rounded(.down) && abs(d) < 1e15 ? String(Int64(d)) : "\(d)" }
    /// JS toFixed(1) rounds a tie up (36.25 → 36.3); printf rounds it to even (36.2).
    private static func oneDecimal(_ d: Double) -> String { String(format: "%.1f", (d * 10).rounded(.toNearestOrAwayFromZero) / 10) }
    private static func join(_ parts: String?...) -> String {
        parts.compactMap { $0 }.filter { !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }.joined(separator: " ")
            .split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
    }
    private static func date(_ iso: String, _ req: Request, year: Bool = true) -> String { DateText.format(iso, calSystem: req.calSystem, withYear: year) }

    public static func build(_ req: Request) -> [Block] {
        let a = req.a
        var out: [Block] = [
            .title(t("medicalReport.header.title")),
            .meta(t("medicalReport.header.meta", ["date": date(req.today, req)])),
            .meta(t("medicalReport.header.disclaimer")),
        ]
        let intervals = a.cycleHistory.compactMap(\.cycleLen).filter { $0 != 0 }
        out.append(.stats([
            Stat(value: a.cycleLengthMeasured ? digits(a.cycleLength) : "—", label: t("medicalReport.stat.avgCycleLength")),
            Stat(value: a.periodLengthMeasured ? digits(a.periodLength) : "—", label: t("medicalReport.stat.avgPeriodLength")),
            Stat(value: SettingsModel.regularityLabel(a.regularity), label: t("medicalReport.stat.regularityStatus")),
            Stat(value: digits(intervals.count), label: t("medicalReport.stat.recordedCycles")),
        ]))
        let ov = a.ovulationEvaluation
        let luteal = a.reportLuteal
        let pattern: String
        if ForecastAndProfile.measuredIrregularity(a) {
            switch a.cycleLengthBand {
            case "short": pattern = t("medicalReport.stat.frequent")
            case "long": pattern = t("medicalReport.stat.infrequent")
            default: pattern = t("medicalReport.stat.irregular")
            }
        } else { pattern = t("medicalReport.stat.normalRange") }
        let range = (intervals.min()).flatMap { lo in intervals.max().map { "\(digits(lo))–\(digits($0))" } } ?? "-"
        out.append(.stats([
            Stat(value: ov.evaluated > 0 ? "\(digits(ov.confirmed)) / \(digits(ov.evaluated))" : "—", label: t("medicalReport.stat.confirmedOvulations")),
            Stat(value: luteal.samples > 0 && luteal.avg != nil
                    ? join(digits(luteal.avg!) + t("medicalReport.stat.samplesSuffix", ["n": luteal.samples, "count": luteal.samples])) : "—",
                 label: t("medicalReport.stat.lutealPhaseLength")),
            Stat(value: range, label: t("medicalReport.stat.cycleLengthRange")),
            Stat(value: pattern, label: t("medicalReport.stat.regularityPattern")),
        ]))
        if let alert = irregularityAlert(a, intervals) { out.append(alert) }
        if let n = a.noPeriodNote {
            out.append(.alert(join(t("medicalReport.alert.irregularLabel"), t("medicalReport.alert.noPeriodText", ["days": n.daysSince, "count": n.daysSince]))))
        }
        let chartCycle = pickChartCycle(a, days: req.days, today: req.today)
        if let c = chartCycle {
            out.append(.heading(t("medicalReport.chart.heading")))
            out.append(bbtChart(req.days, start: c.start, end: c.end))
        }
        out.append(.heading(t("medicalReport.history.heading")))
        out.append(historyTable(req))
        out += pbacTable(req)
        out += mrsTable(req)
        out += dailyLog(req, hasChart: chartCycle != nil)
        if req.drspEnabled && req.include.drsp {
            out += drspSummary(req)
            if req.include.drspDetail { out += drspGrid(req) }
        }
        out += painTable(req)
        return out
    }

    private static func irregularityAlert(_ a: AnalyzeResult, _ intervals: [Int]) -> Block? {
        // Measured only (2026-12-16): the alert states "high variance", which her onboarding answer never measured.
        guard ForecastAndProfile.measuredIrregularity(a) || a.perimenopauseEarlySignal || a.perimenopauseLateSignal else { return nil }
        if a.isHighlyIrregular && a.developmentallyNormal {
            let outOfRange = intervals.contains { $0 < adolescentCycleMinDays || $0 > adolescentCycleMaxDays }
            return .alert(join(t("medicalReport.alert.developmentalLabel"),
                               a.pbacMenorrhagiaSignal ? t("medicalReport.alert.developmentalHeavyBleeding") : nil,
                               t("medicalReport.alert.developmentalText"),
                               outOfRange ? t("medicalReport.alert.developmentalOutOfRange", ["min": adolescentCycleMinDays, "max": adolescentCycleMaxDays]) : nil))
        }
        let body: String
        if a.perimenopauseEarlySignal { body = t("medicalReport.alert.perimenopauseEarlyText") }
        else if a.perimenopauseLateSignal { body = t("medicalReport.alert.perimenopauseLateText") }
        else if a.cycleLengthBand == "short" { body = t("medicalReport.alert.frequentText") }
        else if a.cycleLengthBand == "long" { body = t("medicalReport.alert.infrequentText") }
        else if a.ovulationEvaluation.evaluated > 0 { body = t("medicalReport.alert.irregularText") }
        else { body = t("medicalReport.alert.irregularTextNoBbt") }
        return .alert(join(t("medicalReport.alert.irregularLabel"), body))
    }

    /// components.jsx pickChartCycle: the latest cycle with a confirmed shift, else the latest with any temperature.
    public static func pickChartCycle(_ a: AnalyzeResult, days: [String: DayEntry], today: String) -> (start: String, end: String)? {
        let starts = a.starts
        guard !starts.isEmpty else { return nil }
        let bounds = starts.enumerated().map { i, s in (start: s, end: i + 1 < starts.count ? starts[i + 1] : DateCore.addISO(today, 1)) }
        if let b = bounds.last(where: { CycleEngine.detectThermalShift(days: days, start: $0.start, end: $0.end) != nil }) { return b }
        return bounds.last { b in days.contains { $0.key >= b.start && $0.key < b.end && $0.value.bbt != nil } }
    }

    /// BBTChart: fewer than three readings is a sentence; otherwise the chart and its spoken summary.
    static func bbtChart(_ days: [String: DayEntry], start: String, end: String) -> Block {
        var reads: [Point] = []
        var bbtReads: [BbtRead] = []
        var mucus: [(day: Int, idx: Int)] = []
        let mucusIds = ["dry", "moist", "sticky", "creamy", "eggwhite"] // MUCUS_TYPES order
        var d = start
        while d < end {
            let day = DateCore.diff(start, d) + 1
            if let dd = days[d] {
                if let b = dd.bbt {
                    reads.append(Point(day: day, value: b))
                    bbtReads.append(BbtRead(day: day, temp: b, disturbed: !dd.disturbances.isEmpty || dd.hormonalContraception))
                }
                if let m = dd.mucus, let i = mucusIds.firstIndex(of: m) { mucus.append((day, i)) }
            }
            d = DateCore.addISO(d, 1)
        }
        guard reads.count >= 3 else { return .note(t("bbtChart.empty.text")) }
        let shift = CycleEngine.detectThermalShift(days: days, start: start, end: end)
        let cover = shift?.coverline
        let peak = mucus.filter { $0.idx == mucusIds.count - 1 }.last?.day
        var label = t("bbtChart.aria.summary", ["count": reads.count])
        if let shift {
            label += t("bbtChart.aria.shiftConfirmed", ["day": DateCore.diff(start, shift.firstHigh) + 1, "cover": digits(oneDecimal(shift.coverline))])
        } else { label += t("bbtChart.aria.shiftPending") }
        if !mucus.isEmpty { label += t("bbtChart.aria.mucusTrack", ["count": mucus.count]) }
        if let peak { label += t("bbtChart.aria.mucusPeak", ["day": peak]) }
        let temps = reads.map(\.value) + (cover.map { [$0] } ?? [])
        var lo = ((temps.min()! - 0.1) * 10).rounded(.down) / 10
        var hi = ((temps.max()! + 0.1) * 10).rounded(.up) / 10
        if hi - lo < 0.6 { let mid = (hi + lo) / 2; lo = mid - 0.3; hi = mid + 0.3 }
        let maxDay = (reads.map(\.day) + mucus.map(\.day) + [bbtMinDays]).max()!
        let baseline = shift?.baselineDates.map { DateCore.diff(start, $0) + 1 } ?? []
        let words = BbtWords(baseline: t("bbtChart.chart.baselineLabel", ["count": baseline.count]), cover: t("bbtChart.chart.coverLabel"),
                             mucus: t("bbtChart.legend.mucus"), dayOne: t("bbtChart.axis.dayOne"), dayN: t("bbtChart.axis.dayN", ["day": maxDay]),
                             disturbedMark: t("bbtChart.chart.disturbedMark"))
        let plot = BbtPlot(reads: bbtReads, mucus: mucus.map { MucusMark(day: $0.day, rung: $0.idx) }, cover: cover,
                           firstHighDay: shift.map { DateCore.diff(start, $0.firstHigh) + 1 }, baselineDays: baseline,
                           lo: lo, hi: hi, maxDay: maxDay, words: words)
        return .chart(Chart(label: join(label), points: reads, low: lo, high: hi, line: cover, bbt: plot))
    }

    private static func historyTable(_ req: Request) -> Block {
        let a = req.a
        let ends = Set(a.pregnancyEndBleedStarts)
        let rows = a.starts.indices.suffix(historyRows).reversed().map { i -> [String] in
            let start = a.starts[i]
            let next = i + 1 < a.starts.count ? a.starts[i + 1] : nil
            let periodLen = i < a.lens.count ? a.lens[i] : nil
            let cell: String
            if a.bleedEpisodes.contains(where: { $0.start == start && $0.reason == "postpartum-lochia" }) { cell = t("medicalReport.history.postpartumBleed") }
            else if ends.contains(start) { cell = t("medicalReport.history.pregnancyEndBleed") }
            else if let next, ends.contains(next) { cell = t("medicalReport.history.pregnancy") }
            else if let next { cell = digits(DateCore.diff(start, next)) }
            else { cell = t("medicalReport.history.inProgress") }
            return [date(start, req), cell, periodLen.map { digits($0) } ?? "-"]
        }
        return .table(head: [t("medicalReport.history.startDate"), t("medicalReport.history.cycleLength"), t("medicalReport.history.periodLength")], rows: rows)
    }

    private static func pbacTable(_ req: Request) -> [Block] {
        let periods = req.a.bleedEpisodes.filter { $0.classification == "period" && $0.pbacTotal != nil }.suffix(pbacReportPeriods).reversed()
        guard !periods.isEmpty else { return [] }
        return [
            .heading(t("medicalReport.pbac.heading")),
            .table(head: [t("medicalReport.pbac.periodStart"), t("medicalReport.pbac.score"), t("medicalReport.pbac.reached")], rows: periods.map { e in
                let total = e.pbacTotal ?? 0
                return [date(e.start, req), digits(total),
                        t(total >= CycleEngine.PBAC_MENORRHAGIA_THRESHOLD ? "medicalReport.pbac.yes" : "medicalReport.pbac.no")]
            }),
            .note(t("medicalReport.pbac.note")),
        ]
    }

    private static func mrsTable(_ req: Request) -> [Block] {
        let rows = req.mrs.sorted { $0.date > $1.date }.prefix(mrsReportRows)
        guard !rows.isEmpty else { return [] }
        return [
            .heading(t("insights.mrs.title")),
            .table(head: [t("medicalReport.mrs.date"), t("medicalReport.mrs.somatic"), t("medicalReport.mrs.psychological"),
                          t("medicalReport.mrs.urogenital"), t("medicalReport.mrs.total")],
                   rows: rows.map { r in let s = r.score
                       return [date(r.date, req), digits(s.somatic), digits(s.psychological), digits(s.urogenital), digits(s.total)] }),
        ]
    }

    private static func cycleDay(_ starts: [String], _ iso: String) -> String {
        starts.last { iso >= $0 }.map { digits(DateCore.diff($0, iso) + 1) } ?? "-"
    }

    private static func dailyLog(_ req: Request, hasChart: Bool) -> [Block] {
        let a = req.a
        let days = req.days
        let includeSex = req.include.sex
        func hasNonBbt(_ e: DayEntry) -> Bool {
            !(e.flow ?? "").isEmpty || !(e.lh ?? "").isEmpty || !e.symptoms.isEmpty || !e.pmsSymptoms.isEmpty
                || !e.postSymptoms.isEmpty || (includeSex && e.sex?.happened == true)
        }
        let logFrom = a.starts.count >= logWindowCycles ? a.starts[a.starts.count - logWindowCycles] : ""
        let logged = days.keys.sorted(by: >).filter { d in let e = days[d]!; return hasNonBbt(e) || (e.bbt != nil && e.bbt != 0) }
        let window = logged.filter { $0 >= logFrom }
        let recent = window.filter { hasNonBbt(days[$0]!) || !hasChart }.prefix(logRowCap)
        let flowLabel = ["spotting": t("flow.label.spotting"), "light": t("flow.label.light"), "medium": t("flow.label.medium"), "heavy": t("flow.label.heavy")]
        let lhLabel = ["negative": t("lhPicker.result.negative"), "positive": t("lhPicker.result.positive"), "peak": t("medicalReport.lhLabel.peak")]
        var head = [t("medicalReport.dailyLog.date"), t("medicalReport.dailyLog.cycleDay"), t("medicalReport.dailyLog.bleedStatus"),
                    t("medicalReport.dailyLog.bbt"), t("medicalReport.dailyLog.lh"), t("medicalReport.dailyLog.symptoms")]
        if includeSex { head.append(t("medicalReport.dailyLog.sexActivity")) }
        let rows = recent.map { iso -> [String] in
            let d = days[iso]!
            func level(_ id: String) -> Int? {
                d.sympLevels[id] ?? d.sympLevels.sorted { $0.key < $1.key }.first { CycleEngine.canonSym($0.key) == id }?.value
            }
            var seen = Set<String>()
            let ids = (d.symptoms + d.pmsSymptoms + d.postSymptoms).map(CycleEngine.canonSym).filter { seen.insert($0).inserted }
            let symptoms = ids.compactMap { id -> String? in
                guard let key = req.catalog.symptomLabelKey(id) else { return nil }
                let label = I18n.t(key)
                guard !label.isEmpty else { return nil }
                switch level(id) {
                case 1: return label + t("medicalReport.symptomSeverity.mild")
                case 3: return label + t("medicalReport.symptomSeverity.severe")
                default: return label
                }
            }.joined(separator: t("medicalReport.symptomList.separator"))
            var row = [date(iso, req, year: false), cycleDay(a.starts, iso), d.flow.flatMap { flowLabel[$0] } ?? "-",
                       d.bbt.flatMap { $0 != 0 ? digits(jsNumber($0)) : nil } ?? "-", d.lh.flatMap { lhLabel[$0] } ?? "-",
                       symptoms.isEmpty ? "-" : symptoms]
            if includeSex {
                if d.sex?.happened == true {
                    let p: String
                    switch d.sex?.protection {
                    case "protected": p = t("medicalReport.sex.protected")
                    case "unprotected": p = t("medicalReport.sex.unprotected")
                    default: p = ""
                    }
                    row.append(t("medicalReport.sex.logged") + p)
                } else { row.append("-") }
            }
            return row.map { join($0) }
        }
        var out: [Block] = [.heading(t("medicalReport.dailyLog.heading")), .table(head: head, rows: rows)]
        if window.count < logged.count { out.append(.note(t("medicalReport.dailyLog.windowNote"))) }
        if hasChart && window.contains(where: { !hasNonBbt(days[$0]!) }) { out.append(.note(t("medicalReport.dailyLog.bbtOnlyNote"))) }
        return out
    }

    private static func domainLabel(_ catalog: Catalog, _ domain: String?) -> String? {
        domain.flatMap { catalog.drspDomainLabelKeys?[$0] }.map { I18n.t($0) }
    }

    private static func drspSummary(_ req: Request) -> [Block] {
        let rows = VisitBriefModel.summarizeDrsp(req.a.drspItems, catalog: req.catalog).filter { $0.domain != nil }
        guard rows.contains(where: { $0.state != "insufficient" }) else { return [] }
        func result(_ s: VisitBriefModel.DrspSummary) -> String {
            switch s.state {
            case "pattern": return t("medicalReport.drspSummary.pattern", ["passed": s.passed, "evaluated": s.evaluated, "count": s.evaluated])
            case "persistent": return t("medicalReport.drspSummary.persistent", ["persistent": s.persistent, "evaluated": s.evaluated, "count": s.evaluated])
            case "no-pattern": return t("medicalReport.drspSummary.noPattern", ["evaluated": s.evaluated, "count": s.evaluated])
            default: return t("medicalReport.drspSummary.insufficient")
            }
        }
        return [
            .heading(t("medicalReport.drspSummary.heading")),
            .table(head: [t("drsp.reportGrid.itemColHeader"), t("drsp.reportGrid.domainColHeader"), t("medicalReport.drspSummary.result")],
                   rows: rows.map { [t($0.labelKey), domainLabel(req.catalog, $0.domain) ?? "", result($0)] }),
            .note(t("medicalReport.drspSummary.note")),
        ]
    }

    /// buildDrspSpanLayout's phase rule: days 4–10 are the follicular window, the last 7 before the next onset the premenstrual one.
    public static func drspDayPhase(_ day: Int, length: Int?) -> String {
        if (4...10).contains(day) { return "post" }
        if let length, day > 10 && day >= length - 7 { return "pre" }
        return "mid"
    }

    private static func drspDayLabel(_ day: Int, length: Int?) -> String {
        switch drspDayPhase(day, length: length) {
        case "post": return "+" + digits(day)
        case "pre": return digits(day - (length ?? 0))
        default: return t("drsp.coreChart.dayAxisLabel", ["day": day])
        }
    }

    private struct Span { let onset: String; let next: String?; let length: Int?; let dayNums: [Int] }

    private static func drspGrid(_ req: Request) -> [Block] {
        let starts = req.a.starts
        guard !starts.isEmpty else { return [] }
        let days = req.days
        let catalog = req.catalog
        func score(_ s: Span, _ n: Int, _ item: Int) -> Int? { days[DateCore.addISO(s.onset, n - 1)]?.drsp[item] }
        let spans = starts.indices.map { i -> Span in
            let onset = starts[i]
            let next = i + 1 < starts.count ? starts[i + 1] : nil
            let last = next.map { DateCore.diff(onset, $0) - 1 } ?? DateCore.diff(onset, req.today) + 1
            return Span(onset: onset, next: next, length: next.map { DateCore.diff(onset, $0) }, dayNums: last > 0 ? Array(1...last) : [])
        }.filter { s in s.dayNums.contains { n in !(days[DateCore.addISO(s.onset, n - 1)]?.drsp.isEmpty ?? true) } }
        guard !spans.isEmpty else { return [.heading(t("drsp.reportGrid.emptyHeading")), .note(t("drsp.reportGrid.emptyBody"))] }
        let byN = Dictionary(catalog.drspItems.map { ($0.n, $0) }, uniquingKeysWith: { l, _ in l })
        let ordered = (catalog.drspSourceOrder ?? []).compactMap { byN[$0] }
        var groups: [(key: String, items: [Catalog.DrspItem])] = (catalog.drspDomainOrder ?? []).compactMap { d in
            let items = ordered.filter { $0.domain == d }
            return items.isEmpty ? nil : (d, items)
        }
        let unscored = ordered.filter { $0.domain == nil }
        if !unscored.isEmpty { groups.append(("_unscored", unscored)) }
        let core = [1, 4, 5, 7].compactMap { n in ordered.first { $0.core && $0.n == n } }
        var out: [Block] = [.heading(t("drsp.reportGrid.introHeading")), .note(t("drsp.reportGrid.introBody"))]
        for s in spans.suffix(drspReportSpans).reversed() {
            out.append(.subheading(join(t("drsp.reportGrid.spanTitle", ["date": date(s.onset, req)])
                + (s.next == nil ? t("drsp.reportGrid.inProgressBadge") : ""))))
            out.append(drspLegend())
            // DrspCoreDomainChart: the postmenstrual window always; the premenstrual one once the cycle has ended.
            let bands = [Band(phase: "post", from: 4, to: 10)] + (s.length.map { l in [Band(phase: "pre", from: max(1, l - 7), to: max(1, l - 1))] } ?? [])
            let lastDay = max(s.dayNums.max() ?? 1, 14)
            for item in core {
                let reads = s.dayNums.compactMap { n in score(s, n, item.n).map { Point(day: n, value: Double($0)) } }
                let label = I18n.t(item.labelKey)
                out.append(reads.count < 2
                    ? .note(t("drsp.coreChart.insufficientData", ["item": label]))
                    : .chart(Chart(label: t("drsp.coreChart.ariaSummary", ["item": label, "count": reads.count]), points: reads, low: 1, high: 6, line: 3.5,
                                   lineLabel: t("drsp.coreChart.cpassThreshold"), bands: bands, tick: 1, lastDay: lastDay)))
            }
            for start in stride(from: 0, to: s.dayNums.count, by: drspBlockDays) {
                let block = Array(s.dayNums[start..<min(start + drspBlockDays, s.dayNums.count)])
                out.append(.subheading(t("drsp.reportGrid.blockTitle", ["from": block.first!, "to": block.last!])))
                let head = [t("drsp.reportGrid.itemColHeader"), t("drsp.reportGrid.domainColHeader")] + block.map { drspDayLabel($0, length: s.length) }
                let phases = block.map { drspDayPhase($0, length: s.length) }
                let rated = groups.flatMap { g in g.items.enumerated().map { (g.key, $0.offset, $0.element) } }
                let ratings = rated.map { _, _, item in block.map { n in score(s, n, item.n) } }
                let rows = rated.enumerated().map { r, triple -> [String] in
                    let (key, idx, item) = triple
                    let domain = key == "_unscored" ? t("drsp.reportGrid.unscoredDomainLabel") : (domainLabel(catalog, key) ?? key)
                    return [join(I18n.t(item.labelKey) + ((item.scored ?? true) ? "" : t("drsp.reportGrid.unscoredNote"))), idx == 0 ? domain : ""]
                        + ratings[r].map { v in v.map { digits($0) } ?? "—" }
                }
                let marks = ratings.map { row -> [String?] in [nil, nil] + row.enumerated().map { i, v in drspCellMark(phases[i], v) } }
                out.append(.table(head: head, rows: rows, phases: [nil, nil] + phases, marks: marks))
            }
        }
        return out
    }

    private static func painTable(_ req: Request) -> [Block] {
        let days = req.days
        let starts = req.a.starts
        func hasPain(_ p: PainEntry?) -> Bool {
            guard let p else { return false }
            // Any field, as the PWA's `Object.keys(pain).length > 0`: a day with only radiatesToLeg is a pain day.
            return p.severity != nil || p.location != nil || p.side != nil || p.duration != nil || p.impact != nil || p.relief != nil
                || p.note != nil || p.radiatesToLeg != nil
        }
        let painDays = days.keys.sorted().filter { hasPain(days[$0]?.pain) }
        let from = starts.count >= painWindowCycles ? starts[starts.count - painWindowCycles] : ""
        let recent = painDays.filter { $0 >= from }
        guard !recent.isEmpty else { return [] }
        func label(_ prefix: String, _ v: String?) -> String {
            guard let v else { return "-" }
            let key = "\(prefix).\(v)"
            let s = I18n.t(key)
            return s == key ? v : s
        }
        let head = [t("medicalReport.dailyLog.date"), t("medicalReport.dailyLog.cycleDay"), t("painCard.side.label"), t("medicalReport.pain.location"),
                    t("medicalReport.pain.severity"), t("medicalReport.pain.duration"), t("medicalReport.pain.relief"), t("medicalReport.pain.impact"), t("medicalReport.pain.note")]
        let rows = recent.suffix(painRowCap).reversed().map { iso -> [String] in
            let p = days[iso]!.pain!
            let note = join(p.note)
            return [date(iso, req, year: false), cycleDay(starts, iso), label("pain.side", p.side),
                    painLocationCell(p.location == "lower_back" ? t("medicalReport.painLocation.lowerBack") : label("pain.location", p.location), p.radiatesToLeg),
                    p.severity.map { label("pain.severity", String($0)) } ?? "-", label("pain.duration", p.duration),
                    label("pain.relief", p.relief), label("pain.impact", p.impact), note.isEmpty ? "-" : note]
        }
        var out: [Block] = [.heading(t("medicalReport.pain.heading")), .table(head: head, rows: rows)]
        if recent.count < painDays.count { out.append(.note(t("medicalReport.pain.windowNote"))) }
        return out
    }

    /// The pain table's location cell: the location, and under it «به پا تیر می‌کشه» when she marked it
    /// (components.jsx MedicalReport, PWA 2026-11-18). Only `true` is ever stored.
    static func painLocationCell(_ location: String, _ radiatesToLeg: Bool?) -> String {
        radiatesToLeg == true ? "\(location)\n\(t("painCard.radiatesToLeg.label"))" : location
    }
}
