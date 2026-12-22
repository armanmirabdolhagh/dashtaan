import Testing
import Foundation
@testable import Dashtan

/// The wiki outside its tab against personal-golden.json (scripts/native-parity-personal-golden.mjs):
/// engine.js latenessContext / opkStartDay, the Persian LatenessNote, and dangerCheck.js's outcome rule
/// over content/dangerCheck.json. Twin of `PersonalAnswersGoldenTest.kt`.
extension DashtanTests {
@Suite("Personal answers golden", .serialized)
struct PersonalAnswersGoldenTests {
    static let resources = NativeContentModelsTests.resources
    static func table() -> WikiMoments.DangerTable {
        WikiMoments.parseDangerTable(try? Data(contentsOf: resources.appendingPathComponent("content/dangerCheck.json")))
    }

    static func lateness(_ v: Any?) -> PersonalAnswers.Lateness? {
        guard let o = v as? [String: Any], let d = o["daysPast"] as? Int, let verdict = o["verdict"] as? String else { return nil }
        return .init(daysPast: d, longestPast: o["longestPast"] as? Int, verdict: verdict)
    }
    static func opk(_ v: Any?) -> PersonalAnswers.OpkStart? {
        guard let o = v as? [String: Any], let d = o["startCycleDay"] as? Int, let s = o["startDate"] as? String, let b = o["basis"] as? String else { return nil }
        return .init(startCycleDay: d, startDate: s, basis: b)
    }
    static func lateNote(_ v: Any?) -> WikiMoments.LateNote? {
        guard let o = v as? [String: Any], let link = o["link"] as? String, let art = o["article"] as? String else { return nil }
        return .init(paragraphs: o["paragraphs"] as? [String] ?? [], link: link, article: art)
    }

