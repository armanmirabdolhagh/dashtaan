import Foundation

/**
 * Extended Clinical Instruments & Specialized Detectors ported from `src/engine.js`, `src/drsp.jsx`,
 * and `DrspAndMrsEngine.kt`.
 *
 * Verified against `src/engine.js` lines 980–1320 and 4280–4700:
 * - DRSP / C-PASS 24-item scoring (`DRSP_SCORED_NS` 20 scored items, `DRSP_CORE_NS` all 8 core items `{1..8}`,
 *   proportional `ceil(5/7 * windowLen)` adherence gate, per-item `insufficient` check, and exact `dims`:
 *   `severity`, `duration`, `change`, `clearance` -> `verdict = "pass" | "fail" | "insufficient"`).
 * - MRS (Menopause Rating Scale, Heinemann et al.) 11-item scoring across `somatic`, `psychological`, `urogenital`.
 * - `vaginalSymptomNoteFor`, `painPatternNoteFor` (density-based `timing`, `laterality`, `flags`, and
 *   `coOccurrenceEligible = intensity || worsening || lingering`), `pregnancyDangerSignFor`,
 *   `injectableLateFor`, `recentPregnancyEndFor`, `noPeriodNoteFor`, `bleedAroundSexNotesFor`,
 *   `offPeriodPainNoteFor`, `heavyFlowNoteFor`, `doctorVisitDue`, and `sanitizeEntry`.
 */
public enum DrspAndMrsEngine: Sendable {

    // MARK: - 1. DRSP / C-PASS Item-Level Instrument

