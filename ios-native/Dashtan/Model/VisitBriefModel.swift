import Foundation

/// «آماده‌سازی برای ویزیت» (deferredPanels.jsx generateMedicalBrief + components.jsx buildDoctorQuestions +
/// drsp.jsx summarizeDrspItems): a few facts and up to three questions for her doctor, each with the
/// evidence it rests on. The candidates are in the PWA's PRIORITY ORDER — the order is the clinical
/// judgement, so it is ported line for line and golden-tested (report-golden.json `brief`).
/// The postcoital question appears only when the report's sex switch is on. Twin of `VisitBriefModel.kt`.
public enum VisitBriefModel {
    public struct Fact: Equatable, Sendable { public let label: String; public let value: String }
    public struct Question: Equatable, Sendable { public let text: String; public let evidence: String? }
    public struct Brief: Equatable, Sendable { public let facts: [Fact]; public let questions: [Question] }

    public struct Request {
        public let a: AnalyzeResult
        public let days: [String: DayEntry]
        public let today: String
        public let calSystem: String
        public let includeSex: Bool
        public let catalog: Catalog
        public init(a: AnalyzeResult, days: [String: DayEntry], today: String, calSystem: String, includeSex: Bool, catalog: Catalog) {
            self.a = a; self.days = days; self.today = today; self.calSystem = calSystem; self.includeSex = includeSex; self.catalog = catalog
        }
    }

    private static func t(_ key: String, _ v: [String: Any?] = [:]) -> String { I18n.t(key, v) }

    /// generateMedicalBrief: nil before the first logged period.
    public static func brief(_ req: Request) -> Brief? {
        let a = req.a
        guard a.hasData, a.periodsCount >= 1 else { return nil }
        var facts: [Fact] = []
        if let last = a.starts.last {
            facts.append(Fact(label: t("medicalBrief.fact.lastPeriod"), value: DateText.format(last, calSystem: req.calSystem, withYear: true)))
            facts.append(Fact(label: t("medicalBrief.fact.currentCycleDayLabel"), value: t("medicalBrief.fact.currentCycleDayValue", ["days": DateCore.diff(last, req.today) + 1, "count": DateCore.diff(last, req.today) + 1])))
        }
        let intervals = a.cycleHistory.compactMap(\.cycleLen).filter { $0 != 0 }
        var cycle = t("medicalBrief.fact.cycleLengthValue", ["avg": a.cycleLength, "count": a.cycleLength])
        if intervals.count >= 2, let lo = intervals.min(), let hi = intervals.max() {
            cycle += t("medicalBrief.fact.cycleLengthRangeSuffix", ["min": lo, "max": hi])
        }
        facts.append(Fact(label: t("medicalBrief.fact.cycleLength"), value: cycle))
        facts.append(Fact(label: t("medicalBrief.fact.periodLength"), value: t("medicalBrief.fact.periodLengthValue", ["avg": a.periodLength, "count": a.periodLength])))
        facts.append(Fact(label: t("medicalBrief.fact.loggedCycles"),
                          value: LocaleDigits.toLocaleDigits(String(a.cycleHistory.filter { ($0.cycleLen ?? 0) != 0 }.count), locale: I18n.locale)))
        return Brief(facts: facts, questions: questions(req, intervals))
    }

    /// Spotting the engine already explains (buildDoctorQuestions ATTRIBUTED_SPOTTING_REASONS).
    private static let attributedSpottingReasons: Set<String> = ["ovulation-anchored", "fertile-signal", "personal-baseline",
        "personal-baseline-coldstart", "manual", "premenstrual-precursor", "postpartum-lochia"]

    /// drsp.jsx DRSP_DOCTOR_PRECEDENCE_TIER: core emotional, then functional, then physical.
    private static let drspTier: [String: Int] = ["depression": 1, "anxiety": 1, "mood_lability": 1, "anger": 1,
        "interest": 2, "concentration": 2, "lethargy": 2, "appetite": 2, "sleep": 2, "overwhelm": 2, "physical": 3]

    public struct DrspSummary: Equatable, Sendable {
        public let n: Int, state: String, passed: Int, evaluated: Int, persistent: Int
        public let domain: String?, labelKey: String
        /// drsp.jsx summarizeDrspItem's typical levels (1–6, rounded mean over evaluated spans) and rated-day counts.
        public var typicalPremLevel: Int? = nil, typicalPostLevel: Int? = nil
        public var typicalPremRatedDays: Int? = nil, typicalPostRatedDays: Int? = nil
    }

