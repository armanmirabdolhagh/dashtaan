import Testing
import Foundation
@testable import Dashtan

/// Every lock-screen push src/notifications.js sends (test/fixtures/native-parity/notif-golden.json,
/// scripts/native-parity-notif-golden.mjs): the rich-golden patients at four clocks, with the PWA's
/// defaults, with every toggle on, in every locale, plus multi-day runs that carry the cadence state and
/// the once-a-day de-dupe from one call to the next. Swift twin of `NotifModelGoldenTest.kt`.
extension DashtanTests {
@Suite("Notification push golden", .serialized)
struct NotifModelGoldenTests {
    typealias Shared = InsightsModelGoldenTests
    typealias N = NotificationsAndWidgets

    static func quotes(_ l: String) -> [String] {
        let url = Shared.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/content/quotes.\(l).json")
        return (try? JSONDecoder().decode([String].self, from: Data(contentsOf: url))) ?? []
    }

    static func request(_ c: [String: Any], a: AnalyzeResult, days: [String: DayEntry], today: String, hour: Int, nowMs: Int64,
                        fired: Set<String>, cadence: N.NotifCadence, catalog: Catalog) throws -> N.NotificationEvaluationRequest {
        var settings = try JSONDecoder().decode(N.NotificationSettings.self, from: JSONSerialization.data(withJSONObject: c["settings"] ?? [:]))
        settings.breastCheckSince = c["breastCheckSince"] as? String
        let habit = c["habitNudgeCandidateId"] as? String
        func ms(_ k: String) -> Int64? { (c[k] as? NSNumber).map { Int64($0.doubleValue) } }
        return N.NotificationEvaluationRequest(
            analysis: a, days: days, settings: settings, todayIso: today, currentHour: hour, nowMillis: nowMs,
            alreadyFiredTodayIds: fired, doctorVisits: Shared.strs(c["doctorVisits"]),
            lastExportMillis: ms("lastExport"),
            habitNudgeCandidateId: habit, habitTitleKey: habit.flatMap { catalog.actionTitleKeys?[$0] },
            twinGraceModeActive: c["twinGraceModeActive"] as? Bool ?? false,
            quotes: quotes(c["locale"] as? String ?? "fa"), cadence: cadence)
    }

    static func shown(_ v: Any?) -> [String] {
        (v as? [[String: Any]] ?? []).map { "\($0["id"] as? String ?? "")|\($0["title"] as? String ?? "")|\($0["body"] as? String ?? "")" }
    }
    static func got(_ r: N.FullNotificationEvaluationResult) -> [String] { r.notifications.map { "\($0.id)|\($0.title)|\($0.body)" } }

