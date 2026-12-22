import Foundation

/// Which month the calendar shows, and where prev/next go, in all three calendars: a port of
/// src/calendarMonth.js (monthView, stepMonth, adjacentDays) plus the Calendar title (Calendar.jsx) and
/// format.js's Gregorian/Hijri names. The cursor is ALWAYS a Jalali year/month, the PWA's model; after a
/// Gregorian/Hijri prev/next the month is carried natively in `Native`. Held to the PWA by
/// CalendarMonthGoldenTests (calendar-golden.json). Names and the Hijri table are data
/// (`Resources/calendar.json`, scripts/native-calendar.mjs). Twin of CalendarMonth.kt.
public enum CalendarMonth {
    public struct Names: Codable, Sendable { public let gregorianMonths, hijriMonths, gregorianWeekdays, hijriWeekdays: [String] }
    private struct DataFile: Codable { let hijriFirstYear: Int; let hijriMonthStarts: [String]; let names: [String: Names] }

    private final class Locked<T>: @unchecked Sendable {
        private let lock = NSLock()
        private var value: T
        init(_ value: T) { self.value = value }
        func withLock<R>(_ body: (inout T) -> R) -> R { lock.lock(); defer { lock.unlock() }; return body(&value) }
    }
    private static let namesLock = Locked<[String: Names]?>(nil)

    /// Installs calendar.json: the Hijri table (HijriCalendar) and the Intl names.
    public static func install(_ data: Data) throws {
        let d = try JSONDecoder().decode(DataFile.self, from: data)
        HijriCalendar.install(firstYear: d.hijriFirstYear, monthStarts: d.hijriMonthStarts)
        namesLock.withLock { $0 = d.names }
    }

    /// App bundle first, then the Swift package resources (as Catalog.loadShipped).
    public static func loadShipped() {
        var data: Data? = nil
        if let url = Bundle.main.url(forResource: "calendar", withExtension: "json") { data = try? Data(contentsOf: url) }
        #if SWIFT_PACKAGE
        if data == nil, let url = Bundle.module.url(forResource: "calendar", withExtension: "json", subdirectory: "Resources") { data = try? Data(contentsOf: url) }
        #endif
        if let data { try? install(data) }
    }

    public static func namesFor(_ locale: String = I18n.locale) -> Names? {
        if namesLock.withLock({ $0 }) == nil { loadShipped() }
        let all = namesLock.withLock { $0 } ?? [:]
        return all[I18n.baseLanguage(locale)] ?? all[I18n.fallback]
    }

    /// format.js monthNames: Jalali from the bundle; Gregorian and Hijri as the PWA's Intl gives them.
    public static func monthName(_ kind: String, _ month: Int) -> String {
        switch kind {
        case "gregorian": return namesFor()?.gregorianMonths[safe: month - 1] ?? I18n.t("month.gregorian.\(month)")
        case "hijri": return namesFor()?.hijriMonths[safe: month - 1] ?? I18n.t("month.gregorian.\(month)")
        default: return I18n.t("month.jalali.\(month)")
        }
    }

    /// calendarMonth.js weekStart: the grid's first weekday as a JS getDay() number (0 = Sunday,
    /// 6 = Saturday). Gregorian is Sunday-first (a maintainers' decision, 2026-12-22); Jalali and Hijri Saturday-first.
    public static func weekStart(_ kind: String) -> Int { kind == "gregorian" ? 0 : 6 }

    /// The seven column labels in grid order (weekStart first), as calendarMonth.js toGridWeekdays.
    /// format.js's Gregorian/Hijri lists are Sunday-first, so only Hijri (Saturday-first grid) is rotated.
    public static func weekdayLabels(_ kind: String) -> [String] {
        if kind == "jalali" { return (0..<7).map { I18n.t("weekday.jalali.\($0)") } }
        let sundayFirst = (kind == "hijri" ? namesFor()?.hijriWeekdays : namesFor()?.gregorianWeekdays)
            ?? (0..<7).map { I18n.t("weekday.gregorian.\($0)") }
        return kind == "hijri" ? [sundayFirst[6]] + sundayFirst.prefix(6) : sundayFirst
    }

    public struct Native: Equatable, Sendable { public let cal: String; public let y: Int; public let m: Int }
    public struct Cursor: Equatable, Sendable {
        public var vy: Int; public var vm: Int; public var native: Native? = nil
        public init(vy: Int, vm: Int, native: Native? = nil) { self.vy = vy; self.vm = vm; self.native = native }
    }
    public struct View: Equatable, Sendable {
        public let kind: String, year: Int, month: Int, total: Int, firstDow: Int, firstIso: String
        public func cellIso(_ day: Int) -> String { DateCore.addISO(firstIso, day - 1) }
    }

    private static func iso(_ y: Int, _ m: Int, _ d: Int) -> String { "\(y)-\(DateCore.pad(m))-\(DateCore.pad(d))" }

    /// Column (0..6) of a Gregorian date in a grid whose first weekday is `weekStart(kind)`.
    private static func gridDow(_ g: GregorianDate, _ kind: String) -> Int {
        // 1970-01-01 was a Thursday (JS getDay 4).
        let days = DateCore.diff("1970-01-01", iso(g.year, g.month, g.day))
        let jsDow = ((days % 7) + 7 + 4) % 7
        return (jsDow - weekStart(kind) + 7) % 7
    }

