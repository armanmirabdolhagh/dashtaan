import Foundation

/// The Data tab's «همگام‌سازی از Apple Health» row (row E2 of the iOS parity audit, 2026-12-04): the rules,
/// with no HealthKit in them, so `swift test` holds them on macOS. The platform read is
/// `NativeHealthKitReader` (Notifications/NativeHealthKitReader.swift); the row is DataScreen.swift's.
/// Twin of Android's `HealthConnectBody` + `BackupFlow.classifyHealthConnect`, with two differences on purpose:
///
/// 1. **Absent under decoy, and refused under decoy.** The row is not drawn (`canOffer`) AND `classify` refuses
///    (`.refusedDecoy`), so a path that reaches the action without the button (a future shortcut, a stale closure)
///    still writes nothing. A HealthKit permission sheet over the decoy app would also be a tell.
/// 2. **Every reading passes the BBT field's own save rule** (`BbtEntry.verdict`), not only the importer's 30–45
///    range: 45.0 is refused (it can only be °F or a typo), as she could not type it into the day sheet either.
///    A reading the rule refuses is counted in the drawer's out-of-range line, never stored.
public enum HealthKitImport {
    /// DataTab.jsx HEALTH_CONNECT_LOOKBACK_DAYS, as Android's NativeHealthConnect.LOOKBACK_DAYS.
    public static let LOOKBACK_DAYS = 60
    /// The source's own name, untranslated (as BackupFlow.HEALTH_CONNECT_LABEL is on Android).
    public static let SOURCE_LABEL = "Apple Health"

    public typealias Record = BreastCheckTwinAndImporters.HealthKitBbtRecord

    /// Whether the Data tab draws the row at all.
    public static func canOffer(isDecoy: Bool) -> Bool { !isDecoy }

    /// The readings the BBT field would store, and how many it refuses. The value kept is the one rounded to 0.01,
    /// which is what `mapHealthConnectRecordsToDays` stores.
    public static func admitted(_ records: [Record]) -> (kept: [Record], refused: Int) {
        var kept: [Record] = []
        var refused = 0
        for r in records {
            let rounded = Double(CycleEngine.jsRound(r.celsius * 100.0)) / 100.0
            let v = BbtEntry.verdict(String(rounded))
            if v.store, v.value != nil { kept.append(r) } else { refused += 1 }
        }
        return (kept, refused)
    }

    public enum Outcome: Equatable, Sendable {
        /// Decoy is on: nothing is read into anything.
        case refusedDecoy
        /// Nothing to offer: «dataTab.healthKit.noNewData».
        case noNewData
        /// The same merge/replace drawer a file from another app opens.
        case picked(BackupFlow.Picked)
    }

    /// DataTab.syncHealthConnect after the read: the foreign-file drawer, labelled «Apple Health».
    public static func classify(_ records: [Record], state: CoercionSafeStore.VaultState, isDecoy: Bool) -> Outcome {
        guard canOffer(isDecoy: isDecoy) else { return .refusedDecoy }
        let (kept, refused) = admitted(records)
        let r = BreastCheckTwinAndImporters.mapHealthConnectRecordsToDays(kept)
        guard !r.days.isEmpty else { return .noNewData }
        let skipped = refused + r.report.skippedOutOfRangeCount
        let unmapped = skipped > 0
            ? [BreastCheckTwinAndImporters.UnmappedToken(token: I18n.t("dataTab.healthConnect.outOfRangeToken", ["count": skipped]), count: skipped)]
            : []
        let report = BreastCheckTwinAndImporters.ImportReport(periodsCount: 0, daysWithSymptoms: 0, weightSkipped: 0,
                                                              malformedLines: 0, orphanEnds: 0, unmapped: unmapped)
        let have = Set(state.days.keys)
        let backup: [String: JSONValue] = ["days": PwaBackupCodec.daysToJSON(r.days)]
        return .picked(.plain(backup: backup, fileDays: r.days.count, haveDays: have.count,
                              newDays: r.days.keys.filter { !have.contains($0) }.count,
                              overlap: r.days.keys.filter { have.contains($0) }.count,
                              foreign: DataTabModel.foreignReport(label: SOURCE_LABEL, report)))
    }

    /// The inclusive day range a sync reads: the last LOOKBACK_DAYS up to today.
    public static func range(today: String) -> (from: String, to: String) {
        (DateCore.addISO(today, -LOOKBACK_DAYS), today)
    }
}
