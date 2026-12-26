import Foundation

// MARK: - Data Models

public struct PbacCounts: Codable, Equatable, Sendable {
    public var light: Int
    public var moderate: Int
    public var soaked: Int

    public init(light: Int = 0, moderate: Int = 0, soaked: Int = 0) {
        self.light = light
        self.moderate = moderate
        self.soaked = soaked
    }
}

public struct PbacClots: Codable, Equatable, Sendable {
    public var small: Int
    public var large: Int

    public init(small: Int = 0, large: Int = 0) {
        self.small = small
        self.large = large
    }
}

public struct PbacEntry: Codable, Equatable, Sendable {
    public var pads: PbacCounts
    public var tampons: PbacCounts
    public var clots: PbacClots
    public var flooding: Int

    public init(
        pads: PbacCounts = PbacCounts(),
        tampons: PbacCounts = PbacCounts(),
        clots: PbacClots = PbacClots(),
        flooding: Int = 0
    ) {
        self.pads = pads
        self.tampons = tampons
        self.clots = clots
        self.flooding = flooding
    }
}

public struct PainEntry: Codable, Equatable, Sendable {
    public var severity: Int? // 1..3
    public var location: String? // upper_abdomen, lower_abdomen, pelvic, lower_back
    public var side: String? // left, right, center, unsure
    public var duration: String? // brief, hours, all_day
    public var impact: String? // none, limited, stopped
    public var relief: String? // not_taken, helped, not_helped
    public var note: String?
    public var radiatesToLeg: Bool? // true only; mirrors engine.js sanitizeEntry (2026-11-18)

    public init(
        severity: Int? = nil,
        location: String? = nil,
        side: String? = nil,
        duration: String? = nil,
        impact: String? = nil,
        relief: String? = nil,
        note: String? = nil,
        radiatesToLeg: Bool? = nil
    ) {
        self.severity = severity
        self.location = location
        self.side = side
        self.duration = duration
        self.impact = impact
        self.relief = relief
        self.note = note
        self.radiatesToLeg = radiatesToLeg
    }
}

public struct DischargeEntry: Codable, Equatable, Sendable {
    public var consistency: String?
    public var odor: String?

    public init(consistency: String? = nil, odor: String? = nil) {
        self.consistency = consistency
        self.odor = odor
    }
}

public struct SexEntry: Codable, Equatable, Sendable {
    public var happened: Bool?
    public var protection: String?

    public init(happened: Bool? = nil, protection: String? = nil) {
        self.happened = happened
        self.protection = protection
    }
}

public struct DayEntry: Codable, Equatable, Sendable {
    public var flow: String? // spotting, light, medium, heavy
    public var notPeriod: Bool
    /// «This was my period» on the bleed card, the reverse of `notPeriod` (PWA 2026-12-23).
    public var isPeriod: Bool
    /// She confirmed the cycle starting on this day had no unlogged period (PWA 2026-10-28).
    public var noMissedPeriod: Bool
    public var bbt: Double?
    public var lh: String? // negative, positive, peak
    public var mucus: String? // dry, moist, sticky, creamy, eggwhite
    public var energy: Int? // 1..5
    public var symptoms: [String]
    public var pmsSymptoms: [String]
    public var postSymptoms: [String]
    public var sympLevels: [String: Int]
    public var disturbances: [String]
    public var hormonalContraception: Bool
    public var pbac: PbacEntry?
    public var pain: PainEntry?
    public var discharge: DischargeEntry?
    public var sex: SexEntry?
    public var drsp: [Int: Int]
    public var notes: String?
    public var modifiedAt: Int64?

    public init(
        flow: String? = nil,
        notPeriod: Bool = false,
        isPeriod: Bool = false,
        noMissedPeriod: Bool = false,
        bbt: Double? = nil,
        lh: String? = nil,
        mucus: String? = nil,
        energy: Int? = nil,
        symptoms: [String] = [],
        pmsSymptoms: [String] = [],
        postSymptoms: [String] = [],
        sympLevels: [String: Int] = [:],
        disturbances: [String] = [],
        hormonalContraception: Bool = false,
        pbac: PbacEntry? = nil,
        pain: PainEntry? = nil,
        discharge: DischargeEntry? = nil,
        sex: SexEntry? = nil,
        drsp: [Int: Int] = [:],
        notes: String? = nil,
        modifiedAt: Int64? = nil
    ) {
        self.flow = flow
        self.notPeriod = notPeriod
        self.isPeriod = isPeriod
        self.noMissedPeriod = noMissedPeriod
        self.bbt = bbt
        self.lh = lh
        self.mucus = mucus
        self.energy = energy
        self.symptoms = symptoms
        self.pmsSymptoms = pmsSymptoms
        self.postSymptoms = postSymptoms
        self.sympLevels = sympLevels
        self.disturbances = disturbances
        self.hormonalContraception = hormonalContraception
        self.pbac = pbac
        self.pain = pain
        self.discharge = discharge
        self.sex = sex
        self.drsp = drsp
        self.notes = notes
        self.modifiedAt = modifiedAt
    }

    enum CodingKeys: String, CodingKey {
        case flow, notPeriod, isPeriod, noMissedPeriod, bbt, lh, mucus, energy
        case symptoms, pmsSymptoms, postSymptoms, sympLevels, disturbances
        case hormonalContraception, pbac, pain, discharge, sex, drsp, notes, modifiedAt
    }

    public init(from decoder: Decoder) throws {
        let c = try decoder.container(keyedBy: CodingKeys.self)
        self.flow = try c.decodeIfPresent(String.self, forKey: .flow)
        self.notPeriod = try c.decodeIfPresent(Bool.self, forKey: .notPeriod) ?? false
        self.isPeriod = try c.decodeIfPresent(Bool.self, forKey: .isPeriod) ?? false
        self.noMissedPeriod = try c.decodeIfPresent(Bool.self, forKey: .noMissedPeriod) ?? false
        self.bbt = try c.decodeIfPresent(Double.self, forKey: .bbt)
        self.lh = try c.decodeIfPresent(String.self, forKey: .lh)
        self.mucus = try c.decodeIfPresent(String.self, forKey: .mucus)
        self.energy = try c.decodeIfPresent(Int.self, forKey: .energy)
        self.symptoms = try c.decodeIfPresent([String].self, forKey: .symptoms) ?? []
        self.pmsSymptoms = try c.decodeIfPresent([String].self, forKey: .pmsSymptoms) ?? []
        self.postSymptoms = try c.decodeIfPresent([String].self, forKey: .postSymptoms) ?? []
        self.sympLevels = try c.decodeIfPresent([String: Int].self, forKey: .sympLevels) ?? [:]
        self.disturbances = try c.decodeIfPresent([String].self, forKey: .disturbances) ?? []
        self.hormonalContraception = try c.decodeIfPresent(Bool.self, forKey: .hormonalContraception) ?? false
        self.pbac = try c.decodeIfPresent(PbacEntry.self, forKey: .pbac)
        self.pain = try c.decodeIfPresent(PainEntry.self, forKey: .pain)
        self.discharge = try c.decodeIfPresent(DischargeEntry.self, forKey: .discharge)
        self.sex = try c.decodeIfPresent(SexEntry.self, forKey: .sex)
        self.drsp = try c.decodeIfPresent([Int: Int].self, forKey: .drsp) ?? [:]
        self.notes = try c.decodeIfPresent(String.self, forKey: .notes)
        self.modifiedAt = try c.decodeIfPresent(Int64.self, forKey: .modifiedAt)
    }
}

public struct ThermalShiftResult: Codable, Equatable, Sendable {
    public var shiftConfirmedOn: String
    public var ovulationDate: String
    public var strength: String // "clear" | "weak"
    public var coverline: Double
    public var firstHigh: String
    public var rule: String // "standard" | "lowThirdValue" | "transientDrop"
    public var baselineDates: [String]

    public init(
        shiftConfirmedOn: String,
        ovulationDate: String,
        strength: String,
        coverline: Double,
        firstHigh: String,
        rule: String,
        baselineDates: [String] = []
    ) {
        self.shiftConfirmedOn = shiftConfirmedOn
        self.ovulationDate = ovulationDate
        self.strength = strength
        self.coverline = coverline
        self.firstHigh = firstHigh
        self.rule = rule
        self.baselineDates = baselineDates
    }
}

public struct WaliddScore: Codable, Equatable, Sendable {
    public var score: Int
    public var w: Int
    public var l: Int
    public var i: Int
    public var d: Int
    public var missing: [String]

    public init(
        score: Int,
        w: Int,
        l: Int,
        i: Int,
        d: Int,
        missing: [String] = []
    ) {
        self.score = score
        self.w = w
        self.l = l
        self.i = i
        self.d = d
        self.missing = missing
    }
}

public struct BleedEpisode: Codable, Equatable, Sendable {
    public var start: String
    public var end: String
    public var len: Int
    public var classification: String // "period" | "spotting"
    public var reason: String
    public var manual: Bool
    public var pbacTotal: Int?
    public var pbacPossibleMenorrhagia: Bool
    public var walidd: WaliddScore?

    public init(
        start: String,
        end: String,
        len: Int,
        classification: String,
        reason: String,
        manual: Bool = false,
        pbacTotal: Int? = nil,
        pbacPossibleMenorrhagia: Bool = false,
        walidd: WaliddScore? = nil
    ) {
        self.start = start
        self.end = end
        self.len = len
        self.classification = classification
        self.reason = reason
        self.manual = manual
        self.pbacTotal = pbacTotal
        self.pbacPossibleMenorrhagia = pbacPossibleMenorrhagia
        self.walidd = walidd
    }
}

/// A cycle near 2x/3x her median, set aside until she answers (engine.js unconfirmedSkippedCycles).
public struct SkippedCycle: Codable, Equatable, Sendable {
    public var start: String
    public var end: String
    public var length: Int
    public var multiple: Int
    public init(start: String, end: String, length: Int, multiple: Int) {
        self.start = start; self.end = end; self.length = length; self.multiple = multiple
    }
}

public struct CycleRow: Codable, Equatable, Sendable {
    public var start: String
    public var periodLen: Int?
    public var cycleLen: Int?
    /// Only on `cycles` rows (JS sets it there and nowhere else); nil on `cycleHistory` rows.
    public var bleedOngoing: Bool?
    public var ovulationEvidence: [String]?

    public init(
        start: String,
        periodLen: Int? = nil,
        cycleLen: Int? = nil,
        bleedOngoing: Bool? = nil,
        ovulationEvidence: [String]? = nil
    ) {
        self.start = start
        self.periodLen = periodLen
        self.cycleLen = cycleLen
        self.bleedOngoing = bleedOngoing
        self.ovulationEvidence = ovulationEvidence
    }
}

public struct CycleTrend: Codable, Equatable, Sendable {
    public var dir: String // "shortening" | "lengthening" | "stable"
    public var delta: Int
    public var olderAvg: Int
    public var newerAvg: Int

    public init(dir: String, delta: Int, olderAvg: Int, newerAvg: Int) {
        self.dir = dir
        self.delta = delta
        self.olderAvg = olderAvg
        self.newerAvg = newerAvg
    }
}

public struct SymptomPattern: Codable, Equatable, Sendable {
    public var id: String
    public var pattern: String // "premenstrual" | "midcycle" | "recurring" | "insufficient"
    public var cycles: Int
    public var premMean: Double?
    public var baseMean: Double?
    public var premObserved: Int
    public var baseObserved: Int

    public init(
        id: String,
        pattern: String,
        cycles: Int,
        premMean: Double? = nil,
        baseMean: Double? = nil,
        premObserved: Int = 0,
        baseObserved: Int = 0
    ) {
        self.id = id
        self.pattern = pattern
        self.cycles = cycles
        self.premMean = premMean
        self.baseMean = baseMean
        self.premObserved = premObserved
        self.baseObserved = baseObserved
    }
}

public struct ContraceptionEpoch: Codable, Equatable, Sendable {
    public var method: String
    public var since: String
    public var stoppedAt: String

    public init(method: String, since: String, stoppedAt: String) {
        self.method = method
        self.since = since
        self.stoppedAt = stoppedAt
    }
}

public struct ContraceptionState: Codable, Equatable, Sendable {
    public var method: String? // shortActing, larc, injectable, copperIud
    public var since: String?
    public var stoppedAt: String?
    public var history: [ContraceptionEpoch]

    public init(
        method: String? = nil,
        since: String? = nil,
        stoppedAt: String? = nil,
        history: [ContraceptionEpoch] = []
    ) {
        self.method = method
        self.since = since
        self.stoppedAt = stoppedAt
        self.history = history
    }
}

public struct EmergencyContraceptionEvent: Codable, Equatable, Sendable {
    public var takenOn: String?
    public var type: String? // lng, upa

    public init(takenOn: String? = nil, type: String? = nil) {
        self.takenOn = takenOn
        self.type = type
    }
}

public struct MissedDoseEvent: Codable, Equatable, Sendable {
    public var loggedOn: String?

    public init(loggedOn: String? = nil) {
        self.loggedOn = loggedOn
    }
}

public struct ContraceptionEvents: Codable, Equatable, Sendable {
    public var emergencyContraception: EmergencyContraceptionEvent?
    public var missedDose: MissedDoseEvent?

    public init(
        emergencyContraception: EmergencyContraceptionEvent? = nil,
        missedDose: MissedDoseEvent? = nil
    ) {
        self.emergencyContraception = emergencyContraception
        self.missedDose = missedDose
    }
}

public struct PostpartumEpoch: Codable, Equatable, Sendable {
    public var since: String

    public init(since: String) {
        self.since = since
    }
}

public struct PostpartumState: Codable, Equatable, Sendable {
    public var since: String?
    public var breastfeeding: Bool
    public var history: [PostpartumEpoch]

    public init(
        since: String? = nil,
        breastfeeding: Bool = false,
        history: [PostpartumEpoch] = []
    ) {
        self.since = since
        self.breastfeeding = breastfeeding
        self.history = history
    }
}

public struct PregnancyEpisode: Codable, Equatable, Sendable {
    public var since: String
    public var endedOn: String

    public init(since: String, endedOn: String) {
        self.since = since
        self.endedOn = endedOn
    }
}

public struct CalendarFertileOffsets: Codable, Equatable, Sendable {
    public var from: Int
    public var to: Int

    public init(from: Int, to: Int) {
        self.from = from
        self.to = to
    }
}

public struct OvulationEvaluation: Codable, Equatable, Sendable {
    public var evaluated: Int
    public var confirmed: Int

    public init(evaluated: Int = 0, confirmed: Int = 0) {
        self.evaluated = evaluated
        self.confirmed = confirmed
    }
}

public struct ReportLuteal: Codable, Equatable, Sendable {
    public var avg: Int?
    public var samples: Int

    public init(avg: Int? = nil, samples: Int = 0) {
        self.avg = avg
        self.samples = samples
    }
}

public struct ClinicalCoOccurrence: Codable, Equatable, Sendable {
    public var axes: [String]
    public var count: Int

    public init(axes: [String] = [], count: Int = 0) {
        self.axes = axes
        self.count = count
    }
}

// MARK: - Specialized Clinical Note Structures

public struct PregnancyDangerSign: Codable, Equatable, Sendable {
    public var level: String
    public var lastOn: String

    public init(level: String, lastOn: String) {
        self.level = level
        self.lastOn = lastOn
    }
}

public struct InjectableLateInfo: Codable, Equatable, Sendable {
    public var daysSince: Int

    public init(daysSince: Int) {
        self.daysSince = daysSince
    }
}

public struct RecentPregnancyEndInfo: Codable, Equatable, Sendable {
    public var endedOn: String
    public var daysSince: Int

    public init(endedOn: String, daysSince: Int) {
        self.endedOn = endedOn
        self.daysSince = daysSince
    }
}

/// `loggedThroughout`: she logged through the gap, so it is real; false means the card asks instead.
public struct BleedAfterLongGap: Codable, Equatable, Sendable {
    public var startedOn: String
    public var gapDays: Int
    public var loggedThroughout: Bool

    public init(startedOn: String, gapDays: Int, loggedThroughout: Bool) {
        self.startedOn = startedOn
        self.gapDays = gapDays
        self.loggedThroughout = loggedThroughout
    }
}

public struct NoPeriodNote: Codable, Equatable, Sendable {
    public var daysSince: Int
    public var threshold: Int

    public init(daysSince: Int, threshold: Int) {
        self.daysSince = daysSince
        self.threshold = threshold
    }
}

/// engine.js noPeriodAskNote and missedDoseNoBleedNote (2026-12-23, E4 and E9).
public struct DaysSinceNote: Codable, Equatable, Sendable {
    public var daysSince: Int
    public init(daysSince: Int) { self.daysSince = daysSince }
}

/// engine.js emergencyPillLateNote (2026-12-23, E8).
public struct DaysLateNote: Codable, Equatable, Sendable {
    public var daysLate: Int
    public init(daysLate: Int) { self.daysLate = daysLate }
}

/// engine.js betweenPeriodsBleedNote (2026-12-23, E10).
public struct BetweenPeriodsBleedNote: Codable, Equatable, Sendable {
    public var episodes: Int
    public init(episodes: Int) { self.episodes = episodes }
}

/// engine.js perimenopausePregnancyNoteFor (2026-11-15): perimenopause, under three periods logged, late.
public struct PerimenopausePregnancyNote: Codable, Equatable, Sendable {
    public var daysSince: Int
    public init(daysSince: Int) { self.daysSince = daysSince }
}

public struct PostcoitalBleedNote: Codable, Equatable, Sendable {
    public var episodes: Int
    public var lastOn: String
    public var adjacentStarts: [String]

    public init(episodes: Int, lastOn: String, adjacentStarts: [String] = []) {
        self.episodes = episodes
        self.lastOn = lastOn
        self.adjacentStarts = adjacentStarts
    }
}

public struct OffPeriodPainNote: Codable, Equatable, Sendable {
    public var months: Int
    public var allMonths: Bool

    public init(months: Int, allMonths: Bool) {
        self.months = months
        self.allMonths = allMonths
    }
}

public struct HeavyFlowNote: Codable, Equatable, Sendable {
    public var periods: Int
    public var evaluated: Int

    public init(periods: Int, evaluated: Int) {
        self.periods = periods
        self.evaluated = evaluated
    }
}

public struct VaginalSymptomNote: Codable, Equatable, Sendable {
    public var pattern: String
    public var ids: [String]
    public var unit: String
    public var count: Int
    public var dryMucusContext: Bool
    public var dischargeContext: String?