    public static let DRSP_SCORED_NS: Set<Int> = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 21]
    // Widened 2026-09-05 from {1,4,5,7} to all 8 core-domain items (`core: true` in src/drsp.jsx)
    public static let DRSP_CORE_NS: Set<Int> = [1, 2, 3, 4, 5, 6, 7, 8]
    public static let DRSP_ADHERENCE_RATIO: Double = 5.0 / 7.0

    public static func drspMinRatedDays(_ windowLen: Int) -> Int {
        Int(ceil(DRSP_ADHERENCE_RATIO * Double(windowLen)))
    }

    public typealias DrspSpanMeta = Dashtan.DrspSpanMeta
    public typealias DrspDimensions = Dashtan.DrspDimensions
    public typealias DrspItemSpanScore = Dashtan.DrspItemSpanScore
    public typealias DrspItemSummary = Dashtan.DrspItemSummary

    public struct DrspEvaluationResult: Codable, Equatable, Sendable {
        public var drspSpans: [DrspSpanMeta]
        public var drspItems: [DrspItemSummary]
        public var doctorTier: String? // "two-cycle-core" | "single-cycle-core" | nil

        public init(
            drspSpans: [DrspSpanMeta] = [],
            drspItems: [DrspItemSummary] = [],
            doctorTier: String? = nil
        ) {
            self.drspSpans = drspSpans
            self.drspItems = drspItems
            self.doctorTier = doctorTier
        }
    }

    public static func evaluateDrsp(
        days: [String: DayEntry],
        periodEps: [BleedEpisode],
        personalLutealClassification: Int,
        havePersonalLuteal: Bool
    ) -> DrspEvaluationResult {
        var userMaxRatingEver = 1
        for entry in days.values {
            for v in entry.drsp.values {
                if v > userMaxRatingEver {
                    userMaxRatingEver = v
                }
            }
        }
        let denom = userMaxRatingEver - 1

        var drspSpans: [DrspSpanMeta] = []
        var drspItemSpans: [Int: [DrspItemSpanScore]] = [:]
        for n in DRSP_SCORED_NS {
            drspItemSpans[n] = []
        }

        for i in periodEps.indices {
            let e = periodEps[i]
            let prev: BleedEpisode? = i > 0 ? periodEps[i - 1] : nil
            let (rawPremA, premB) = CycleEngine.computePremenstrualWindow(
                days: days,
                episode: e,
                previousEpisode: prev,
                personalLutealClassification: personalLutealClassification,
                havePersonalLuteal: havePersonalLuteal
            )
            let premA: String
            if let prev = prev {
                premA = DateCore.laterISO(rawPremA, DateCore.addISO(prev.start, 10)) ?? rawPremA
            } else {
                premA = rawPremA
            }
            let postA = DateCore.addISO(e.start, 3)
            let postB = DateCore.addISO(e.start, 9) // Days 4..10 after onset

            let premLen = max(1, DateCore.diff(premA, premB) + 1)
            let postLen = 7 // Always 7 days
            let premRequired = drspMinRatedDays(premLen)
            let postRequired = drspMinRatedDays(postLen)

            var premByItem: [Int: [Int]] = [:]
            var postByItem: [Int: [Int]] = [:]
            var premCoreDays = 0
            var postCoreDays = 0

            func collectDrspWindow(winStart: String, winEnd: String, isPrem: Bool) {
                DateCore.forEachIsoInRange(from: winStart, to: winEnd) { iso in
                    guard let entry = days[iso], !entry.drsp.isEmpty else { return }
                    var hasCore = false
                    for (n, v) in entry.drsp {
                        if DRSP_CORE_NS.contains(n) { hasCore = true }
                        if isPrem {
                            premByItem[n, default: []].append(v)
                        } else {
                            postByItem[n, default: []].append(v)
                        }
                    }
                    if hasCore {
                        if isPrem { premCoreDays += 1 } else { postCoreDays += 1 }
                    }
                }
            }
            collectDrspWindow(winStart: premA, winEnd: premB, isPrem: true)
            collectDrspWindow(winStart: postA, winEnd: postB, isPrem: false)

            let adherent = premCoreDays >= premRequired && postCoreDays >= postRequired
            drspSpans.append(
                DrspSpanMeta(
                    onset: e.start,
                    premA: premA,
                    premB: premB,
                    postA: postA,
                    postB: postB,
                    adherent: adherent,
                    premRatedDays: premCoreDays,
                    postRatedDays: postCoreDays,
                    premRequired: premRequired,
                    postRequired: postRequired
                )
            )

            if !adherent { continue }

            for n in DRSP_SCORED_NS.sorted() {
                let premValues = premByItem[n] ?? []
                let postValues = postByItem[n] ?? []
                if premValues.count < premRequired || postValues.count < postRequired {
                    drspItemSpans[n, default: []].append(
                        DrspItemSpanScore(
                            onset: e.start,
                            verdict: "insufficient",
                            premRatedDays: premValues.count,
                            postRatedDays: postValues.count,
                            premRequired: premRequired,
                            postRequired: postRequired
                        )
                    )
                    continue
                }
                let premMax = premValues.max() ?? 0
                let postMax = postValues.max() ?? 0
                let premMean = Double(premValues.reduce(0, +)) / Double(premValues.count)
                let postMean = Double(postValues.reduce(0, +)) / Double(postValues.count)
                let changePct = denom > 0 ? (premMean - postMean) / Double(denom) * 100.0 : -Double.infinity

                let dims = DrspDimensions(
                    severity: premMax >= 4,
                    duration: premValues.filter { $0 >= 4 }.count >= 2,
                    change: changePct >= 30.0 - 1e-9,
                    clearance: postMax <= 3
                )
                let pass = dims.severity && dims.duration && dims.change && dims.clearance
                drspItemSpans[n, default: []].append(
                    DrspItemSpanScore(
                        onset: e.start,
                        verdict: pass ? "pass" : "fail",
                        dims: dims,
                        premMean: premMean,
                        postMean: postMean,
                        premRatedDays: premValues.count,
                        postRatedDays: postValues.count,
                        premRequired: premRequired,
                        postRequired: postRequired
                    )
                )
            }
        }

        let itemsList = DRSP_SCORED_NS.sorted().map { n in
            DrspItemSummary(n: n, spans: drspItemSpans[n] ?? [])
        }

        let coreQualifyingOnsets = Set(
            itemsList
                .filter { DRSP_CORE_NS.contains($0.n) }
                .flatMap { item in item.spans.filter { $0.verdict == "pass" }.map { $0.onset } }
        )

        let doctorTier: String?
        if coreQualifyingOnsets.count >= 2 {
            doctorTier = "two-cycle-core"
        } else if coreQualifyingOnsets.count == 1 {
            doctorTier = "single-cycle-core"
        } else {
            doctorTier = nil
        }

        return DrspEvaluationResult(
            drspSpans: drspSpans,
            drspItems: itemsList,
            doctorTier: doctorTier
        )
    }

    // MARK: - 2. MRS (Menopause Rating Scale, Heinemann et al.)

    public struct MrsItemMeta: Equatable, Sendable {
        public let n: Int
        public let domain: String
        public let labelKey: String
        public let descKey: String

        public init(n: Int, domain: String, labelKey: String, descKey: String) {
            self.n = n
            self.domain = domain
            self.labelKey = labelKey
            self.descKey = descKey
        }
    }

    public static let MRS_ITEMS: [MrsItemMeta] = [
        MrsItemMeta(n: 1, domain: "somatic", labelKey: "mrsItem.n1.label", descKey: "mrsItem.n1.desc"),
        MrsItemMeta(n: 2, domain: "somatic", labelKey: "mrsItem.n2.label", descKey: "mrsItem.n2.desc"),
        MrsItemMeta(n: 3, domain: "somatic", labelKey: "mrsItem.n3.label", descKey: "mrsItem.n3.desc"),
        MrsItemMeta(n: 4, domain: "psychological", labelKey: "mrsItem.n4.label", descKey: "mrsItem.n4.desc"),
        MrsItemMeta(n: 5, domain: "psychological", labelKey: "mrsItem.n5.label", descKey: "mrsItem.n5.desc"),
        MrsItemMeta(n: 6, domain: "psychological", labelKey: "mrsItem.n6.label", descKey: "mrsItem.n6.desc"),
        MrsItemMeta(n: 7, domain: "psychological", labelKey: "mrsItem.n7.label", descKey: "mrsItem.n7.desc"),
        MrsItemMeta(n: 8, domain: "urogenital", labelKey: "mrsItem.n8.label", descKey: "mrsItem.n8.desc"),
        MrsItemMeta(n: 9, domain: "urogenital", labelKey: "mrsItem.n9.label", descKey: "mrsItem.n9.desc"),
        MrsItemMeta(n: 10, domain: "urogenital", labelKey: "mrsItem.n10.label", descKey: "mrsItem.n10.desc"),
        MrsItemMeta(n: 11, domain: "somatic", labelKey: "mrsItem.n11.label", descKey: "mrsItem.n11.desc")
    ]

    public struct MrsScore: Codable, Equatable, Sendable {
        public let total: Int         // 0..44
        public let somatic: Int       // 0..16
        public let psychological: Int // 0..16
        public let urogenital: Int    // 0..12

        public init(total: Int, somatic: Int, psychological: Int, urogenital: Int) {
            self.total = total
            self.somatic = somatic
            self.psychological = psychological
            self.urogenital = urogenital
        }
    }

    public static func mrsScoreFor(_ items: [Int: Int]?) -> MrsScore {
        guard let items = items else { return MrsScore(total: 0, somatic: 0, psychological: 0, urogenital: 0) }
        var total = 0
        var somatic = 0
        var psychological = 0
        var urogenital = 0
        for item in MRS_ITEMS {
            guard let v = items[item.n], (0...4).contains(v) else { continue }
            total += v
            switch item.domain {
            case "somatic": somatic += v
            case "psychological": psychological += v
            case "urogenital": urogenital += v
            default: break
            }
        }
        return MrsScore(total: total, somatic: somatic, psychological: psychological, urogenital: urogenital)
    }

    // MARK: - 3. Specialized Clinical Notes (`vaginalSymptomNote`, `painPatternNote`, etc.)

    public typealias VaginalSymptomNote = Dashtan.VaginalSymptomNote
    public typealias PainPatternFlags = Dashtan.PainPatternFlags
    public typealias PainPatternNote = Dashtan.PainPatternNote
    public typealias PregnancyDangerSign = Dashtan.PregnancyDangerSign
    public typealias InjectableLateInfo = Dashtan.InjectableLateInfo
    public typealias RecentPregnancyEndInfo = Dashtan.RecentPregnancyEndInfo
    public typealias NoPeriodNote = Dashtan.NoPeriodNote
    public typealias PostcoitalBleedNote = Dashtan.PostcoitalBleedNote
    public typealias OffPeriodPainNote = Dashtan.OffPeriodPainNote
    public typealias HeavyFlowNote = Dashtan.HeavyFlowNote

    public static func vaginalSymptomNoteFor(
        days: [String: DayEntry],
        periodEps: [BleedEpisode],
        personalLutealClassification: Int,
        havePersonalLuteal: Bool,
        predictionsSuspended: Bool
    ) -> VaginalSymptomNote? {
        func vaginalIdsIn(_ entry: DayEntry) -> [String] {
            let raw = entry.symptoms + entry.pmsSymptoms + entry.postSymptoms
            var seen = Set<String>()
            var out: [String] = []
            for r in raw {
                let c = CycleEngine.canonSym(r)
                if CycleEngine.VAGINAL_SYMPTOM_IDS.contains(c) && seen.insert(c).inserted {
                    out.append(c)
                }
            }
            return out
        }

        func dischargeContextFor(_ ids: [String]) -> String? {
            var odor: String? = nil
            var consistency: String? = nil
            for iso in days.keys.sorted() {
                guard let entry = days[iso], let d = entry.discharge else { continue }
                let matched = vaginalIdsIn(entry).contains { ids.contains($0) }
                if !matched { continue }
                if odor == nil, let o = d.odor, o != "none" { odor = o }
                if consistency == nil, let c = d.consistency, c != "normal" { consistency = c }
            }
            if let odor = odor { return "odor:\(odor)" }
            if let consistency = consistency { return "consistency:\(consistency)" }
            return nil
        }

        func hasDryMucusWith(_ ids: [String]) -> Bool {
            days.values.contains { entry in
                entry.mucus == "dry" && vaginalIdsIn(entry).contains { ids.contains($0) }
            }
        }

        struct WinDensity {
            let post: Double
            let prem: Double
            let mid: Double
        }

        var winStats: [String: [WinDensity]] = [:]

        if periodEps.count >= 2 {
            for i in 0..<(periodEps.count - 1) {
                let e = periodEps[i]
                let nx = periodEps[i + 1]
                let postA = DateCore.addISO(e.end, 1)
                let postB = DateCore.addISO(e.start, 12) // cycle day 13 (0-indexed +12)
                if DateCore.diff(postA, postB) < 0 { continue }

                let (premA, premB) = CycleEngine.computePremenstrualWindow(
                    days: days,
                    episode: nx,
                    previousEpisode: e,
                    personalLutealClassification: personalLutealClassification,
                    havePersonalLuteal: havePersonalLuteal
                )

                if DateCore.diff(postB, premA) <= 0 { continue }
                let midA = DateCore.addISO(postB, 1)
                let midB = DateCore.addISO(premA, -1)
                let postLen = DateCore.diff(postA, postB) + 1
                let premLen = DateCore.diff(premA, premB) + 1
                let midLen = max(0, DateCore.diff(midA, midB) + 1)

                var hits: [String: [Int]] = [:]
                for id in CycleEngine.VAGINAL_SYMPTOM_IDS {
                    hits[id] = [0, 0, 0]
                }

                DateCore.forEachIsoInRange(from: postA, to: premB) { iso in
                    guard let entry = days[iso] else { return }
                    let bucket: Int
                    if iso >= postA && iso <= postB {
                        bucket = 0
                    } else if iso >= premA && iso <= premB {
                        bucket = 1
                    } else if midLen > 0 && iso >= midA && iso <= midB {
                        bucket = 2
                    } else {
                        bucket = -1
                    }
                    if bucket >= 0 {
                        for id in vaginalIdsIn(entry) {
                            hits[id]?[bucket] += 1
                        }
                    }
                }

                for id in CycleEngine.VAGINAL_SYMPTOM_IDS {
                    guard let h = hits[id] else { continue }
                    if h[0] == 0 && h[1] == 0 && h[2] == 0 { continue }
                    winStats[id, default: []].append(
                        WinDensity(
                            post: Double(h[0]) / Double(postLen),
                            prem: Double(h[1]) / Double(premLen),
                            mid: midLen > 0 ? Double(h[2]) / Double(midLen) : 0.0
                        )
                    )
                }
            }
        }

        func classifyWindows(_ cycles: [WinDensity]) -> String? {
            if cycles.count < 3 { return nil }
            let n = Double(cycles.count)
            let post = cycles.reduce(0.0) { $0 + $1.post } / n
            let prem = cycles.reduce(0.0) { $0 + $1.prem } / n
            let mid = cycles.reduce(0.0) { $0 + $1.mid } / n
            if post > 0 && post >= 1.3 * max(prem, mid) { return "post-menstrual" }
            if prem > 0 && prem >= 1.3 * max(post, mid) { return "premenstrual" }
            if post > 0 && prem > 0 && mid > 0 { return "persistent" }
            return nil
        }

        let priority = ["post-menstrual", "premenstrual", "persistent"]
        var idsByPattern: [String: [String]] = [:]
        for id in CycleEngine.VAGINAL_SYMPTOM_IDS {
            guard let cyc = winStats[id], let pat = classifyWindows(cyc) else { continue }
            idsByPattern[pat, default: []].append(id)
        }

        if let winningPattern = priority.first(where: { idsByPattern[$0] != nil }),
           let ids = idsByPattern[winningPattern] {
            let maxCount = ids.map { winStats[$0]?.count ?? 0 }.max() ?? 0
            return VaginalSymptomNote(
                pattern: winningPattern,
                ids: ids,
                unit: "cycle",
                count: maxCount,
                dryMucusContext: hasDryMucusWith(ids),
                dischargeContext: dischargeContextFor(ids)
            )
        } else if predictionsSuspended {
            let lookbackFrom = DateCore.addISO(DateCore.todayISO(), -365)
            var monthsById: [String: Set<String>] = [:]
            for (iso, entry) in days {
                if iso < lookbackFrom { continue }
                let ym = String(iso.prefix(7))
                for id in vaginalIdsIn(entry) {
                    monthsById[id, default: []].insert(ym)
                }
            }
            let ids = CycleEngine.VAGINAL_SYMPTOM_IDS.filter { (monthsById[$0]?.count ?? 0) >= 3 }
            if !ids.isEmpty {
                let maxCount = ids.map { monthsById[$0]?.count ?? 0 }.max() ?? 0
                return VaginalSymptomNote(
                    pattern: "no-cycle-anchor",
                    ids: ids,
                    unit: "month",
                    count: maxCount,
                    dryMucusContext: hasDryMucusWith(ids),
                    dischargeContext: dischargeContextFor(ids)
                )
            }
        }
        return nil
    }

    /**
     * Port of `painPatternNote` from `src/engine.js` lines 1215–1300.
     * Matches density-based `timing` (`cyclic-with-menses` vs `non-cyclic` with 1.3 dominance),
     * `laterality` (`unilateral` vs `midline` with 1.3 dominance), `PAIN_PATTERN_RECURRENCE_MIN = 2`
     * for `lingering`, `reliefFailed`, and `dailyLifeImpact`, and `coOccurrenceEligible = intensity || worsening || lingering`.
     */
    public static func painPatternNoteFor(
        days: [String: DayEntry],
        periodEps: [BleedEpisode],
        predictionsSuspended: Bool
    ) -> PainPatternNote? {
        if predictionsSuspended || periodEps.count < 2 { return nil }
        let painPatternMinCycles = 3
        let painPatternMinSeverity = 2
        let painPatternDominance = 1.3
        let painPatternLingerDays = 3
        let painPatternRecurrenceMin = 2
        let painPatternWorseningMinDelta = 0.5

        struct CycPain {
            let mens: Double
            let other: Double
            let mensModerate: Int
            let otherModerate: Int
            let lingering: Bool
            let reliefFailed: Bool
            let dailyLifeImpact: Bool
            let avgSeverity: Double?
        }

        var cycles: [CycPain] = []
        var sideHits: [String: Int] = ["left": 0, "right": 0, "center": 0]

        for i in 0..<(periodEps.count - 1) {
            let e = periodEps[i]
            let nx = periodEps[i + 1]
            let mensA = e.start
            let mensB = e.end
            let otherA = DateCore.addISO(e.end, 1)
            let otherB = DateCore.addISO(nx.start, -1)
            let mensLen = DateCore.diff(mensA, mensB) + 1
            let otherLen = DateCore.diff(otherA, otherB) + 1
            if mensLen <= 0 || otherLen <= 0 { continue }

            let lingerA = DateCore.addISO(mensB, 1)
            let lingerB = DateCore.addISO(mensB, painPatternLingerDays)

            var mens = 0
            var other = 0
            var mensModerate = 0
            var otherModerate = 0
            var lingering = false
            var reliefFailed = false
            var dailyLifeImpact = false
            var severities: [Int] = []

            DateCore.forEachIsoInRange(from: mensA, to: otherB) { iso in
                guard let p = days[iso]?.pain else { return }
                if p.relief == "not_helped" { reliefFailed = true }
                if p.impact == "stopped" { dailyLifeImpact = true }
                guard let sev = p.severity else { return }
                if iso >= mensA && iso <= mensB {
                    mens += 1
                    if sev >= painPatternMinSeverity { mensModerate += 1 }
                } else if iso >= otherA && iso <= otherB {
                    other += 1
                    if sev >= painPatternMinSeverity { otherModerate += 1 }
                }
                severities.append(sev)
                if iso >= lingerA && iso <= lingerB { lingering = true }
                if let s = p.side, sideHits[s] != nil {
                    sideHits[s, default: 0] += 1
                }
            }

            if mens == 0 && other == 0 { continue }
            let avgSev = severities.isEmpty ? nil : Double(severities.reduce(0, +)) / Double(severities.count)
            cycles.append(
                CycPain(
                    mens: Double(mens) / Double(mensLen),
                    other: Double(other) / Double(otherLen),
                    mensModerate: mensModerate,
                    otherModerate: otherModerate,
                    lingering: lingering,
                    reliefFailed: reliefFailed,
                    dailyLifeImpact: dailyLifeImpact,
                    avgSeverity: avgSev
                )
            )
        }

        if cycles.count < painPatternMinCycles { return nil }
        let n = Double(cycles.count)
        let mensMean = cycles.reduce(0.0) { $0 + $1.mens } / n
        let otherMean = cycles.reduce(0.0) { $0 + $1.other } / n
        let timing: String
        if mensMean > 0 && mensMean >= painPatternDominance * otherMean {
            timing = "cyclic-with-menses"
        } else if otherMean > 0 && otherMean >= painPatternDominance * mensMean {
            timing = "non-cyclic"
        } else {
            return nil
        }

        let left = Double(sideHits["left"] ?? 0)
        let right = Double(sideHits["right"] ?? 0)
        let center = Double(sideHits["center"] ?? 0)
        let laterality: String?
        if left > 0 && left >= painPatternDominance * max(right, center) {
            laterality = "unilateral"
        } else if right > 0 && right >= painPatternDominance * max(left, center) {
            laterality = "unilateral"
        } else if center > 0 && center >= painPatternDominance * max(left, right) {
            laterality = "midline"
        } else {
            laterality = nil
        }
        let side: String? = (laterality == "unilateral") ? (left > right ? "left" : "right") : nil

        let moderateCycles = cycles.filter { c in
            timing == "cyclic-with-menses" ? c.mensModerate > 0 : c.otherModerate > 0
        }.count
        let intensity = moderateCycles >= painPatternMinCycles
        let lingering = cycles.filter { $0.lingering }.count >= painPatternRecurrenceMin

        let withSeverity = cycles.compactMap { $0.avgSeverity }
        var worsening = false
        if withSeverity.count >= painPatternMinCycles {
            let mid = withSeverity.count / 2
            let early = Array(withSeverity[0..<max(1, mid)])
            let late = Array(withSeverity[mid..<withSeverity.count])
            let earlyMean = early.reduce(0.0, +) / Double(early.count)
            let lateMean = late.reduce(0.0, +) / Double(late.count)
            worsening = (lateMean - earlyMean) >= painPatternWorseningMinDelta
        }

        let unilateral = laterality == "unilateral"
        let reliefFailed = cycles.filter { $0.reliefFailed }.count >= painPatternRecurrenceMin
        let dailyLifeImpact = cycles.filter { $0.dailyLifeImpact }.count >= painPatternRecurrenceMin

        if !(intensity || worsening || lingering || reliefFailed || dailyLifeImpact) { return nil }

        return PainPatternNote(
            timing: timing,
            laterality: laterality,
            side: side,
            cycles: cycles.count,
            flags: PainPatternFlags(
                intensity: intensity,
                worsening: worsening,
                lingering: lingering,
                unilateral: unilateral,
                reliefFailed: reliefFailed,
                dailyLifeImpact: dailyLifeImpact
            ),
            coOccurrenceEligible: intensity || worsening || lingering
        )
    }

    public static func pregnancyDangerSignFor(
        days: [String: DayEntry],
        pregnant: Bool,
        t: String
    ) -> PregnancyDangerSign? {
        if !pregnant { return nil }
        var bleeding = false
        var heavy = false
        var pain = false
        var severeOrOneSided = false
        var dizzy = false
        var lastOn: String? = nil

        for k in [2, 1, 0] {
            let iso = DateCore.addISO(t, -k)
            guard let d = days[iso] else { continue }
            let p = d.pain
            let hasDizzy = d.symptoms.contains("dizziness")
            if d.flow == nil && p == nil && !hasDizzy { continue }
            lastOn = iso
            if d.flow != nil {
                bleeding = true
                if d.flow == "heavy" { heavy = true }
            }
            if let p = p {
                pain = true
                if p.severity == 3 || p.side == "left" || p.side == "right" {
                    severeOrOneSided = true
                }
            }
            if hasDizzy { dizzy = true }
        }
        guard let finalLastOn = lastOn else { return nil }
        if heavy || severeOrOneSided || (bleeding && pain) || (dizzy && (bleeding || pain)) {
            return PregnancyDangerSign(level: "urgent", lastOn: finalLastOn)
        }
        return bleeding ? PregnancyDangerSign(level: "spotting", lastOn: finalLastOn) : nil
    }

    public static func injectableLateFor(
        method: String?,
        since: String?,
        stoppedAtRaw: String?,
        t: String
    ) -> InjectableLateInfo? {
        guard method == "injectable", let since = since, stoppedAtRaw == nil else { return nil }
        let daysSince = DateCore.diff(since, t)
        return daysSince > CycleEngine.INJECTABLE_LATE_THRESHOLD_DAYS ? InjectableLateInfo(daysSince: daysSince) : nil
    }

    public static func recentPregnancyEndFor(
        episodes: [PregnancyEpisode],
        pregnantSince: String?,
        postpartumSince: String?,
        today: String
    ) -> RecentPregnancyEndInfo? {
        if episodes.isEmpty || pregnantSince != nil || postpartumSince != nil { return nil }
        guard let last = episodes.max(by: { $0.endedOn < $1.endedOn }) else { return nil }
        let daysSince = DateCore.diff(last.endedOn, today)
        if daysSince < 0 || daysSince > 42 { return nil }
        return RecentPregnancyEndInfo(endedOn: last.endedOn, daysSince: daysSince)
    }

    public static func noPeriodNoteFor(
        days: [String: DayEntry],
        lastStart: String?,
        today: String,
        irregular: Bool,
        developmentallyNormal: Bool,
        excluded: Bool,
        pregnancyEpisodes: [PregnancyEpisode]
    ) -> NoPeriodNote? {
        guard !excluded, let lastStart = lastStart else { return nil }
        let endedAfter = pregnancyEpisodes.map { $0.endedOn }.filter { $0 > lastStart }.max()
        let anchor = endedAfter ?? lastStart
        let daysSince = DateCore.diff(anchor, today)
        let threshold = (irregular && !developmentallyNormal) ? 180 : 90
        if daysSince < threshold { return nil }

        if !activeEveryBlock(days, anchor: anchor, today: today, daysSince: daysSince) { return nil }
        return NoPeriodNote(daysSince: daysSince, threshold: threshold)
    }

    public struct NoPeriodAskRequest: Sendable {
        let lastStart: String?
        let today: String
        let irregular: Bool
        let excluded: Bool
        let pregnancyEpisodes: [PregnancyEpisode]
    }

    /// The same absence for a woman who logged little meanwhile (engine.js 2026-12-23, E4): it asks before it advises.
    public static func noPeriodAskNoteFor(_ r: NoPeriodAskRequest) -> DaysSinceNote? {
        guard !r.excluded, let lastStart = r.lastStart else { return nil }
        let endedAfter = r.pregnancyEpisodes.map { $0.endedOn }.filter { $0 > lastStart }.max()
        let daysSince = DateCore.diff(endedAfter ?? lastStart, r.today)
        return daysSince < (r.irregular ? 180 : 90) ? nil : DaysSinceNote(daysSince: daysSince)
    }

    private static let EC_LATE_PERIOD_DAYS = 7
    private static let PREGNANCY_TEST_RELIABLE_DAYS = 21
    private static let MISSED_DOSE_NO_BLEED_DAYS = 28
    private static let MISSED_DOSE_NOTE_MAX_DAYS = 180

    /// Her period is over a week late after an emergency pill, and a test can be trusted by now (engine.js E8).
    public static func emergencyPillLateNoteFor(takenOn: String?, expectedOn: String, today: String) -> DaysLateNote? {
        guard let takenOn else { return nil }
        let daysLate = DateCore.diff(expectedOn, today)
        if daysLate <= EC_LATE_PERIOD_DAYS || DateCore.diff(takenOn, today) < PREGNANCY_TEST_RELIABLE_DAYS { return nil }
        return DaysLateNote(daysLate: daysLate)
    }

    /// No bleeding for a whole pack after a missed pill, patch or ring (engine.js E9).
    public static func missedDoseNoBleedNoteFor(days: [String: DayEntry], loggedOn: String?, today: String) -> DaysSinceNote? {
        guard let loggedOn else { return nil }
        let daysSince = DateCore.diff(loggedOn, today)
        guard (MISSED_DOSE_NO_BLEED_DAYS...MISSED_DOSE_NOTE_MAX_DAYS).contains(daysSince) else { return nil }
        let bledSince = days.contains { $0.key > loggedOn && $0.key <= today && !($0.value.flow ?? "").isEmpty }
        return bledSince ? nil : DaysSinceNote(daysSince: daysSince)
    }

    /// Every 30-day block from `anchor` to `today` holds a logged day (engine.js activeEveryBlock).
    static func activeEveryBlock(_ days: [String: DayEntry], anchor: String, today: String, daysSince: Int) -> Bool {
        let logged = days.compactMap { (d, e) -> String? in
            if d > anchor && d <= today && (CycleEngine.hasLoggedDay(e) || e.discharge != nil || e.hormonalContraception) {
                return d
            }
            return nil
        }
        let windows = Int(floor(Double(daysSince) / 30.0))
        for k in 0..<windows {
            let hi = DateCore.addISO(today, -k * 30)
            let lo = DateCore.addISO(today, -(k + 1) * 30)
            if !logged.contains(where: { $0 > lo && $0 <= hi }) { return false }
        }
        return true
    }

    public struct LongGapRequest: Sendable {
        public var days: [String: DayEntry]
        public var bleedEpisodes: [BleedEpisode]
        public var today: String
        public var excluded: Bool
        public var births: [String]
        public var pregnancyEpisodes: [PregnancyEpisode]
        /// Her current method first, then the past ones.
        public var contraceptionEpisodes: [ContraceptionState]
    }

    private static let LONG_GAP_BLEED_DAYS = 365
    private static let LONG_GAP_CARD_DAYS = 90
    private static let BIRTH_BEFORE_GAP_DAYS = 42

    /// engine.js bleedAfterLongGapFor (2026-12-22): a bleed a year or more after the last one needs a doctor, not a
    /// predicted next period. Silent when pregnancy, a birth or a hormonal method explains the gap; NEVER silenced
    /// for perimenopause or hormone therapy.
    public static func bleedAfterLongGapFor(_ request: LongGapRequest) -> BleedAfterLongGap? {
        if request.excluded { return nil }
        for (previous, bleed) in zip(request.bleedEpisodes, request.bleedEpisodes.dropFirst()).reversed() {
            let sinceStart = DateCore.diff(bleed.start, request.today)
            if sinceStart > LONG_GAP_CARD_DAYS { return nil }
            let gapDays = DateCore.diff(previous.end, bleed.start)
            if sinceStart < 0 || gapDays < LONG_GAP_BLEED_DAYS { continue }
            if gapIsExplained(request, from: previous.end, to: bleed.start) { return nil }
            let dayBefore = DateCore.addISO(bleed.start, -1)
            let loggedThroughout = activeEveryBlock(
                request.days, anchor: previous.end, today: dayBefore, daysSince: DateCore.diff(previous.end, dayBefore))
            return BleedAfterLongGap(startedOn: bleed.start, gapDays: gapDays, loggedThroughout: loggedThroughout)
        }
        return nil
    }

    private static func gapIsExplained(_ request: LongGapRequest, from: String, to: String) -> Bool {
        let earliestBirth = DateCore.addISO(from, -BIRTH_BEFORE_GAP_DAYS)
        let bornAround = request.births.contains { $0 >= earliestBirth && $0 <= to }
        let pregnantAround = request.pregnancyEpisodes.contains { $0.since <= to && $0.endedOn >= from }
        let hormonalMethodDuring = request.contraceptionEpisodes.contains {
            CycleEngine.suppressesOvulation($0.method) && ($0.since ?? from) <= to && ($0.stoppedAt ?? to) >= from
        }
        return bornAround || pregnantAround || hormonalMethodDuring
    }

    private static let PERI_PREGNANCY_PROMPT_DAYS = 60
    private static let PERI_POSTMENOPAUSE_DAYS = 730 // FSRH: 2 years after the last period under 50 (engine.js, 2026-12-10)

    /// engine.js perimenopausePregnancyNoteFor (2026-11-15): perimenopause, one or two periods logged, the
    /// period late (60 days, or her one logged gap + 5) and under 2 years: prompt a pregnancy test.
    public static func perimenopausePregnancyNoteFor(
        days: [String: DayEntry],
        starts: [String],
        today: String,
        pregnancyEpisodes: [PregnancyEpisode],
        gapBuffer: Int,
        excluded: Bool
    ) -> PerimenopausePregnancyNote? {
        if excluded || starts.isEmpty || starts.count >= 3 { return nil }
        let lastStart = starts[starts.count - 1]
        let anchor = pregnancyEpisodes.map { $0.endedOn }.filter { $0 > lastStart }.max() ?? lastStart
        let daysSince = DateCore.diff(anchor, today)
        let loggedGap = starts.count == 2 ? DateCore.diff(starts[0], starts[1]) : nil
        let threshold = max(PERI_PREGNANCY_PROMPT_DAYS, loggedGap.map { $0 + gapBuffer } ?? 0)
        if daysSince < threshold || daysSince >= PERI_POSTMENOPAUSE_DAYS { return nil }
        if !activeEveryBlock(days, anchor: anchor, today: today, daysSince: daysSince) { return nil }
        return PerimenopausePregnancyNote(daysSince: daysSince)
    }

    private static let POSTCOITAL_MIN_EPISODES = 2
    private static let POSTCOITAL_EPISODE_GAP = 14
    private static let POSTCOITAL_LOOKBACK_DAYS = 365
    private static let POSTCOITAL_CHANCE_LIMIT = 0.05

    /// engine.js bleedAroundSexNotesFor (E10): bleeding after sex when it follows sex more often than chance would for
    /// HER days, else the neutral note about bleeding between periods.
    public static func bleedAroundSexNotesFor(
        days: [String: DayEntry],
        bleedEpisodes: [BleedEpisode],
        today: String
    ) -> (PostcoitalBleedNote?, BetweenPeriodsBleedNote?) {
        func afterSex(_ iso: String) -> Bool {
            days[iso]?.sex?.happened == true || days[DateCore.addISO(iso, -1)]?.sex?.happened == true
        }
        func apart(_ starts: [String]) -> [String] {
            starts.reduce(into: []) { kept, start in
                if let last = kept.last, DateCore.diff(last, start) < POSTCOITAL_EPISODE_GAP { return }
                kept.append(start)
            }
        }
        let starts = bleedEpisodes
            .filter { $0.classification != "period" && $0.reason != "postpartum-lochia" && DateCore.diff($0.start, today) <= POSTCOITAL_LOOKBACK_DAYS }
            .map { $0.start }
        let adjacentStarts = starts.filter { afterSex($0) }
        let hits = apart(adjacentStarts)
        guard hits.count >= POSTCOITAL_MIN_EPISODES, let lastHit = hits.last else { return (nil, nil) }
        let episodes = hits.count + apart(starts.filter { !afterSex($0) }).count
        let share = shareOfDays(days: days, bleedEpisodes: bleedEpisodes, today: today, where: afterSex)
        if chanceOfAtLeast(hits.count, of: episodes, p: share) <= POSTCOITAL_CHANCE_LIMIT {
            return (PostcoitalBleedNote(episodes: hits.count, lastOn: lastHit, adjacentStarts: adjacentStarts), nil)
        }
        return (nil, BetweenPeriodsBleedNote(episodes: episodes))
    }

    /// How much of her time outside periods is the day of sex or the day after.
    private static func shareOfDays(days: [String: DayEntry], bleedEpisodes: [BleedEpisode], today: String, where afterSex: (String) -> Bool) -> Double {
        let periods = bleedEpisodes.filter { $0.classification == "period" }
        var iso = max(days.keys.min() ?? today, DateCore.addISO(today, -POSTCOITAL_LOOKBACK_DAYS))
        var total = 0
        var exposed = 0
        while iso <= today {
            if !periods.contains(where: { iso >= $0.start && iso <= $0.end }) {
                total += 1
                if afterSex(iso) { exposed += 1 }
            }
            iso = DateCore.addISO(iso, 1)
        }
        return total == 0 ? 0 : Double(exposed) / Double(total)
    }

    /// Binomial upper tail: the chance of `k` or more of `n` episodes landing on such days if they were unrelated.
    private static func chanceOfAtLeast(_ k: Int, of n: Int, p: Double) -> Double {
        if p >= 1 { return 1 }
        var below = 0.0
        var term = pow(1 - p, Double(n))
        for i in 0..<k {
            below += term
            term *= (Double(n - i) / Double(i + 1)) * (p / (1 - p))
        }
        return 1 - below
    }

    public static func offPeriodPainNoteFor(
        days: [String: DayEntry],
        bleedEpisodes: [BleedEpisode],
        today: String
    ) -> OffPeriodPainNote? {
        var near = Set<String>()
        for ep in bleedEpisodes {
            if ep.classification != "period" { continue }
            var d = DateCore.addISO(ep.start, -3)
            let endBound = DateCore.addISO(ep.end, 1)
            while d <= endBound {
                near.insert(d)
                d = DateCore.addISO(d, 1)
            }
        }
        var months = Set<String>()
        for (iso, e) in days {
            guard let sev = e.pain?.severity, sev >= 1 else { continue }
            if near.contains(iso) { continue }
            let delta = DateCore.diff(iso, today)
            if delta < 0 || delta > 183 { continue }
            if e.symptoms.contains("ovulation_pain") { continue }
            months.insert(String(iso.prefix(7)))
        }
        return months.count >= 4 ? OffPeriodPainNote(months: months.count, allMonths: months.count >= 6) : nil
    }

    public static func heavyFlowNoteFor(
        days: [String: DayEntry],
        bleedEpisodes: [BleedEpisode]
    ) -> HeavyFlowNote? {
        let periods = Array(bleedEpisodes.filter { $0.classification == "period" }.suffix(3))
        if periods.count < 2 { return nil }
        var heavyPeriods = 0
        for ep in periods {
            var n = 0
            var d = ep.start
            while d <= ep.end {
                if days[d]?.flow == "heavy" { n += 1 }
                d = DateCore.addISO(d, 1)
            }
            if n >= 3 { heavyPeriods += 1 }
        }
        return heavyPeriods >= 2 ? HeavyFlowNote(periods: heavyPeriods, evaluated: periods.count) : nil
    }

    // MARK: - 4. Doctor Visit Reminders & Entry Sanitizers

    public static let DOCTOR_VISIT_DUE_DAYS: Int = 390
    public static let DOCTOR_VISIT_REMINDER_CYCLE_DAYS: Int = 365
    public static let DOCTOR_VISIT_REMINDER_OFFSETS: Set<Int> = [30, 7, 5, 3, 0]

    private static let FLOW_SET: Set<String> = ["spotting", "light", "medium", "heavy"]
    private static let LH_SET: Set<String> = ["negative", "positive", "peak"]
    private static let MUCUS_SET: Set<String> = ["dry", "moist", "sticky", "creamy", "eggwhite"]
    private static let DISCHARGE_CONSISTENCY_SET: Set<String> = ["thick_curd_white", "thin_gray", "frothy_yellow_green", "normal"]
    private static let DISCHARGE_ODOR_SET: Set<String> = ["fishy", "yeasty_sweet", "none"]
    private static let DISTURB_SET: Set<String> = ["illness", "alcohol", "poor_sleep", "late_wake", "travel", "stress", "fasting"]
    private static let PAIN_SIDE_SET: Set<String> = ["left", "right", "center", "unsure"]
    private static let PAIN_LOCATION_SET: Set<String> = ["upper_abdomen", "lower_abdomen", "pelvic", "lower_back"]
    private static let PAIN_DURATION_SET: Set<String> = ["brief", "hours", "all_day"]
    private static let PAIN_RELIEF_SET: Set<String> = ["not_taken", "helped", "not_helped"]
    private static let PAIN_IMPACT_SET: Set<String> = ["none", "limited", "stopped"]

    public static func doctorVisitDue(doctorVisits: [String]?, today: String) -> Bool {
        guard let visits = doctorVisits else { return false }
        let valid = visits.filter { DateCore.isValidIsoDate($0) }
        guard let last = valid.max() else { return false }
        return DateCore.diff(last, today) >= DOCTOR_VISIT_DUE_DAYS
    }

    public static func doctorVisitReminderDaysLeft(doctorVisits: [String]?, today: String) -> Int? {
        guard let visits = doctorVisits else { return nil }
        let valid = visits.filter { DateCore.isValidIsoDate($0) }
        guard let last = valid.max() else { return nil }
        let daysLeft = DOCTOR_VISIT_REMINDER_CYCLE_DAYS - DateCore.diff(last, today)
        return DOCTOR_VISIT_REMINDER_OFFSETS.contains(daysLeft) ? daysLeft : nil
    }

    public static func sanitizeEntry(_ e: DayEntry?) -> DayEntry? {
        guard let e = e else { return nil }

        let flow = e.flow.flatMap { FLOW_SET.contains($0) ? $0 : nil }
        let energy = e.energy.flatMap { (1...5).contains($0) ? $0 : nil }
        let bbt = e.bbt.flatMap { (30.0...45.0).contains($0) ? $0 : nil }
        let lh = e.lh.flatMap { LH_SET.contains($0) ? $0 : nil }
        let mucus = e.mucus.flatMap { MUCUS_SET.contains($0) ? $0 : nil }
        let disturbances = e.disturbances.filter { DISTURB_SET.contains($0) }
        let sympLevels = e.sympLevels.filter { (1...3).contains($0.value) }

        var drsp: [Int: Int] = [:]
        for (k, v) in e.drsp where (1...24).contains(k) && (1...6).contains(v) {
            drsp[k] = v
            if drsp.count >= 24 { break }
        }

        let discharge: DischargeEntry?
        if let d = e.discharge {
            let c = d.consistency.flatMap { DISCHARGE_CONSISTENCY_SET.contains($0) ? $0 : nil }
            let o = d.odor.flatMap { DISCHARGE_ODOR_SET.contains($0) ? $0 : nil }
            if c != nil || o != nil {
                discharge = DischargeEntry(consistency: c, odor: o)
            } else {
                discharge = nil
            }
        } else {
            discharge = nil
        }

        let pain: PainEntry?
        if let p = e.pain {
            let sev = p.severity.flatMap { (1...3).contains($0) ? $0 : nil }
            let loc = p.location.flatMap { PAIN_LOCATION_SET.contains($0) ? $0 : nil }
            let side = p.side.flatMap { PAIN_SIDE_SET.contains($0) ? $0 : nil }
            let dur = p.duration.flatMap { PAIN_DURATION_SET.contains($0) ? $0 : nil }
            let imp = p.impact.flatMap { PAIN_IMPACT_SET.contains($0) ? $0 : nil }
            let rel = p.relief.flatMap { PAIN_RELIEF_SET.contains($0) ? $0 : nil }
            let note = p.note.flatMap { $0.isEmpty ? nil : String($0.prefix(80)) }

            if sev != nil || loc != nil || side != nil || dur != nil || imp != nil || rel != nil || note != nil {
                pain = PainEntry(
                    severity: sev,
                    location: loc,
                    side: side,
                    duration: dur,
                    impact: imp,
                    relief: rel,
                    note: note
                )
            } else {
                pain = nil
            }
        } else {
            pain = nil
        }

        let pbac: PbacEntry?
        if let pb = e.pbac {
            let allCounts = [
                pb.pads.light, pb.pads.moderate, pb.pads.soaked,
                pb.tampons.light, pb.tampons.moderate, pb.tampons.soaked,
                pb.clots.small, pb.clots.large,
                pb.flooding
            ]
            if allCounts.allSatisfy({ (0...20).contains($0) }) && allCounts.contains(where: { $0 > 0 }) {
                pbac = pb
            } else {
                pbac = nil
            }
        } else {
            pbac = nil
        }

        let sex: SexEntry?
        if let s = e.sex, let h = s.happened {
            let validProt: Set<String> = ["protected", "unprotected", "withdrawal", "condom", "none"]
            let cleanProt = h ? s.protection.flatMap { validProt.contains($0) ? $0 : nil } : nil
            sex = SexEntry(happened: h, protection: cleanProt)
        } else {
            sex = nil
        }

        let sanitized = DayEntry(
            flow: flow,
            notPeriod: e.notPeriod,
            isPeriod: e.isPeriod && !e.notPeriod,
            noMissedPeriod: e.noMissedPeriod,
            bbt: bbt,
            lh: lh,
            mucus: mucus,
            energy: energy,
            symptoms: Array(e.symptoms.prefix(60)),
            pmsSymptoms: Array(e.pmsSymptoms.prefix(60)),
            postSymptoms: Array(e.postSymptoms.prefix(60)),
            sympLevels: sympLevels,
            disturbances: disturbances,
            hormonalContraception: e.hormonalContraception,
            pbac: pbac,
            pain: pain,
            discharge: discharge,
            sex: sex,
            drsp: drsp,
            notes: e.notes.flatMap { String($0.prefix(2000)) },
            modifiedAt: e.modifiedAt
        )

        if CycleEngine.hasLoggedDay(sanitized) || sanitized.hormonalContraception || sanitized.discharge != nil {
            return sanitized
        }
        return nil
    }
}
