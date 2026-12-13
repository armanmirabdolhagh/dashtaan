import Foundation

// MARK: - Integer Division & Modulo Extensions

extension Int {
    /// Integer division rounding towards negative infinity (matching `Math.floorDiv`).
    public func floorDiv(_ other: Int) -> Int {
        let q = self / other
        let r = self % other
        if (self ^ other) < 0 && r != 0 {
            return q - 1
        }
        return q
    }

    /// Modulo where the result has the same sign as the divisor (matching `Math.floorMod`).
    public func floorMod(_ other: Int) -> Int {
        let r = self % other
        if (self ^ other) < 0 && r != 0 {
            return r + other
        }
        return r
    }
}

// MARK: - Date Models

public struct JalaliDate: Equatable, Hashable, Codable, Sendable {
    public let year: Int
    public let month: Int
    public let day: Int

    public init(year: Int, month: Int, day: Int) {
        self.year = year
        self.month = month
        self.day = day
    }
}

public struct GregorianDate: Equatable, Hashable, Codable, Sendable {
    public let year: Int
    public let month: Int
    public let day: Int

    public init(year: Int, month: Int, day: Int) {
        self.year = year
        self.month = month
        self.day = day
    }
}

// MARK: - Jalali Calendar Engine

/// Exact Swift 6 port of `jalali` in `src/format.js` and `JalaliCalendar` in `DateCore.kt`.
/// Uses `floorDiv` and `floorMod` throughout so remainder math is never negative.
public enum JalaliCalendar: Sendable {
    public static let GDM = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    public static let JDM = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, 30, 29]
    public static let LEAP_REMAINDERS: Set<Int> = [1, 5, 9, 13, 17, 22, 26, 30]

    public static let JALALI_MONTH_NAMES_FA = [
        "فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور",
        "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"
    ]

    public static let JALALI_WEEKDAYS_NARROW_FA = ["ش", "ی", "د", "س", "چ", "پ", "ج"]

    public static func g2j(gy: Int, gm: Int, gd: Int) -> JalaliDate {
        let gy2 = gy - 1600
        let gm2 = gm - 1
        let gd2 = gd - 1
        var n = 365 * gy2 + (gy2 + 3).floorDiv(4) - (gy2 + 99).floorDiv(100) + (gy2 + 399).floorDiv(400)
        for i in 0..<gm2 {
            n += GDM[i]
        }
        if gm2 > 1 && ((gy % 4 == 0 && gy % 100 != 0) || gy % 400 == 0) {
            n += 1
        }
        n += gd2
        var j = n - 79
        let jnp = j.floorDiv(12053)
        j = j.floorMod(12053)
        var jy = 979 + 33 * jnp + 4 * j.floorDiv(1461)
        j = j.floorMod(1461)
        if j >= 366 {
            jy += (j - 1).floorDiv(365)
            j = (j - 1).floorMod(365)
        }
        var i = 0
        while i < 11 && j >= JDM[i] {
            j -= JDM[i]
            i += 1
        }
        return JalaliDate(year: jy, month: i + 1, day: j + 1)
    }

    public static func g2jFromISO(_ iso: String) -> JalaliDate {
        let parts = iso.split(separator: "-")
        guard parts.count == 3,
              let gy = Int(parts[0]),
              let gm = Int(parts[1]),
              let gd = Int(parts[2]) else {
            preconditionFailure("Invalid ISO date: \(iso)")
        }
        return g2j(gy: gy, gm: gm, gd: gd)
    }

    public static func j2g(jy: Int, jm: Int, jd: Int) -> GregorianDate {
        let jy2 = jy - 979
        let jm2 = jm - 1
        let jd2 = jd - 1
        var n = 365 * jy2 + jy2.floorDiv(33) * 8 + (jy2.floorMod(33) + 3).floorDiv(4)
        for i in 0..<jm2 {
            n += JDM[i]
        }
        n += jd2
        var g = n + 79
        var gy = 1600 + 400 * g.floorDiv(146097)
        g = g.floorMod(146097)
        var leap = true
        if g >= 36525 {
            g -= 1
            gy += 100 * g.floorDiv(36524)
            g = g.floorMod(36524)
            if g >= 365 {
                g += 1
            } else {
                leap = false
            }
        }
        gy += 4 * g.floorDiv(1461)
        g = g.floorMod(1461)
        if g >= 366 {
            leap = false
            g -= 1
            gy += g.floorDiv(365)
            g = g.floorMod(365)
        }
        var i = 0
        while g >= GDM[i] + (i == 1 && leap ? 1 : 0) {
            g -= GDM[i] + (i == 1 && leap ? 1 : 0)
            i += 1
        }
        return GregorianDate(year: gy, month: i + 1, day: g + 1)
    }

    public static func j2gISO(jy: Int, jm: Int, jd: Int) -> String {
        let g = j2g(jy: jy, jm: jm, jd: jd)
        return "\(g.year)-\(DateBasics.pad(g.month))-\(DateBasics.pad(g.day))"
    }

    public static func daysIn(jy: Int, jm: Int) -> Int {
        if jm <= 6 { return 31 }
        if jm <= 11 { return 30 }
        return LEAP_REMAINDERS.contains(jy.floorMod(33)) ? 30 : 29
    }

    public static func formatJalaliDateFa(_ iso: String, withYear: Bool = false) -> String {
        let j = g2jFromISO(iso)
        let dayStr = LocaleDigits.toPersianDigits(String(j.day))
        let monthName = JALALI_MONTH_NAMES_FA[j.month - 1]
        if withYear {
            return "\(dayStr) \(monthName) \(LocaleDigits.toPersianDigits(String(j.year)))"
        } else {
            return "\(dayStr) \(monthName)"
        }
    }
}
