import Testing
import Foundation
@testable import Dashtan

/// Every `analyze()` output field against the REAL PWA engine, for patients who log everything.
/// `test/fixtures/native-parity/analyze-rich-golden.json` is written by
/// `node scripts/native-parity-rich-golden.mjs`; days are already in sanitized backup shape, so they
/// are read with this app's own port of the PWA sanitizer (`PwaBackupCodec`).
extension DashtanTests {
@Suite("Rich golden parity with src/engine.js", .serialized)
struct RichGoldenParityTests {
    static let repoRoot = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
        .deletingLastPathComponent().deletingLastPathComponent()

    /// A canonical text form of a JSON value: sorted keys, integral numbers without a fraction.
    /// A key whose value is null is the same claim as an absent key (Codable omits nils).
    static func canon(_ v: JSONValue?) -> String {
        switch v {
        case nil, .null?: return "null"
        case .bool(let b)?: return b ? "true" : "false"
        case .number(let d)?: return d == d.rounded() && abs(d) < 1e15 ? String(Int64(d)) : String(d)
        case .string(let s)?: return "\"\(s)\""
        case .array(let a)?: return "[" + a.map { canon($0) }.joined(separator: ",") + "]"
        case .object(let o)?:
            let keys = o.keys.filter { o[$0] != .null }.sorted()
            return "{" + keys.map { "\"\($0)\":" + canon(o[$0]) }.joined(separator: ",") + "}"
        }
    }

    static func json(_ data: Data) throws -> Any { try JSONSerialization.jsonObject(with: data, options: [.fragmentsAllowed]) }

    @Test("every analyze() field matches src/engine.js on every rich golden case")
    func everyField() throws {
        let url = Self.repoRoot.appendingPathComponent("test/fixtures/native-parity/analyze-rich-golden.json")
        let root = try Self.json(Data(contentsOf: url)) as! [String: Any]
        let prevToday = DateCore._getRawToday()
        DateCore.setToday(root["today"] as? String)
        defer { DateCore.setToday(prevToday) }
        var mismatches: [String: Int] = [:]
        var examples: [String] = []
        for c in root["cases"] as! [[String: Any]] {
            let input = c["input"] as! [String: Any]
            let daysJson = JSONValue.parse(String(decoding: try JSONSerialization.data(withJSONObject: c["days"]!), as: UTF8.self))
            let days = PwaBackupCodec.sanitizeDays(daysJson)
            func decode<T: Decodable>(_ key: String, _: T.Type) throws -> T? {
                guard let v = input[key], !(v is NSNull) else { return nil }
                return try JSONDecoder().decode(T.self, from: JSONSerialization.data(withJSONObject: v, options: [.fragmentsAllowed]))
            }
            let a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(
                days: days,
                trackingGoal: input["trackingGoal"] as? String ?? "track",
                cycleStage: input["cycleStage"] as? String,
                perimenopauseFlag: input["perimenopauseFlag"] as? Bool ?? false,
                postpartum: try decode("postpartum", PostpartumState.self),
                pregnantSince: input["pregnantSince"] as? String,
                contraceptionState: try decode("contraceptionState", ContraceptionState.self),
                contraceptionEvents: try decode("contraceptionEvents", ContraceptionEvents.self) ?? ContraceptionEvents(),
                menarcheApprox: input["menarcheApprox"] as? String,
                pregnancyHistory: try decode("pregnancyHistory", [PregnancyEpisode].self) ?? [],
                intents: input["intents"] as? [String]))
            let actual = JSONValue.parse(String(decoding: try JSONEncoder().encode(a), as: UTF8.self))?.object ?? [:]
            let expected = JSONValue.parse(String(decoding: try JSONSerialization.data(withJSONObject: c["expected"]!), as: UTF8.self))?.object ?? [:]
            for (key, want) in expected {
                let w = Self.canon(want), g = Self.canon(actual[key])
                if w != g {
                    mismatches[key, default: 0] += 1
                    if examples.count < 25 { examples.append("seed \(c["seed"]!) (\(c["situation"]!)) \(key):\n  js=\(w.prefix(4000))\n  swift=\(g.prefix(4000))") }
                }
            }
        }
        #expect(mismatches.isEmpty, "Swift drifted from src/engine.js. Mismatches per field: \(mismatches.sorted { $0.key < $1.key })\n\(examples.joined(separator: "\n"))")
    }
}
}