    private static func gregorianLength(_ y: Int, _ m: Int) -> Int {
        let next = m == 12 ? iso(y + 1, 1, 1) : iso(y, m + 1, 1)
        return DateCore.diff(iso(y, m, 1), next)
    }

    /// calendarMonth.js monthView. `today` is an input, never read from a clock here.
    public static func monthView(_ calSystem: String, _ cursor: Cursor, today: String) -> View {
        let tp = today.split(separator: "-").compactMap { Int($0) }
        let tj = JalaliCalendar.g2j(gy: tp[0], gm: tp[1], gd: tp[2])
        let sample = (cursor.vy == tj.year && cursor.vm == tj.month) ? GregorianDate(year: tp[0], month: tp[1], day: tp[2])
            : JalaliCalendar.j2g(jy: cursor.vy, jm: cursor.vm, jd: 15)
        func nativeOf(_ cal: String) -> (Int, Int)? { cursor.native.flatMap { $0.cal == cal ? ($0.y, $0.m) : nil } }

        var kind = "jalali", year = cursor.vy, month = cursor.vm
        var first = JalaliCalendar.j2g(jy: cursor.vy, jm: cursor.vm, jd: 1), total = JalaliCalendar.daysIn(jy: cursor.vy, jm: cursor.vm)
        if calSystem == "hijri" && HijriCalendar.isAvailable() {
            let cur = nativeOf("hijri") ?? HijriCalendar.g2h(gy: sample.year, gm: sample.month, gd: sample.day).map { ($0.year, $0.month) }
            // A conversion the table cannot do drops to the Jalali grid rather than a broken month.
            if let cur, let start = HijriCalendar.h2g(hy: cur.0, hm: cur.1, hd: 1), let len = HijriCalendar.daysIn(hy: cur.0, hm: cur.1) {
                kind = "hijri"; year = cur.0; month = cur.1; first = start; total = len
            }
        } else if calSystem == "gregorian" {
            let (gy, gm) = nativeOf("gregorian") ?? (sample.year, sample.month)
            kind = "gregorian"; year = gy; month = gm; first = GregorianDate(year: gy, month: gm, day: 1); total = gregorianLength(gy, gm)
        }
        return View(kind: kind, year: year, month: month, total: total, firstDow: gridDow(first, kind), firstIso: iso(first.year, first.month, first.day))
    }

    /// calendarMonth.js stepMonth: the cursor one month away, in the calendar on screen.
    public static func stepMonth(_ view: View, _ cursor: Cursor, _ dir: Int) -> Cursor {
        var y = view.year, m = view.month + dir
        if m < 1 { m = 12; y -= 1 } else if m > 12 { m = 1; y += 1 }
        if view.kind == "hijri", let mid = HijriCalendar.h2g(hy: y, hm: m, hd: 15) {
            let j = JalaliCalendar.g2j(gy: mid.year, gm: mid.month, gd: mid.day)
            return Cursor(vy: j.year, vm: j.month, native: Native(cal: "hijri", y: y, m: m))
        }
        if view.kind == "gregorian" {
            let j = JalaliCalendar.g2j(gy: y, gm: m, gd: 15)
            return Cursor(vy: j.year, vm: j.month, native: Native(cal: "gregorian", y: y, m: m))
        }
        if dir < 0 { return cursor.vm == 1 ? Cursor(vy: cursor.vy - 1, vm: 12) : Cursor(vy: cursor.vy, vm: cursor.vm - 1) }
        return cursor.vm == 12 ? Cursor(vy: cursor.vy + 1, vm: 1) : Cursor(vy: cursor.vy, vm: cursor.vm + 1)
    }

    /// calendarMonth.js adjacentDays: the neighbouring months' numbers filling the first and last rows.
    public static func adjacentDays(_ view: View, _ cursor: Cursor, calSystem: String, today: String) -> (lead: [Int], trail: [Int]) {
        let prev = monthView(calSystem, stepMonth(view, cursor, -1), today: today)
        let lead = (0..<view.firstDow).map { prev.total - view.firstDow + 1 + $0 }
        let trail = (0..<((7 - (view.firstDow + view.total) % 7) % 7)).map { $0 + 1 }
        return (lead, trail)
    }

    /// Calendar.jsx titleLabel/titleYear. The Gregorian label carries its year in Latin digits, as the PWA's does.
    public static func title(_ view: View) -> (label: String, year: String?) {
        switch view.kind {
        case "hijri": return (monthName("hijri", view.month), LocaleDigits.toLocaleDigits(view.year, locale: I18n.locale))
        case "gregorian": return ("\(monthName("gregorian", view.month)) \(view.year)", nil)
        default: return (monthName("jalali", view.month), LocaleDigits.toLocaleDigits(view.year, locale: I18n.locale))
        }
    }

    /// The calendars Settings may offer: Hijri only with the table (hijri.js isAvailable()).
    public static func offeredCalSystems() -> [String] { ["jalali", "gregorian"] + (HijriCalendar.isAvailable() ? ["hijri"] : []) }
}

private extension Array {
    subscript(safe i: Int) -> Element? { indices.contains(i) ? self[i] : nil }
}
