import Testing
import Foundation
@testable import Dashtan

/// Holds PwaBackupCodec to the PWA's own import pipeline (test/fixtures/native-parity/pwa-codec-golden.json,
/// written by src/engine.js, src/backupProfile.js and deferredPanels.jsx), and VaultFileStore to a
/// field-for-field round trip.
extension DashtanTests {
@Suite("PWA backup codec and vault file store", .serialized)
struct PwaBackupCodecTests {

    static func golden() throws -> [String: JSONValue] {
        let url = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
            .deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("test/fixtures/native-parity/pwa-codec-golden.json")
        return try #require(JSONValue.parse(String(contentsOf: url, encoding: .utf8))?.object)
    }

    /// Comparable form: inside a day entry an empty array/object is dropped (JS keeps `symptoms: []`
    /// as a present key; the typed port cannot tell empty from absent, and both mean nothing logged).
    static func canon(_ v: JSONValue, inDay: Bool = false) -> JSONValue {
        switch v {
        case .array(let a): return .array(a.map { canon($0) })
        case .object(let o):
            var out: [String: JSONValue] = [:]
            for (k, x) in o {
                if inDay, (x.array?.isEmpty == true) || (x.object?.isEmpty == true) { continue }
                out[k] = canon(x)
            }
            return .object(out)
        default: return v
        }
    }

    static func canonDoc(_ doc: [String: JSONValue], keys: [String]) -> [String: JSONValue] {
        var out: [String: JSONValue] = [:]
        for k in keys {
            let v = doc[k] ?? .null
            out[k] = k == "days" ? .object((v.object ?? [:]).mapValues { canon($0, inDay: true) }) : canon(v)
        }
        return out
    }

    static func withToday(_ today: String, _ body: () throws -> Void) rethrows {
        let prev = DateCore._getRawToday()
        DateCore.setToday(today)
        defer { DateCore.setToday(prev) }
        try body()
    }

    @Test("every golden backup imports to exactly what the PWA restores")
    func goldenImports() throws {
        let g = try Self.golden()
        Self.withToday(g["today"]!.string!) {
            var failures: [String] = []
            for c in g["cases"]!.array! {
                let expected = c["expected"]!.object!
                let keys = Array(expected.keys)
                let state = PwaBackupCodec.applyDocument(base: CoercionSafeStore.VaultState(), backup: c["input"]!.object!)
                let actual = Self.canonDoc(PwaBackupCodec.toDocument(state), keys: keys)
                let want = Self.canonDoc(expected, keys: keys)
                for k in keys where actual[k] != want[k] {
                    failures.append("\(c["name"]!.string!) \(k):\n  pwa=\(want[k]!.encoded())\n  swift=\(actual[k]!.encoded())")
                }
            }
            #expect(failures.isEmpty, "\(failures.prefix(10).joined(separator: "\n"))")
        }
    }

    @Test("opens the PWA-written encrypted backup and round-trips its own")
    func encrypted() throws {
        let g = try Self.golden()
        let enc = g["encrypted"]!.object!
        let pass = enc["passphrase"]!.string!
        let expected = enc["expected"]!.object!
        let keys = Array(expected.keys)
        try Self.withToday(g["today"]!.string!) {
            let inner = try PwaBackupCodec.readBackupFile(enc["blob"]!.string!, passphrase: pass)
            let state = PwaBackupCodec.applyDocument(base: CoercionSafeStore.VaultState(), backup: inner)
            #expect(Self.canonDoc(PwaBackupCodec.toDocument(state), keys: keys) == Self.canonDoc(expected, keys: keys))
            let blob = try PwaBackupCodec.encryptedExport(PwaBackupCodec.toDocument(state), passphrase: pass, iterations: 1000)
            let reopened = try #require(JSONValue.parse(try PwaBackupCodec.decryptBlob(blob, passphrase: pass, iterations: 1000))?.object?["data"]?.object)
            let again = PwaBackupCodec.applyDocument(base: CoercionSafeStore.VaultState(), backup: reopened)
            #expect(Self.canonDoc(PwaBackupCodec.toDocument(again), keys: keys) == Self.canonDoc(expected, keys: keys))
        }
    }

    // Worklist 2026-12-05 item 9: «حسِ نم» is a mucus value from this release on. The codec keeps a fixed list
    // and DROPS anything else, so a web backup restored on a build without it would silently lose those days.
    @Test("a moist mucus day survives import, export and re-import")
    func moistRoundTrip() throws {
        let backup = try #require(JSONValue.parse(#"{"days":{"2026-10-01":{"mucus":"moist","flow":"light"},"2026-10-02":{"mucus":"moist"}}}"#)?.object)
        let state = PwaBackupCodec.applyDocument(base: CoercionSafeStore.VaultState(), backup: backup)
        #expect(state.days["2026-10-01"]?.mucus == "moist")
        #expect(state.days["2026-10-02"]?.mucus == "moist")
        let again = PwaBackupCodec.applyDocument(base: CoercionSafeStore.VaultState(), backup: PwaBackupCodec.toDocument(state))
        #expect(again.days["2026-10-01"]?.mucus == "moist")
        #expect(again.days["2026-10-02"]?.mucus == "moist")
    }