    @Test("every push matches notifications.js")
    func everyPush() throws {
        let rich = try Shared.load("analyze-rich-golden.json")
        let golden = try Shared.load("notif-golden.json")
        let catalog = try Catalog.parse(Data(contentsOf: Shared.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/catalogs.json")))
        let bySeed = Dictionary(uniqueKeysWithValues: (rich["cases"] as? [[String: Any]] ?? []).map { ("\($0["seed"] ?? "")", $0) })
        let prevToday = DateCore._getRawToday(), prevLocale = I18n.locale
        DateCore.setToday(try #require(golden["today"] as? String))
        let bundles = Shared.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/i18n")
        I18n.install { l in try? Data(contentsOf: bundles.appendingPathComponent("\(l).json")) }
        defer { DateCore.setToday(prevToday); I18n.install(I18n.defaultSource); I18n.setLocale(prevLocale) }
        var analyses: [String: (AnalyzeResult, [String: DayEntry])] = [:]
        for (seed, c) in bySeed { analyses[seed] = try Shared.analyze(c) }
        var failures: [String] = []
        var pushes = 0
        for c in golden["cases"] as? [[String: Any]] ?? [] {
            let seed = "\(c["seed"] ?? "")"
            let (a, days) = try #require(analyses[seed])
            let hour = (c["hour"] as? NSNumber)?.intValue ?? 0
            I18n.setLocale(c["locale"] as? String ?? "fa")
            let r = N.evaluateAllNotifications(try Self.request(c, a: a, days: days, today: c["today"] as? String ?? "", hour: hour,
                nowMs: Int64((c["nowMs"] as? NSNumber)?.doubleValue ?? 0), fired: [], cadence: N.NotifCadence(), catalog: catalog))
            let want = Self.shown(c["shown"])
            pushes += want.count
            if want != Self.got(r) && failures.count < 30 { failures.append("seed \(seed) @\(hour) \(c["locale"] ?? ""):\n  js=\(want)\n  swift=\(Self.got(r))") }
        }
        I18n.setLocale("fa")
        for q in golden["sequences"] as? [[String: Any]] ?? [] {
            let seed = "\(q["seed"] ?? "")"
            let (a, days) = try #require(analyses[seed])
            var cadence = N.NotifCadence()
            var firedOn: [String: Set<String>] = [:]
            for step in q["steps"] as? [[String: Any]] ?? [] {
                let today = step["today"] as? String ?? ""
                let hour = (step["hour"] as? NSNumber)?.intValue ?? 0
                let r = N.evaluateAllNotifications(try Self.request(q, a: a, days: days, today: today, hour: hour,
                    nowMs: Int64((step["nowMs"] as? NSNumber)?.doubleValue ?? 0), fired: firedOn[today] ?? [], cadence: cadence, catalog: catalog))
                cadence = r.nextCadence
                firedOn[today, default: []].formUnion(r.notifications.map(\.id))
                let want = Self.shown(step["shown"])
                pushes += want.count
                if want != Self.got(r) && failures.count < 30 { failures.append("sequence \(seed) \(today) @\(hour):\n  js=\(want)\n  swift=\(Self.got(r))") }
            }
        }
        #expect(pushes > 1000)
        #expect(failures.isEmpty, "\(failures.count) mismatches\n\(failures.joined(separator: "\n"))")
    }

    @Test("the open always stamps lastOpenedAt; a return stamps only after an hour")
    func openStamp() {
        let hour = N.OPEN_STAMP_THROTTLE_MS
        #expect(N.openStamp(lastOpenedAtMillis: 999, nowMillis: 1_000, isLaunch: true) == 1_000)
        #expect(N.openStamp(lastOpenedAtMillis: 1_000, nowMillis: 1_000 + hour - 1, isLaunch: false) == nil)
        #expect(N.openStamp(lastOpenedAtMillis: 1_000, nowMillis: 1_000 + hour, isLaunch: false) == 1_000 + hour)
    }

    @Test("the vault keeps notification settings and cadence; an older vault opens with the PWA defaults")
    func vaultRoundTrip() throws {
        var s = VaultState()
        s.notifSettings = N.NotificationSettings(pms: true, hideContent: false, breastCheck: true, breastCheckSince: "2026-09-01")
        s.notifCadence = N.NotifCadence(coOccurrence: N.CoOccurrenceAlertState(key: "pain+bleedVolume", firstSeen: "2026-10-01", acked: true), breastCheckKey: "k1")
        let doc = PwaBackupCodec.toDocument(s, PwaBackupCodec.DocumentOptions(includeNativeSection: true))
        let back = PwaBackupCodec.fromVaultDocument(doc)
        #expect(back.notifSettings == s.notifSettings)
        #expect(back.notifCadence == s.notifCadence)
        #expect(!JSONValue.object(PwaBackupCodec.toDocument(s)).encoded().contains("pain+bleedVolume"))
        let old = PwaBackupCodec.fromVaultDocument(["native": .object(["theme": .string("dark")])])
        #expect(old.notifSettings == N.NotificationSettings())
        #expect(old.notifCadence == N.NotifCadence())
    }
}
}