    public init(
        pattern: String,
        ids: [String] = [],
        unit: String,
        count: Int,
        dryMucusContext: Bool,
        dischargeContext: String? = nil
    ) {
        self.pattern = pattern
        self.ids = ids
        self.unit = unit
        self.count = count
        self.dryMucusContext = dryMucusContext
        self.dischargeContext = dischargeContext
    }
}

public struct PainPatternFlags: Codable, Equatable, Sendable {
    public var intensity: Bool
    public var worsening: Bool
    public var lingering: Bool
    public var unilateral: Bool
    public var reliefFailed: Bool
    public var dailyLifeImpact: Bool

    public init(
        intensity: Bool = false,
        worsening: Bool = false,
        lingering: Bool = false,
        unilateral: Bool = false,
        reliefFailed: Bool = false,
        dailyLifeImpact: Bool = false
    ) {
        self.intensity = intensity
        self.worsening = worsening
        self.lingering = lingering
        self.unilateral = unilateral
        self.reliefFailed = reliefFailed
        self.dailyLifeImpact = dailyLifeImpact
    }
}

public struct PainPatternNote: Codable, Equatable, Sendable {
    public var timing: String
    public var laterality: String?
    public var side: String?
    public var cycles: Int
    public var flags: PainPatternFlags
    public var coOccurrenceEligible: Bool

    public init(
        timing: String,
        laterality: String? = nil,
        side: String? = nil,
        cycles: Int,
        flags: PainPatternFlags,
        coOccurrenceEligible: Bool
    ) {
        self.timing = timing
        self.laterality = laterality
        self.side = side
        self.cycles = cycles
        self.flags = flags
        self.coOccurrenceEligible = coOccurrenceEligible
    }
}

public struct DrspSpanMeta: Codable, Equatable, Sendable {
    public var onset: String
    public var premA: String
    public var premB: String
    public var postA: String
    public var postB: String
    public var adherent: Bool
    public var premRatedDays: Int
    public var postRatedDays: Int
    public var premRequired: Int
    public var postRequired: Int

    public init(
        onset: String,
        premA: String,
        premB: String,
        postA: String,
        postB: String,
        adherent: Bool,
        premRatedDays: Int,
        postRatedDays: Int,
        premRequired: Int,
        postRequired: Int
    ) {
        self.onset = onset
        self.premA = premA
        self.premB = premB
        self.postA = postA
        self.postB = postB
        self.adherent = adherent
        self.premRatedDays = premRatedDays
        self.postRatedDays = postRatedDays
        self.premRequired = premRequired
        self.postRequired = postRequired
    }
}

public struct DrspDimensions: Codable, Equatable, Sendable {
    public var severity: Bool
    public var duration: Bool
    public var change: Bool
    public var clearance: Bool

    public init(
        severity: Bool,
        duration: Bool,
        change: Bool,
        clearance: Bool
    ) {
        self.severity = severity
        self.duration = duration
        self.change = change
        self.clearance = clearance
    }
}

public struct DrspItemSpanScore: Codable, Equatable, Sendable {
    public var onset: String
    public var verdict: String
    public var dims: DrspDimensions?
    public var premMean: Double?
    public var postMean: Double?
    public var premRatedDays: Int
    public var postRatedDays: Int
    public var premRequired: Int
    public var postRequired: Int

    public init(
        onset: String,
        verdict: String,
        dims: DrspDimensions? = nil,
        premMean: Double? = nil,
        postMean: Double? = nil,
        premRatedDays: Int,
        postRatedDays: Int,
        premRequired: Int,
        postRequired: Int
    ) {
        self.onset = onset
        self.verdict = verdict
        self.dims = dims
        self.premMean = premMean
        self.postMean = postMean
        self.premRatedDays = premRatedDays
        self.postRatedDays = postRatedDays
        self.premRequired = premRequired
        self.postRequired = postRequired
    }
}

public struct DrspItemSummary: Codable, Equatable, Sendable {
    public var n: Int
    public var spans: [DrspItemSpanScore]

    public init(n: Int, spans: [DrspItemSpanScore] = []) {
        self.n = n
        self.spans = spans
    }
}

// MARK: - AnalyzeResult

public struct AnalyzeResult: Codable, Equatable, Sendable {
    public var hasData: Bool
    public var cycleLength: Int
    public var periodLength: Int
    public var cycleLengthMeasured: Bool
    public var periodLengthMeasured: Bool
    public var pregnancyDangerSign: PregnancyDangerSign?
    public var injectableLate: InjectableLateInfo?
    public var recentPregnancyEnd: RecentPregnancyEndInfo?
    public var noPeriodNote: NoPeriodNote?
    public var noPeriodAskNote: DaysSinceNote?
    public var emergencyPillLateNote: DaysLateNote?
    public var missedDoseNoBleedNote: DaysSinceNote?
    public var bleedAfterLongGap: BleedAfterLongGap?
    public var perimenopausePregnancyNote: PerimenopausePregnancyNote?
    public var postcoitalBleedNote: PostcoitalBleedNote?
    public var betweenPeriodsBleedNote: BetweenPeriodsBleedNote?
    public var offPeriodPainNote: OffPeriodPainNote?
    public var heavyFlowNote: HeavyFlowNote?
    public var pregnancyEndBleedStarts: [String]
    public var starts: [String]
    public var lens: [Int]
    public var lastStart: String?
    public var nextStart: String?
    public var cycleDay: Int?
    public var daysToNext: Int?
    public var ovulation: String?
    public var fertileStart: String?
    public var fertileEnd: String?
    public var calendarFertileOffsets: CalendarFertileOffsets?
    public var isOvulationConfirmed: Bool
    public var ovulationStatus: String?
    public var falseWaves: Int
    public var shiftStrength: String?
    public var mucusCorroboratesShift: Bool?
    public var mucusPeakDate: String?
    public var lhSurgeDate: String?
    public var fertileWindowMode: String
    public var bbtLoggedThisCycle: Int
    public var lowAdherence: Bool
    public var missingDataWarning: Bool
    public var ovulationPatternNote: String?
    public var possiblePregnancy: Bool
    public var daysSinceShift: Int?
    public var cycleTrend: CycleTrend?
    public var ovulatoryCycles: Int
    public var priorCycles: Int
    public var predictionPending: Bool
    public var predictionEarliest: String?
    public var predictionLatest: String?
    public var pendingTightenedBy: String?
    public var personalLuteal: Int
    public var personalLutealRaw: Double?
    public var lutealSamples: Int
    public var avgLuteal: Int
    public var ovulationEvaluation: OvulationEvaluation
    public var reportLuteal: ReportLuteal
    public var trackingGoal: String
    public var periodsCount: Int
    public var loggedCount: Int
    public var spottingRuns: [String]
    public var pmsStart: String?
    public var pmsDays: Int
    public var phase: String?
    public var regularity: String
    public var regularityStd: Double?
    public var confidence: Int
    public var minCycle: Int
    public var maxCycle: Int
    public var unconfirmedSkippedCycles: [SkippedCycle]
    public var cycleIntervals: [Int]
    public var cycleHistory: [CycleRow]
    public var cycles: [CycleRow]
    public var symptomPatterns: [SymptomPattern]
    public var hotFlashNote: String?
    public var spottingPatternNote: String?
    public var vaginalSymptomNote: VaginalSymptomNote?
    public var painPatternNote: PainPatternNote?
    public var drspSpans: [DrspSpanMeta]
    public var drspItems: [DrspItemSummary]
    public var isHighlyIrregular: Bool
    public var irregularityReasons: [String]
    public var cycleLengthBand: String?
    public var cycleStage: String?
    public var developmentallyNormal: Bool
    public var bleedEpisodes: [BleedEpisode]
    public var postpartumActive: Bool
    public var postpartumSince: String?
    public var breastfeeding: Bool
    public var lamLikelyEffective: Bool?
    public var pregnantActive: Bool
    public var pregnantSince: String?
    public var predictionsSuspended: Bool
    public var unusuallyLongCycle: Bool
    public var contraception: Bool
    public var contraceptionMethod: String?
    public var contraceptionActive: Bool
    public var contraceptionSince: String?
    public var contraceptionStoppedAt: String?
    public var justStoppedContraception: Bool
    public var emergencyContraceptionActive: Bool
    public var emergencyContraceptionTakenOn: String?
    public var emergencyContraceptionType: String?
    public var missedDoseActive: Bool
    public var missedDoseManuallyActive: Bool
    public var missedDoseLoggedOn: String?
    public var perimenopauseEarlySignal: Bool
    public var perimenopauseLateSignal: Bool
    public var perimenopauseSignalDetected: Bool
    public var pbacMenorrhagiaSignal: Bool
    public var latestPbacTotal: Int?
    public var pbacHeavyBleedContext: String?
    public var pbacMenorrhagiaNearMenarche: Bool?
    public var pregnancySignalWithIud: Bool
    public var clinicalCoOccurrence: ClinicalCoOccurrence?

    public init(
        hasData: Bool = false,
        cycleLength: Int = 28,
        periodLength: Int = 5,
        cycleLengthMeasured: Bool = false,
        periodLengthMeasured: Bool = false,
        pregnancyDangerSign: PregnancyDangerSign? = nil,
        injectableLate: InjectableLateInfo? = nil,
        recentPregnancyEnd: RecentPregnancyEndInfo? = nil,
        noPeriodNote: NoPeriodNote? = nil,
        noPeriodAskNote: DaysSinceNote? = nil,
        emergencyPillLateNote: DaysLateNote? = nil,
        missedDoseNoBleedNote: DaysSinceNote? = nil,
        bleedAfterLongGap: BleedAfterLongGap? = nil,
        perimenopausePregnancyNote: PerimenopausePregnancyNote? = nil,
        postcoitalBleedNote: PostcoitalBleedNote? = nil,
        betweenPeriodsBleedNote: BetweenPeriodsBleedNote? = nil,
        offPeriodPainNote: OffPeriodPainNote? = nil,
        heavyFlowNote: HeavyFlowNote? = nil,
        pregnancyEndBleedStarts: [String] = [],
        starts: [String] = [],
        lens: [Int] = [],
        lastStart: String? = nil,
        nextStart: String? = nil,
        cycleDay: Int? = nil,
        daysToNext: Int? = nil,
        ovulation: String? = nil,
        fertileStart: String? = nil,
        fertileEnd: String? = nil,
        calendarFertileOffsets: CalendarFertileOffsets? = nil,
        isOvulationConfirmed: Bool = false,
        ovulationStatus: String? = nil,
        falseWaves: Int = 0,
        shiftStrength: String? = nil,
        mucusCorroboratesShift: Bool? = nil,
        mucusPeakDate: String? = nil,
        lhSurgeDate: String? = nil,
        fertileWindowMode: String = "calendar",
        bbtLoggedThisCycle: Int = 0,
        lowAdherence: Bool = false,
        missingDataWarning: Bool = false,
        ovulationPatternNote: String? = nil,
        possiblePregnancy: Bool = false,
        daysSinceShift: Int? = nil,
        cycleTrend: CycleTrend? = nil,
        ovulatoryCycles: Int = 0,
        priorCycles: Int = 0,
        predictionPending: Bool = true,
        predictionEarliest: String? = nil,
        predictionLatest: String? = nil,
        pendingTightenedBy: String? = nil,
        personalLuteal: Int = 12,
        personalLutealRaw: Double? = nil,
        lutealSamples: Int = 0,
        avgLuteal: Int = 12,
        ovulationEvaluation: OvulationEvaluation = OvulationEvaluation(evaluated: 0, confirmed: 0),
        reportLuteal: ReportLuteal = ReportLuteal(avg: nil, samples: 0),
        trackingGoal: String = "track",
        periodsCount: Int = 0,
        loggedCount: Int = 0,
        spottingRuns: [String] = [],
        pmsStart: String? = nil,
        pmsDays: Int = 5,
        phase: String? = nil,
        regularity: String = "unknown",
        regularityStd: Double? = nil,
        confidence: Int = 45,
        minCycle: Int = 28,
        maxCycle: Int = 28,
        unconfirmedSkippedCycles: [SkippedCycle] = [],
        cycleIntervals: [Int] = [],
        cycleHistory: [CycleRow] = [],
        cycles: [CycleRow] = [],
        symptomPatterns: [SymptomPattern] = [],
        hotFlashNote: String? = nil,
        spottingPatternNote: String? = nil,
        vaginalSymptomNote: VaginalSymptomNote? = nil,
        painPatternNote: PainPatternNote? = nil,
        drspSpans: [DrspSpanMeta] = [],
        drspItems: [DrspItemSummary] = [],
        isHighlyIrregular: Bool = false,
        irregularityReasons: [String] = [],
        cycleLengthBand: String? = nil,
        cycleStage: String? = nil,
        developmentallyNormal: Bool = false,
        bleedEpisodes: [BleedEpisode] = [],
        postpartumActive: Bool = false,
        postpartumSince: String? = nil,
        breastfeeding: Bool = false,
        lamLikelyEffective: Bool? = nil,
        pregnantActive: Bool = false,
        pregnantSince: String? = nil,
        predictionsSuspended: Bool = false,
        unusuallyLongCycle: Bool = false,
        contraception: Bool = false,
        contraceptionMethod: String? = nil,
        contraceptionActive: Bool = false,
        contraceptionSince: String? = nil,
        contraceptionStoppedAt: String? = nil,
        justStoppedContraception: Bool = false,
        emergencyContraceptionActive: Bool = false,
        emergencyContraceptionTakenOn: String? = nil,
        emergencyContraceptionType: String? = nil,
        missedDoseActive: Bool = false,
        missedDoseManuallyActive: Bool = false,
        missedDoseLoggedOn: String? = nil,
        perimenopauseEarlySignal: Bool = false,
        perimenopauseLateSignal: Bool = false,
        perimenopauseSignalDetected: Bool = false,
        pbacMenorrhagiaSignal: Bool = false,
        latestPbacTotal: Int? = nil,
        pbacHeavyBleedContext: String? = nil,
        pbacMenorrhagiaNearMenarche: Bool? = false,
        pregnancySignalWithIud: Bool = false,
        clinicalCoOccurrence: ClinicalCoOccurrence? = nil
    ) {
        self.hasData = hasData
        self.cycleLength = cycleLength
        self.periodLength = periodLength
        self.cycleLengthMeasured = cycleLengthMeasured
        self.periodLengthMeasured = periodLengthMeasured
        self.pregnancyDangerSign = pregnancyDangerSign
        self.injectableLate = injectableLate
        self.recentPregnancyEnd = recentPregnancyEnd
        self.noPeriodNote = noPeriodNote
        self.noPeriodAskNote = noPeriodAskNote
        self.emergencyPillLateNote = emergencyPillLateNote
        self.missedDoseNoBleedNote = missedDoseNoBleedNote
        self.bleedAfterLongGap = bleedAfterLongGap
        self.perimenopausePregnancyNote = perimenopausePregnancyNote
        self.postcoitalBleedNote = postcoitalBleedNote
        self.betweenPeriodsBleedNote = betweenPeriodsBleedNote
        self.offPeriodPainNote = offPeriodPainNote
        self.heavyFlowNote = heavyFlowNote
        self.pregnancyEndBleedStarts = pregnancyEndBleedStarts
        self.starts = starts
        self.lens = lens
        self.lastStart = lastStart
        self.nextStart = nextStart
        self.cycleDay = cycleDay
        self.daysToNext = daysToNext
        self.ovulation = ovulation
        self.fertileStart = fertileStart
        self.fertileEnd = fertileEnd
        self.calendarFertileOffsets = calendarFertileOffsets
        self.isOvulationConfirmed = isOvulationConfirmed
        self.ovulationStatus = ovulationStatus
        self.falseWaves = falseWaves
        self.shiftStrength = shiftStrength
        self.mucusCorroboratesShift = mucusCorroboratesShift
        self.mucusPeakDate = mucusPeakDate
        self.lhSurgeDate = lhSurgeDate
        self.fertileWindowMode = fertileWindowMode
        self.bbtLoggedThisCycle = bbtLoggedThisCycle
        self.lowAdherence = lowAdherence
        self.missingDataWarning = missingDataWarning
        self.ovulationPatternNote = ovulationPatternNote
        self.possiblePregnancy = possiblePregnancy
        self.daysSinceShift = daysSinceShift
        self.cycleTrend = cycleTrend
        self.ovulatoryCycles = ovulatoryCycles
        self.priorCycles = priorCycles
        self.predictionPending = predictionPending
        self.predictionEarliest = predictionEarliest
        self.predictionLatest = predictionLatest
        self.pendingTightenedBy = pendingTightenedBy
        self.personalLuteal = personalLuteal
        self.personalLutealRaw = personalLutealRaw
        self.lutealSamples = lutealSamples
        self.avgLuteal = avgLuteal
        self.ovulationEvaluation = ovulationEvaluation
        self.reportLuteal = reportLuteal
        self.trackingGoal = trackingGoal
        self.periodsCount = periodsCount
        self.loggedCount = loggedCount
        self.spottingRuns = spottingRuns
        self.pmsStart = pmsStart
        self.pmsDays = pmsDays
        self.phase = phase
        self.regularity = regularity
        self.regularityStd = regularityStd
        self.confidence = confidence
        self.minCycle = minCycle
        self.maxCycle = maxCycle
        self.unconfirmedSkippedCycles = unconfirmedSkippedCycles
        self.cycleIntervals = cycleIntervals
        self.cycleHistory = cycleHistory
        self.cycles = cycles
        self.symptomPatterns = symptomPatterns
        self.hotFlashNote = hotFlashNote
        self.spottingPatternNote = spottingPatternNote
        self.vaginalSymptomNote = vaginalSymptomNote
        self.painPatternNote = painPatternNote
        self.drspSpans = drspSpans
        self.drspItems = drspItems
        self.isHighlyIrregular = isHighlyIrregular
        self.irregularityReasons = irregularityReasons
        self.cycleLengthBand = cycleLengthBand
        self.cycleStage = cycleStage
        self.developmentallyNormal = developmentallyNormal
        self.bleedEpisodes = bleedEpisodes
        self.postpartumActive = postpartumActive
        self.postpartumSince = postpartumSince
        self.breastfeeding = breastfeeding
        self.lamLikelyEffective = lamLikelyEffective
        self.pregnantActive = pregnantActive
        self.pregnantSince = pregnantSince
        self.predictionsSuspended = predictionsSuspended
        self.unusuallyLongCycle = unusuallyLongCycle
        self.contraception = contraception
        self.contraceptionMethod = contraceptionMethod
        self.contraceptionActive = contraceptionActive
        self.contraceptionSince = contraceptionSince
        self.contraceptionStoppedAt = contraceptionStoppedAt
        self.justStoppedContraception = justStoppedContraception
        self.emergencyContraceptionActive = emergencyContraceptionActive
        self.emergencyContraceptionTakenOn = emergencyContraceptionTakenOn
        self.emergencyContraceptionType = emergencyContraceptionType
        self.missedDoseActive = missedDoseActive
        self.missedDoseManuallyActive = missedDoseManuallyActive
        self.missedDoseLoggedOn = missedDoseLoggedOn
        self.perimenopauseEarlySignal = perimenopauseEarlySignal
        self.perimenopauseLateSignal = perimenopauseLateSignal
        self.perimenopauseSignalDetected = perimenopauseSignalDetected
        self.pbacMenorrhagiaSignal = pbacMenorrhagiaSignal
        self.latestPbacTotal = latestPbacTotal
        self.pbacHeavyBleedContext = pbacHeavyBleedContext
        self.pbacMenorrhagiaNearMenarche = pbacMenorrhagiaNearMenarche
        self.pregnancySignalWithIud = pregnancySignalWithIud
        self.clinicalCoOccurrence = clinicalCoOccurrence
    }
}

