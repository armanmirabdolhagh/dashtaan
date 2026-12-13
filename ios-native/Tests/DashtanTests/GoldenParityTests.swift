import Testing
import Foundation
@testable import Dashtan

/// Cross-platform parity against the REAL PWA engine.
///
/// `scripts/native-parity-golden.mjs` runs `src/engine.js` over seeded synthetic patients and writes
/// `test/fixtures/native-parity/analyze-golden.json`. This suite replays every case through
/// `CycleEngine.analyze` and fails on any difference in the compared fields. When the PWA engine
/// changes, regenerate the file; this test then names exactly what the Swift port has not caught up on.
extension DashtanTests {
@Suite("Golden parity with src/engine.js", .serialized)
struct GoldenParityTests {

    struct GoldenFile: Decodable { let today: String; let fields: [String]; let cases: [GoldenCase] }
    struct GoldenDay: Decodable { let flow: String?; let bbt: Double?; let lh: String?; let mucus: String? }
    struct GoldenEpoch: Decodable { let method: String; let since: String; let stoppedAt: String }
    struct GoldenContraception: Decodable { let method: String?; let since: String?; let stoppedAt: String?; let history: [GoldenEpoch]? }
    struct GoldenPostpartum: Decodable { let since: String?; let breastfeeding: Bool? }
    struct GoldenPregnancy: Decodable { let since: String; let endedOn: String }
    struct GoldenInput: Decodable {
        let trackingGoal: String?
        let postpartum: GoldenPostpartum?
        let pregnantSince: String?
        let contraceptionState: GoldenContraception?
        let pregnancyHistory: [GoldenPregnancy]?
    }
    /// Every field optional: a key JS left undefined is absent from the file and is not compared.
    /// Nullable outputs are `T??`: outer nil = absent (skip), `.some(nil)` = JS returned null.
    struct Expected: Decodable {
        let hasData: Bool?; let cycleLength: Int?; let periodLength: Int?; let starts: [String]?
        let nextStart: String??; let daysToNext: Int??; let cycleDay: Int??; let phase: String??
        let predictionPending: Bool?; let predictionEarliest: String??; let predictionLatest: String??
        let fertileStart: String??; let fertileEnd: String??; let confidence: Int?; let regularity: String?
        let isHighlyIrregular: Bool?; let contraception: Bool?; let contraceptionActive: Bool?
        let predictionsSuspended: Bool?; let possiblePregnancy: Bool?; let unusuallyLongCycle: Bool?

