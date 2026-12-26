import Testing
import Foundation
@testable import Dashtan

/// The generated catalogs/content and the models that read them, against the PWA's own goldens.
/// Swift twin of `NativeContentModelsTest.kt`.
extension DashtanTests {
@Suite("Native content models", .serialized)
struct NativeContentModelsTests {
    static let iosRoot = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
    static let resources = iosRoot.appendingPathComponent("Dashtan/Resources")
    static let fixtures = iosRoot.deletingLastPathComponent().appendingPathComponent("test/fixtures/native-parity")
    static func catalog() throws -> Catalog { try Catalog.parse(Data(contentsOf: resources.appendingPathComponent("catalogs.json"))) }
    static func installBundles() { let d = resources.appendingPathComponent("i18n"); I18n.install { l in try? Data(contentsOf: d.appendingPathComponent("\(l).json")) } }

    @Test("every catalog label key has Persian text")
    func labelKeys() throws {
        Self.installBundles(); I18n.setLocale("fa")
        let c = try Self.catalog()
        var keys = (c.symptoms.all + c.symptoms.period + c.symptoms.pms + c.symptoms.postPeriod + c.mucusTypes + c.disturbances +
            c.discharge.consistency + c.discharge.odor + c.dayRows + c.contraceptionMethods + c.emergencyContraceptionTypes + c.lifeStages + c.intents).map { $0.labelKey }
        keys += c.energyLevels.map { $0.labelKey } + c.flowLevels.map { $0.labelKey } + c.lhResults.map { $0.labelKey }
        #expect(keys.filter { I18n.t($0) == $0 }.isEmpty)
    }

    @Test("the pelvic-floor symptoms are on the day sheet, and every catalog symptom is reachable")
    func pelvicFloor() throws {
        let c = try Self.catalog()
        let ids = DayLog.symptomBlocks(c, enabled: nil, selected: []).flatMap { $0 }.map { $0.id }
        for id in ["exertion_leakage", "urge_leakage", "pelvic_bulge", "leg_weakness"] { #expect(ids.contains(id)) }
        #expect(Set(ids) == Set(c.symptoms.all.map { $0.id }))
    }

    @Test("sex panel: pain marks sex, good clears both, good again un-logs")
    func sexPanel() throws {
        let c = try Self.catalog()
        var e = DayEntry()
        e = DayLog.tapFeel(e, .pain, DayLog.poolSymptoms(e, c), c)
        #expect(e.sex?.happened == true && e.symptoms.contains("dyspareunia"))
        e = DayLog.tapFeel(e, .good, DayLog.poolSymptoms(e, c), c)
        #expect(!e.symptoms.contains("dyspareunia") && e.sex?.happened == true)
        e = DayLog.tapFeel(e, .good, DayLog.poolSymptoms(e, c), c)
        #expect(e.sex?.happened == false && !DayLog.sectionLogged("sex", e))
    }

    @Test("setSymptomLevel clears legacy aliases; discharge rows toggle and clear")
    func writes() throws {
        let c = try Self.catalog()
        let e = DayEntry(symptoms: ["pp_cramps"], postSymptoms: ["pp_cramps"], sympLevels: ["pp_cramps": 3])
        let on = DayLog.setSymptomLevel(e, "cramps", 2, c)
        #expect(on.symptoms == ["cramps"] && on.postSymptoms.isEmpty && on.sympLevels == ["cramps": 2])
        #expect(DayLog.setSymptomLevel(on, "cramps", 0, c).symptoms.isEmpty)
        var d = DayLog.toggleDischarge(DayEntry(), field: "odor", id: "fishy")
        d = DayLog.toggleDischarge(d, field: "odor", id: "fishy")
        #expect(d.discharge == nil)
    }

    @Test("cycle-analysis series match the PWA page on every rich golden case")
    func cycleAnalysis() throws {
        let root = JSONValue.parse(try String(contentsOf: Self.fixtures.appendingPathComponent("analyze-rich-golden.json"), encoding: .utf8))!.object!
        let prev = DateCore._getRawToday()
        DateCore.setToday(root["today"]?.string)
        defer { DateCore.setToday(prev) }
        var bad: [String] = []
        for c in root["cases"]!.array! {
            let o = c.object!
            guard let derived = o["derived"]?.object else { continue }
            let input = o["input"]!.object!
            func dec<T: Decodable>(_ k: String, _: T.Type) -> T? {
                guard let v = input[k], v != .null else { return nil }
                return try? JSONDecoder().decode(T.self, from: Data(v.encoded().utf8))
            }
            let days = PwaBackupCodec.sanitizeDays(o["days"])
            let a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(
                days: days, trackingGoal: input["trackingGoal"]?.string ?? "track", cycleStage: input["cycleStage"]?.string,
                perimenopauseFlag: input["perimenopauseFlag"]?.bool ?? false, postpartum: dec("postpartum", PostpartumState.self),
                pregnantSince: input["pregnantSince"]?.string, contraceptionState: dec("contraceptionState", ContraceptionState.self),
                contraceptionEvents: dec("contraceptionEvents", ContraceptionEvents.self) ?? ContraceptionEvents(),
                menarcheApprox: input["menarcheApprox"]?.string, pregnancyHistory: dec("pregnancyHistory", [PregnancyEpisode].self) ?? [],
                intents: dec("intents", [String].self)))
            func nums(_ k: String) -> [Double?] { derived[k]!.array!.map { $0.number } }
            func near(_ p: Double?, _ q: Double?) -> Bool {
                guard let p = p, let q = q else { return p == nil && q == nil }
                return abs(p - q) < 1e-9
            }
            func close(_ x: [Double?], _ y: [Double?]) -> Bool {
                guard x.count == y.count else { return false }
                for i in 0..<x.count where !near(x[i], y[i]) { return false }
                return true
            }
            let seed = o["seed"]!.number!
            if !close(nums("intensity"), CycleAnalysisModel.periodIntensityByDay(a, days)) { bad.append("seed \(seed) intensity") }
            if !close(nums("energy"), CycleAnalysisModel.energyByCycleDay(a, days)) { bad.append("seed \(seed) energy") }
            if derived["topSymptoms"]!.array!.compactMap({ $0.string }) != CycleAnalysisModel.topSymptoms(days) { bad.append("seed \(seed) topSymptoms") }
        }
        #expect(bad.isEmpty, "\(bad.prefix(20))")
    }