// MARK: - CycleEngine Definition

/// Pure, locale-free Swift 6 port of `src/engine.js` and `CycleEngine.kt`.
public enum CycleEngine: Sendable {

    // Typealiases so `CycleEngine.DayEntry`, `CycleEngine.AnalyzeResult`, etc. work identically to Kotlin
    public typealias PbacCounts = Dashtan.PbacCounts
    public typealias PbacClots = Dashtan.PbacClots
    public typealias PbacEntry = Dashtan.PbacEntry
    public typealias PainEntry = Dashtan.PainEntry
    public typealias DischargeEntry = Dashtan.DischargeEntry
    public typealias SexEntry = Dashtan.SexEntry
    public typealias DayEntry = Dashtan.DayEntry
    public typealias ThermalShiftResult = Dashtan.ThermalShiftResult
    public typealias WaliddScore = Dashtan.WaliddScore
    public typealias BleedEpisode = Dashtan.BleedEpisode
    public typealias CycleRow = Dashtan.CycleRow
    public typealias CycleTrend = Dashtan.CycleTrend
    public typealias SymptomPattern = Dashtan.SymptomPattern
    public typealias ContraceptionEpoch = Dashtan.ContraceptionEpoch
    public typealias ContraceptionState = Dashtan.ContraceptionState
    public typealias EmergencyContraceptionEvent = Dashtan.EmergencyContraceptionEvent
    public typealias MissedDoseEvent = Dashtan.MissedDoseEvent
    public typealias ContraceptionEvents = Dashtan.ContraceptionEvents
    public typealias PostpartumEpoch = Dashtan.PostpartumEpoch
    public typealias PostpartumState = Dashtan.PostpartumState
    public typealias PregnancyEpisode = Dashtan.PregnancyEpisode
    public typealias CalendarFertileOffsets = Dashtan.CalendarFertileOffsets
    public typealias OvulationEvaluation = Dashtan.OvulationEvaluation
    public typealias ReportLuteal = Dashtan.ReportLuteal
    public typealias ClinicalCoOccurrence = Dashtan.ClinicalCoOccurrence
    public typealias AnalyzeResult = Dashtan.AnalyzeResult

    public static let SCHEMA_VERSION: Int = 4

    // Clinical and algorithmic constants
    public static let POP_LUTEAL_DEFAULT: Int = jsRound(11.8) // 12 (Mitake 2023, Sensiplan firstHigh-anchored)
    public static let POP_LUTEAL_CALENDAR: Int = 14
    public static let MIN_LUTEAL_OBS_FOR_PERSONALIZATION: Int = 3
    public static let LUTEAL_SHRINKAGE_K: Double = (3.0 * 3.0) / (2.8 * 2.8)
    public static let CONFORMAL_TARGET_COVERAGE: Double = 0.8
    public static let CONFORMAL_MIN_RESIDUALS: Int = 8

    public static let INJECTABLE_LAPSE_DAYS: Int = 112
    public static let INJECTABLE_LATE_THRESHOLD_DAYS: Int = 105
    /// A floor, not the end: it lasts until her next period starts (engine.js 2026-12-23, E8).
    public static let EC_EFFECT_WINDOW_DAYS: Int = 7
    // Bleed classification and irregularity limits (engine.js 2026-12-23, provenance §AK).
    private static let MIN_ON_SCHEDULE_PERIOD_DAYS = 2
    private static let ON_SCHEDULE_TOLERANCE_DAYS = 7
    private static let FIGO_SHORTEST_CYCLE_DAYS = 24
    private static let COLD_START_SPOTTING_MAX_DAYS = 2
    private static let MAX_AVERAGED_CYCLE_DAYS = 120
    private static let VERY_LONG_CYCLE_DAYS = 90
    private static let FIRST_YEAR_DAYS = 365
    private static let VARIABILITY_WINDOW_CYCLES = 12
    private static let PERIMENOPAUSE_RECURRENCE_CYCLES = 10
    public static let MISSED_DOSE_WINDOW_DAYS: Int = 7
    public static let DEVELOPMENTAL_DAY_SPAN: Int = 1095
    public static let MENARCHE_HMB_WINDOW_DAYS: Int = 730

    public static let ASSUMED_MENARCHE_AGE: Double = 12.5
    public static let FIGO_VARBAND_YOUNG_ADULT: Int = 9
    public static let FIGO_VARBAND_ESTABLISHED: Int = 7
    public static let FIGO_VARBAND_LATE: Int = 9

    public static let PBAC_MENORRHAGIA_THRESHOLD: Int = 100

    public static let HORMONAL_CONTRACEPTION_METHODS: Set<String> = ["shortActing", "larc", "injectable"]
    public static let DOSED_CONTRACEPTION_METHODS: Set<String> = ["shortActing", "injectable"]
    public static let ESTIMATE_WINDOW_GOALS: Set<String> = ["track", "conceive"]

    public static let VAGINAL_SYMPTOM_IDS: [String] = ["vaginal_burning", "vaginal_itching", "vaginal_dryness"]
    public static let SYMPTOMS_EXCLUDED_FROM_PATTERN_CLASSIFIER: Set<String> = Set(["ovulation_pain"]).union(VAGINAL_SYMPTOM_IDS)

    private static let SYMPTOM_CANON: [String: String] = [
        "pp_cramps": "cramps",
        "pp_stomach": "stomach",
        "pp_pelvic_heavy": "pelvic_heavy",
        "pp_bloating": "bloating",
        "pp_digestive": "digestive",
        "pp_fatigue": "fatigue",
        "pp_headache": "headache",
        "pp_backache": "backache",
        "pp_breast_tender": "breast_tender",
        "pp_dizziness": "dizziness",
        "pp_brainfog": "brainfog",
        "pp_mood": "mood_swings"
    ]

    private static let FLOW_RANK: [String: Int] = ["spotting": 0, "light": 1, "medium": 2, "heavy": 3]
    /// engine.js MUCUS_GRADE: moist (Sensiplan f, felt not seen; 2026-12-05) is the lowest grade.
    private static let MUCUS_GRADE: [String: Int] = ["moist": 1, "sticky": 2, "creamy": 3, "eggwhite": 4]

    // MARK: - Pure Helper Functions

    /// JavaScript-style half-up rounding: `Int(floor(x + 0.5))`
    public static func jsRound(_ x: Double) -> Int {
        Int(floor(x + 0.5))
    }

    public static func median(_ arr: [Int]) -> Double? {
        if arr.isEmpty { return nil }
        let s = arr.sorted()
        let m = s.count / 2
        return s.count % 2 == 1 ? Double(s[m]) : Double(s[m - 1] + s[m]) / 2.0
    }

    public static func canonSym(_ id: String) -> String {
        SYMPTOM_CANON[id] ?? id
    }

    public static func suppressesOvulation(_ method: String?) -> Bool {
        guard let method = method else { return false }
        return HORMONAL_CONTRACEPTION_METHODS.contains(method)
    }

    public static func hasMissableDose(_ method: String?) -> Bool {
        guard let method = method else { return false }
        return DOSED_CONTRACEPTION_METHODS.contains(method)
    }

    public static func pbacDayScore(_ pbac: PbacEntry?) -> Int {
        guard let pbac = pbac else { return 0 }
        return pbac.pads.light * 1 + pbac.pads.moderate * 5 + pbac.pads.soaked * 20 +
            pbac.tampons.light * 1 + pbac.tampons.moderate * 5 + pbac.tampons.soaked * 10 +
            pbac.clots.small * 1 + pbac.clots.large * 5 +
            pbac.flooding * 5
    }

    public static func pbacDayScore(_ entry: DayEntry?) -> Int? {
        guard let pbac = entry?.pbac else { return nil }
        let s = pbacDayScore(pbac)
        return s > 0 ? s : nil
    }

    public static func lutealSD(_ lutealObs: [Int], cycleLength: Int) -> Double {
        let priorSD: Double
        if cycleLength <= 24 {
            priorSD = 1.8
        } else if cycleLength >= 35 {
            priorSD = 2.4
        } else {
            priorSD = 1.6
        }
        if lutealObs.isEmpty { return priorSD }
        let mean = Double(lutealObs.reduce(0, +)) / Double(lutealObs.count)
        let variance = lutealObs.reduce(0.0) { acc, v in acc + pow(Double(v) - mean, 2.0) } / Double(lutealObs.count)
        let sampleSD = sqrt(variance)
        let w = Double(lutealObs.count) / (Double(lutealObs.count) + 3.0)
        return w * sampleSD + (1.0 - w) * priorSD
    }

    public static func conformalQuantile(_ residuals: [Double], coverage: Double = CONFORMAL_TARGET_COVERAGE) -> Double? {
        if residuals.isEmpty { return nil }
        let sorted = residuals.sorted()
        let n = sorted.count
        let rank = min(n, max(1, Int(ceil(Double(n + 1) * coverage))))
        return sorted[rank - 1]
    }

    public static func shrunkPersonalLuteal(_ obs: [Int]) -> Int {
        if obs.count < MIN_LUTEAL_OBS_FOR_PERSONALIZATION { return POP_LUTEAL_DEFAULT }
        guard let med = median(obs) else { return POP_LUTEAL_DEFAULT }
        let w = Double(obs.count) / (Double(obs.count) + LUTEAL_SHRINKAGE_K)
        return jsRound(w * med + (1.0 - w) * Double(POP_LUTEAL_DEFAULT))
    }

    public static func classificationLuteal(_ obs: [Int]) -> Int {
        max(6, min(17, shrunkPersonalLuteal(obs)))
    }

    public static func fertileWindowModeFor(
        trackingGoal: String,
        intents: [String]? = nil,
        missedDoseActive: Bool = false,
        emergencyContraceptionActive: Bool = false
    ) -> String {
        let avoids = !ESTIMATE_WINDOW_GOALS.contains(trackingGoal) ||
            (intents != nil && intents!.contains("avoid")) ||
            missedDoseActive ||
            emergencyContraceptionActive
        return avoids ? "conservative" : "estimate"
    }

    public static func lastPeakMucusOnOrBefore(
        days: [String: DayEntry],
        cycleStart: String,
        endISO: String
    ) -> String? {
        var peak: String? = nil
        var sd = cycleStart
        while DateCore.diff(sd, endISO) >= 0 {
            if days[sd]?.mucus == "eggwhite" { peak = sd }
            sd = DateCore.addISO(sd, 1)
        }
        return peak
    }

    public static func detectThermalShift(
        days: [String: DayEntry],
        start: String,
        end: String
    ) -> ThermalShiftResult? {
        struct Reading {
            let date: String
            let temp: Double
        }
        var reads: [Reading] = []
        var d = start
        while d < end {
            if let dd = days[d] {
                let disturbed = !dd.disturbances.isEmpty || dd.hormonalContraception
                if let temp = dd.bbt, !disturbed {
                    reads.append(Reading(date: d, temp: temp))
                }
            }
            d = DateCore.addISO(d, 1)
        }
        if reads.count < 6 { return nil }

        for i in 3..<reads.count {
            let baselineSlice = reads[max(0, i - 6)..<i]
            let baseline = baselineSlice.filter { DateCore.diff($0.date, reads[i].date) <= 12 }
            if baseline.count < 3 { continue }
            guard let cover = baseline.map({ $0.temp }).max() else { continue }
            let baseWeak = baseline.count < 6
            let a = reads[i]
            let b: Reading? = (i + 1 < reads.count) ? reads[i + 1] : nil
            let c: Reading? = (i + 2 < reads.count) ? reads[i + 2] : nil
            let e: Reading? = (i + 3 < reads.count) ? reads[i + 3] : nil

            // Standard rule + Exception 1
            if let b = b, let c = c,
               a.temp > cover && b.temp > cover && c.temp > cover && DateCore.diff(a.date, c.date) <= 5 {
                if c.temp >= cover + 0.2 {
                    return ThermalShiftResult(
                        shiftConfirmedOn: c.date,
                        ovulationDate: DateCore.addISO(a.date, -1),
                        strength: baseWeak ? "weak" : "clear",
                        coverline: cover,
                        firstHigh: a.date,
                        rule: "standard",
                        baselineDates: baseline.map { $0.date }
                    )
                }
                if !baseWeak, let e = e, e.temp > cover && DateCore.diff(a.date, e.date) <= 6 {
                    return ThermalShiftResult(
                        shiftConfirmedOn: e.date,
                        ovulationDate: DateCore.addISO(a.date, -1),
                        strength: "weak",
                        coverline: cover,
                        firstHigh: a.date,
                        rule: "lowThirdValue",
                        baselineDates: baseline.map { $0.date }
                    )
                }
            }

            // Exception 2: transient drop. Only the 2nd or 3rd reading may dip, and the 4th must itself be
            // at least 0.2 above the coverline (engine.js, 2026-12-22).
            if !baseWeak, let b = b, let c = c, let e = e,
               a.temp > cover && DateCore.diff(a.date, e.date) <= 6 {
                let dips = [b, c].filter { $0.temp <= cover }.count
                if dips == 1 && e.temp >= cover + 0.2 {
                    return ThermalShiftResult(
                        shiftConfirmedOn: e.date,
                        ovulationDate: DateCore.addISO(a.date, -1),
                        strength: "weak",
                        coverline: cover,
                        firstHigh: a.date,
                        rule: "transientDrop",
                        baselineDates: baseline.map { $0.date }
                    )
                }
            }
        }
        return nil
    }

    public static func figoVarBand(
        menarcheApprox: String?,
        referenceDateISO: String,
        developmentallyNormal: Bool
    ) -> Int {
        guard let menarcheApprox = menarcheApprox else {
            return developmentallyNormal ? FIGO_VARBAND_YOUNG_ADULT : FIGO_VARBAND_ESTABLISHED
        }
        let yearsSinceMenarche = Double(DateCore.diff("\(menarcheApprox)-01", referenceDateISO)) / 365.25
        let estimatedAge = ASSUMED_MENARCHE_AGE + yearsSinceMenarche
        if estimatedAge <= 25.0 {
            return FIGO_VARBAND_YOUNG_ADULT
        } else if estimatedAge <= 41.0 {
            return FIGO_VARBAND_ESTABLISHED
        } else {
            return FIGO_VARBAND_LATE
        }
    }

    /// Per interval, the multiple k (2 or 3) of her median it sits near, or 0 (engine.js, 2026-10-28).
    public static func detectSkippedIntervals(
        _ intervals: [Int],
        minIntervals: Int = 4,
        toleranceRatio: Double = 0.15
    ) -> [Int] {
        if intervals.count < minIntervals { return intervals.map { _ in 0 } }
        guard let med = median(intervals), med != 0.0 else { return intervals.map { _ in 0 } }
        return intervals.map { v in
            [2, 3].first { k in
                let target = Double(k) * med
                return abs(Double(v) - target) <= toleranceRatio * target
            } ?? 0
        }
    }

    public static func waliddFor(days: [String: DayEntry], episode: BleedEpisode) -> WaliddScore? {
        let siteMap: [String: String] = [
            "lower_abdomen": "lowerAbdomen",
            "pelvic": "lowerAbdomen",
            "lower_back": "lumbar"
        ]
        var painDays = 0
        var maxSeverity = 0
        var stoppedDays = 0
        var anyLimited = false
        var impactAnswered = false
        var locationAnswered = false
        var sites = Set<String>()

        var iso = DateCore.addISO(episode.start, -1)
        while iso <= episode.end {
            if let pain = days[iso]?.pain {
                if let imp = pain.impact {
                    impactAnswered = true
                    if imp == "stopped" { stoppedDays += 1 }
                    if imp == "limited" { anyLimited = true }
                }
                if let sev = pain.severity {
                    painDays += 1
                    maxSeverity = max(maxSeverity, sev)
                    if let loc = pain.location {
                        locationAnswered = true
                        if let mapped = siteMap[loc] { sites.insert(mapped) }
                    }
                }
            }
            iso = DateCore.addISO(iso, 1)
        }
        if painDays == 0 { return nil }
        let w: Int
        if stoppedDays >= 2 {
            w = 3
        } else if stoppedDays == 1 {
            w = 2
        } else if anyLimited {
            w = 1
        } else {
            w = 0
        }
        let l = sites.count
        let i = maxSeverity
        let d: Int
        if painDays >= 5 {
            d = 3
        } else if painDays >= 3 {
            d = 2
        } else {
            d = 1
        }
        var missing: [String] = []
        if !impactAnswered { missing.append("w") }
        if !locationAnswered { missing.append("l") }
        return WaliddScore(score: w + l + i + d, w: w, l: l, i: i, d: d, missing: missing)
    }

    public static func ovulationEvidenceFor(
        days: [String: DayEntry],
        start: String,
        nextStart: String
    ) -> [String] {
        var evidence: [String] = []
        if detectThermalShift(days: days, start: start, end: nextStart) != nil {
            evidence.append("bbt")
        }
        var lh = false
        var mucus = false
        var iso = start
        while iso < nextStart {
            if let dd = days[iso] {
                if dd.lh == "peak" || dd.lh == "positive" { lh = true }
                if dd.mucus == "eggwhite" { mucus = true }
            }
            iso = DateCore.addISO(iso, 1)
        }
        if lh { evidence.append("lh") }
        if mucus { evidence.append("mucus") }
        return evidence
    }

