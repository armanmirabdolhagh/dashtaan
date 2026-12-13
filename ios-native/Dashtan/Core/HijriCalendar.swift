import Foundation

public struct HijriDate: Equatable, Hashable, Codable, Sendable {
    public let year: Int
    public let month: Int
    public let day: Int

    public init(year: Int, month: Int, day: Int) {
        self.year = year
        self.month = month
        self.day = day
    }
}

/// `src/hijri.js` (umm al-Qura), answered from the PWA's OWN table: `Resources/calendar.json`'s
/// `hijriMonthStarts`, read from ICU by `scripts/native-calendar.mjs`. Until 2026-10-24 this asked
/// Foundation's calendar, so a Hijri date could differ between the PWA and this app wherever the two
/// ICU builds disagree. The shipped table installs itself on first use (`CalendarMonth.loadShipped`);
/// with no table, or a date outside it, every function returns nil — hijri.js's "not offered here".
/// Twin of `HijriCalendar` in DateCore.kt.
public enum HijriCalendar: Sendable {
    private struct Table: Sendable { let firstYear: Int; let startsEpochDay: [Int64] }

    private final class Locked<T>: @unchecked Sendable {
        private let lock = NSLock()
        private var value: T
        init(_ value: T) { self.value = value }
        func withLock<R>(_ body: (inout T) -> R) -> R { lock.lock(); defer { lock.unlock() }; return body(&value) }
    }
    /// nil = not loaded yet; .some(nil) = tried, none available.
    private static let tableLock = Locked<Table??>(nil)

    public static func install(firstYear: Int, monthStarts: [String]) {
        precondition(monthStarts.count >= 2, "a Hijri table needs at least two month starts")
        let days = monthStarts.map { epochDay($0) ?? 0 }
        tableLock.withLock { $0 = .some(Table(firstYear: firstYear, startsEpochDay: days)) }
    }

    public static func uninstall() { tableLock.withLock { $0 = .some(nil) } }
    /// Forget the table so the next call loads the shipped one again.
    public static func _resetAvailability() { tableLock.withLock { $0 = nil } }

    private static func table() -> Table? {
        if let loaded = tableLock.withLock({ $0 }) { return loaded }
        CalendarMonth.loadShipped()
        let t = tableLock.withLock { $0 }
        if t == nil { tableLock.withLock { $0 = .some(nil) } }
        return t ?? nil
    }

    private static func epochDay(_ iso: String) -> Int64? {
        let p = iso.split(separator: "-").compactMap { Int($0) }
        guard p.count == 3 else { return nil }
        return epochDay(p[0], p[1], p[2])
    }

    /// Days since 1970-01-01 (Howard Hinnant's days_from_civil), no Calendar allocation.
    private static func epochDay(_ y0: Int, _ m: Int, _ d: Int) -> Int64 {
        let y = Int64(m <= 2 ? y0 - 1 : y0)
        let era = (y >= 0 ? y : y - 399) / 400
        let yoe = y - era * 400
        let mp = Int64((m + 9) % 12)
        let doy = (153 * mp + 2) / 5 + Int64(d) - 1
        let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy
        return era * 146097 + doe - 719468
    }

    private static func civil(_ z0: Int64) -> GregorianDate {
        let z = z0 + 719468
        let era = (z >= 0 ? z : z - 146096) / 146097
        let doe = z - era * 146097
        let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
        let doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
        let mp = (5 * doy + 2) / 153
        let d = doy - (153 * mp + 2) / 5 + 1
        let m = mp < 10 ? mp + 3 : mp - 9
        return GregorianDate(year: Int(yoe + era * 400 + (m <= 2 ? 1 : 0)), month: Int(m), day: Int(d))
    }

    /// hijri.js isAvailable(): offered only when the table is here.
    public static func isAvailable() -> Bool { table() != nil }

    public static func g2h(gy: Int, gm: Int, gd: Int) -> HijriDate? {
        guard let t = table(), (1...12).contains(gm), (1...31).contains(gd) else { return nil }
        let day = epochDay(gy, gm, gd)
        let s = t.startsEpochDay
        guard let first = s.first, let last = s.last, day >= first, day < last else { return nil }
        var lo = 0, hi = s.count - 1
        while lo < hi { let mid = (lo + hi + 1) / 2; if s[mid] <= day { lo = mid } else { hi = mid - 1 } }
        return HijriDate(year: t.firstYear + lo / 12, month: lo % 12 + 1, day: Int(day - s[lo]) + 1)
    }

    public static func h2g(hy: Int, hm: Int, hd: Int) -> GregorianDate? {
        guard let t = table(), (1...12).contains(hm) else { return nil }
        let i = (hy - t.firstYear) * 12 + (hm - 1)
        guard i >= 0, i + 1 < t.startsEpochDay.count else { return nil }
        let len = Int(t.startsEpochDay[i + 1] - t.startsEpochDay[i])
        guard (1...len).contains(hd) else { return nil }
        return civil(t.startsEpochDay[i] + Int64(hd - 1))
    }

    public static func daysIn(hy: Int, hm: Int) -> Int? {
        guard let t = table(), (1...12).contains(hm) else { return nil }
        let i = (hy - t.firstYear) * 12 + (hm - 1)
        guard i >= 0, i + 1 < t.startsEpochDay.count else { return nil }
        return Int(t.startsEpochDay[i + 1] - t.startsEpochDay[i])
    }
}