    private static func mean(_ xs: [Double]) -> Double? { xs.isEmpty ? nil : xs.reduce(0, +) / Double(xs.count) }
    /// drsp.jsx typicalLevel: the nearest anchor 1…6.
    private static func level(_ m: Double?) -> Int? { m.map { min(6, max(1, Int(CycleEngine.jsRound($0)))) } }

    /// summarizeDrspItems: per item, its verdict across evaluated spans ('pattern' > 'persistent' > 'no-pattern'; < 2 spans: 'insufficient').
    public static func summarizeDrsp(_ items: [DrspItemSummary], catalog: Catalog) -> [DrspSummary] {
        items.compactMap { item in
            guard let meta = catalog.drspItems.first(where: { $0.n == item.n }) else { return nil }
            let evaluated = item.spans.filter { $0.verdict != "insufficient" }
            let passed = evaluated.filter { $0.verdict == "pass" }.count
            let persistent = evaluated.filter { $0.verdict != "pass" && $0.dims?.severity == true && $0.dims?.clearance == false }.count
            let state: String
            if evaluated.count < 2 { state = "insufficient" }
            else if passed > 0 { state = "pattern" }
            else if persistent > 0 { state = "persistent" }
            else { state = "no-pattern" }
            let any = !evaluated.isEmpty
            return DrspSummary(n: item.n, state: state, passed: passed, evaluated: evaluated.count, persistent: persistent,
                               domain: meta.domain, labelKey: meta.labelKey,
                               typicalPremLevel: any ? level(mean(evaluated.compactMap(\.premMean))) : nil,
                               typicalPostLevel: any ? level(mean(evaluated.compactMap(\.postMean))) : nil,
                               typicalPremRatedDays: any ? mean(evaluated.map { Double($0.premRatedDays) }).map { Int(CycleEngine.jsRound($0)) } : nil,
                               typicalPostRatedDays: any ? mean(evaluated.map { Double($0.postRatedDays) }).map { Int(CycleEngine.jsRound($0)) } : nil)
        }
    }