    private static func contraceptionActiveInfo(
        method: String?,
        since: String?,
        stoppedAtRaw: String?,
        t: String
    ) -> (stoppedAt: String?, active: Bool) {
        var stoppedAt = stoppedAtRaw
        if method == "injectable", let since = since, stoppedAt == nil {
            let lapseDate = DateCore.addISO(since, INJECTABLE_LAPSE_DAYS)
            if DateCore.diff(lapseDate, t) >= 0 {
                stoppedAt = lapseDate
            }
        }
        let active = method != nil && stoppedAt == nil
        return (stoppedAt, active)
    }

    private static func emergencyContraceptionActiveFor(_ ec: EmergencyContraceptionEvent?, t: String, starts: [String] = []) -> Bool {
        guard let takenOn = ec?.takenOn else { return false }
        let d = DateCore.diff(takenOn, t)
        if d < 0 { return false }
        return d <= EC_EFFECT_WINDOW_DAYS || !starts.contains { $0 > takenOn }
    }

    private static func missedDoseActiveFor(
        method: String?,
        contraceptionActive: Bool,
        missedDose: MissedDoseEvent?,
        t: String,
        contraceptionSince: String? = nil
    ) -> (active: Bool, manuallyActive: Bool) {
        if !contraceptionActive || !hasMissableDose(method) {
            return (false, false)
        }
        if let loggedOn = missedDose?.loggedOn,
           (0...MISSED_DOSE_WINDOW_DAYS).contains(DateCore.diff(loggedOn, t)) {
            return (true, true)
        }
        if method == "injectable", let since = contraceptionSince {
            let daysSince = DateCore.diff(since, t)
            if daysSince > INJECTABLE_LATE_THRESHOLD_DAYS && daysSince < INJECTABLE_LAPSE_DAYS {
                return (true, false)
            }
        }
        return (false, false)
    }

    // MARK: - Main Clinical Engine: analyze()

    public struct PremenstrualWindowRequest: Sendable {
        public var days: [String: DayEntry]
        public var episode: BleedEpisode
        public var previousEpisode: BleedEpisode?
        public var personalLutealClassification: Int
        public var havePersonalLuteal: Bool

        public init(
            days: [String: DayEntry],
            episode: BleedEpisode,
            previousEpisode: BleedEpisode? = nil,
            personalLutealClassification: Int = POP_LUTEAL_DEFAULT,
            havePersonalLuteal: Bool = false
        ) {
            self.days = days
            self.episode = episode
            self.previousEpisode = previousEpisode
            self.personalLutealClassification = personalLutealClassification
            self.havePersonalLuteal = havePersonalLuteal
        }
    }

    public static func computePremenstrualWindow(_ request: PremenstrualWindowRequest) -> (String, String) {
        computePremenstrualWindow(
            days: request.days,
            episode: request.episode,
            previousEpisode: request.previousEpisode,
            personalLutealClassification: request.personalLutealClassification,
            havePersonalLuteal: request.havePersonalLuteal
        )
    }

    public static func computePremenstrualWindow(
        days: [String: DayEntry],
        episode: BleedEpisode,
        previousEpisode: BleedEpisode?,
        personalLutealClassification: Int,
        havePersonalLuteal: Bool
    ) -> (String, String) {
        let cycleShift: ThermalShiftResult?
        if let prev = previousEpisode {
            cycleShift = detectThermalShift(days: days, start: prev.start, end: episode.start)
        } else {
            cycleShift = nil
        }
        var premA: String
        if let sh = cycleShift, DateCore.diff(sh.firstHigh, episode.start) >= 1 {
            premA = sh.firstHigh
        } else if havePersonalLuteal {
            premA = DateCore.addISO(episode.start, -(personalLutealClassification - 1))
        } else {
            premA = DateCore.addISO(episode.start, -7)
        }
        if let prev = previousEpisode {
            let lo = DateCore.addISO(prev.end, 1)
            if DateCore.diff(premA, lo) > 0 {
                premA = lo
            }
        }
        return (premA, DateCore.addISO(episode.start, 1))
    }

    public struct AnalyzeRequest: Sendable {
        public var days: [String: DayEntry]
        public var trackingGoal: String
        public var cycleStage: String?
        public var perimenopauseFlag: Bool
        public var postpartum: PostpartumState?
        public var pregnantSince: String?
        public var contraceptionState: ContraceptionState?
        public var contraceptionEvents: ContraceptionEvents?
        public var menarcheApprox: String?
        public var pregnancyHistory: [PregnancyEpisode]?
        public var intents: [String]?

        public init(
            days: [String: DayEntry],
            trackingGoal: String = "track",
            cycleStage: String? = nil,
            perimenopauseFlag: Bool = false,
            postpartum: PostpartumState? = nil,
            pregnantSince: String? = nil,
            contraceptionState: ContraceptionState? = nil,
            contraceptionEvents: ContraceptionEvents? = nil,
            menarcheApprox: String? = nil,
            pregnancyHistory: [PregnancyEpisode]? = nil,
            intents: [String]? = nil
        ) {
            self.days = days
            self.trackingGoal = trackingGoal
            self.cycleStage = cycleStage
            self.perimenopauseFlag = perimenopauseFlag
            self.postpartum = postpartum
            self.pregnantSince = pregnantSince
            self.contraceptionState = contraceptionState
            self.contraceptionEvents = contraceptionEvents
            self.menarcheApprox = menarcheApprox
            self.pregnancyHistory = pregnancyHistory
            self.intents = intents
        }
    }

    public static func analyze(_ request: AnalyzeRequest) -> AnalyzeResult {
        analyze(
            days: request.days,
            trackingGoal: request.trackingGoal,
            cycleStage: request.cycleStage,
            perimenopauseFlag: request.perimenopauseFlag,
            postpartum: request.postpartum,
            pregnantSince: request.pregnantSince,
            contraceptionState: request.contraceptionState,
            contraceptionEvents: request.contraceptionEvents,
            menarcheApprox: request.menarcheApprox,
            pregnancyHistory: request.pregnancyHistory,
            intents: request.intents
        )
    }

