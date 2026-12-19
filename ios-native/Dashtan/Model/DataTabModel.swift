import Foundation

/// The Data tab's rules (src/tabs/DataTab.jsx), free of SwiftUI so they are unit-tested
/// (DataTabModelTests). Words come from the PWA bundle through t(). Twin of `DataTabModel.kt`.
///
/// Rows the native apps do not have yet (doctor and lab archives, breast-check page, visit prep and its
/// PDF report) are simply absent: a row that leads nowhere is worse than no row. Health Connect's iOS twin is the
/// Apple Health row (HealthKitImport.swift, row E2, 2026-12-04).
public enum DataTabModel {
    private static let dayMs: Int64 = 86_400_000
    /// DataTab.jsx: a backup older than this is called stale.
    public static let backupStaleDays = 14

    private static func t(_ key: String, _ v: [String: Any?] = [:]) -> String { I18n.t(key, v) }

    // MARK: «اسمت رو وارد کن»: profileName lives in the backup's passthrough keys, as in the PWA

    public static func profileName(_ passthroughJson: String?) -> String {
        PwaBackupCodec.sanitizeProfileName(parse(passthroughJson)["profileName"])
    }

    public static func withProfileName(_ passthroughJson: String?, _ name: String) -> String {
        var obj = parse(passthroughJson)
        obj["profileName"] = .string(PwaBackupCodec.sanitizeProfileName(.string(name)))
        return JSONValue.object(obj).encoded()
    }

    private static func parse(_ json: String?) -> [String: JSONValue] { json.flatMap { JSONValue.parse($0)?.object } ?? [:] }

    // MARK: «یادآور معاینه سالانه»

    public enum VisitError: Error, Equatable { case notADate(String) }

    /// Adds a visit date. Unlike the PWA, a date already listed is not added twice.
    public static func addVisit(_ visits: [String], _ iso: String) throws -> [String] {
        guard DateCore.isValidIsoDate(iso) else { throw VisitError.notADate(iso) }
        return Array(Set(visits + [iso])).sorted()
    }

    public static func removeVisit(_ visits: [String], _ iso: String) -> [String] { visits.filter { $0 != iso } }

    /// Most recent first, as the row lists them.
    public static func visitsNewestFirst(_ visits: [String]) -> [String] { visits.sorted(by: >) }

    public static func visitSubtitle(_ visits: [String], calSystem: String) -> String {
        guard let last = visits.max() else { return t("dataTab.visitReminder.subtitleEmpty") }
        return t("dataTab.visitReminder.subtitleLast", ["date": DateText.format(last, calSystem: calSystem)])
    }

    // MARK: Backup

    public static func backupSubtitle(_ lastExportMillis: Int64?, calSystem: String) -> String {
        guard let ms = lastExportMillis else { return t("dataTab.backup.subtitleNever") }
        return t("dataTab.backup.subtitleLast", ["date": DateText.format(isoOfMillis(ms), calSystem: calSystem)])
    }

    public struct BackupAge: Equatable, Sendable { public let text: String; public let stale: Bool }

    /// DataTab.jsx's age line under the backup row: today / N days ago, «stale» from 14 days. Nil
    /// before the first export: the PWA's never-line blames browsers clearing storage, which is not
    /// true of a native app, and the row's subtitle already says «هنوز گرفته نشده».
    public static func backupAge(_ lastExportMillis: Int64?, nowMillis: Int64) -> BackupAge? {
        guard let last = lastExportMillis else { return nil }
        let diff = nowMillis - last
        let ageDays = Int(diff >= 0 ? diff / dayMs : (diff - dayMs + 1) / dayMs)
        let stale = ageDays >= backupStaleDays
        let base = ageDays == 0 ? t("dataTab.backup.today") : t("dataTab.backup.daysAgo", ["days": ageDays, "count": ageDays])
        return BackupAge(text: stale ? base + t("dataTab.backup.staleSuffix") : base, stale: stale)
    }

    private static func isoOfMillis(_ ms: Int64) -> String {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withFullDate]
        f.timeZone = TimeZone(identifier: "UTC")
        return f.string(from: Date(timeIntervalSince1970: Double(ms) / 1000))
    }

    // MARK: «وارد کردن از اپ دیگه»

    /// The importers the PWA lists (src/importers.js IMPORTERS).
    public static let importers: [(id: String, label: String)] = [("mycalendar", "My Calendar")]

    /// A file from another app: «converted from X» and the importer's report lines.
    public struct Foreign: Equatable, Sendable { public let header: String; public let lines: [String] }

    /// The report lines shown above merge/replace for a file from another app.
    public static func foreignReport(label: String, _ r: BreastCheckTwinAndImporters.ImportReport) -> Foreign {
        var lines = [t("dataTab.importDrawer.periodsDetected", ["count": r.periodsCount])]
        if r.weightSkipped > 0 { lines.append(t("dataTab.importDrawer.weightSkipped", ["count": r.weightSkipped])) }
        if r.malformedLines > 0 { lines.append(t("dataTab.importDrawer.malformedLines", ["count": r.malformedLines])) }
        if !r.unmapped.isEmpty {
            lines.append(t("dataTab.importDrawer.unmapped", ["count": r.unmapped.reduce(0) { $0 + $1.count },
                                                          "tokens": r.unmapped.prefix(4).map(\.token).joined(separator: t("dataTab.importDrawer.tokenSeparator"))]))
        }
        return Foreign(header: t("dataTab.importDrawer.fromForeign", ["label": label]), lines: lines)
    }

    // MARK: Delete everything

    /// ABSENT under decoy (DataTab.jsx, App.wipeAll): from the decoy view it would destroy everything
    /// the decoy hides, and under coercion it is a destroy-everything button for whoever holds the phone.
    public static func canWipe(isDecoy: Bool) -> Bool { !isDecoy }

    /// DataTab.jsx's two backup rows (C1, 2026-12-18): «پشتیبان آفلاین» (the plain file) always, and
    /// «پشتیبان رمزنگاری‌شده» only once a PIN is set (`lock?.enabled`). Before, iOS had only the encrypted row.
    public static func showEncryptedRow(hasPin: Bool) -> Bool { hasPin }
}