    @Test("lateness, the ovulation-kit day and LatenessNote match the PWA")
    func golden() throws {
        let rich = try InsightsModelGoldenTests.load("analyze-rich-golden.json")
        let golden = try InsightsModelGoldenTests.load("personal-golden.json")
        let today = try #require(golden["today"] as? String)
        let audience = WikiModel.parseAudience(try? Data(contentsOf: Self.resources.appendingPathComponent("content/wiki.audience.json")))
        let bySeed = Dictionary(uniqueKeysWithValues: (rich["cases"] as? [[String: Any]] ?? []).map { ("\($0["seed"] ?? "")", $0) })
        let prevToday = DateCore._getRawToday()
        DateCore.setToday(today)
        let prevLocale = I18n.locale
        I18n.install { l in try? Data(contentsOf: Self.resources.appendingPathComponent("i18n/\(l).json")) }
        I18n.setLocale("fa")
        defer { DateCore.setToday(prevToday); I18n.install(I18n.defaultSource); I18n.setLocale(prevLocale) }
        var failures: [String] = []
        for g in golden["cases"] as? [[String: Any]] ?? [] {
            let seed = "\(g["seed"] ?? "")"
            let (a, _) = try InsightsModelGoldenTests.analyze(try #require(bySeed[seed]))
            let late = PersonalAnswers.latenessContext(a, today: today)
            let opk = PersonalAnswers.opkStartDay(a)
            let note = WikiMoments.lateNote(.init(a: a, today: today, lifeStage: g["lifeStage"] as? String, audience: audience))
            // The Calendar gate (2026-12-05): lateCardOnCalendar per patient, and never under decoy.
            let card = WikiMoments.showsLateCard(isDecoy: false, a: a)
            if WikiMoments.showsLateCard(isDecoy: true, a: a), failures.count < 30 { failures.append("seed \(seed): late card under decoy") }
            if (late != Self.lateness(g["lateness"]) || opk != Self.opk(g["opk"]) || note != Self.lateNote(g["late"])
                || card != (g["lateCard"] as? Bool)), failures.count < 30 {
                failures.append("seed \(seed): js=\(g["lateness"] ?? "nil") \(g["opk"] ?? "nil") \(g["late"] ?? "nil")\n swift=\(String(describing: late)) \(String(describing: opk)) \(String(describing: note)) card=\(card) js card=\(g["lateCard"] ?? "nil")")
            }
        }
        #expect(failures.isEmpty, "\(failures.joined(separator: "\n"))")
    }

    // DangerCheck.jsx (2026-12-21): «آزمایشی» everywhere in the check except above the emergency result.
    @Test("the experimental badge is absent only on the emergency result")
    func dangerBadge() {
        let table = Self.table()
        #expect(WikiMoments.showsBadge(nil), "chooser / signs")
        #expect(!WikiMoments.showsBadge(WikiMoments.outcome(table, path: "afterBirth", ticked: ["postpartumWarning.card.signs.bleeding"])), "emergency")
        #expect(WikiMoments.showsBadge(WikiMoments.outcome(table, path: "afterBirth", ticked: ["postpartumWarning.card.signs.fever"])), "today")
        #expect(WikiMoments.showsBadge(WikiMoments.Outcome(level: "watch", anySign: true)), "watch, a sign")
        #expect(WikiMoments.showsBadge(WikiMoments.outcome(table, path: "afterBirth", ticked: [])), "none")
    }

    @Test("the danger-sign outcome rule matches dangerCheck.js")
    func danger() throws {
        let table = Self.table()
        let golden = try InsightsModelGoldenTests.load("personal-golden.json")
        var failures: [String] = []
        for v in golden["danger"] as? [[String: Any]] ?? [] {
            let path = v["path"] as? String ?? ""
            let ticked = v["ticked"] as? [String] ?? []
            let got = WikiMoments.outcome(table, path: path, ticked: ticked)
            let want = WikiMoments.Outcome(level: v["level"] as? String ?? "", anySign: v["anySign"] as? Bool ?? false)
            if got != want { failures.append("\(path) \(ticked): js=\(want) swift=\(got)") }
        }
        #expect(failures.isEmpty, "\(failures.joined(separator: "\n"))")
    }

    @Test("every path is there and every sign has copy")
    func copy() {
        let prevLocale = I18n.locale
        I18n.install { l in try? Data(contentsOf: Self.resources.appendingPathComponent("i18n/\(l).json")) }
        I18n.setLocale("fa")
        defer { I18n.install(I18n.defaultSource); I18n.setLocale(prevLocale) }
        let table = Self.table()
        #expect(table.paths.map(\.id).sorted() == ["afterBirth", "heavyBleeding", "pregnancy", "pregnancyEnded"])
        // Keys the screens build from data (not literals).
        let built = table.paths.map { "dangerCheck.path.\($0.id)" }
            + ["emergency", "today", "watchSign", "none"].flatMap { ["dangerCheck.result.\($0).title", "dangerCheck.result.\($0).text"] }
            + table.cards.values.flatMap { $0 }
        for k in built { #expect(I18n.t(k) != k, "missing copy: \(k)") }
        for p in table.paths {
            #expect(!p.signs.isEmpty, "\(p.id)")
            for s in p.signs { #expect(I18n.t(s.key) != s.key, "missing copy: \(s.key)") }
        }
    }

    /// Coercion threat model: no way into the wiki, the check or her lateness from the decoy view.
    @Test("every entry is absent under decoy")
    func decoy() {
        #expect(!WikiMoments.showsInsightsSearch(isDecoy: true))
        #expect(!WikiMoments.showsDangerCheck(isDecoy: true))
        // showsLateCard's decoy half is checked per golden patient in golden() (it now needs an analysis).
        #expect(!WikiMoments.showsMissedPillLink(missedDoseActive: true, isDecoy: true))
        #expect(WikiMoments.showsInsightsSearch(isDecoy: false))
        #expect(WikiMoments.showsMissedPillLink(missedDoseActive: true, isDecoy: false))
        #expect(!WikiMoments.showsMissedPillLink(missedDoseActive: false, isDecoy: false))
    }
}
}