    public static func analyze(
        days: [String: DayEntry],
        trackingGoal: String = "track",
        cycleStage: String? = nil,
        perimenopauseFlag: Bool = false,
        postpartum: PostpartumState? = nil,
        pregnantSince: String? = nil,
        contraceptionState: ContraceptionState? = nil,
        contraceptionEvents: ContraceptionEvents? = nil,
        menarcheApprox: String? = nil,
        pregnancyHistory: [PregnancyEpisode]? = nil,
        intents: [String]? = nil
    ) -> AnalyzeResult {
        let pregnancyEpisodes = Array(
            (pregnancyHistory ?? [])
                .filter { DateCore.isValidIsoDate($0.since) && DateCore.isValidIsoDate($0.endedOn) && $0.endedOn >= $0.since }
                .suffix(24)
        )
        let postpartumSince = postpartum?.since
        let exclusivelyBreastfeeding = postpartum?.breastfeeding ?? false
        let postpartumHistory = postpartum?.history ?? []

        // A method stopped on or before the day it started was never used (a mis-tap): ignore it,
        // current episode and history alike. Port of engine.js isUnusedContraceptionEpisode (2026-11-29).
        var currentUnused = false
        if let since = contraceptionState?.since, let stopped = contraceptionState?.stoppedAt, stopped <= since { currentUnused = true }
        let contraceptionMethod = currentUnused ? nil : contraceptionState?.method
        let contraceptionSince = currentUnused ? nil : contraceptionState?.since
        let contraceptionStoppedAtRaw = currentUnused ? nil : contraceptionState?.stoppedAt
        let contraceptionHistory = (contraceptionState?.history ?? []).filter { $0.stoppedAt > $0.since }

        let emergencyContraception = contraceptionEvents?.emergencyContraception
        let missedDose = contraceptionEvents?.missedDose

        let all = days.keys.filter { days[$0]?.flow != nil }.sorted()
        let t0 = DateCore.todayISO()
        let recentPregnancyEnd = DrspAndMrsEngine.recentPregnancyEndFor(
            episodes: pregnancyEpisodes,
            pregnantSince: pregnantSince,
            postpartumSince: postpartumSince,
            today: t0
        )

        if all.isEmpty {
            let (stoppedAt0, contraceptionActive0) = contraceptionActiveInfo(
                method: contraceptionMethod,
                since: contraceptionSince,
                stoppedAtRaw: contraceptionStoppedAtRaw,
                t: t0
            )
            let ecActive0 = emergencyContraceptionActiveFor(emergencyContraception, t: t0)
            let (missedActive0, missedManual0) = missedDoseActiveFor(
                method: contraceptionMethod,
                contraceptionActive: contraceptionActive0,
                missedDose: missedDose,
                t: t0,
                contraceptionSince: contraceptionSince
            )
            let developmentallyNormal0 = cycleStage == "new" &&
                (menarcheApprox == nil || DateCore.diff("\(menarcheApprox!)-01", t0) < DEVELOPMENTAL_DAY_SPAN)

            return AnalyzeResult(
                hasData: false,
                cycleLength: 28,
                periodLength: 5,
                cycleLengthMeasured: false,
                periodLengthMeasured: false,
                pregnancyDangerSign: DrspAndMrsEngine.pregnancyDangerSignFor(days: days, pregnant: pregnantSince != nil, t: t0),
                injectableLate: DrspAndMrsEngine.injectableLateFor(method: contraceptionMethod, since: contraceptionSince, stoppedAtRaw: contraceptionStoppedAtRaw, t: t0),
                recentPregnancyEnd: recentPregnancyEnd,
                noPeriodNote: nil,
                bleedAfterLongGap: nil,
                postcoitalBleedNote: nil,
                offPeriodPainNote: nil,
                heavyFlowNote: nil,
                pregnancyEndBleedStarts: [],
                starts: [],
                mucusCorroboratesShift: nil,
                mucusPeakDate: nil,
                lhSurgeDate: nil,
                fertileWindowMode: fertileWindowModeFor(
                    trackingGoal: trackingGoal,
                    intents: intents,
                    missedDoseActive: missedActive0,
                    emergencyContraceptionActive: ecActive0
                ),
                trackingGoal: trackingGoal,
                loggedCount: 0,
                pmsStart: nil,
                pmsDays: 5,
                regularity: "unknown",
                regularityStd: nil,
                isHighlyIrregular: false,
                irregularityReasons: [],
                cycleStage: cycleStage,
                developmentallyNormal: developmentallyNormal0,
                bleedEpisodes: [],
                postpartumActive: false,
                // Echoed like pregnantSince (engine.js, 2026-11-29): the 365-day drift check reads it.
                postpartumSince: postpartumSince,
                breastfeeding: exclusivelyBreastfeeding,
                lamLikelyEffective: nil,
                pregnantActive: pregnantSince != nil,
                pregnantSince: pregnantSince,
                predictionsSuspended: pregnantSince != nil,
                unusuallyLongCycle: false,
                contraception: contraceptionActive0 && suppressesOvulation(contraceptionMethod),
                contraceptionMethod: contraceptionMethod,
                contraceptionActive: contraceptionActive0,
                contraceptionSince: contraceptionSince,
                contraceptionStoppedAt: stoppedAt0,
                justStoppedContraception: false,
                emergencyContraceptionActive: ecActive0,
                emergencyContraceptionTakenOn: emergencyContraception?.takenOn,
                emergencyContraceptionType: emergencyContraception?.type,
                missedDoseActive: missedActive0,
                missedDoseManuallyActive: missedManual0,
                missedDoseLoggedOn: missedDose?.loggedOn,
                pbacMenorrhagiaSignal: false,
                latestPbacTotal: nil,
                pbacHeavyBleedContext: nil,
                pbacMenorrhagiaNearMenarche: false
            )
        }

        // 1. Cluster contiguous flow days into rawRuns, then merge across 1-day gap if flow tier matches
        var rawRuns: [[String]] = []
        var cur: [String] = [all[0]]
        for i in 1..<all.count {
            if DateCore.diff(all[i - 1], all[i]) <= 1 {
                cur.append(all[i])
            } else {
                rawRuns.append(cur)
                cur = [all[i]]
            }
        }
        rawRuns.append(cur)

        func clusterMaxRank(_ cl: [String]) -> Int {
            cl.map { FLOW_RANK[days[$0]?.flow ?? ""] ?? 0 }.max() ?? 0
        }

        var runs: [[String]] = []
        for cl in rawRuns {
            if let prev = runs.last, let prevLast = prev.last, let clFirst = cl.first {
                let gap = DateCore.diff(prevLast, clFirst)
                if gap <= 2 && ((clusterMaxRank(prev) <= 1) == (clusterMaxRank(cl) <= 1)) {
                    runs[runs.count - 1].append(contentsOf: cl)
                    continue
                }
            }
            runs.append(cl)
        }

        func runHasRealFlow(_ run: [String]) -> Bool {
            run.contains { d in
                guard let f = days[d]?.flow else { return false }
                return f == "light" || f == "medium" || f == "heavy"
            }
        }

        let premenstrualSpottingMinDays = 2
        var rIdx = 0
        while rIdx < runs.count {
            let run = runs[rIdx]
            var lead = 0
            while lead < run.count && days[run[lead]]?.flow == "spotting" {
                lead += 1
            }
            if lead >= premenstrualSpottingMinDays && lead < run.count {
                let tail = Array(run[lead..<run.count])
                if runHasRealFlow(tail) {
                    let head = Array(run[0..<lead])
                    runs[rIdx] = head
                    runs.insert(tail, at: rIdx + 1)
                    rIdx += 1
                }
            }
            rIdx += 1
        }

        func runFertileSignal(_ run: [String]) -> Bool {
            func hit(_ iso: String) -> Bool {
                guard let dd = days[iso] else { return false }
                return dd.mucus == "eggwhite" || dd.lh == "peak" || dd.lh == "positive"
            }
            return run.contains { d in
                hit(d) || hit(DateCore.addISO(d, -1)) || hit(DateCore.addISO(d, 1))
            }
        }

        let precursorLookahead = 3
        func followedByRealFlowSoon(_ idx: Int, _ runEnd: String) -> Bool {
            guard idx + 1 < runs.count else { return false }
            let nextRun = runs[idx + 1]
            guard let nextFirst = nextRun.first else { return false }
            return DateCore.diff(runEnd, nextFirst) <= precursorLookahead && runHasRealFlow(nextRun)
        }

        func nextRunIsHeavier(_ idx: Int) -> Bool {
            idx + 1 < runs.count && clusterMaxRank(runs[idx + 1]) >= 2
        }

        func classifyRuns(_ personalLutealGuess: Int) -> [BleedEpisode] {
            struct Anchor {
                let nearExpectedMenses: Bool
                let nearOvulation: Bool
            }

            func anchorFor(_ idx: Int, _ start: String, _ lastAcceptedStart: String?) -> Anchor? {
                guard let lastAcceptedStart = lastAcceptedStart else { return nil }
                let nextRunStart: String? = (idx + 1 < runs.count) ? runs[idx + 1].first : nil
                let boundEnd = nextRunStart ?? DateCore.addISO(DateCore.todayISO(), 1)
                guard let shift = detectThermalShift(days: days, start: lastAcceptedStart, end: boundEnd) else {
                    return nil
                }
                let expectedMenses = DateCore.addISO(shift.firstHigh, personalLutealGuess)
                return Anchor(
                    nearExpectedMenses: abs(DateCore.diff(expectedMenses, start)) <= 3,
                    nearOvulation: abs(DateCore.diff(shift.ovulationDate, start)) <= 2
                )
            }

            var eps: [BleedEpisode] = []
            var lastAcceptedStart: String? = nil
            var acceptedLens: [Int] = []
            var acceptedGaps: [Int] = []

            for idx in runs.indices {
                let run = runs[idx]
                let start = run[0]
                let end = run[run.count - 1]
                let len = DateCore.diff(start, end) + 1
                let manualExclude = run.contains { days[$0]?.notPeriod == true }
                let hasReal = runHasRealFlow(run)
                let maxRank = clusterMaxRank(run)
                var classification: String
                var reason: String

                if run.contains(where: { days[$0]?.isPeriod == true }) {
                    // Her own answer beats every rule below (E3).
                    classification = "period"
                    reason = "confirmed"
                } else if !hasReal {
                    classification = "spotting"
                    var refined: String? = nil
                    let anchor = anchorFor(idx, start, lastAcceptedStart)
                    if let anchor = anchor, anchor.nearExpectedMenses {
                        if followedByRealFlowSoon(idx, end) { refined = "premenstrual-precursor" }
                    } else if let anchor = anchor, anchor.nearOvulation {
                        refined = "ovulation-anchored"
                    } else if runFertileSignal(run) {
                        refined = "fertile-signal"
                    } else if followedByRealFlowSoon(idx, end) {
                        refined = "premenstrual-precursor"
                    }
                    reason = refined ?? "spotting-only"
                } else if manualExclude {
                    classification = "spotting"
                    reason = "manual"
                } else {
                    let lightOnly = maxRank <= 1
                    var decided = false
                    classification = "period"
                    reason = "flow"
                    if lightOnly && lastAcceptedStart != nil {
                        if let anchor = anchorFor(idx, start, lastAcceptedStart) {
                            if anchor.nearExpectedMenses {
                                if followedByRealFlowSoon(idx, end) {
                                    classification = "spotting"
                                    reason = "premenstrual-precursor"
                                    decided = true
                                } else {
                                    classification = "period"
                                    reason = "luteal-anchored"
                                    decided = true
                                }
                            } else if anchor.nearOvulation {
                                classification = "spotting"
                                reason = "ovulation-anchored"
                                decided = true
                            }
                        }
                    }
                    if !decided {
                        let corroborated = lightOnly && runFertileSignal(run)
                        let baseline = median(acceptedLens)
                        // In-progress run: its length is not known yet (port of the PWA fix, 2026-11-03).
                        let ongoing = end >= DateCore.addISO(DateCore.todayISO(), -1)
                        var tooSoon = false
                        if let last = lastAcceptedStart, let shortest = acceptedGaps.min() {
                            tooSoon = DateCore.diff(last, start) < shortest
                        }
                        let lengthUnknown = ongoing && baseline != nil && !tooSoon
                        // A shorter, lighter period that arrives when her period is due IS her period (E3).
                        let earliestDue = median(acceptedGaps).map { $0 - Double(ON_SCHEDULE_TOLERANCE_DAYS) } ?? Double(FIGO_SHORTEST_CYCLE_DAYS)
                        let gapSinceLast = lastAcceptedStart.map { Double(DateCore.diff($0, start)) }
                        let onSchedule = len >= MIN_ON_SCHEDULE_PERIOD_DAYS && (gapSinceLast.map { $0 >= earliestDue } ?? false)
                        // Two light days before a new user's first real flow are not her first period (E11).
                        let coldStartSpotting = len <= 1
                            || (len <= COLD_START_SPOTTING_MAX_DAYS && nextRunIsHeavier(idx) && !followedByRealFlowSoon(idx, end))
                        let shorterThanUsual = baseline.map { Double(len) < $0 && !onSchedule }
                        let brief = lengthUnknown ? false : (shorterThanUsual ?? coldStartSpotting)
                        if lightOnly && (brief || corroborated) {
                            classification = "spotting"
                            if corroborated {
                                reason = "fertile-signal"
                            } else if baseline != nil {
                                reason = "personal-baseline"
                            } else {
                                reason = "personal-baseline-coldstart"
                            }
                        } else if lightOnly && followedByRealFlowSoon(idx, end) {
                            classification = "spotting"
                            reason = "premenstrual-precursor"
                        } else {
                            classification = "period"
                            reason = "flow"
                        }
                    }
                }
                if classification == "period" {
                    if let last = lastAcceptedStart { acceptedGaps.append(DateCore.diff(last, start)) }
                    lastAcceptedStart = start
                    acceptedLens.append(len)
                }
                eps.append(
                    BleedEpisode(
                        start: start,
                        end: end,
                        len: len,
                        classification: classification,
                        reason: reason,
                        manual: manualExclude
                    )
                )
            }
            return eps
        }

        func realRunsFrom(_ eps: inout [BleedEpisode]) -> [[String]] {
            var rr: [[String]] = []
            for i in runs.indices where eps[i].classification == "period" {
                rr.append(runs[i])
            }
            if rr.isEmpty {
                rr = runs
                for i in eps.indices {
                    if eps[i].reason != "postpartum-lochia" {
                        eps[i].classification = "period"
                        eps[i].reason = "only-data"
                    }
                }
            }
            return rr
        }

        // shiftCycleCount: intervals with ANY detected shift, before the [7,20] filter. It is
        // ovulatoryCycles (PWA engine.js, 2026-12-16): three confirmed but very short high phases
        // used to read "confirmed 0 times".
        var shiftCycleCount = 0
        func lutealObsFrom(_ startsList: [String]) -> [Int] {
            shiftCycleCount = 0
            if startsList.count < 2 { return [] }
            var obs: [Int] = []
            for i in 1..<startsList.count {
                if let sh = detectThermalShift(days: days, start: startsList[i - 1], end: startsList[i]) {
                    shiftCycleCount += 1
                    let l = DateCore.diff(sh.firstHigh, startsList[i])
                    if (7...20).contains(l) { obs.append(l) }
                }
            }
            return obs
        }

        var bleedEpisodes = classifyRuns(POP_LUTEAL_DEFAULT)
        var realRuns = realRunsFrom(&bleedEpisodes)
        var starts = realRuns.compactMap { $0.first }
        var lutealObs = lutealObsFrom(starts)
        var personalLutealRaw = median(lutealObs)
        var personalLuteal = max(9, min(17, shrunkPersonalLuteal(lutealObs)))
        var personalLutealClassification = classificationLuteal(lutealObs)

        if lutealObs.count >= MIN_LUTEAL_OBS_FOR_PERSONALIZATION {
            bleedEpisodes = classifyRuns(personalLutealClassification)
            realRuns = realRunsFrom(&bleedEpisodes)
            starts = realRuns.compactMap { $0.first }
            lutealObs = lutealObsFrom(starts)
            personalLutealRaw = median(lutealObs)
            personalLuteal = max(9, min(17, shrunkPersonalLuteal(lutealObs)))
            personalLutealClassification = classificationLuteal(lutealObs)
        }

        if let ppSince = postpartumSince {
            let lochiaWindowEnd = DateCore.addISO(ppSince, 42)
            for i in bleedEpisodes.indices {
                if bleedEpisodes[i].start < ppSince { continue }
                if bleedEpisodes[i].start > lochiaWindowEnd { break }
                if bleedEpisodes[i].classification == "period" {
                    bleedEpisodes[i].classification = "spotting"
                    bleedEpisodes[i].reason = "postpartum-lochia"
                }
            }
            realRuns = realRunsFrom(&bleedEpisodes)
            starts = realRuns.compactMap { $0.first }
        }

        for i in bleedEpisodes.indices {
            var total = 0
            var anyLogged = false
            var iso = bleedEpisodes[i].start
            while iso <= bleedEpisodes[i].end {
                if let pbac = days[iso]?.pbac {
                    anyLogged = true
                    total += pbacDayScore(pbac)
                }
                iso = DateCore.addISO(iso, 1)
            }
            bleedEpisodes[i].pbacTotal = anyLogged ? total : nil
            bleedEpisodes[i].pbacPossibleMenorrhagia = anyLogged && total >= PBAC_MENORRHAGIA_THRESHOLD
            bleedEpisodes[i].walidd = bleedEpisodes[i].classification == "period" ? waliddFor(days: days, episode: bleedEpisodes[i]) : nil
        }

        let periodEpsWithPbac = bleedEpisodes.filter { $0.classification == "period" && $0.pbacTotal != nil }
        let latestPbacEpisode = periodEpsWithPbac.last
        let pbacMenorrhagiaSignal = latestPbacEpisode?.pbacPossibleMenorrhagia == true
        let latestPbacTotal = latestPbacEpisode?.pbacTotal
        let pbacMenorrhagiaNearMenarche: Bool?
        if !pbacMenorrhagiaSignal {
            pbacMenorrhagiaNearMenarche = false
        } else if let menarche = menarcheApprox, let ep = latestPbacEpisode {
            let daysSinceMenarche = DateCore.diff("\(menarche)-01", ep.start)
            pbacMenorrhagiaNearMenarche = daysSinceMenarche > -60 && daysSinceMenarche < MENARCHE_HMB_WINDOW_DAYS
        } else {
            pbacMenorrhagiaNearMenarche = nil
        }

        let spottingRuns = bleedEpisodes.filter { $0.classification == "spotting" }.map { $0.start }
        let lens = realRuns.map { DateCore.diff($0[0], $0[$0.count - 1]) + 1 }

        let t = DateCore.todayISO()
        let (contraceptionStoppedAt, contraceptionActive) = contraceptionActiveInfo(
            method: contraceptionMethod,
            since: contraceptionSince,
            stoppedAtRaw: contraceptionStoppedAtRaw,
            t: t
        )
        let pbacHeavyBleedContext: String? = (contraceptionActive && contraceptionMethod == "copperIud") ? "copperIud" : nil

        let contraceptionRecalMap: [String: (Int, Int)] = [
            "shortActing": (2, 60),
            "larc": (2, 90),
            "injectable": (3, 300)
        ]
        let contraceptionRecalStarts: [String] = contraceptionStoppedAt != nil
            ? starts.filter { $0 >= contraceptionStoppedAt! }
            : []

        struct ContraceptionExcl {
            let stoppedAt: String
            let since: String?
            let recalExcludeStarts: Set<String>?
        }

        func buildExcl(_ m: String?, _ s: String?, _ st: String?) -> ContraceptionExcl? {
            guard let st = st, suppressesOvulation(m) else { return nil }
            let recal = (m == "injectable") ? contraceptionRecalMap["injectable"] : nil
            let recalSet: Set<String>?
            if let (cycles, maxDays) = recal {
                recalSet = Set(starts.filter { $0 >= st }.prefix(cycles).filter { DateCore.diff(st, $0) < maxDays })
            } else {
                recalSet = nil
            }
            return ContraceptionExcl(stoppedAt: st, since: s, recalExcludeStarts: recalSet)
        }

        var contraceptionHistoryExclusions = contraceptionHistory.compactMap { buildExcl($0.method, $0.since, $0.stoppedAt) }
        if let currentExcl = buildExcl(contraceptionMethod, contraceptionSince, contraceptionStoppedAt) {
            contraceptionHistoryExclusions.append(currentExcl)
        }

        var postpartumExclusionDates = Set(postpartumHistory.map { $0.since })
        if let ppSince = postpartumSince {
            postpartumExclusionDates.insert(ppSince)
        }

        func isHormonalEraStart(_ ex: ContraceptionExcl, _ start: String) -> Bool {
            guard let since = ex.since else { return false }
            return start >= since && start <= DateCore.addISO(ex.stoppedAt, 7)
        }

        func isPregnancyEndBleedStart(_ ep: PregnancyEpisode, _ start: String) -> Bool {
            start >= ep.since && DateCore.diff(ep.endedOn, start) <= 21
        }

        func isTransitionInterval(_ i: Int) -> Bool {
            let prevS = starts[i - 1]
            let curS = starts[i]
            if postpartumExclusionDates.contains(where: { since in prevS < since && curS >= since }) {
                return true
            }
            if pregnancyEpisodes.contains(where: { ep in (prevS < ep.since && curS >= ep.since) || isPregnancyEndBleedStart(ep, prevS) }) {
                return true
            }
            if contraceptionHistoryExclusions.contains(where: { ex in
                (prevS < ex.stoppedAt && curS >= ex.stoppedAt) ||
                    (ex.recalExcludeStarts?.contains(curS) == true) ||
                    isHormonalEraStart(ex, curS)
            }) {
                return true
            }
            return false
        }

        let pregnancyEndBleedStarts = starts.filter { s in pregnancyEpisodes.contains { isPregnancyEndBleedStart($0, s) } }
        let nonPeriodStarts = Set(
            pregnancyEndBleedStarts + starts.filter { s in
                contraceptionHistoryExclusions.contains { isHormonalEraStart($0, s) }
            }
        )

        var rawIntervals: [Int] = []
        var beyondAverage: [(length: Int, logged: Bool)] = [] // too long for any average (E5): the irregularity check only
        var rawIntervalStarts: [String] = [] // the start of the cycle each interval measures
        if starts.count >= 2 {
            for i in 1..<starts.count {
                if isTransitionInterval(i) { continue }
                let dd = DateCore.diff(starts[i - 1], starts[i])
                if (15...MAX_AVERAGED_CYCLE_DAYS).contains(dd) { rawIntervals.append(dd); rawIntervalStarts.append(starts[i - 1]) }
                else if dd > MAX_AVERAGED_CYCLE_DAYS && i >= starts.count - VARIABILITY_WINDOW_CYCLES {
                    let logged = days[starts[i - 1]]?.noMissedPeriod == true
                        || DrspAndMrsEngine.activeEveryBlock(days, anchor: starts[i - 1], today: starts[i], daysSince: dd)
                    beyondAverage.append((length: dd, logged: logged))
                }
            }
        }
        // One such gap with nothing logged in it proves nothing; two do, and so does one she logged through or confirmed.
        let realLongCycles = beyondAverage.filter { $0.logged || beyondAverage.count >= 2 }.map(\.length)
        // Asked, not decided (engine.js 2026-10-28): her `noMissedPeriod` on the cycle's start returns
        // a skip-looking interval to every statistic; unanswered ones are unconfirmedSkippedCycles.
        let skippedFlags = detectSkippedIntervals(rawIntervals).enumerated().map { (idx, k) in
            days[rawIntervalStarts[idx]]?.noMissedPeriod == true ? 0 : k
        }
        let unconfirmedSkippedCycles = rawIntervals.indices.filter { skippedFlags[$0] > 0 }.map { i in
            SkippedCycle(start: rawIntervalStarts[i], end: DateCore.addISO(rawIntervalStarts[i], rawIntervals[i]),
                         length: rawIntervals[i], multiple: skippedFlags[i])
        }
        let statsIntervals = rawIntervals.enumerated().compactMap { (idx, v) in skippedFlags[idx] > 0 ? nil : v }

        func iqr(_ arr: [Int]) -> [Int] {
            if arr.count < 4 { return arr }
            let s = arr.sorted()
            let q1 = Double(s[s.count / 4])
            let q3 = Double(s[(3 * s.count) / 4])
            let iqrVal = q3 - q1
            return arr.filter { Double($0) >= q1 - 1.5 * iqrVal && Double($0) <= q3 + 1.5 * iqrVal }
        }

        let filtered = iqr(statsIntervals)
        let recent = Array(filtered.suffix(6))

        let developmentalAnchor = menarcheApprox.map { "\($0)-01" } ?? starts.first
        let developmentallyNormal = cycleStage == "new" &&
            (developmentalAnchor == nil || DateCore.diff(developmentalAnchor!, all[all.count - 1]) < DEVELOPMENTAL_DAY_SPAN)

        func loggedHormonalContraceptionDay(_ iso: String) -> Bool {
            if days[iso]?.hormonalContraception == true { return true }
            return suppressesOvulation(contraceptionMethod) &&
                contraceptionSince != nil &&
                iso >= contraceptionSince! &&
                (contraceptionStoppedAt == nil || iso < contraceptionStoppedAt!)
        }

        let contraceptionRecal = contraceptionMethod.flatMap { contraceptionRecalMap[$0] }
        let justStoppedContraception = contraceptionStoppedAt != nil &&
            contraceptionRecal != nil &&
            contraceptionRecalStarts.count < contraceptionRecal!.0 &&
            DateCore.diff(contraceptionStoppedAt!, t) < contraceptionRecal!.1

        let ecTakenOn = emergencyContraception?.takenOn
        let emergencyContraceptionActive = emergencyContraceptionActiveFor(emergencyContraception, t: t, starts: starts)

        let missedDoseLoggedOn = missedDose?.loggedOn
        let (missedDoseActive, missedDoseManuallyActive) = missedDoseActiveFor(
            method: contraceptionMethod,
            contraceptionActive: contraceptionActive,
            missedDose: missedDose,
            t: t,
            contraceptionSince: contraceptionSince
        )

        let irregularitySuppressed = contraceptionActive || justStoppedContraception || emergencyContraceptionActive
        var cycleLength = 28
        var irregularityReasons: [String] = []
        var cycleLengthBand: String? = nil

        if !recent.isEmpty {
            var ws = 0.0
            var vs = 0.0
            for (idx, v) in recent.enumerated() {
                let w = pow(1.5, Double(idx))
                ws += w
                vs += Double(v) * w
            }
            cycleLength = jsRound(vs / ws)
            let irregularLo = developmentallyNormal ? 21 : 24
            let irregularHi = developmentallyNormal ? 45 : 38
            if !irregularitySuppressed && (cycleLength > irregularHi || cycleLength < irregularLo) {
                irregularityReasons.append("length")
            }
            if !irregularitySuppressed {
                if cycleLength < irregularLo {
                    cycleLengthBand = "short"
                } else if cycleLength > irregularHi {
                    cycleLengthBand = "long"
                }
            }
            cycleLength = max(15, min(90, cycleLength))
        }

        var regularityStd: Double? = nil
        if recent.count >= 3 {
            let mean = Double(recent.reduce(0, +)) / Double(recent.count)
            let variance = recent.reduce(0.0) { acc, v in acc + pow(Double(v) - mean, 2.0) } / Double(recent.count)
            regularityStd = sqrt(variance)
        }

        let varRecent = Array(filtered.suffix(12))
        if varRecent.count >= 3, let vMax = varRecent.max(), let vMin = varRecent.min() {
            let cycleRange = vMax - vMin
            let varBand = figoVarBand(menarcheApprox: menarcheApprox, referenceDateISO: t0, developmentallyNormal: developmentallyNormal)
            if !irregularitySuppressed && cycleRange > varBand {
                irregularityReasons.append("variability")
            }
        }
        // The same limit on the UNFILTERED cycles (E1): iqr() drops a minority of long ones before the check above sees them.
        let unfilteredRecent = Array(statsIntervals.suffix(VARIABILITY_WINDOW_CYCLES))
        var exceedsVariabilityLimit = false
        var repeatedOutliers = false
        if unfilteredRecent.count >= 3, let longest = unfilteredRecent.max(), let shortest = unfilteredRecent.min(), let typical = median(unfilteredRecent) {
            let limit = figoVarBand(menarcheApprox: menarcheApprox, referenceDateISO: t0, developmentallyNormal: developmentallyNormal)
            exceedsVariabilityLimit = longest - shortest > limit
            repeatedOutliers = exceedsVariabilityLimit && unfilteredRecent.filter { abs(Double($0) - typical) > Double(limit) }.count >= 2
            if repeatedOutliers && !irregularitySuppressed && !irregularityReasons.contains("variability") { irregularityReasons.append("variability") }
        }
        // One cycle over 90 days counts as irregular from a year after the first period (PCOS guideline 2023; E5).
        let pastFirstYear = menarcheApprox.map { DateCore.diff("\($0)-01", t0) >= FIRST_YEAR_DAYS } ?? !developmentallyNormal
        let allCycles = unfilteredRecent + realLongCycles
        if !irregularitySuppressed && pastFirstYear && irregularityReasons.isEmpty && allCycles.contains(where: { $0 > VERY_LONG_CYCLE_DAYS }) {
            let mostlyLong = (median(allCycles) ?? 0) > 38
            irregularityReasons.append(mostlyLong ? "length" : "variability")
            if mostlyLong { cycleLengthBand = "long" }
        }
        if irregularityReasons.contains("variability") {
            cycleLengthBand = nil
        }
        if rawIntervals.count < 3 && cycleStage == "irregular" && irregularityReasons.isEmpty {
            irregularityReasons.append("onboarding-prior")
        }
        let isHighlyIrregular = !irregularityReasons.isEmpty
        let minCycle = rawIntervals.min() ?? cycleLength
        let maxCycle = statsIntervals.max() ?? rawIntervals.max() ?? cycleLength

        var periodLens: [Int?] = lens.enumerated().map { (i, l) in
            nonPeriodStarts.contains(starts[i]) ? nil : l
        }
        if let lastRun = realRuns.last, let lastRunEnd = lastRun.last {
            if DateCore.diff(lastRunEnd, t) < 2 {
                periodLens = Array(periodLens.dropLast())
            }
        }
        let validLens = Array(periodLens.compactMap { $0 }.filter { (1...12).contains($0) }.suffix(6))
        var periodLength = 5
        if !validLens.isEmpty {
            var ws = 0.0
            var vs = 0.0
            for (i, v) in validLens.enumerated() {
                let w = pow(1.3, Double(i))
                ws += w
                vs += Double(v) * w
            }
            periodLength = max(2, min(10, jsRound(vs / ws)))
        }

        let lastStart = starts[starts.count - 1]
        let cycleDay = max(1, DateCore.diff(lastStart, t) + 1)

        let postpartumStarts: [String] = postpartumSince != nil ? starts.filter { $0 >= postpartumSince! } : []
        let postpartumDayCeilingApplies = !exclusivelyBreastfeeding
        let postpartumActive = postpartumSince != nil &&
            postpartumStarts.count < 3 &&
            (!postpartumDayCeilingApplies || DateCore.diff(postpartumSince!, t) < 365)
        let lamLikelyEffective: Bool? = postpartumSince != nil
            ? (exclusivelyBreastfeeding && DateCore.diff(postpartumSince!, t) < 180 && postpartumStarts.isEmpty)
            : nil

        let pregnantActive = pregnantSince != nil && postpartumSince == nil && DateCore.diff(pregnantSince!, t) < 315
        let predictionsSuspended = postpartumActive || pregnantActive

        var windowOpenDate: String? = nil
        var lastSurgeDate: String? = nil
        var peakMucusDate: String? = nil
        var mucusPeakDate: String? = nil
        var mucusPeakGrade = 0

        for i in 0..<cycleDay {
            let sd = DateCore.addISO(lastStart, i)
            guard let dd = days[sd] else { continue }
            if let m = dd.mucus, m != "dry", windowOpenDate == nil {
                windowOpenDate = sd
            }
            if dd.mucus == "eggwhite" {
                peakMucusDate = sd
            }
            let grade = MUCUS_GRADE[dd.mucus ?? ""] ?? 0
            if grade > 0 && grade >= mucusPeakGrade {
                mucusPeakGrade = grade
                mucusPeakDate = sd
            }
            if dd.lh == "peak" || dd.lh == "positive" {
                lastSurgeDate = sd
                if windowOpenDate == nil { windowOpenDate = sd }
            }
        }

        var contraception = contraceptionActive && suppressesOvulation(contraceptionMethod)
        if !contraception {
            for i in 0..<cycleDay {
                if loggedHormonalContraceptionDay(DateCore.addISO(lastStart, i)) {
                    contraception = true
                    break
                }
            }
        }

        let shift: ThermalShiftResult? = (contraception && !missedDoseActive)
            ? nil
            : detectThermalShift(days: days, start: lastStart, end: DateCore.addISO(t, 1))
        let ovulationConfirmed = shift != nil
        let confirmedOvulation = shift?.ovulationDate
        let shiftStrength = shift?.strength

        var mucusCorroboratesShift: Bool? = nil
        let corroborationPeak: String?
        if let shift = shift {
            corroborationPeak = lastPeakMucusOnOrBefore(days: days, cycleStart: lastStart, endISO: shift.shiftConfirmedOn) ?? peakMucusDate
        } else {
            corroborationPeak = nil
        }
        if let peak = corroborationPeak, let shift = shift {
            mucusCorroboratesShift = abs(DateCore.diff(peak, shift.ovulationDate)) <= 3
        }

        var falseWaves = 0
        var lastCountedWaveDate: String? = nil
        if !contraception {
            for i in 0..<cycleDay {
                let sd = DateCore.addISO(lastStart, i)
                guard let dd = days[sd] else { continue }
                if dd.lh == "peak" || dd.lh == "positive" {
                    if let lastWave = lastCountedWaveDate, DateCore.diff(lastWave, sd) < 5 { continue }
                    let sh = detectThermalShift(days: days, start: sd, end: DateCore.addISO(sd, 7))
                    if sh == nil {
                        falseWaves += 1
                        lastCountedWaveDate = sd
                    }
                }
            }
        }

        let ovulationStatus: String
        if contraception {
            ovulationStatus = "contraception"
        } else if ovulationConfirmed {
            ovulationStatus = "confirmed"
        } else if windowOpenDate != nil {
            ovulationStatus = "pending"
        } else {
            ovulationStatus = "early"
        }

        var bbtLoggedThisCycle = 0
        for i in 0..<cycleDay {
            let sd = DateCore.addISO(lastStart, i)
            if let dd = days[sd], dd.bbt != nil && !(!dd.disturbances.isEmpty || loggedHormonalContraceptionDay(sd)) {
                bbtLoggedThisCycle += 1
            }
        }
        let postMenstrualSpan = max(1, cycleDay - periodLength)
        let lowAdherence = !ovulationConfirmed && !contraception && !predictionsSuspended &&
            cycleDay > periodLength + 3 &&
            bbtLoggedThisCycle < max(3, Int(floor(Double(postMenstrualSpan) * 0.7)))

        func bbtCoverageGood(_ cs: String, _ ce: String) -> Bool {
            let cycLen = DateCore.diff(cs, ce)
            let span = max(1, cycLen - periodLength)
            var bbtDays = 0
            for d in 0..<cycLen {
                let sd = DateCore.addISO(cs, d)
                if let dd = days[sd], dd.bbt != nil && !(!dd.disturbances.isEmpty || loggedHormonalContraceptionDay(sd)) {
                    bbtDays += 1
                }
            }
            return Double(bbtDays) >= 0.8 * Double(span)
        }

        var ovulationPatternNote: String? = nil
        if !contraception && !justStoppedContraception && !emergencyContraceptionActive && !developmentallyNormal {
            struct CompletedEval {
                let goodAdherence: Bool
                let shiftConfirmed: Bool
                let shortHighPhase: Bool
            }
            var completed: [CompletedEval] = []
            if starts.count >= 2 {
                for i in max(1, starts.count - 4)..<starts.count {
                    let cs = starts[i - 1]
                    let ce = starts[i]
                    let sh = detectThermalShift(days: days, start: cs, end: ce)
                    let shortHigh: Bool
                    if let sh = sh {
                        let l = DateCore.diff(sh.firstHigh, ce)
                        shortHigh = (1...6).contains(l)
                    } else {
                        shortHigh = false
                    }
                    completed.append(
                        CompletedEval(
                            goodAdherence: bbtCoverageGood(cs, ce),
                            shiftConfirmed: sh != nil,
                            shortHighPhase: shortHigh
                        )
                    )
                }
            }
            let anov = completed.filter { $0.goodAdherence && !$0.shiftConfirmed }.count
            let shortHigh = completed.filter { $0.goodAdherence && $0.shiftConfirmed && $0.shortHighPhase }.count
            if completed.count >= 3 && anov >= 3 {
                ovulationPatternNote = "possible-anovulatory-pattern"
            } else if completed.count >= 3 && shortHigh >= 3 {
                ovulationPatternNote = "possible-very-short-highphase"
            } else if lutealObs.count >= MIN_LUTEAL_OBS_FOR_PERSONALIZATION && personalLutealClassification <= 8 {
                ovulationPatternNote = "possible-short-luteal-pattern"
            }
        }

        var possiblePregnancy = false
        var daysSinceShift: Int? = nil
        if let shift = shift, !predictionsSuspended {
            let dss = DateCore.diff(shift.firstHigh, t)
            daysSinceShift = dss
            var lastBbt: Double? = nil
            for i in 0..<cycleDay {
                let sd = DateCore.addISO(lastStart, i)
                if let dd = days[sd], let bbt = dd.bbt, !(!dd.disturbances.isEmpty || loggedHormonalContraceptionDay(sd)) {
                    lastBbt = bbt
                }
            }
            let stillElevated = lastBbt != nil && lastBbt! > shift.coverline
            possiblePregnancy = dss >= 18 && stillElevated
        }

        let longCycleAnchor = filtered.max() ?? maxCycle
        let unusuallyLongCycle = starts.count >= 3 && !contraception && !predictionsSuspended &&
            recentPregnancyEnd == nil && !ovulationConfirmed && cycleDay > longCycleAnchor + 5

        let offPeriodPainNote = predictionsSuspended ? nil : DrspAndMrsEngine.offPeriodPainNoteFor(days: days, bleedEpisodes: bleedEpisodes, today: t)
        let heavyFlowNote = predictionsSuspended ? nil : DrspAndMrsEngine.heavyFlowNoteFor(days: days, bleedEpisodes: bleedEpisodes)
        let (postcoitalBleedNote, betweenPeriodsBleedNote) = DrspAndMrsEngine.bleedAroundSexNotesFor(days: days, bleedEpisodes: bleedEpisodes, today: t)
        let noPeriodNote = DrspAndMrsEngine.noPeriodNoteFor(
            days: days,
            lastStart: lastStart,
            today: t,
            irregular: isHighlyIrregular,
            developmentallyNormal: developmentallyNormal,
            excluded: predictionsSuspended || contraception || exclusivelyBreastfeeding || perimenopauseFlag,
            pregnancyEpisodes: pregnancyEpisodes
        )
        let noPeriodAskNote = DrspAndMrsEngine.noPeriodAskNoteFor(DrspAndMrsEngine.NoPeriodAskRequest(
            lastStart: lastStart, today: t, irregular: isHighlyIrregular && !developmentallyNormal,
            excluded: noPeriodNote != nil || predictionsSuspended || contraception || exclusivelyBreastfeeding || perimenopauseFlag,
            pregnancyEpisodes: pregnancyEpisodes))
        let emergencyPillNoteApplies = emergencyContraceptionActive && !predictionsSuspended && !contraception && !exclusivelyBreastfeeding
        let emergencyPillLateNote = emergencyPillNoteApplies
            ? DrspAndMrsEngine.emergencyPillLateNoteFor(takenOn: ecTakenOn, expectedOn: DateCore.addISO(lastStart, cycleLength), today: t) : nil
        let missedDoseNoteApplies = contraceptionActive && !predictionsSuspended && contraceptionMethod == "shortActing"
        let missedDoseNoBleedNote = missedDoseNoteApplies
            ? DrspAndMrsEngine.missedDoseNoBleedNoteFor(days: days, loggedOn: missedDoseLoggedOn, today: t) : nil
        let currentMethod = ContraceptionState(method: contraceptionMethod, since: contraceptionSince, stoppedAt: contraceptionStoppedAt)
        let bleedAfterLongGap = DrspAndMrsEngine.bleedAfterLongGapFor(DrspAndMrsEngine.LongGapRequest(
            days: days,
            bleedEpisodes: bleedEpisodes,
            today: t,
            excluded: predictionsSuspended || contraception || exclusivelyBreastfeeding,
            births: [postpartumSince].compactMap { $0 } + postpartumHistory.map { $0.since },
            pregnancyEpisodes: pregnancyEpisodes,
            contraceptionEpisodes: [currentMethod] + contraceptionHistory.map { ContraceptionState(method: $0.method, since: $0.since, stoppedAt: $0.stoppedAt) }
        ))
        // perimenopausePregnancyNote (engine.js, 2026-11-15): the under-three-starts counterpart for perimenopause.
        let perimenopausePregnancyNote = DrspAndMrsEngine.perimenopausePregnancyNoteFor(
            days: days, starts: starts, today: t, pregnancyEpisodes: pregnancyEpisodes, gapBuffer: 5,
            excluded: !perimenopauseFlag || contraception || predictionsSuspended || recentPregnancyEnd != nil || ovulationConfirmed || exclusivelyBreastfeeding
        )

        let nextStart: String
        let predictionPending: Bool
        var predictionEarliest: String
        var predictionLatest: String?
        var pendingTightenedBy: String? = nil

        if ovulationConfirmed, let shift = shift {
            nextStart = DateCore.addISO(shift.firstHigh, personalLuteal)
            predictionPending = false
            predictionEarliest = DateCore.addISO(nextStart, -1)
            predictionLatest = DateCore.addISO(nextStart, 1)
        } else {
            predictionPending = true
            let floorE = max(periodLength + 7, personalLuteal)
            predictionEarliest = DateCore.addISO(lastStart, floorE)
            if DateCore.diff(t, predictionEarliest) < 0 {
                predictionEarliest = t
            }

            var ceilDays = max(maxCycle, floorE + 7)
            if !rawIntervals.isEmpty && recent.count >= 4 && !isHighlyIrregular {
                let rMean = Double(recent.reduce(0, +)) / Double(recent.count)
                let rVariance = recent.reduce(0.0) { acc, v in acc + pow(Double(v) - rMean, 2.0) } / Double(recent.count)
                let rStd = sqrt(rVariance)
                if rStd <= 2.0 {
                    let residuals = filtered.map { abs(Double($0) - rMean) }
                    let q = residuals.count >= CONFORMAL_MIN_RESIDUALS
                        ? conformalQuantile(residuals, coverage: CONFORMAL_TARGET_COVERAGE)
                        : nil
                    let tightDays: Int
                    if let q = q {
                        tightDays = max(jsRound(rMean + q), floorE + 7)
                    } else {
                        tightDays = max(jsRound(rMean * 1.15), floorE + 7)
                    }
                    if let filteredMax = filtered.max(), tightDays < ceilDays && tightDays >= filteredMax {
                        ceilDays = tightDays
                    }
                }
            }
            predictionLatest = !rawIntervals.isEmpty ? DateCore.addISO(lastStart, ceilDays) : nil

            var priorFalseWaves = 0
            if !contraception, let lastSurge = lastSurgeDate {
                for i in 0..<cycleDay {
                    let sd = DateCore.addISO(lastStart, i)
                    if DateCore.diff(sd, lastSurge) < 5 { continue }
                    guard let dd = days[sd] else { continue }
                    if (dd.lh == "peak" || dd.lh == "positive") && DateCore.diff(sd, t) >= 7 {
                        let sh = detectThermalShift(days: days, start: sd, end: DateCore.addISO(sd, 7))
                        if sh == nil { priorFalseWaves += 1 }
                    }
                }
            }

            if !contraception && !isHighlyIrregular,
               let lastSurge = lastSurgeDate,
               priorFalseWaves == 0 && (0...3).contains(DateCore.diff(lastSurge, t)) {
                let lutealResiduals = lutealObs.map { abs(Double($0 - personalLuteal)) }
                let conformalBuffer = lutealResiduals.count >= CONFORMAL_MIN_RESIDUALS
                    ? conformalQuantile(lutealResiduals, coverage: CONFORMAL_TARGET_COVERAGE)
                    : nil
                let buffer: Int
                if let cb = conformalBuffer {
                    buffer = Int(ceil(cb))
                } else {
                    buffer = Int(ceil(lutealSD(lutealObs, cycleLength: cycleLength) * 1.5))
                }
                let estOvulation = DateCore.addISO(lastSurge, 1)
                let tightEarliest = DateCore.addISO(estOvulation, personalLuteal - buffer)
                predictionEarliest = DateCore.laterISO(predictionEarliest, tightEarliest) ?? predictionEarliest
                if let latest = predictionLatest {
                    predictionEarliest = DateCore.earlierISO(predictionEarliest, DateCore.addISO(latest, -2)) ?? predictionEarliest
                }
                if let peak = peakMucusDate, abs(DateCore.diff(peak, lastSurge)) <= 2 {
                    pendingTightenedBy = "lh-surge+mucus"
                } else {
                    pendingTightenedBy = "lh-surge"
                }
            }

            nextStart = DateCore.laterISO(DateCore.laterISO(DateCore.addISO(lastStart, cycleLength), predictionEarliest), t) ?? t
            if let latest = predictionLatest, latest < predictionEarliest {
                predictionLatest = predictionEarliest
            }
        }

        let daysToNext = DateCore.diff(t, nextStart)
        let avgLuteal = personalLutealClassification
        let fertileWindowLookbackDays = 6
        let ov = confirmedOvulation ?? DateCore.addISO(nextStart, -POP_LUTEAL_CALENDAR)
        let pmsDays = 5
        let pmsStart = DateCore.addISO(nextStart, -pmsDays)

        // engine.js: no floor but the cycle's first day since 2026-12-05 (worklist item 2a). The old day-8 floor
        // put a short cycle's window after the estimated ovulation. In conservative mode (item 2b) the classic
        // calendar rule over the last six filtered intervals: shortest − 19 … longest − 11 (cycle days), the end
        // capped at the day before the predicted period. `estimate` keeps the average.
        let fertileWindowMode = Self.fertileWindowModeFor(
            trackingGoal: trackingGoal, intents: intents,
            missedDoseActive: missedDoseActive, emergencyContraceptionActive: emergencyContraceptionActive)
        let calendarFertileOffsets: CalendarFertileOffsets
        if fertileWindowMode == "conservative", let shortest = recent.min(), let longest = recent.max() {
            calendarFertileOffsets = CalendarFertileOffsets(
                from: max(0, shortest - 20),
                to: max(0, min(longest - 12, cycleLength - 1)))
        } else {
            calendarFertileOffsets = CalendarFertileOffsets(
                from: max(0, cycleLength - POP_LUTEAL_CALENDAR - fertileWindowLookbackDays),
                to: max(0, cycleLength - POP_LUTEAL_CALENDAR + 1))
        }
        let fertileStart: String
        let fertileEnd: String
        if ovulationConfirmed, let confirmedOv = confirmedOvulation {
            fertileStart = DateCore.addISO(confirmedOv, -fertileWindowLookbackDays)
            fertileEnd = DateCore.addISO(confirmedOv, 1)
        } else if let winOpen = windowOpenDate {
            // A sign may only open the window EARLIER than the calendar rule, never later
            // (engine.js, 2026-12-05): Sensiplan's start is whichever comes FIRST.
            let calendarStart = DateCore.addISO(lastStart, calendarFertileOffsets.from)
            fertileStart = DateCore.earlierISO(winOpen, calendarStart) ?? calendarStart
            fertileEnd = DateCore.addISO(t, 1)
        } else {
            fertileStart = DateCore.addISO(lastStart, calendarFertileOffsets.from)
            fertileEnd = DateCore.addISO(lastStart, calendarFertileOffsets.to)
        }

        let bleedingTodayIsPeriod = bleedEpisodes.contains { $0.classification == "period" && t >= $0.start && t <= $0.end }
        let phase: String
        if cycleDay <= periodLength || bleedingTodayIsPeriod {
            phase = "menstrual"
        } else if daysToNext <= pmsDays {
            phase = "pms"
        } else if !ovulationConfirmed {
            phase = "follicular"
        } else if t >= fertileStart && t <= fertileEnd {
            phase = "ovulation"
        } else {
            phase = "luteal"
        }

        let regularity: String
        // Never "regular" beyond the medical limit (E1), nor with a cycle over 120 days in the record (E5).
        if repeatedOutliers || !realLongCycles.isEmpty {
            regularity = "irregular"
        } else if exceedsVariabilityLimit, let std = regularityStd, std <= 2.0 {
            regularity = "fairlyRegular"
        } else if let std = regularityStd {
            if std <= 2.0 {
                regularity = "regular"
            } else if std <= 4.0 {
                regularity = "fairlyRegular"
            } else {
                regularity = "irregular"
            }
        } else {
            regularity = "unknown"
        }

        let unconditionalCap = (contraception && !missedDoseActive) || pregnantActive
        let conditionalCapGroup = postpartumActive || justStoppedContraception || emergencyContraceptionActive || missedDoseActive
        var confidence: Int
        if unconditionalCap || (conditionalCapGroup && !ovulationConfirmed) {
            confidence = 50
        } else if ovulationConfirmed {
            var c = (shiftStrength == "clear") ? (!lutealObs.isEmpty ? 92 : 86) : 74
            if mucusCorroboratesShift == true {
                c = (shiftStrength == "clear") ? min(92, c + 3) : min(86, c + 10)
            } else if mucusCorroboratesShift == false {
                c = max(60, c - 8)
            }
            confidence = c
        } else if isHighlyIrregular || unusuallyLongCycle {
            confidence = (ovulationStatus == "pending") ? 50 : 40
        } else {
            var c: Int
            if recent.count >= 6 {
                c = 80
            } else if recent.count >= 4 {
                c = 70
            } else if recent.count >= 2 {
                c = 60
            } else {
                c = 45
            }
            if recent.count >= 3 && (regularityStd ?? 0.0) > 2.0 {
                c = max(45, c - 10)
            }
            confidence = c
        }
        if pendingTightenedBy != nil {
            confidence = min(60, confidence + 8)
        }

        let cycleHistory = Array(
            starts.enumerated().map { (i, s) in
                CycleRow(
                    start: s,
                    periodLen: nonPeriodStarts.contains(s) ? nil : (i < lens.count ? lens[i] : 1),
                    cycleLen: (i > 0 && !isTransitionInterval(i)) ? DateCore.diff(starts[i - 1], s) : nil
                )
            }.dropFirst().suffix(12)
        )

        let cycles = starts.enumerated().map { (i, s) in
            let pLen = i < lens.count ? lens[i] : 1
            let cLen: Int? = (i < starts.count - 1 && !isTransitionInterval(i + 1))
                ? DateCore.diff(s, starts[i + 1])
                : nil
            let ongoing = i == starts.count - 1 && DateCore.diff(DateCore.addISO(s, pLen - 1), t) <= 1
            let ovEv: [String]? = (i < starts.count - 1 && !isTransitionInterval(i + 1))
                ? ovulationEvidenceFor(days: days, start: s, nextStart: starts[i + 1])
                : nil
            return CycleRow(
                start: s,
                periodLen: nonPeriodStarts.contains(s) ? nil : pLen,
                cycleLen: cLen,
                bleedOngoing: ongoing,
                ovulationEvidence: ovEv
            )
        }

        // engine.js 2026-10-31: an unanswered skip-looking cycle stays out of the trend too.
        let unconfirmedEnds = Set(unconfirmedSkippedCycles.map(\.end))
        let trendInts = cycleHistory.filter { !unconfirmedEnds.contains($0.start) }.compactMap { $0.cycleLen }
        let cycleTrend: CycleTrend?
        if trendInts.count >= 4 {
            let half = trendInts.count / 2
            let older = Array(trendInts[0..<half])
            let newer = Array(trendInts[half..<trendInts.count])
            let om = Double(older.reduce(0, +)) / Double(older.count)
            let nm = Double(newer.reduce(0, +)) / Double(newer.count)
            let delta = jsRound(nm - om)
            let dir: String
            if delta <= -5 {
                dir = "shortening"
            } else if delta >= 5 {
                dir = "lengthening"
            } else {
                dir = "stable"
            }
            cycleTrend = CycleTrend(dir: dir, delta: delta, olderAvg: jsRound(om), newerAvg: jsRound(nm))
        } else {
            cycleTrend = nil
        }

        // Symptom pattern classification ('premenstrual' | 'midcycle' | 'recurring' | 'insufficient').
        // 'midcycle' (2026-11-23): engine.js's mid-cycle window — see its comment block for why and
        // for the measured thresholds. Same numbers, same order of checks (CycleEngine.kt twin).
        let periodEps = bleedEpisodes.filter { $0.classification == "period" }
        let havePersonalLuteal = lutealObs.count >= MIN_LUTEAL_OBS_FOR_PERSONALIZATION

        func premWindowFor(_ e: BleedEpisode, _ prev: BleedEpisode?) -> (String, String) {
            computePremenstrualWindow(
                days: days,
                episode: e,
                previousEpisode: prev,
                personalLutealClassification: personalLutealClassification,
                havePersonalLuteal: havePersonalLuteal
            )
        }

        struct CycStat {
            let premHits: Int
            let premObserved: Int
            let baseHits: Int
            let baseObserved: Int
            var midHits: Int = 0
            var midObserved: Int = 0
        }
        let symptomPatternMidDominance = 2.0
        let symptomPatternMidMinHits = 3
        let symptomPatternMidHalfWidth = 3
        let symptomsExcludedFromMidcycle: Set<String> = ["hot_flash"]
        var symCycleStats: [String: [CycStat]] = [:]
        var completedCycles = 0
        let loggedISOs = days.keys.sorted()
        let firstLoggedISO = loggedISOs.first

        if periodEps.count >= 2 {
            for i in 0..<(periodEps.count - 1) {
                let e = periodEps[i]
                let nx = periodEps[i + 1]
                let prev: BleedEpisode? = i > 0 ? periodEps[i - 1] : nil
                let (premA, premB) = premWindowFor(e, prev)
                let premObservable = firstLoggedISO != nil && DateCore.diff(firstLoggedISO!, premA) >= 0
                let lutealGuard = havePersonalLuteal ? personalLutealClassification : 7
                let baseA = DateCore.addISO(e.end, 4)
                let baseB = DateCore.addISO(nx.start, -(lutealGuard + 1))
                if DateCore.diff(baseA, baseB) < 0 { continue }
                completedCycles += 1

                var premHit: [String: Int] = [:]
                var baseHit: [String: Int] = [:]
                var midHit: [String: Int] = [:]
                var premObserved = 0
                var baseObserved = 0
                var midObserved = 0
                let midCentre = (havePersonalLuteal ? personalLutealClassification : POP_LUTEAL_DEFAULT) + 1
                var midA = DateCore.addISO(nx.start, -(midCentre + symptomPatternMidHalfWidth))
                var midB = DateCore.addISO(nx.start, -(midCentre - symptomPatternMidHalfWidth))
                if midA < baseA { midA = baseA }
                if midB > baseB { midB = baseB } // a short cycle can leave midA > midB: no mid window that cycle

                func scanSymptomWindow(winStart: String, winEnd: String, isPrem: Bool) {
                    DateCore.forEachIsoInRange(from: winStart, to: winEnd) { iso in
                        guard let entry = days[iso] else { return }
                        let inMid = !isPrem && midA <= midB && iso >= midA && iso <= midB
                        if hasLoggedDay(entry) || entry.discharge != nil || entry.hormonalContraception {
                            if isPrem { premObserved += 1 } else { baseObserved += 1 }
                            if inMid { midObserved += 1 }
                        }
                        let raw = entry.symptoms + entry.pmsSymptoms + entry.postSymptoms
                        if raw.isEmpty { return }
                        var seen = Set<String>()
                        for r in raw {
                            let id = canonSym(r)
                            if !seen.insert(id).inserted { continue }
                            if isPrem {
                                premHit[id, default: 0] += 1
                            } else {
                                baseHit[id, default: 0] += 1
                            }
                            if inMid { midHit[id, default: 0] += 1 }
                        }
                    }
                }
                scanSymptomWindow(winStart: premA, winEnd: premB, isPrem: true)
                scanSymptomWindow(winStart: baseA, winEnd: baseB, isPrem: false)
                let unionIds = Set(premHit.keys).union(baseHit.keys)
                for id in unionIds {
                    symCycleStats[id, default: []].append(
                        CycStat(
                            premHits: premObservable ? (premHit[id] ?? 0) : 0,
                            premObserved: premObservable ? premObserved : 0,
                            baseHits: baseHit[id] ?? 0,
                            baseObserved: baseObserved,
                            midHits: midHit[id] ?? 0,
                            midObserved: midObserved
                        )
                    )
                }
            }
        }

        func isMidcycle(_ id: String, _ present: [CycStat], _ premMean: Double) -> Bool {
            if symptomsExcludedFromMidcycle.contains(id) { return false }
            let midObs = present.reduce(0) { $0 + $1.midObserved }
            let restObs = present.reduce(0) { $0 + $1.baseObserved } - midObs
            if midObs < 2 || restObs < 2 { return false }
            let midHits = present.reduce(0) { $0 + $1.midHits }
            if midHits < symptomPatternMidMinHits { return false }
            if present.filter({ $0.midHits > 0 }).count < 2 { return false }
            let midMean = Double(midHits) / Double(midObs)
            let restMean = Double(present.reduce(0) { $0 + $1.baseHits } - midHits) / Double(restObs)
            return midMean >= symptomPatternMidDominance * max(restMean, premMean)
        }
        var symptomPatterns: [SymptomPattern] = []
        for (id, cyc) in symCycleStats {
            if SYMPTOMS_EXCLUDED_FROM_PATTERN_CLASSIFIER.contains(id) { continue }
            let present = cyc.filter { $0.premHits > 0 || $0.baseHits > 0 }
            if present.count < 2 { continue }
            let premObs = present.reduce(0) { $0 + $1.premObserved }
            let baseObs = present.reduce(0) { $0 + $1.baseObserved }
            let premCycles = present.filter { $0.premHits > 0 }.count
            if premObs < 2 || baseObs < 2 {
                symptomPatterns.append(
                    SymptomPattern(
                        id: id,
                        pattern: "insufficient",
                        cycles: present.count,
                        premMean: nil,
                        baseMean: nil,
                        premObserved: premObs,
                        baseObserved: baseObs
                    )
                )
                continue
            }
            let premMean = Double(present.reduce(0) { $0 + $1.premHits }) / Double(premObs)
            let baseMean = Double(present.reduce(0) { $0 + $1.baseHits }) / Double(baseObs)
            let dominant = premMean > 0.0 && premMean >= 1.3 * baseMean
            // engine.js SYMPTOM_PATTERN_PREMENSTRUAL_CLAIM (2026-11-23): the claim needs 2x; 1.3x-2x is "insufficient"
            let premenstrualClaim = premMean > 0.0 && premMean >= 2.0 * baseMean
            let pat: String
            if premenstrualClaim && premCycles >= 2 {
                pat = "premenstrual"
            } else if isMidcycle(id, present, premMean) {
                // Checked BEFORE 'recurring' because that is exactly the label it corrects.
                pat = "midcycle"
            } else if !dominant && baseMean >= 0.12 {
                pat = "recurring"
            } else {
                pat = "insufficient"
            }
            symptomPatterns.append(
                SymptomPattern(
                    id: id,
                    pattern: pat,
                    cycles: present.count,
                    premMean: premMean,
                    baseMean: baseMean,
                    premObserved: premObs,
                    baseObserved: baseObs
                )
            )
        }
        symptomPatterns.sort { a, b in
            func rank(_ p: String) -> Int {
                switch p {
                case "premenstrual": return 0
                case "midcycle": return 1
                case "recurring": return 2
                default: return 3
                }
            }
            let rA = rank(a.pattern)
            let rB = rank(b.pattern)
            if rA != rB { return rA < rB }
            if a.cycles != b.cycles { return a.cycles > b.cycles }
            let pmA = a.premMean ?? 0.0
            let pmB = b.premMean ?? 0.0
            if pmA != pmB { return pmA > pmB }
            return a.id < b.id
        }

        let drspEval = DrspAndMrsEngine.evaluateDrsp(
            days: days,
            periodEps: periodEps,
            personalLutealClassification: personalLutealClassification,
            havePersonalLuteal: havePersonalLuteal
        )

        var hotFlashNote: String? = nil
        let hf = symCycleStats["hot_flash"] ?? []
        let hfCycles = hf.filter { $0.premHits > 0 || $0.baseHits > 0 }.count
        let enoughAnchor = !lutealObs.isEmpty || completedCycles >= 3
        let hfRecurring = symptomPatterns.contains { $0.id == "hot_flash" && $0.pattern == "recurring" }
        let nonCyclicHotFlashPattern = hfCycles >= 2 && hfRecurring && enoughAnchor
        if nonCyclicHotFlashPattern {
            hotFlashNote = perimenopauseFlag ? "perimenopause" : "general"
        }

        let perimenopauseSignalSuppressed = contraceptionActive || justStoppedContraception ||
            emergencyContraceptionActive || missedDoseActive || predictionsSuspended || developmentallyNormal
        let recentRaw = Array(rawIntervals.suffix(PERIMENOPAUSE_RECURRENCE_CYCLES)) // STRAW+10's own window (E15)
        var qualifyingDeltaPairs = 0
        if recentRaw.count >= 2 {
            for i in 1..<recentRaw.count {
                if abs(recentRaw[i] - recentRaw[i - 1]) >= 7 { qualifyingDeltaPairs += 1 }
            }
        }
        let perimenopauseEarlySignal = !perimenopauseSignalSuppressed &&
            qualifyingDeltaPairs >= 2 && nonCyclicHotFlashPattern
        let recentLong = Array(rawIntervals.suffix(2)).map { $0 >= 60 }
        let twoConsecutiveCompleted = recentLong.count >= 2 && recentLong[0] && recentLong[1]
        let openCycleQualifies = cycleDay >= 60 && !rawIntervals.isEmpty && rawIntervals[rawIntervals.count - 1] >= 60
        let perimenopauseLateSignal = !perimenopauseSignalSuppressed && (twoConsecutiveCompleted || openCycleQualifies)
        let perimenopauseSignalDetected = perimenopauseEarlySignal || perimenopauseLateSignal

        var evalCount = 0
        var confCount = 0
        var reportLutealObs: [Int] = []
        if starts.count >= 2 {
            for i in 1..<starts.count {
                if isTransitionInterval(i) { continue }
                if !bbtCoverageGood(starts[i - 1], starts[i]) { continue }
                evalCount += 1
                guard let sh = detectThermalShift(days: days, start: starts[i - 1], end: starts[i]) else { continue }
                confCount += 1
                let l = DateCore.diff(sh.firstHigh, starts[i])
                if (7...20).contains(l) { reportLutealObs.append(l) }
            }
        }
        let ovulationEvaluation = OvulationEvaluation(evaluated: evalCount, confirmed: confCount)
        let reportLuteal = ReportLuteal(
            avg: !reportLutealObs.isEmpty ? classificationLuteal(reportLutealObs) : nil,
            samples: reportLutealObs.count
        )

        var spottingPatternNote: String? = nil
        if !contraception && !justStoppedContraception && !emergencyContraceptionActive && !developmentallyNormal {
            var qualifyingCycles = 0
            var precursorRun = 0
            for ep in bleedEpisodes {
                if ep.reason == "premenstrual-precursor" {
                    precursorRun += ep.len
                    continue
                }
                if ep.classification == "period" && precursorRun >= premenstrualSpottingMinDays {
                    qualifyingCycles += 1
                }
                precursorRun = 0
            }
            if qualifyingCycles >= 2 {
                spottingPatternNote = "recurring-premenstrual-spotting"
            }
        }

        let vaginalSymptomNote = DrspAndMrsEngine.vaginalSymptomNoteFor(
            days: days,
            periodEps: periodEps,
            personalLutealClassification: personalLutealClassification,
            havePersonalLuteal: havePersonalLuteal,
            predictionsSuspended: predictionsSuspended
        )

        let painPatternNote = DrspAndMrsEngine.painPatternNoteFor(
            days: days,
            periodEps: periodEps,
            predictionsSuspended: predictionsSuspended
        )

        let pregnancySignalWithIud = (possiblePregnancy || unusuallyLongCycle) &&
            contraceptionActive &&
            (contraceptionMethod == "larc" || contraceptionMethod == "copperIud")

        // All 5 CO_OCCURRENCE_AXES from src/engine.js lines 1304-1310 (deliberately excluding
        // perimenopauseEarlySignal, perimenopauseLateSignal, hotFlashNote)
        var coAxes: [String] = []
        if painPatternNote?.coOccurrenceEligible == true { coAxes.append("pain") }
        if pbacMenorrhagiaSignal { coAxes.append("bleedVolume") }
        if spottingPatternNote != nil { coAxes.append("bleedPattern") }
        if vaginalSymptomNote != nil { coAxes.append("vulvovaginal") }
        if ovulationPatternNote != nil { coAxes.append("ovulation") }
        let clinicalCoOccurrence = coAxes.count >= 2 ? ClinicalCoOccurrence(axes: coAxes, count: coAxes.count) : nil

        return AnalyzeResult(
            hasData: true,
            cycleLength: cycleLength,
            periodLength: periodLength,
            cycleLengthMeasured: !recent.isEmpty,
            periodLengthMeasured: !validLens.isEmpty,
            pregnancyDangerSign: DrspAndMrsEngine.pregnancyDangerSignFor(days: days, pregnant: pregnantActive, t: t),
            injectableLate: DrspAndMrsEngine.injectableLateFor(method: contraceptionMethod, since: contraceptionSince, stoppedAtRaw: contraceptionStoppedAtRaw, t: t),
            recentPregnancyEnd: recentPregnancyEnd,
            noPeriodNote: noPeriodNote,
            noPeriodAskNote: noPeriodAskNote,
            emergencyPillLateNote: emergencyPillLateNote,
            missedDoseNoBleedNote: missedDoseNoBleedNote,
            bleedAfterLongGap: bleedAfterLongGap,
            perimenopausePregnancyNote: perimenopausePregnancyNote,
            postcoitalBleedNote: postcoitalBleedNote,
            betweenPeriodsBleedNote: betweenPeriodsBleedNote,
            offPeriodPainNote: offPeriodPainNote,
            heavyFlowNote: heavyFlowNote,
            pregnancyEndBleedStarts: pregnancyEndBleedStarts,
            starts: starts,
            lens: lens,
            lastStart: lastStart,
            nextStart: nextStart,
            cycleDay: cycleDay,
            daysToNext: daysToNext,
            ovulation: ov,
            fertileStart: fertileStart,
            fertileEnd: fertileEnd,
            calendarFertileOffsets: calendarFertileOffsets,
            isOvulationConfirmed: ovulationConfirmed,
            ovulationStatus: ovulationStatus,
            falseWaves: falseWaves,
            shiftStrength: shiftStrength,
            mucusCorroboratesShift: mucusCorroboratesShift,
            mucusPeakDate: mucusPeakDate,
            lhSurgeDate: lastSurgeDate,
            fertileWindowMode: fertileWindowMode,
            bbtLoggedThisCycle: bbtLoggedThisCycle,
            lowAdherence: lowAdherence,
            missingDataWarning: lowAdherence,
            ovulationPatternNote: ovulationPatternNote,
            possiblePregnancy: possiblePregnancy,
            daysSinceShift: daysSinceShift,
            cycleTrend: cycleTrend,
            ovulatoryCycles: shiftCycleCount,
            priorCycles: max(0, starts.count - 1),
            predictionPending: predictionPending,
            predictionEarliest: predictionEarliest,
            predictionLatest: predictionLatest,
            pendingTightenedBy: pendingTightenedBy,
            personalLuteal: personalLuteal,
            personalLutealRaw: personalLutealRaw,
            lutealSamples: lutealObs.count,
            avgLuteal: avgLuteal,
            ovulationEvaluation: ovulationEvaluation,
            reportLuteal: reportLuteal,
            trackingGoal: trackingGoal,
            periodsCount: realRuns.count,
            loggedCount: all.count,
            spottingRuns: spottingRuns,
            pmsStart: pmsStart,
            pmsDays: pmsDays,
            phase: phase,
            regularity: regularity,
            regularityStd: regularityStd,
            confidence: confidence,
            minCycle: minCycle,
            maxCycle: maxCycle,
            unconfirmedSkippedCycles: unconfirmedSkippedCycles,
            cycleIntervals: filtered,
            cycleHistory: cycleHistory,
            cycles: cycles,
            symptomPatterns: symptomPatterns,
            hotFlashNote: hotFlashNote,
            spottingPatternNote: spottingPatternNote,
            vaginalSymptomNote: vaginalSymptomNote,
            painPatternNote: painPatternNote,
            drspSpans: drspEval.drspSpans,
            drspItems: drspEval.drspItems,
            isHighlyIrregular: isHighlyIrregular,
            irregularityReasons: irregularityReasons,
            cycleLengthBand: cycleLengthBand,
            cycleStage: cycleStage,
            developmentallyNormal: developmentallyNormal,
            bleedEpisodes: bleedEpisodes,
            postpartumActive: postpartumActive,
            postpartumSince: postpartumSince,
            breastfeeding: exclusivelyBreastfeeding,
            lamLikelyEffective: lamLikelyEffective,
            pregnantActive: pregnantActive,
            pregnantSince: pregnantSince,
            predictionsSuspended: predictionsSuspended,
            unusuallyLongCycle: unusuallyLongCycle,
            contraception: contraception,
            contraceptionMethod: contraceptionMethod,
            contraceptionActive: contraceptionActive,
            contraceptionSince: contraceptionSince,
            contraceptionStoppedAt: contraceptionStoppedAt,
            justStoppedContraception: justStoppedContraception,
            emergencyContraceptionActive: emergencyContraceptionActive,
            emergencyContraceptionTakenOn: ecTakenOn,
            emergencyContraceptionType: emergencyContraception?.type,
            missedDoseActive: missedDoseActive,
            missedDoseManuallyActive: missedDoseManuallyActive,
            missedDoseLoggedOn: missedDoseLoggedOn,
            perimenopauseEarlySignal: perimenopauseEarlySignal,
            perimenopauseLateSignal: perimenopauseLateSignal,
            perimenopauseSignalDetected: perimenopauseSignalDetected,
            pbacMenorrhagiaSignal: pbacMenorrhagiaSignal,
            latestPbacTotal: latestPbacTotal,
            pbacHeavyBleedContext: pbacHeavyBleedContext,
            pbacMenorrhagiaNearMenarche: pbacMenorrhagiaNearMenarche,
            pregnancySignalWithIud: pregnancySignalWithIud,
            clinicalCoOccurrence: clinicalCoOccurrence
        )
    }