    @Test("wrong passphrase, missing passphrase and foreign files are typed errors")
    func errors() throws {
        let blob = try Self.golden()["encrypted"]!["blob"]!.string!
        #expect(throws: PwaBackupCodec.BackupError.wrongPassphraseOrCorrupt) { try PwaBackupCodec.readBackupFile(blob, passphrase: "nope-nope-nope") }
        #expect(throws: PwaBackupCodec.BackupError.needsPassphrase) { try PwaBackupCodec.readBackupFile(blob, passphrase: nil) }
        #expect(throws: PwaBackupCodec.BackupError.notDashtan) { try PwaBackupCodec.readBackupFile("{\"hello\":1}", passphrase: nil) }
        #expect(throws: PwaBackupCodec.BackupError.notDashtan) { try PwaBackupCodec.readBackupFile("hello world", passphrase: nil) }
    }

    @Test("merge keeps local days, never resurrects a deleted day; replace is refused under decoy")
    func mergeAndDecoy() throws {
        var local = CoercionSafeStore.VaultState()
        local.days = ["2026-09-01": DayEntry(flow: "heavy", modifiedAt: 500)]
        local.deleted = ["2026-09-02": 900]
        let file = try #require(JSONValue.parse(#"{"days":{"2026-09-01":{"flow":"light"},"2026-09-02":{"flow":"medium","_m":100},"2026-09-03":{"flow":"spotting"}},"deleted":{}}"#)?.object)
        guard case .applied(let merged) = PwaBackupCodec.applyImport(.init(state: local, backup: file, mode: .merge, isDecoy: false, nowMillis: 1000)) else {
            Issue.record("merge refused"); return
        }
        #expect(merged.days["2026-09-01"]?.flow == "heavy")
        #expect(merged.days["2026-09-02"] == nil)
        #expect(merged.days["2026-09-03"]?.flow == "spotting")
        #expect(PwaBackupCodec.applyImport(.init(state: local, backup: file, mode: .replace, isDecoy: true, nowMillis: 1)) == .refusedUnderDecoy)
    }

    static func richState() -> CoercionSafeStore.VaultState {
        var s = CoercionSafeStore.VaultState()
        s.days = ["2026-09-01": DayEntry(
            flow: "heavy", bbt: 36.55, lh: "peak", mucus: "eggwhite", energy: 2, symptoms: ["cramps", "urge_leakage"],
            pmsSymptoms: ["irritability"], sympLevels: ["cramps": 3], disturbances: ["travel"],
            pbac: PbacEntry(pads: PbacCounts(light: 1, moderate: 2, soaked: 3), tampons: PbacCounts(light: 0, moderate: 0, soaked: 0), clots: PbacClots(small: 0, large: 0), flooding: 1),
            pain: PainEntry(severity: 3, location: "pelvic", side: "left", duration: "hours", impact: "stopped", relief: "not_helped", note: "n"),
            discharge: DischargeEntry(consistency: "thin_gray", odor: "fishy"), sex: SexEntry(happened: true, protection: "unprotected"),
            drsp: [1: 4, 12: 6], notes: "note", modifiedAt: 1234)]
        s.deleted = ["2026-08-01": 99]
        s.profile = CoercionSafeStore.UserProfile(lifeStage: "reproductive", intents: ["patterns"], trackingGoal: "prevent", completedAt: "2026-01-01", drspPromptSince: "2026-09-01")
        s.trackingGoal = "prevent"; s.perimenopauseFlag = true; s.drspEnabled = true
        s.postpartum = PostpartumState(since: "2026-06-01", breastfeeding: true, history: [PostpartumEpoch(since: "2024-01-01")])
        s.contraceptionState = ContraceptionState(method: "copperIud", since: "2025-01-01", history: [ContraceptionEpoch(method: "larc", since: "2022-01-01", stoppedAt: "2023-01-01")])
        s.contraceptionEvents = ContraceptionEvents(emergencyContraception: EmergencyContraceptionEvent(takenOn: "2026-09-30", type: "lng"))
        s.pregnancyHistory = [PregnancyEpisode(since: "2025-01-01", endedOn: "2025-03-01")]
        s.breastChecks = [.init(id: "b", date: "2026-09-10", result: "changed", signs: ["lump"], side: "left", note: "x", followedUp: true, createdAt: 5)]
        s.pinHash = "ph"; s.pinSalt = "ps"; s.decoyHash = "dh"; s.decoySalt = "ds"; s.widgetDetail = true
        s.doctorVisits = ["2026-05-01"]; s.noteDismissals = ["fertile": "2026-09-01"]; s.lastExportMillis = 77
        s.backupPassthroughJson = JSONValue.object(["profileName": .string("P"), "attachments": .object(["a": .object(["name": .string("r.pdf")])])]).encoded()
        return s
    }

    static func tempDir() -> URL {
        URL(fileURLWithPath: NSTemporaryDirectory()).appendingPathComponent("vault-\(UUID().uuidString)")
    }

    @Test("a saved vault loads back field for field; the mirror covers a corrupted primary; wipe empties it")
    func fileStore() throws {
        let store = VaultFileStore(directory: Self.tempDir())
        try store.save(Self.richState(), revision: 1)
        #expect(store.load() == Self.richState())

        try "{not json".write(to: store.directory.appendingPathComponent(VaultFileStore.PRIMARY), atomically: true, encoding: .utf8)
        let fromMirror = try #require(store.load())
        #expect(fromMirror.days == Self.richState().days)
        #expect(fromMirror.pinHash == "ph")
        #expect(fromMirror.backupPassthroughJson == JSONValue.object(["profileName": .string("P")]).encoded())

        var newer = CoercionSafeStore.VaultState(); newer.trackingGoal = "conceive"
        try store.save(newer, revision: 2)
        #expect(store.load()?.trackingGoal == "conceive")
        store.wipe()
        #expect(!store.exists())
        #expect(store.load() == nil)
    }
}
}
