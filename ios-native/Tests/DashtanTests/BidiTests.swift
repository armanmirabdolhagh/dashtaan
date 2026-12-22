import Testing
import Foundation
@testable import Dashtan

/// Bidi.swift, the twin of src/bidi.js and Bidi.kt: the same vectors as test/bidi-isolate.test.js and BidiTest.kt.
/// Negative controls (run 2026-12-21, each restored): `isolateLatin` returning its input fails 1, 2, 4, 5;
/// dropping the bracket step fails 1, 2, 4, 5; dropping "color" from `notText` fails 4.
extension DashtanTests {
@Suite("Bidi isolation of Latin runs")
struct BidiTests {
    static let F = String(Character(Bidi.FSI)), P = String(Character(Bidi.PDI))
    static let ec = "(Levonorgestrel / Plan B / NorLevo)"

    @Test("1 the EC run, brackets included, is one isolate")
    func ecRun() {
        let (F, P, ec) = (Self.F, Self.P, Self.ec)
        #expect(Bidi.isolateLatin("لیوونورجیسٹریل \(ec) — ۱.۵ ملی گرام", rtl: true) == "لیوونورجیسٹریل \(F)\(ec)\(P) — ۱.۵ ملی گرام")
        #expect(Bidi.isolateLatin("دمای پایه بدن (BBT)", rtl: true) == "دمای پایه بدن \(F)(BBT)\(P)")
        #expect(Bidi.isolateLatin("(PCOS یا تخمدان)", rtl: true) == "(\(F)PCOS\(P) یا تخمدان)")
    }

    @Test("2 neutrals between Latin tokens join the run, trailing punctuation does not")
    func neutrals() {
        let (F, P) = (Self.F, Self.P)
        let src = "Teede et al. 2023 — International evidence-based guideline (JCEM)"
        #expect(Bidi.isolateLatin("منبع: \(src).", rtl: true) == "منبع: \(F)\(src)\(P).")
        #expect(Bidi.isolateLatin("STRAW+10 و DSM-5 را", rtl: true) == "\(F)STRAW+10\(P) و \(F)DSM-5\(P) را")
    }

    @Test("3 RTL-only and LTR-locale text are unchanged, and it is idempotent")
    func unchanged() {
        let fa = "این متن فقط فارسی است (۱۲ روز)."
        #expect(Bidi.isolateLatin(fa, rtl: true) == fa)
        let en = "Take \(Self.ec) within 72 hours."
        #expect(Bidi.isolateLatin(en, rtl: false) == en)
        let data = Data(#"{"title":"(BBT)"}"#.utf8)
        #expect(Bidi.isolateJSON(data, rtl: false) == data)
        let once = Bidi.isolateLatin("قرص \(Self.ec)", rtl: true)
        #expect(Bidi.isolateLatin(once, rtl: true) == once)
    }

    @Test("4 data keys keep their bytes, drawn text is isolated")
    func dataKeys() throws {
        let (F, P) = (Self.F, Self.P)
        let json = #"{"key":"seeDoctor","color":"var(--warning)","id":"pcos","label":"به پزشک (GP)","sources":[{"t":"WHO — fact sheet","href":"https://www.who.int/x"}]}"#
        let out = try #require(try JSONSerialization.jsonObject(with: Bidi.isolateJSON(Data(json.utf8), rtl: true)) as? [String: Any])
        #expect(out["key"] as? String == "seeDoctor")
        #expect(out["color"] as? String == "var(--warning)")
        #expect(out["id"] as? String == "pcos")
        #expect(out["label"] as? String == "به پزشک \(F)(GP)\(P)")
        let src = try #require((out["sources"] as? [[String: Any]])?.first)
        #expect(src["t"] as? String == "\(F)WHO — fact sheet\(P)")
        #expect(src["href"] as? String == "https://www.who.int/x")
    }

    @Test("5 the shipped Urdu EC guide's levonorgestrel option is one isolate, through DayGuides.shipped")
    func shippedUrdu() throws {
        let g = try #require(DayGuides.shipped("ur"))
        #expect(g.emergencyContraceptionGuide.options.contains { $0.name.contains("\(Self.F)\(Self.ec)\(Self.P)") })
        let en = try #require(DayGuides.shipped("en"))
        #expect(!en.emergencyContraceptionGuide.options.contains { $0.name.unicodeScalars.contains(Bidi.FSI) })
    }
}
}