    public static func claimablePhase(_ a: AnalyzeResult) -> String? {
        ForecastAndProfile.claimablePhase(a)
    }

    /// Evaluates if a day entry has any clinically or logged relevant data (`src/engine.js` `hasLoggedDay`).
    public static func hasLoggedDay(_ e: DayEntry?) -> Bool {
        guard let e = e else { return false }
        return e.flow != nil ||
            e.bbt != nil ||
            e.mucus != nil ||
            e.lh != nil ||
            e.energy != nil ||
            !e.symptoms.isEmpty ||
            !e.pmsSymptoms.isEmpty ||
            !e.postSymptoms.isEmpty ||
            !e.disturbances.isEmpty ||
            !e.sympLevels.isEmpty ||
            e.pain != nil ||
            !e.drsp.isEmpty ||
            e.pbac != nil ||
            e.sex?.happened != nil ||
            e.notPeriod || e.isPeriod ||
            (e.notes != nil && !e.notes!.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
    }

    public struct MergeDaysRequest: Sendable {
        public var remoteDays: [String: DayEntry]
        public var localDays: [String: DayEntry]
        public var remoteDel: [String: Int64]
        public var localDel: [String: Int64]
        public var preferLocalOnConflict: Bool

        public init(
            remoteDays: [String: DayEntry],
            localDays: [String: DayEntry],
            remoteDel: [String: Int64] = [:],
            localDel: [String: Int64] = [:],
            preferLocalOnConflict: Bool = false
        ) {
            self.remoteDays = remoteDays
            self.localDays = localDays
            self.remoteDel = remoteDel
            self.localDel = localDel
            self.preferLocalOnConflict = preferLocalOnConflict
        }
    }

    public static func mergeDays(_ request: MergeDaysRequest) -> (days: [String: DayEntry], deleted: [String: Int64]) {
        mergeDays(
            remoteDays: request.remoteDays,
            localDays: request.localDays,
            remoteDel: request.remoteDel,
            localDel: request.localDel,
            preferLocalOnConflict: request.preferLocalOnConflict
        )
    }

    /// LWW + tombstone merge with superseded tombstone cleanup.
    public static func mergeDays(
        remoteDays: [String: DayEntry],
        localDays: [String: DayEntry],
        remoteDel: [String: Int64],
        localDel: [String: Int64],
        preferLocalOnConflict: Bool = false
    ) -> (days: [String: DayEntry], deleted: [String: Int64]) {
        var mergedDel: [String: Int64] = [:]
        for (k, ts) in remoteDel {
            mergedDel[k] = ts
        }
        for (k, ts) in localDel {
            mergedDel[k] = max(mergedDel[k] ?? 0, ts)
        }

        var mergedDays: [String: DayEntry] = [:]
        let allKeys = Set(remoteDays.keys).union(localDays.keys).sorted()
        for iso in allKeys {
            let delTs = mergedDel[iso]
            let r = remoteDays[iso]
            let l = localDays[iso]

            let candidate: DayEntry?
            if let l = l, let r = r {
                if preferLocalOnConflict {
                    candidate = l
                } else if (l.modifiedAt ?? 0) >= (r.modifiedAt ?? 0) {
                    candidate = l
                } else {
                    candidate = r
                }
            } else if let l = l {
                candidate = l
            } else {
                candidate = r
            }

            guard let chosen = candidate else { continue }
            let entryTs = chosen.modifiedAt ?? 0
            if let delTs = delTs, delTs >= entryTs {
                continue
            }
            mergedDays[iso] = chosen
            mergedDel.removeValue(forKey: iso)
        }
        return (days: mergedDays, deleted: mergedDel)
    }

    // MARK: - Historical Prediction Backtest (`src/engine.js` lines 4892-4984)

    public static let CALIBRATION_FIXED_WINDOW_DAYS: Int = 3

    public struct BacktestEvaluation: Codable, Equatable, Sendable {
        public let target: String
        public let lead: Int
        public let snap: String
        public let pending: Bool
        public let earliest: String?
        public let latest: String?
        public let point: String?
        public let absErr: Int?
        public let hit: Bool?
        public let floorViolation: Bool
        public let late: Bool
        public let confidence: Int

        public init(
            target: String,
            lead: Int,
            snap: String,
            pending: Bool,
            earliest: String?,
            latest: String?,
            point: String?,
            absErr: Int?,
            hit: Bool?,
            floorViolation: Bool,
            late: Bool,
            confidence: Int
        ) {
            self.target = target
            self.lead = lead
            self.snap = snap
            self.pending = pending
            self.earliest = earliest
            self.latest = latest
            self.point = point
            self.absErr = absErr
            self.hit = hit
            self.floorViolation = floorViolation
            self.late = late
            self.confidence = confidence
        }
    }

    public struct BacktestLeadStats: Codable, Equatable, Sendable {
        public let nCycles: Int
        public let nWindows: Int
        public let windowHitRate: Double?
        public let floorViolationRate: Double?
        public let lateRate: Double?
        public let nScored: Int
        public let medianAbsErr: Double?
        public let meanAbsErr: Double?
        public let medianSignedErr: Double?
        public let pctPending: Double?

        public init(
            nCycles: Int,
            nWindows: Int,
            windowHitRate: Double?,
            floorViolationRate: Double?,
            lateRate: Double?,
            nScored: Int,
            medianAbsErr: Double?,
            meanAbsErr: Double?,
            medianSignedErr: Double?,
            pctPending: Double?
        ) {
            self.nCycles = nCycles
            self.nWindows = nWindows
            self.windowHitRate = windowHitRate
            self.floorViolationRate = floorViolationRate
            self.lateRate = lateRate
            self.nScored = nScored
            self.medianAbsErr = medianAbsErr
            self.meanAbsErr = meanAbsErr
            self.medianSignedErr = medianSignedErr
            self.pctPending = pctPending
        }
    }

    public struct BacktestCalibrationBand: Equatable, Sendable {
        public let range: (Int, Int)
        public let n: Int
        public let claimedConfidence: Double?
        public let realizedHitRate: Double?
        public let medianAbsErr: Double?
        public let medianWindowWidth: Double?
        public let nFixedWidth: Int
        public let fixedWidthHitRate: Double?

        public static func == (lhs: BacktestCalibrationBand, rhs: BacktestCalibrationBand) -> Bool {
            lhs.range.0 == rhs.range.0 &&
                lhs.range.1 == rhs.range.1 &&
                lhs.n == rhs.n &&
                lhs.claimedConfidence == rhs.claimedConfidence &&
                lhs.realizedHitRate == rhs.realizedHitRate &&
                lhs.medianAbsErr == rhs.medianAbsErr &&
                lhs.medianWindowWidth == rhs.medianWindowWidth &&
                lhs.nFixedWidth == rhs.nFixedWidth &&
                lhs.fixedWidthHitRate == rhs.fixedWidthHitRate
        }
    }

    public struct BacktestHeadline: Codable, Equatable, Sendable {
        public let windowHitRate: Double?
        public let medianAbsErr: Double?
        public let meanAbsErr: Double?
        public let nCycles: Int

        public init(
            windowHitRate: Double?,
            medianAbsErr: Double?,
            meanAbsErr: Double?,
            nCycles: Int
        ) {
            self.windowHitRate = windowHitRate
            self.medianAbsErr = medianAbsErr
            self.meanAbsErr = meanAbsErr
            self.nCycles = nCycles
        }
    }

    public struct BacktestResult: Equatable, Sendable {
        public let insufficient: Bool
        public let haveCycles: Int
        public let neededCycles: Int
        public let cyclesScored: Int
        public let leads: [Int]
        public let headlineLead: Int?
        public let headline: BacktestHeadline?
        public let perLead: [Int: BacktestLeadStats]
        public let calibration: [BacktestCalibrationBand]
        public let evaluations: [BacktestEvaluation]

        public init(
            insufficient: Bool,
            haveCycles: Int = 0,
            neededCycles: Int = 0,
            cyclesScored: Int = 0,
            leads: [Int] = [],
            headlineLead: Int? = nil,
            headline: BacktestHeadline? = nil,
            perLead: [Int: BacktestLeadStats] = [:],
            calibration: [BacktestCalibrationBand] = [],
            evaluations: [BacktestEvaluation] = []
        ) {
            self.insufficient = insufficient
            self.haveCycles = haveCycles
            self.neededCycles = neededCycles
            self.cyclesScored = cyclesScored
            self.leads = leads
            self.headlineLead = headlineLead
            self.headline = headline
            self.perLead = perLead
            self.calibration = calibration
            self.evaluations = evaluations
        }
    }

    public struct BacktestOptions: Sendable {
        public var trackingGoal: String
        public var cycleStage: String?
        public var leads: [Int]
        public var minPriorCycles: Int

        public init(
            trackingGoal: String = "track",
            cycleStage: String? = nil,
            leads: [Int] = [7, 3, 1],
            minPriorCycles: Int = 2
        ) {
            self.trackingGoal = trackingGoal
            self.cycleStage = cycleStage
            self.leads = leads
            self.minPriorCycles = minPriorCycles
        }
    }

    public static func backtest(days: [String: DayEntry], options: BacktestOptions) -> BacktestResult {
        backtest(
            days: days,
            trackingGoal: options.trackingGoal,
            cycleStage: options.cycleStage,
            leads: options.leads,
            minPriorCycles: options.minPriorCycles
        )
    }

    public static func backtest(
        days: [String: DayEntry],
        trackingGoal: String = "track",
        cycleStage: String? = nil,
        leads: [Int] = [7, 3, 1],
        minPriorCycles: Int = 2
    ) -> BacktestResult {
        let sortedLeads = leads.sorted(by: >)
        let raw = DateCore._getRawToday()
        defer {
            DateCore.setToday(raw)
        }

        let full = analyze(days: days, trackingGoal: trackingGoal, cycleStage: cycleStage)
        let starts = full.starts
        if starts.count < minPriorCycles + 1 {
            return BacktestResult(
                insufficient: true,
                haveCycles: max(0, starts.count - 1),
                neededCycles: minPriorCycles + 1
            )
        }

        var perLead: [Int: BacktestLeadStats] = [:]
        var evaluations: [BacktestEvaluation] = []

        for lead in sortedLeads {
            var absList: [Int] = []
            var signedList: [Int] = []
            var hits: [Int] = []
            var total = 0
            var pend = 0
            var floorViol = 0
            var late = 0

            for i in minPriorCycles..<starts.count {
                let actual = starts[i]
                let snap = DateCore.addISO(actual, -lead)
                if DateCore.diff(starts[i - 1], snap) < 2 { continue }
                let known = days.filter { $0.key <= snap }
                DateCore.setToday(snap)
                let p = analyze(days: known, trackingGoal: trackingGoal, cycleStage: cycleStage)
                if !p.hasData { continue }
                total += 1
                if p.predictionPending { pend += 1 }
                let earliest = p.predictionEarliest
                let latest = p.predictionLatest
                var hit: Bool? = nil
                var below = false
                var above = false
                if let earliest = earliest {
                    below = actual < earliest
                    above = latest != nil ? (actual > latest!) : false
                    let isHit = latest != nil ? (actual >= earliest && actual <= latest!) : (actual >= earliest)
                    hit = isHit
                    hits.append(isHit ? 1 : 0)
                    if below { floorViol += 1 }
                    if above { late += 1 }
                }
                let point: String?
                if let nextS = p.nextStart {
                    point = nextS
                } else if let earliest = earliest, let latest = latest {
                    point = DateCore.addISO(earliest, jsRound(Double(DateCore.diff(earliest, latest)) / 2.0))
                } else {
                    point = nil
                }
                if let point = point {
                    let e = DateCore.diff(point, actual)
                    signedList.append(e)
                    absList.append(abs(e))
                }
                evaluations.append(
                    BacktestEvaluation(
                        target: actual,
                        lead: lead,
                        snap: snap,
                        pending: p.predictionPending,
                        earliest: earliest,
                        latest: latest,
                        point: point,
                        absErr: point != nil ? abs(DateCore.diff(point!, actual)) : nil,
                        hit: hit,
                        floorViolation: below,
                        late: above,
                        confidence: p.confidence
                    )
                )
            }

            perLead[lead] = BacktestLeadStats(
                nCycles: total,
                nWindows: hits.count,
                windowHitRate: !hits.isEmpty ? Double(hits.reduce(0, +)) / Double(hits.count) : nil,
                floorViolationRate: !hits.isEmpty ? Double(floorViol) / Double(hits.count) : nil,
                lateRate: !hits.isEmpty ? Double(late) / Double(hits.count) : nil,
                nScored: absList.count,
                medianAbsErr: median(absList),
                meanAbsErr: !absList.isEmpty ? Double(absList.reduce(0, +)) / Double(absList.count) : nil,
                medianSignedErr: median(signedList),
                pctPending: total > 0 ? Double(pend) / Double(total) : nil
            )
        }

        let bands = [(0, 40), (40, 60), (60, 75), (75, 101)]
        let calibration: [BacktestCalibrationBand] = bands.compactMap { (lo, hi) in
            let rows = evaluations.filter { $0.hit != nil && (lo..<hi).contains($0.confidence) }
            let n = rows.count
            if n == 0 { return nil }
            let errs = rows.compactMap { $0.absErr }
            let widths = rows.compactMap { r -> Int? in
                guard let e = r.earliest, let l = r.latest else { return nil }
                return DateCore.diff(e, l) + 1
            }
            let fixedRows = rows.filter { $0.absErr != nil }
            return BacktestCalibrationBand(
                range: (lo, min(hi, 100)),
                n: n,
                claimedConfidence: Double(rows.reduce(0) { $0 + $1.confidence }) / Double(n),
                realizedHitRate: Double(rows.filter { $0.hit == true }.count) / Double(n),
                medianAbsErr: median(errs),
                medianWindowWidth: median(widths),
                nFixedWidth: fixedRows.count,
                fixedWidthHitRate: !fixedRows.isEmpty
                    ? Double(fixedRows.filter { ($0.absErr ?? 999) <= CALIBRATION_FIXED_WINDOW_DAYS }.count) / Double(fixedRows.count)
                    : nil
            )
        }

        let headlineLead = sortedLeads.first
        let head = headlineLead.flatMap { perLead[$0] }
        return BacktestResult(
            insufficient: false,
            cyclesScored: starts.count - minPriorCycles,
            leads: sortedLeads,
            headlineLead: headlineLead,
            headline: BacktestHeadline(
                windowHitRate: head?.windowHitRate,
                medianAbsErr: head?.medianAbsErr,
                meanAbsErr: head?.meanAbsErr,
                nCycles: head?.nCycles ?? 0
            ),
            perLead: perLead,
            calibration: calibration,
            evaluations: evaluations
        )
    }
}
