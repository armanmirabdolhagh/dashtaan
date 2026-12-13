import Foundation

/// `t()` as the views call it.
func tr(_ key: String, _ values: [String: Any?] = [:]) -> String { I18n.t(key, values) }

/// format.js date strings. Pure (Foundation only), so models and their Linux tests can use it.
enum DateText {
    /// format.js `fmtDayHeading`: «امروز، {date}» for today, «{weekday}، {date}» otherwise.
    static func dayHeading(_ iso: String, today: String, calSystem: String) -> String {
        let date = format(iso, calSystem: calSystem, withYear: true)
        if iso == today { return tr("calendar.dayHeading.today", ["date": date]) }
        // weekday.full.N is indexed like JS getUTCDay(): 0 = Sunday.
        var utc = Calendar(identifier: .gregorian)
        utc.timeZone = TimeZone(identifier: "UTC") ?? .current
        let f = DateFormatter()
        f.calendar = utc; f.timeZone = utc.timeZone; f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"
        guard let d = f.date(from: iso) else { return date }
        let dow = utc.component(.weekday, from: d) - 1
        return tr("calendar.dayHeading.weekday", ["weekday": tr("weekday.full.\(dow)"), "date": date])
    }

    /// format.js `fmtDate` in all three calendars; Hijri falls back to Gregorian where the table has no answer.
    static func format(_ iso: String, calSystem: String, withYear: Bool = false) -> String {
        let parts = iso.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return iso }
        let l = I18n.locale
        if calSystem == "hijri" {
            if let h = HijriCalendar.g2h(gy: parts[0], gm: parts[1], gd: parts[2]) {
                let d = "\(LocaleDigits.toLocaleDigits(h.day, locale: l)) \(CalendarMonth.monthName("hijri", h.month))"
                return withYear ? "\(d) \(LocaleDigits.toLocaleDigits(h.year, locale: l))" : d
            }
            return format(iso, calSystem: "gregorian", withYear: withYear)
        }
        if calSystem == "jalali" {
            let j = JalaliCalendar.g2jFromISO(iso)
            let d = "\(LocaleDigits.toLocaleDigits(j.day, locale: l)) \(tr("month.jalali.\(j.month)"))"
            return withYear ? "\(d) \(LocaleDigits.toLocaleDigits(j.year, locale: l))" : d
        }
        let d = "\(LocaleDigits.toLocaleDigits(parts[2], locale: l)) \(CalendarMonth.monthName("gregorian", parts[1]))"
        return withYear ? "\(d) \(LocaleDigits.toLocaleDigits(parts[0], locale: l))" : d
    }
}
