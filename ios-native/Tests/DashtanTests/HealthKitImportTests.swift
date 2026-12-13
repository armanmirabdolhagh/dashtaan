import Testing
import Foundation
@testable import Dashtan

/// Row E2 (2026-12-04): the Apple Health BBT import's rules (HealthKitImport) and its wiring (who may ask HealthKit
/// for permission). The platform read itself needs a device with readings: see NativeHealthKitReader's header.
extension DashtanTests {
@Suite("HealthKit import", .serialized)
struct HealthKitImportTests {
    private typealias R = HealthKitImport.Record

    private func days(_ o: HealthKitImport.Outcome) -> [String: Double]? {
        guard case .picked(.plain(let backup, _, _, _, _, _)) = o, let obj = backup["days"]?.object else { return nil }
        return obj.compactMapValues { $0.object?["bbt"]?.number }
    }

    @Test("decoy refuses inside the action, whatever was read (negative control: the same read outside decoy imports)")
    func decoyRefuses() {
        let recs = [R(isoDate: "2026-11-30", timeIso: "2026-11-30T05:00:00Z", celsius: 36.4)]
        let state = CoercionSafeStore.VaultState()
        #expect(HealthKitImport.classify(recs, state: state, isDecoy: true) == .refusedDecoy)
        #expect(days(HealthKitImport.classify(recs, state: state, isDecoy: false)) == ["2026-11-30": 36.4],
                "control: outside decoy the same reading must import, or the decoy assertion proves nothing")
        #expect(!HealthKitImport.canOffer(isDecoy: true))
        #expect(HealthKitImport.canOffer(isDecoy: false))
    }

    @Test("every reading passes the BBT field's save rule: 45.0 and anything under 30 are refused and counted")
    func bbtSaveRule() throws {
        let recs = [
            R(isoDate: "2026-11-20", timeIso: nil, celsius: 45.0),    // the importer's range admits it; the field does not
            R(isoDate: "2026-11-21", timeIso: nil, celsius: 44.99),
            R(isoDate: "2026-11-22", timeIso: nil, celsius: 29.99),
            R(isoDate: "2026-11-23", timeIso: nil, celsius: 36.456),  // stored as the field would: rounded to 0.01
            R(isoDate: "2026-11-24", timeIso: nil, celsius: 98.2),    // °F
        ]
        for r in recs {
            let stored = days(HealthKitImport.classify([r], state: .init(), isDecoy: false))?[r.isoDate]
            let rounded = Double(CycleEngine.jsRound(r.celsius * 100)) / 100
            #expect((stored != nil) == BbtEntry.verdict(String(rounded)).store, "\(r.celsius) must follow BbtEntry.verdict")
        }
        let out = HealthKitImport.classify(recs, state: .init(), isDecoy: false)
        #expect(days(out) == ["2026-11-21": 44.99, "2026-11-23": 36.46])
        guard case .picked(.plain(_, let fileDays, _, _, _, let foreign)) = out else { Issue.record("no drawer"); return }
        #expect(fileDays == 2)
        let f = try #require(foreign)
        #expect(f.header.contains(HealthKitImport.SOURCE_LABEL))
        let token = I18n.t("dataTab.healthConnect.outOfRangeToken", ["count": 3])
        #expect(f.lines.contains { $0.contains(token) }, "the three refused readings are reported, not dropped silently: \(f.lines)")
    }

    @Test("nothing usable is noNewData; earliest reading of a day wins; overlap is counted against her days")
    func outcomes() {
        #expect(HealthKitImport.classify([], state: .init(), isDecoy: false) == .noNewData)
        #expect(HealthKitImport.classify([R(isoDate: "2026-11-20", timeIso: nil, celsius: 50)], state: .init(), isDecoy: false) == .noNewData)
        let recs = [R(isoDate: "2026-11-20", timeIso: "2026-11-20T07:00:00Z", celsius: 36.9),
                    R(isoDate: "2026-11-20", timeIso: "2026-11-20T05:00:00Z", celsius: 36.3),
                    R(isoDate: "2026-11-21", timeIso: nil, celsius: 36.5)]
        var state = CoercionSafeStore.VaultState()
        state.days["2026-11-21"] = DayEntry(flow: "light")
        let out = HealthKitImport.classify(recs, state: state, isDecoy: false)
        #expect(days(out)?["2026-11-20"] == 36.3)
        guard case .picked(.plain(_, _, let have, let new, let overlap, _)) = out else { Issue.record("no drawer"); return }
        #expect((have, new, overlap) == (1, 1, 1))
        #expect(HealthKitImport.range(today: "2026-12-04") == ("2026-10-05", "2026-12-04"))
    }

    // MARK: Wiring: who may touch HealthKit

    private static let appSources = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("Dashtan")

    /// Code lines (comments dropped) of every Swift file in Dashtan/ containing `needle`, as "File.swift".
    private static func files(using needle: String) -> Set<String> {
        var out = Set<String>()
        let walk = FileManager.default.enumerator(at: appSources, includingPropertiesForKeys: nil)
        while let url = walk?.nextObject() as? URL {
            guard url.pathExtension == "swift", let text = try? String(contentsOf: url, encoding: .utf8) else { continue }
            let code = text.components(separatedBy: "\n").filter {
                let t = $0.trimmingCharacters(in: .whitespaces)
                return !(t.hasPrefix("//") || t.hasPrefix("*") || t.hasPrefix("/*"))
            }
            if code.contains(where: { $0.contains(needle) }) { out.insert(url.lastPathComponent) }
        }
        return out
    }

    @Test("authorisation is asked only by the reader, and the reader is called only from the Data tab's button")
    func onlyOnTap() {
        #expect(FileManager.default.fileExists(atPath: Self.appSources.appendingPathComponent("UI/DataScreen.swift").path),
                "control: the source walk must find the app's files, or every assertion below passes on nothing")
        // HealthKit's request names what it shares; the notification permission (ContentView) does not.
        #expect(Self.files(using: "requestAuthorization(toShare:") == ["NativeHealthKitReader.swift"])
        #expect(Self.files(using: "HKHealthStore") == ["NativeHealthKitReader.swift"])
        #expect(Self.files(using: "NativeHealthKitReader.read(") == ["DataScreen.swift"])
        // Nothing at launch: the app entry, the root view and the background refresh never name the reader.
        for f in ["DashtanApp.swift", "ContentView.swift", "AppShell.swift", "NativeiOSCapabilities.swift"] {
            #expect(!Self.files(using: "NativeHealthKitReader").contains(f), "\(f) reaches HealthKit")
        }
    }
}
}