    @Test("screening results match the PWA Result component in every locale")
    func screening() throws {
        Self.installBundles()
        defer { I18n.setLocale("fa") }
        let root = JSONValue.parse(try String(contentsOf: Self.fixtures.appendingPathComponent("screening-golden.json"), encoding: .utf8))!.object!
        var models: [String: ScreeningModel] = [:]
        var bad: [String] = []
        for c in root["cases"]!.array! {
            let o = c.object!
            let l = o["locale"]!.string!
            I18n.setLocale(l)
            if models[l] == nil { models[l] = ScreeningModel(data: try Data(contentsOf: Self.resources.appendingPathComponent("content/screening.\(l).json"))) }
            guard let tool = models[l]!.readyTools().first(where: { $0.id == o["id"]!.string! }) else { bad.append("\(l) not ready"); continue }
            let got = models[l]!.resultBlocks(tool, o["values"]!.array!.map { $0.number.map { Int($0) } })
                .map { $0.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ") }
            let want = o["expected"]!.array!.compactMap { $0.string }
            if got != want { bad.append("\(l) \(tool.id):\n js=\(want)\n swift=\(got)") }
            // What saving this result would store (Screening.jsx summarizeResult) and the band title shown with it.
            let values = o["values"]!.array!.map { $0.number.map { Int($0) } }
            let sum = o["summary"]!.object!
            let mine = models[l]!.summarize(tool, values)
            let wantScore = sum["totalScore"]?.number.map { Int($0) }
            let wantBand = sum["band"]?.string, wantTitle = sum["bandTitle"]?.string
            let gotTitle = mine.band.flatMap { models[l]!.bandTitle(tool, $0) }
            if mine.totalScore != wantScore || mine.band != wantBand || gotTitle != wantTitle {
                bad.append("\(l) \(tool.id) \(values) summary: js=(\(String(describing: wantScore)), \(wantBand ?? "nil"), \(wantTitle ?? "nil")) swift=(\(String(describing: mine.totalScore)), \(mine.band ?? "nil"), \(gotTitle ?? "nil"))")
            }
        }
        #expect(bad.isEmpty, "\(bad.count) mismatches\n\(bad.prefix(4).joined(separator: "\n"))")
    }

    @Test("the picker lists the PWA's groups and cards; a positive self-harm answer pauses the quiz")
    func picker() throws {
        let fa = try #require(ScreeningModel(data: try Data(contentsOf: Self.resources.appendingPathComponent("content/screening.fa.json"))))
        let list = try #require(ScreeningModel.parsePickerList(try Data(contentsOf: Self.resources.appendingPathComponent("content/screeningList.fa.json"))))
        let groups = fa.pickerGroups(list)
        #expect(groups.first?.group.id == "mind" && groups.first?.tools.first?.id == "phq9")
        #expect(Set(groups.flatMap { $0.tools.map(\.id) }) == Set(fa.readyTools().map(\.id)))
        #expect(list.cards["phq9"]?.code == "PHQ-9" && list.cards["phq9"]?.timeframe != nil)
        let phq9 = try #require(fa.readyTools().first { $0.id == "phq9" })
        #expect(fa.pausesAfter(phq9, step: 8, option: 1))
        #expect(!fa.pausesAfter(phq9, step: 8, option: 0))
        #expect(!fa.pausesAfter(phq9, step: 7, option: 3))
        for l in I18n.shipped {
            #expect(ScreeningModel.parsePickerList(try Data(contentsOf: Self.resources.appendingPathComponent("content/screeningList.\(l).json"))) != nil, "\(l)")
        }
    }

    @Test("a wiki illustration is found per question, falls back to Persian labels, and is absent under decoy")
    func wikiPictures() throws {
        let m = try #require(WikiModel.parseIllustrations(try Data(contentsOf: Self.resources.appendingPathComponent("content/wikiIllustrations.json"))))
        let p = WikiModel.picture(m, articleId: "anatomy", index: 2, view: .init(isDecoy: false, locale: "en", dark: true))
        #expect(p?.file == "labia_variants-en-dark")
        #expect(p?.caption.isEmpty == false)
        #expect(WikiModel.picture(m, articleId: "anatomy", index: 2, view: .init(isDecoy: false, locale: "de", dark: false))?.file == "labia_variants-fa-light")
        #expect(WikiModel.picture(m, articleId: "anatomy", index: 2, view: .init(isDecoy: true, locale: "fa", dark: false)) == nil)
        #expect(WikiModel.picture(m, articleId: "anatomy", index: 1, view: .init(isDecoy: false, locale: "fa", dark: false)) == nil)
        for (_, byIndex) in m.questions { for (_, name) in byIndex { for l in I18n.shipped { for t in ["light", "dark"] {
            #expect(FileManager.default.fileExists(atPath: Self.resources.appendingPathComponent("wiki/\(name)-\(l)-\(t).webp").path), "\(name) \(l) \(t)")
        } } } }
    }

    @Test("every wiki locale parses")
    func wiki() throws {
        for l in I18n.shipped {
            let a = try WikiModel.parseArticles(Data(contentsOf: Self.resources.appendingPathComponent("content/wiki.\(l).json")))
            #expect(!a.isEmpty && a.allSatisfy { WikiModel.readMinutes($0) >= 1 })
        }
    }

    struct SearchCase: Decodable { let q: String; let ranked: [String]? }

    /// wikiSearch.js parity: every golden search (fixtures/native-parity/wiki-search-golden.json, written by
    /// scripts/native-content.mjs from test/fixtures/wiki-search-queries.json) returns the same ranked ids.
    @Test("wiki search returns what the PWA returns for every golden search")
    func wikiSearchGolden() throws {
        let golden = try JSONDecoder().decode([String: [SearchCase]].self, from: Data(contentsOf: Self.fixtures.appendingPathComponent("wiki-search-golden.json")))
        #expect(golden["fa"] != nil)
        var drift: [String] = []
        for (lang, cases) in golden {
            let index = WikiSearch.buildIndex(try WikiModel.parseArticles(Data(contentsOf: Self.resources.appendingPathComponent("content/wiki.\(lang).json"))))
            let synonyms = WikiSearch.parseSynonyms(try? Data(contentsOf: Self.resources.appendingPathComponent("content/wiki.synonyms.\(lang).json")))
            for c in cases {
                let actual = WikiSearch.search(index, c.q, synonyms).map { Array($0.prefix(10)).map(\.id) }
                if actual != c.ranked { drift.append("\(lang) «\(c.q)»: js=\(String(describing: c.ranked)) swift=\(String(describing: actual))") }
            }
        }
        #expect(drift.isEmpty, "\(drift.joined(separator: "\n"))")
    }

    @Test("an adolescent sees only the wiki allowlist; everyone else sees every article")
    func wikiAudience() throws {
        let fa = try WikiModel.parseArticles(Data(contentsOf: Self.resources.appendingPathComponent("content/wiki.fa.json")))
        let audience = WikiModel.parseAudience(try? Data(contentsOf: Self.resources.appendingPathComponent("content/wiki.audience.json")))
        let teen = WikiModel.forReader(fa, audience: audience, lifeStage: "menarche").map(\.id)
        #expect(teen.contains("puberty-menarche") && teen.contains("pregnancy-tests"))
        #expect(!teen.contains("anal-safety") && !teen.contains("first-time"))
        #expect(WikiModel.forReader(fa, audience: audience, lifeStage: "reproductive").count == fa.count)
        #expect(WikiModel.forReader(fa, audience: audience, lifeStage: nil).count == fa.count)
        #expect(WikiModel.forReader(fa, audience: WikiModel.parseAudience(nil), lifeStage: "menarche").isEmpty, "fails closed")
    }

    // translationReview.js (2026-12-21): Urdu, Pashto and Armenian articles and guides carry «آزمایشی»; nothing else does.
    @Test("the badge shows for Urdu, Pashto and Armenian only, and an allowlisted article drops it")
    func translationBadge() {
        let review = WikiModel.parseTranslationReview(try? Data(contentsOf: Self.resources.appendingPathComponent("content/translationReview.json")))
        for l in ["ur", "ps", "ur-PK", "hy"] { #expect(WikiModel.showsTranslationBadge(review, locale: l, articleId: "cycle-fundamentals"), "\(l)") }
        for l in ["fa", "en", "ar", "es", "fr"] { #expect(!WikiModel.showsTranslationBadge(review, locale: l, articleId: "cycle-fundamentals"), "\(l)") }
        #expect(WikiModel.showsTranslationBadge(review, locale: "ps"), "a guide has no article id")
        let reviewed = WikiModel.TranslationReview(locales: review.locales, reviewedArticles: ["cycle-fundamentals"])
        #expect(!WikiModel.showsTranslationBadge(reviewed, locale: "ur", articleId: "cycle-fundamentals"))
        #expect(WikiModel.showsTranslationBadge(reviewed, locale: "ur", articleId: "pcos"))
        #expect(WikiModel.showsTranslationBadge(WikiModel.parseTranslationReview(nil), locale: "ur", articleId: "cycle-fundamentals"), "fails closed")
    }

    @Test("wiki search folds ZWNJ, Arabic letters and diacritics the way the PWA does")
    func wikiSearchNormalize() {
        #expect(WikiSearch.normalize("لکه بینی") == WikiSearch.normalize("لکه\u{200C}بینی"))
        #expect(WikiSearch.normalize("چرخه پریود") == WikiSearch.normalize("چرخهٔ پريود"))
        #expect(WikiSearch.normalize("  (PCOS)! ") == " pcos ")
    }

    @Test("every locale's day-sheet guides parse with every field the cards show")
    func dayGuides() throws {
        for l in I18n.shipped {
            let g = try DayGuides.parse(Data(contentsOf: Self.resources.appendingPathComponent("content/dayGuides.\(l).json")))
            let tiers = g.dischargeSelfCheck + g.painSelfCheck + g.bleedSelfCheck
            #expect(!g.dischargeSelfCheck.isEmpty && !g.painSelfCheck.isEmpty && !g.bleedSelfCheck.isEmpty, "\(l)")
            #expect(g.bbtGuide.howTo.count > 0 && g.feverTssGuide.redFlags.count > 0, "\(l)")
            #expect(g.painReliefGuide.contraindications != nil && (g.emergencyContraceptionGuide.dos ?? []).count > 0 && (g.emergencyContraceptionGuide.donts ?? []).count > 0, "\(l)")
            #expect(g.birthControlComparisonGuide.tiers.allSatisfy { !$0.methods.isEmpty }, "\(l)")
            // A colour token the cards do not map would silently take the signal ink.
            #expect(Set(tiers.map(\.color)).isSubset(of: ["var(--text-dim)", "var(--warning)", "var(--signal)"]), "\(l)")
        }
    }

    @Test("the detailed widget speaks her language through the PWA's keys")
    func widgetLines() {
        Self.installBundles()
        var days: [String: DayEntry] = [:]
        for i in 0..<4 { days[DateCore.addISO("2026-09-01", i)] = DayEntry(flow: "medium"); days[DateCore.addISO("2026-09-29", i)] = DayEntry(flow: "medium") }
        let prevToday = DateCore._getRawToday()
        DateCore.setToday("2026-10-05")
        defer { DateCore.setToday(prevToday); I18n.setLocale("fa") }
        let a = CycleEngine.analyze(days: days)
        for l in ["fa", "en"] {
            I18n.setLocale(l)
            let snap = NotificationsAndWidgets.buildAndSaveWidgetSnapshot(a: a, days: days, today: "2026-10-05", widgetDetail: true)
            #expect(snap.line1 == I18n.t("calendar.headline.cycleDay", ["day": a.cycleDay]))
            let persian = snap.line2.unicodeScalars.contains { (0x0600...0x06FF).contains($0.value) }
            #expect(!snap.line2.isEmpty && persian == (l == "fa"), "\(l): \(snap.line2)")
        }
    }

    @Test("the bleed card says what components.jsx says, and stays quiet when she called it spotting")
    func bleedCard() {
        Self.installBundles()
        func ep(_ cls: String, _ reason: String, manual: Bool = false) -> BleedEpisode {
            BleedEpisode(start: "2026-10-01", end: "2026-10-04", len: 4, classification: cls, reason: reason, manual: manual)
        }
        let start = BleedClassification.card("2026-10-01", ep("period", "luteal-anchored"))
        #expect(start.headerKey == "bleed.classification.header.period_start" && start.reasonKey == "bleed.classification.reason.luteal_anchored" && start.action == .exclude)
        #expect(BleedClassification.card("2026-10-02", ep("period", "default")).headerKey == "bleed.classification.header.period_continuation")
        let manual = BleedClassification.card("2026-10-02", ep("spotting", "manual"))
        #expect(manual.headerKey == "bleed.classification.header.manual" && manual.action == .restore)
        #expect(BleedClassification.card("2026-10-02", ep("spotting", "fertile-signal")).headerKey == "bleed.classification.header.mid_cycle")
        // «This was my period» on any spotting but lochia, and undoing it (PWA 2026-12-23, E3).
        #expect(BleedClassification.card("2026-10-02", ep("spotting", "personal-baseline")).action == .confirm)
        #expect(BleedClassification.card("2026-10-02", ep("spotting", "postpartum-lochia")).action == .none)
        #expect(BleedClassification.card("2026-10-02", ep("period", "confirmed")).action == .unconfirm)
        let said = BleedClassification.Action.confirm.applied(to: DayEntry(flow: "light", notPeriod: true))
        #expect(said.isPeriod && !said.notPeriod)
        #expect(!BleedClassification.Action.unconfirm.applied(to: said).isPeriod)
        #expect(!BleedClassification.shows("spotting", ep("spotting", "spotting-only")))
        #expect(BleedClassification.shows("spotting", ep("period", "default")))
        #expect(!BleedClassification.shows(nil, ep("period", "default")))
        for cls in ["period", "spotting"] {
            for r in ["manual", "spotting-only", "ovulation-anchored", "fertile-signal", "personal-baseline", "personal-baseline-coldstart", "luteal-anchored", "premenstrual-precursor", "postpartum-lochia", "confirmed", "other"] {
                let c = BleedClassification.card("2026-10-02", ep(cls, r))
                for k in [c.headerKey, c.reasonKey, c.colorNoteKey] { #expect(I18n.t(k) != k, "\(k)") }
            }
        }
    }
}
}

extension DashtanTests {
@Suite("Backup flow and enabled tabs", .serialized)
struct BackupFlowTests {
    @Test("passphrase rule matches the PWA")
    func rule() {
        #expect(BackupFlow.passphraseProblem("short1") == "dataTab.encrypted.pingShort")
        #expect(BackupFlow.passphraseProblem("1234567890") == "dataTab.encrypted.pingAllDigits")
        #expect(BackupFlow.passphraseProblem("۱۲۳۴۵۶۷۸۹۰") == "dataTab.encrypted.pingAllDigits")
        #expect(BackupFlow.passphraseProblem("١٢٣٤٥٦٧٨٩٠") == "dataTab.encrypted.pingAllDigits")
        #expect(BackupFlow.passphraseProblem("kaj-tavoos-1405!") == nil)
    }

    @Test("the PWA-written encrypted fixture opens; a wrong passphrase says so")
    func encrypted() throws {
        let f = NativeContentModelsTests.fixtures.appendingPathComponent("pwa-codec-golden.json")
        let enc = JSONValue.parse(try String(contentsOf: f, encoding: .utf8))!.object!["encrypted"]!.object!
        let blob = enc["blob"]!.string!
        guard case .encrypted = BackupFlow.classify(blob, state: CoercionSafeStore.VaultState()) else { Issue.record("not classified encrypted"); return }
        guard case .ready = BackupFlow.openEncrypted(blob, passphrase: enc["passphrase"]!.string!) else { Issue.record("did not open"); return }
        #expect(BackupFlow.openEncrypted(blob, passphrase: "nope-nope-nope") == .failed("dataTab.encrypted.pingWrongPassOrCorrupt"))
        // DataTab.jsx importBackup's two refusals: unreadable (not JSON, not base64) vs JSON with no days. Twin of Android's.
        let empty = CoercionSafeStore.VaultState()
        // A file from a newer app version is flagged before import (PWA 2026-12-23, E12), wrapped in `data` or not.
        let day = #""days":{"2026-10-01":{"flow":"light"}}"#
        for (text, newer) in [("{\"schemaVersion\":4,\(day)}", false), ("{\"schemaVersion\":5,\(day)}", true), ("{\"schemaVersion\":5,\"data\":{\(day)}}", true)] {
            guard case .plain(let backup, _, _, _, _, _) = BackupFlow.classify(text, state: empty) else { Issue.record("not a backup"); continue }
            #expect(PwaBackupCodec.isFromNewerVersion(backup) == newer)
        }
        #expect(BackupFlow.classify("hello {", state: empty) == .unreadable)
        #expect(BackupFlow.classify("{not json", state: empty) == .unreadable)
        #expect(BackupFlow.classify("QUJD", state: empty) == .unreadable, "the PWA's base64 test needs more than 40 characters")
        #expect(BackupFlow.classify(String(repeating: "مثلا", count: 12), state: empty) == .unreadable, "the base64 alphabet is ASCII only")
        #expect(BackupFlow.classify(#"{"hello":1}"#, state: empty) == .notDashtan)
        #expect(BackupFlow.classify("[1,2]", state: empty) == .notDashtan, "JSON that parses is never called unreadable")
    }

    @Test("enabled tabs persist through the passthrough and the sanitizer is total")
    func tabs() {
        let w = EnabledTabs.write(nil, ["wiki", "bogus", "screening", "games"])
        #expect(EnabledTabs.read(w) == ["screening", "games"], "a stored wiki id (tab removed 2026-11-03) is dropped like any unknown id")
        #expect(EnabledTabs.toggle(["screening"], "games") == ["screening", "games"])
        #expect(EnabledTabs.read(nil) == ["games", "screening"]) // Screening on by default since 2026-11-19
        #expect(BreastCheckTwinAndImporters.sanitizeEnabledTabs(nil) == ["games", "screening"])
    }
}
}
