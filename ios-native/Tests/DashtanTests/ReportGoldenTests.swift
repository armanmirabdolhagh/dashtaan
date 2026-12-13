import Testing
import Foundation
@testable import Dashtan

/// The visit-prep brief and the doctor report against report-golden.json
/// (scripts/native-parity-report-golden.mjs: generateMedicalBrief and the rendered <MedicalReport>).
/// Twin of `ReportGoldenTest.kt`.
extension DashtanTests {
@Suite("Report golden", .serialized)
struct ReportGoldenTests {
    static func catalog() throws -> Catalog {
        try Catalog.parse(Data(contentsOf: InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/catalogs.json")))
    }

    static func strs(_ v: Any?) -> [String?] { (v as? [Any] ?? []).map { $0 as? String } }

    /// Runs `check` for every patient with today pinned and the Persian bundle loaded; returns the mismatches.
    static func eachCase(_ check: (_ g: [String: Any], _ a: AnalyzeResult, _ days: [String: DayEntry], _ today: String, _ fail: (String) -> Void) throws -> Void) throws -> [String] {
        let rich = try InsightsModelGoldenTests.load("analyze-rich-golden.json")
        let golden = try InsightsModelGoldenTests.load("report-golden.json")
        let today = try #require(golden["today"] as? String)
        let bySeed = Dictionary(uniqueKeysWithValues: (rich["cases"] as? [[String: Any]] ?? []).map { ("\($0["seed"] ?? "")", $0) })
        let prevToday = DateCore._getRawToday()
        DateCore.setToday(today)
        let prevLocale = I18n.locale
        let bundles = InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/i18n")
        I18n.install { l in try? Data(contentsOf: bundles.appendingPathComponent("\(l).json")) }
        I18n.setLocale("fa")
        defer { DateCore.setToday(prevToday); I18n.install(I18n.defaultSource); I18n.setLocale(prevLocale) }
        var failures: [String] = []
        for g in golden["cases"] as? [[String: Any]] ?? [] {
            let seed = "\(g["seed"] ?? "")"
            let (a, days) = try InsightsModelGoldenTests.analyze(try #require(bySeed[seed]))
            try check(g, a, days, today) { if failures.count < 30 { failures.append("seed \(seed) \($0)") } }
        }
        return failures
    }

    @Test("the visit brief matches the PWA")
    func brief() throws {
        let catalog = try Self.catalog()
        let failures = try Self.eachCase { g, a, days, today, fail in
            for (name, includeSex) in [("plain", false), ("sex", true)] {
                let want = (g["brief"] as? [String: Any])?[name] as? [String: Any]
                let got = VisitBriefModel.brief(.init(a: a, days: days, today: today, calSystem: "jalali", includeSex: includeSex, catalog: catalog))
                guard let want else { if got != nil { fail("\(name): js=null swift=\(String(describing: got))") }; continue }
                let facts = (want["facts"] as? [[Any]] ?? []).map { Self.strs($0) }
                let questions = (want["questions"] as? [[Any]] ?? []).map { Self.strs($0) }
                let gotFacts = got?.facts.map { [$0.label, $0.value] as [String?] } ?? []
                let gotQuestions = got?.questions.map { [$0.text, $0.evidence] } ?? []
                if facts != gotFacts { fail("\(name) facts:\n  js=\(facts)\n  swift=\(gotFacts)") }
                if questions != gotQuestions { fail("\(name) questions:\n  js=\(questions)\n  swift=\(gotQuestions)") }
            }
        }
        #expect(failures.isEmpty, "\(failures.joined(separator: "\n"))")
    }

    /// A block as the golden writes it: [type, text...]; tables as head + rows, stats as pairs.
    static func describe(_ b: ReportModel.Block) -> String {
        switch b {
        case .title(let s): return "title|\(s)"
        case .meta(let s): return "meta|\(s)"
        case .stats(let items): return "stats|" + items.map { "\($0.value)=\($0.label)" }.joined(separator: ";")
        case .alert(let s): return "alert|\(s)"
        case .heading(let s): return "heading|\(s)"
        case .subheading(let s): return "subheading|\(s)"
        case .note(let s): return "note|\(s)"
        case .table(let head, let rows, let phases, let marks):
            let base: String = "table|" + ([head] + rows).map { $0.joined(separator: "¦") }.joined(separator: "\n")
            guard let phases else { return base }
            let p: String = phases.map { $0 ?? "-" }.joined(separator: ",")
            let m: String = (marks ?? []).map { (row: [String?]) -> String in row.map { $0 ?? "-" }.joined(separator: ",") }.joined(separator: ";")
            return base + "|phases:" + p + "|marks:" + m
        case .chart(let c):
            guard let th = c.lineLabel else { return "chart|\(c.label)" }
            let bands: String = c.bands.map { "\($0.phase):\($0.from)-\($0.to)" }.joined(separator: ",")
            return "chart|\(c.label)|threshold:\(th)|bands:" + bands
        case .legend(let items): return "legend|" + items.map { "\($0.phase ?? "-")=\($0.text)" }.joined(separator: ";")
        }
    }

    static func describe(_ o: [String: Any]) -> String {
        let type = o["type"] as? String ?? ""
        func row(_ v: Any?) -> String { strs(v).map { $0 ?? "" }.joined(separator: "¦") }
        switch type {
        case "stats": return "stats|" + (o["items"] as? [[Any]] ?? []).map { p in let s = strs(p); return "\(s[0] ?? "")=\(s[1] ?? "")" }.joined(separator: ";")
        case "table":
            let base = "table|" + ([row(o["head"])] + (o["rows"] as? [Any] ?? []).map(row)).joined(separator: "\n")
            guard let phases = o["phases"] else { return base }
            let marks = (o["marks"] as? [Any] ?? []).map { strs($0).map { $0 ?? "-" }.joined(separator: ",") }.joined(separator: ";")
            return base + "|phases:" + strs(phases).map { $0 ?? "-" }.joined(separator: ",") + "|marks:" + marks
        case "chart":
            let base = "chart|\(o["label"] as? String ?? "")"
            guard let th = o["threshold"] as? String else { return base }
            let bands = (o["bands"] as? [Any] ?? []).map { b -> String in let s = strs(b); return "\(s[0] ?? ""):\(s[1] ?? "")-\(s[2] ?? "")" }
            return base + "|threshold:\(th)|bands:" + bands.joined(separator: ",")
        case "legend":
            return "legend|" + (o["items"] as? [Any] ?? []).map { p in let s = strs(p); return "\(s[0] ?? "-")=\(s[1] ?? "")" }.joined(separator: ";")
        default: return "\(type)|\(o["text"] as? String ?? "")"
        }
    }

    @Test("the report matches the rendered PWA")
    func report() throws {
        let catalog = try Self.catalog()
        let sets = try InsightsModelGoldenTests.load("report-golden.json")["optionSets"] as? [[String: Any]] ?? []
        let failures = try Self.eachCase { g, a, days, today, fail in
            let mrsJson = String(data: try JSONSerialization.data(withJSONObject: ["mrsAssessments": g["mrsAssessments"] ?? []]), encoding: .utf8)
            let mrs = MrsArchive.read(mrsJson)
            for set in sets {
                let name = set["name"] as? String ?? ""
                guard let want = (g["reports"] as? [String: Any])?[name] as? [[String: Any]] else { continue }
                let inc = set["include"] as? [String: Any] ?? [:]
                func on(_ k: String) -> Bool { inc[k] as? Bool ?? false }
                let got = ReportModel.build(.init(a: a, days: days, today: today, calSystem: "jalali",
                                                  include: .init(sex: on("sex"), drsp: on("drsp"), drspDetail: on("drspDetail")),
                                                  drspEnabled: set["drspEnabled"] as? Bool ?? false, mrs: mrs, catalog: catalog)).map(Self.describe)
                // The DRSP legend, the DRSP charts' threshold label and windows, and the DRSP grid's column phases and
                // cell marks are compared too (iOS since 2026-11-28; the golden has recorded them since 2026-11-24).
                let w = want.map(Self.describe)
                if w != got {
                    let i = w.indices.first { $0 >= got.count || w[$0] != got[$0] } ?? got.count
                    fail("\(name) block \(i):\n  js=\(i < w.count ? w[i] : "-")\n  swift=\(i < got.count ? got[i] : "-")")
                }
            }
        }
        #expect(failures.isEmpty, "\(failures.joined(separator: "\n"))")
    }
}
}