        enum K: String, CodingKey {
            case hasData, cycleLength, periodLength, starts, nextStart, daysToNext, cycleDay, phase,
                 predictionPending, predictionEarliest, predictionLatest, fertileStart, fertileEnd,
                 confidence, regularity, isHighlyIrregular, contraception, contraceptionActive,
                 predictionsSuspended, possiblePregnancy, unusuallyLongCycle
        }
        init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: K.self)
            func nullable<T: Decodable>(_ k: K, _: T.Type) throws -> T?? {
                guard c.contains(k) else { return nil }
                return .some(try c.decodeNil(forKey: k) ? nil : c.decode(T.self, forKey: k))
            }
            hasData = try c.decodeIfPresent(Bool.self, forKey: .hasData)
            cycleLength = try c.decodeIfPresent(Int.self, forKey: .cycleLength)
            periodLength = try c.decodeIfPresent(Int.self, forKey: .periodLength)
            starts = try c.decodeIfPresent([String].self, forKey: .starts)
            nextStart = try nullable(.nextStart, String.self)
            daysToNext = try nullable(.daysToNext, Int.self)
            cycleDay = try nullable(.cycleDay, Int.self)
            phase = try nullable(.phase, String.self)
            predictionPending = try c.decodeIfPresent(Bool.self, forKey: .predictionPending)
            predictionEarliest = try nullable(.predictionEarliest, String.self)
            predictionLatest = try nullable(.predictionLatest, String.self)
            fertileStart = try nullable(.fertileStart, String.self)
            fertileEnd = try nullable(.fertileEnd, String.self)
            confidence = try c.decodeIfPresent(Int.self, forKey: .confidence)
            regularity = try c.decodeIfPresent(String.self, forKey: .regularity)
            isHighlyIrregular = try c.decodeIfPresent(Bool.self, forKey: .isHighlyIrregular)
            contraception = try c.decodeIfPresent(Bool.self, forKey: .contraception)
            contraceptionActive = try c.decodeIfPresent(Bool.self, forKey: .contraceptionActive)
            predictionsSuspended = try c.decodeIfPresent(Bool.self, forKey: .predictionsSuspended)
            possiblePregnancy = try c.decodeIfPresent(Bool.self, forKey: .possiblePregnancy)
            unusuallyLongCycle = try c.decodeIfPresent(Bool.self, forKey: .unusuallyLongCycle)
        }
    }
    struct GoldenCase: Decodable { let seed: Int; let situation: String; let days: [String: GoldenDay]; let input: GoldenInput; let expected: Expected }

    static func goldenURL() -> URL {
        // ios-native/Tests/DashtanTests/<this file> → repo root is three levels up.
        URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
            .deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("test/fixtures/native-parity/analyze-golden.json")
    }

    /// Compares one field; `nil` expected means "absent in JS" and is skipped.
    static func cmp<T: Equatable>(_ name: String, _ expected: T?, _ actual: T, _ out: inout [String], _ tag: String) {
        guard let e = expected else { return }
        if e != actual { out.append("\(tag) \(name): js=\(e) swift=\(actual)") }
    }

    @Test("Swift analyze matches src/engine.js on every golden case")
    func swiftMatchesJsEngine() throws {
        let data = try Data(contentsOf: Self.goldenURL())
        let golden = try JSONDecoder().decode(GoldenFile.self, from: data)
        let prevToday = DateCore._getRawToday()
        DateCore.setToday(golden.today)
        defer { DateCore.setToday(prevToday) }
        var failures: [String] = []
        for c in golden.cases {
            let days = c.days.mapValues { DayEntry(flow: $0.flow, bbt: $0.bbt, lh: $0.lh, mucus: $0.mucus) }
            let cs = c.input.contraceptionState.map { ContraceptionState(method: $0.method, since: $0.since, stoppedAt: $0.stoppedAt,
                history: ($0.history ?? []).map { ContraceptionEpoch(method: $0.method, since: $0.since, stoppedAt: $0.stoppedAt) }) }
            let pp = c.input.postpartum.map { PostpartumState(since: $0.since, breastfeeding: $0.breastfeeding ?? false) }
            let preg = (c.input.pregnancyHistory ?? []).map { PregnancyEpisode(since: $0.since, endedOn: $0.endedOn) }
            let a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(
                days: days, trackingGoal: c.input.trackingGoal ?? "track", postpartum: pp,
                pregnantSince: c.input.pregnantSince, contraceptionState: cs,
                contraceptionEvents: ContraceptionEvents(), pregnancyHistory: preg))
            let e = c.expected, tag = "seed \(c.seed) (\(c.situation))"
            Self.cmp("hasData", e.hasData, a.hasData, &failures, tag)
            Self.cmp("cycleLength", e.cycleLength, a.cycleLength, &failures, tag)
            Self.cmp("periodLength", e.periodLength, a.periodLength, &failures, tag)
            Self.cmp("starts", e.starts, a.starts, &failures, tag)
            Self.cmp("nextStart", e.nextStart, a.nextStart, &failures, tag)
            Self.cmp("daysToNext", e.daysToNext, a.daysToNext, &failures, tag)
            Self.cmp("cycleDay", e.cycleDay, a.cycleDay, &failures, tag)
            Self.cmp("phase", e.phase, a.phase, &failures, tag)
            Self.cmp("predictionPending", e.predictionPending, a.predictionPending, &failures, tag)
            Self.cmp("predictionEarliest", e.predictionEarliest, a.predictionEarliest, &failures, tag)
            Self.cmp("predictionLatest", e.predictionLatest, a.predictionLatest, &failures, tag)
            Self.cmp("fertileStart", e.fertileStart, a.fertileStart, &failures, tag)
            Self.cmp("fertileEnd", e.fertileEnd, a.fertileEnd, &failures, tag)
            Self.cmp("confidence", e.confidence, a.confidence, &failures, tag)
            Self.cmp("regularity", e.regularity, a.regularity, &failures, tag)
            Self.cmp("isHighlyIrregular", e.isHighlyIrregular, a.isHighlyIrregular, &failures, tag)
            Self.cmp("contraception", e.contraception, a.contraception, &failures, tag)
            Self.cmp("contraceptionActive", e.contraceptionActive, a.contraceptionActive, &failures, tag)
            Self.cmp("predictionsSuspended", e.predictionsSuspended, a.predictionsSuspended, &failures, tag)
            Self.cmp("possiblePregnancy", e.possiblePregnancy, a.possiblePregnancy, &failures, tag)
            Self.cmp("unusuallyLongCycle", e.unusuallyLongCycle, a.unusuallyLongCycle, &failures, tag)
        }
        #expect(failures.isEmpty, "Swift drifted from src/engine.js (\(failures.count) mismatches):\n\(failures.prefix(40).joined(separator: "\n"))")
    }
}
}