    private static func questions(_ req: Request, _ intervals: [Int]) -> [Question] {
        let a = req.a
        let days = req.days
        var out: [Question] = []
        func add(_ q: String, _ ev: String?) { out.append(Question(text: q, evidence: ev)) }

        if let q = severePainQuestion(days, order: days.keys.sorted()) { out.append(q) }
        if let n = a.noPeriodNote { add(t("doctorQuestions.noPeriod.question"), t("doctorQuestions.noPeriod.ev", ["days": n.daysSince, "count": n.daysSince])) }
        if let o = a.offPeriodPainNote {
            add(t("doctorQuestions.offPeriodPain.question"),
                o.allMonths ? t("doctorQuestions.offPeriodPain.evAll") : t("doctorQuestions.offPeriodPain.ev", ["months": o.months, "count": o.months]))
        }
        if let q = prolongedQuestion(a.cycles) { out.append(q) }
        if req.includeSex, let p = a.postcoitalBleedNote {
            add(t("doctorQuestions.postcoital.question"), t("doctorQuestions.postcoital.ev", ["count": p.episodes]))
        }

        if let q = menorrhagiaQuestion(a.bleedEpisodes, nearMenarche: a.pbacMenorrhagiaNearMenarche == true) {
            out.append(q)
        } else if let h = a.heavyFlowNote {
            add(t("doctorQuestions.heavyFlow.question"), t("doctorQuestions.heavyFlow.ev", ["periods": h.periods, "evaluated": h.evaluated, "count": h.evaluated]))
        }

        let perimenopause = a.perimenopauseEarlySignal || a.perimenopauseLateSignal
        // Not for her onboarding answer alone (2026-12-16): see ForecastAndProfile.measuredIrregularity.
        if ForecastAndProfile.measuredIrregularity(a) && !a.developmentallyNormal && !perimenopause {
            out.append(irregularityQuestion(.init(band: a.cycleLengthBand, intervals: intervals, minCycle: a.minCycle, maxCycle: a.maxCycle)))
        }
        switch a.ovulationPatternNote {
        case "possible-anovulatory-pattern": add(t("doctorQuestions.anovulatory.question"), t("doctorQuestions.anovulatory.ev"))
        case "possible-short-luteal-pattern": add(t("doctorQuestions.shortLuteal.question"), t("doctorQuestions.shortLuteal.ev", ["avgLuteal": a.avgLuteal, "count": a.avgLuteal]))
        case "possible-very-short-highphase": add(t("doctorQuestions.veryShortHighPhase.question"), t("doctorQuestions.veryShortHighPhase.ev"))
        default: break
        }

        let postcoitalShown: Set<String> = req.includeSex ? Set(a.postcoitalBleedNote?.adjacentStarts ?? []) : []
        let unexplained = a.bleedEpisodes.filter {
            $0.classification == "spotting" && !attributedSpottingReasons.contains($0.reason) && !postcoitalShown.contains($0.start)
        }.count
        if unexplained >= 2 && a.ovulatoryCycles >= 1 && !a.contraception && !a.developmentallyNormal {
            add(t("doctorQuestions.unexplainedSpotting.question"), t("doctorQuestions.unexplainedSpotting.ev", ["count": unexplained]))
        }
        if a.hotFlashNote != nil && !perimenopause { add(t("doctorQuestions.hotFlashes.question"), t("doctorQuestions.hotFlashes.ev")) }
        if a.spottingPatternNote == "recurring-premenstrual-spotting" {
            add(t("doctorQuestions.premenstrualSpotting.question"), t("doctorQuestions.premenstrualSpotting.ev"))
        }
        if let v = a.vaginalSymptomNote {
            let base: String?
            switch v.pattern {
            case "post-menstrual": base = "doctorQuestions.vaginal.postMenstrual"
            case "premenstrual": base = "doctorQuestions.vaginal.premenstrual"
            case "persistent": base = "doctorQuestions.vaginal.persistent"
            case "no-cycle-anchor": base = "doctorQuestions.vaginal.noCycleAnchor"
            default: base = nil
            }
            if let base { add(t("\(base).question"), t("\(base).ev", ["n": v.count, "count": v.count])) }
        }

        let drsp = summarizeDrsp(a.drspItems, catalog: req.catalog)
        func bestOf(_ state: String) -> DrspSummary? {
            drsp.filter { $0.state == state }.min { l, r in
                let lt = drspTier[l.domain ?? ""] ?? Int.max, rt = drspTier[r.domain ?? ""] ?? Int.max
                return lt != rt ? lt < rt : l.n < r.n
            }
        }
        func domainLabel(_ s: DrspSummary) -> String {
            if let d = s.domain, let k = req.catalog.drspDomainLabelKeys?[d] { return I18n.t(k) }
            return t(s.labelKey)
        }
        if let p = bestOf("pattern") {
            add(t("doctorQuestions.drspPattern.question", ["domain": domainLabel(p)]),
                t("doctorQuestions.drspPattern.ev", ["passed": p.passed, "evaluated": p.evaluated, "count": p.evaluated]))
        } else if let p = bestOf("persistent") {
            add(t("doctorQuestions.drspPersistent.question", ["domain": domainLabel(p)]),
                t("doctorQuestions.drspPersistent.ev", ["persistent": p.persistent, "evaluated": p.evaluated, "count": p.evaluated]))
        }

        if a.perimenopauseEarlySignal { add(t("doctorQuestions.perimenopauseEarly.question"), t("doctorQuestions.perimenopauseEarly.ev")) }
        else if a.perimenopauseLateSignal { add(t("doctorQuestions.perimenopauseLate.question"), t("doctorQuestions.perimenopauseLate.ev")) }

        if let p = a.painPatternNote {
            let cyclic = p.timing == "cyclic-with-menses"
            let f = p.flags
            var ev = f.intensity
                ? t(cyclic ? "doctorQuestions.painCyclic.ev" : "doctorQuestions.painNonCyclic.ev", ["cycles": p.cycles, "count": p.cycles])
                : t(cyclic ? "doctorQuestions.painCyclic.evLowIntensity" : "doctorQuestions.painNonCyclic.evLowIntensity", ["cycles": p.cycles, "count": p.cycles])
            if f.worsening { ev += t("doctorQuestions.painPattern.worseningSuffix") }
            if f.lingering { ev += t("doctorQuestions.painPattern.lingeringSuffix") }
            if f.reliefFailed { ev += t("doctorQuestions.painPattern.reliefFailedSuffix") }
            if f.dailyLifeImpact { ev += t("doctorQuestions.painPattern.dailyLifeImpactSuffix") }
            add(t(cyclic ? "doctorQuestions.painCyclic.question" : "doctorQuestions.painNonCyclic.question"), ev)
        }
        return capped(out)
    }

