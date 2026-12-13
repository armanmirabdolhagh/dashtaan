import Testing
import Foundation
@testable import Dashtan

/// GranularSymptomGrid's context card (components.jsx `contextSid`): which symptom the «… طبیعیه؟» card
/// speaks about, and that low mood and anxiety carry the help lines. Twin of `SymptomContextTest.kt`.
extension DashtanTests {
@Suite("Symptom context card")
struct SymptomContextTests {
    private static func catalog() throws -> Catalog {
        try Catalog.parse(Data(contentsOf: InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/catalogs.json")))
    }

    @Test("the catalog carries the PWA's context keys, and every key exists")
    func keys() throws {
        let cat = try Self.catalog()
        let ctx = try #require(cat.symptomContext?["cramps"])
        #expect(ctx.normalKey == "symptom.context.cramps.normal" && ctx.seeDoctorKey == "symptom.context.cramps.seeDoctor")
        let fa = try JSONSerialization.jsonObject(with: Data(contentsOf: InsightsModelGoldenTests.repoRoot
            .appendingPathComponent("ios-native/Dashtan/Resources/i18n/fa.json"))) as? [String: String] ?? [:]
        for (_, c) in cat.symptomContext ?? [:] { #expect(fa[c.normalKey] != nil && fa[c.seeDoctorKey] != nil, "\(c.normalKey)") }
        // The help lines hang off these two cards: both must have a card to hang from.
        for sid in CrisisLineData.symptoms { #expect(cat.symptomContext?[sid] != nil, "\(sid)") }
    }

    @Test("the LH status line and the first-period row read as the PWA's")
    func lhAndMenarche() {
        #expect(DayLog.lhStatusKey(nil) == "lhPicker.status.empty")
        #expect(["negative", "positive", "peak"].map(DayLog.lhStatusKey) == ["lhPicker.status.negative", "lhPicker.status.positive", "lhPicker.status.peak"])
        let bundles = InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/i18n")
        let prev = I18n.locale
        I18n.install { l in try? Data(contentsOf: bundles.appendingPathComponent("\(l).json")) }
        I18n.setLocale("fa")
        defer { I18n.install(I18n.defaultSource); I18n.setLocale(prev) }
        #expect(ProfileEditModel.menarcheRowText(nil) == I18n.t("profileSettings.menarche.unrecorded"))
        let p = CoercionSafeStore.UserProfile(lifeStage: "menarche", menarcheApprox: "2024-09")
        #expect(ProfileEditModel.menarcheRowText(p) == I18n.t("profileSettings.menarche.recorded", ["year": 2024]))
        #expect(ProfileEditModel.menarcheRowText(p).contains("۲۰۲۴")) // her digits, not "2024"
    }

    @Test("the last tapped wins while logged; a deleted chip does not keep its card")
    func which() throws {
        let cat = try Self.catalog()
        #expect(DayLog.contextSymptomId(lastTapped: "cramps", selected: ["cramps", "headache"], catalog: cat) == "cramps")
        #expect(DayLog.contextSymptomId(lastTapped: "headache", selected: ["cramps"], catalog: cat) == "cramps")
        #expect(cat.symptomContext?["fatigue"] != nil, "fixture: fatigue has context")
        #expect(DayLog.contextSymptomId(lastTapped: nil, selected: ["cramps", "fatigue"], catalog: cat) == "fatigue")
        #expect(DayLog.contextSymptomId(lastTapped: "cramps", selected: [], catalog: cat) == nil)
    }
}
}