    // MARK: Questions shared by the whole-history brief and the year brief (buildDoctorQuestions' priorities).

    /// The first three, or the fallback question when nothing fired.
    static func capped(_ out: [Question]) -> [Question] {
        let top = Array(out.prefix(3))
        return top.isEmpty ? [Question(text: t("doctorQuestions.fallback.question"), evidence: nil)] : top
    }

    /// Priority 1: severe pain on two or more days. `order` is the order the PWA walks the days in, so the
    /// first location to reach the top count wins a tie as it does there.
    static func severePainQuestion(_ days: [String: DayEntry], order: [String]) -> Question? {
        let severe = order.filter { days[$0]?.pain?.severity == 3 }
        guard severe.count >= 2 else { return nil }
        let locLabels = ["upper_abdomen": t("pain.location.upper_abdomen"), "lower_abdomen": t("pain.location.lower_abdomen"),
                         "pelvic": t("pain.location.pelvic"), "lower_back": t("doctorQuestions.painLocation.lowerBack")]
        var locOrder: [String] = []
        var counts: [String: Int] = [:]
        for d in severe {
            guard let loc = days[d]?.pain?.location, !loc.isEmpty else { continue }
            if counts[loc] == nil { locOrder.append(loc) }
            counts[loc, default: 0] += 1
        }
        let top = counts.values.max()
        let dom = locOrder.first { counts[$0] == top }
        let overlap = severe.filter { days[$0]?.flow != nil }.count
        var ev = t("doctorQuestions.severePain.evBase", ["days": severe.count, "count": severe.count])
        if let dom { ev += t("doctorQuestions.severePain.evLocation", ["location": locLabels[dom] ?? dom]) }
        if overlap > 0 { ev += t("doctorQuestions.severePain.evOverlap", ["days": overlap, "count": overlap]) }
        return Question(text: t("doctorQuestions.severePain.question"), evidence: ev)
    }

    /// Priority 2: a period of eight days or more (FIGO).
    static func prolongedQuestion(_ cycles: [CycleRow]) -> Question? {
        let prolonged = cycles.filter { ($0.periodLen ?? 0) >= 8 }.count
        guard prolonged >= 1 else { return nil }
        return Question(text: t("doctorQuestions.prolongedBleeding.question"), evidence: t("doctorQuestions.prolongedBleeding.ev", ["count": prolonged]))
    }

    /// Priority 2b: a PBAC score at the menorrhagia threshold; the near-menarche wording when that flag is set.
    static func menorrhagiaQuestion(_ episodes: [BleedEpisode], nearMenarche: Bool) -> Question? {
        let menorrhagia = episodes.filter { $0.classification == "period" && $0.pbacPossibleMenorrhagia }
        guard let first = menorrhagia.first else { return nil }
        let worst = menorrhagia.reduce(first) { m, e in (e.pbacTotal ?? 0) > (m.pbacTotal ?? 0) ? e : m }
        let evBase = t("doctorQuestions.pbacMenorrhagia.evBase", ["score": worst.pbacTotal])
            + (menorrhagia.count > 1 ? t("doctorQuestions.pbacMenorrhagia.evCount", ["count": menorrhagia.count]) : "")
            + t("doctorQuestions.pbacMenorrhagia.evNoChart")
        return nearMenarche
            ? Question(text: t("doctorQuestions.pbacMenorrhagiaNearMenarche.question"), evidence: evBase + t("doctorQuestions.pbacMenorrhagiaNearMenarche.evSuffix"))
            : Question(text: t("doctorQuestions.pbacMenorrhagia.question"), evidence: evBase)
    }

    struct Irregularity { let band: String?; let intervals: [Int]; let minCycle: Int; let maxCycle: Int }

    /// Priority 3's question and evidence (the caller decides whether it applies). min/max come from the
    /// same intervals the count describes.
    static func irregularityQuestion(_ r: Irregularity) -> Question {
        let q: String
        switch r.band {
        case "short": q = "doctorQuestions.frequentCycles.question"
        case "long": q = "doctorQuestions.infrequentCycles.question"
        default: q = "doctorQuestions.highIrregularity.question"
        }
        let ev = r.intervals.isEmpty
            ? t("doctorQuestions.highIrregularity.ev", ["min": r.minCycle, "max": r.maxCycle, "count": 0])
            : t("doctorQuestions.highIrregularity.ev", ["min": r.intervals.min(), "max": r.intervals.max(), "count": r.intervals.count])
        return Question(text: t(q), evidence: ev)
    }
}
