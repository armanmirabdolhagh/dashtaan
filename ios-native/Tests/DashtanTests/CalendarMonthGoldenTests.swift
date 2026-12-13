import Testing
import Foundation
@testable import Dashtan

/// The month grid in all three calendars, the Calendar title and fmtDate, against src/calendarMonth.js and
/// src/format.js (calendar-golden.json, scripts/native-calendar.mjs). Swift twin of CalendarMonthGoldenTest.kt.
extension DashtanTests {
@Suite("Calendar month golden", .serialized)
struct CalendarMonthGoldenTests {
    typealias Shared = InsightsModelGoldenTests

    static func cursor(_ o: [String: Any]) -> CalendarMonth.Cursor {
        let n = o["native"] as? [String: Any]
        return CalendarMonth.Cursor(vy: (o["vy"] as? NSNumber)?.intValue ?? 0, vm: (o["vm"] as? NSNumber)?.intValue ?? 0,
            native: n.map { CalendarMonth.Native(cal: $0["cal"] as? String ?? "", y: ($0["y"] as? NSNumber)?.intValue ?? 0, m: ($0["m"] as? NSNumber)?.intValue ?? 0) })
    }
    static func ints(_ v: Any?) -> [Int] { (v as? [NSNumber])?.map(\.intValue) ?? [] }

    static func withBundles(_ body: () throws -> Void) rethrows {
        let prev = I18n.locale
        let bundles = Shared.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/i18n")
        I18n.install { l in try? Data(contentsOf: bundles.appendingPathComponent("\(l).json")) }
        defer { I18n.install(I18n.defaultSource); I18n.setLocale(prev) }
        try body()
    }

    @Test("every month and step matches calendarMonth.js")
    func walks() throws {
        let g = try Shared.load("calendar-golden.json")
        try Self.withBundles {
            I18n.setLocale("fa")
            var failures: [String] = []
            var steps = 0
            for w in g["walks"] as? [[String: Any]] ?? [] {
                let cal = w["calSystem"] as? String ?? "", today = w["today"] as? String ?? "", dir = (w["dir"] as? NSNumber)?.intValue ?? 1
                let list = w["steps"] as? [[String: Any]] ?? []
                var cur = Self.cursor(list.first?["cursor"] as? [String: Any] ?? [:])
                for st in list {
                    steps += 1
                    func check(_ what: String, _ want: String, _ got: String) { if want != got && failures.count < 30 { failures.append("\(cal) \(today) \(dir) #\(steps) \(what): js=\(want) swift=\(got)") } }
                    check("cursor", "\(Self.cursor(st["cursor"] as? [String: Any] ?? [:]))", "\(cur)")
                    let v = CalendarMonth.monthView(cal, cur, today: today)
                    let adj = CalendarMonth.adjacentDays(v, cur, calSystem: cal, today: today)
                    check("view", "\(st["kind"] ?? "") \(st["year"] ?? "") \(st["month"] ?? "") \(st["total"] ?? "") \(st["firstDow"] ?? "") \(st["firstIso"] ?? "")",
                          "\(v.kind) \(v.year) \(v.month) \(v.total) \(v.firstDow) \(v.firstIso)")
                    check("adjacent", "\(Self.ints(st["lead"])) \(Self.ints(st["trail"]))", "\(adj.lead) \(adj.trail)")
                    let t = st["title"] as? [String: Any] ?? [:]
                    let got = CalendarMonth.title(v)
                    check("title", "\(t["label"] as? String ?? "")|\(t["year"] as? String ?? "nil")", "\(got.label)|\(got.year ?? "nil")")
                    cur = CalendarMonth.stepMonth(v, cur, dir)
                }
            }
            #expect(steps > 200)
            #expect(failures.isEmpty, "\(failures.count) mismatches\n\(failures.joined(separator: "\n"))")
        }
    }

    @Test("fmtDate and the titles match format.js in every locale")
    func formats() throws {
        let g = try Shared.load("calendar-golden.json")
        try Self.withBundles {
            var failures: [String] = []
            for f in g["formats"] as? [[String: Any]] ?? [] {
                I18n.setLocale(f["locale"] as? String ?? "fa")
                let iso = f["iso"] as? String ?? "", cal = f["calSystem"] as? String ?? ""
                let plain = DateText.format(iso, calSystem: cal), withYear = DateText.format(iso, calSystem: cal, withYear: true)
                if plain != f["plain"] as? String || withYear != f["withYear"] as? String {
                    failures.append("\(f["locale"] ?? "") \(cal) \(iso): js=\(f["plain"] ?? "")/\(f["withYear"] ?? "") swift=\(plain)/\(withYear)")
                }
            }
            for t in g["titles"] as? [[String: Any]] ?? [] {
                I18n.setLocale(t["locale"] as? String ?? "fa")
                for cal in ["gregorian", "hijri"] {
                    let want = t[cal] as? [String: Any] ?? [:]
                    let got = CalendarMonth.title(CalendarMonth.monthView(cal, .init(vy: 1405, vm: 8), today: "2026-10-23"))
                    if got.label != want["label"] as? String || got.year != want["year"] as? String { failures.append("\(t["locale"] ?? "") \(cal) title: js=\(want) swift=\(got)") }
                }
            }
            #expect(failures.isEmpty, "\(failures.count) mismatches\n\(failures.prefix(30).joined(separator: "\n"))")
        }
    }

    @Test("without the table Hijri is not offered and falls back to Gregorian")
    func noTable() {
        Self.withBundles {
            HijriCalendar.uninstall()
            defer { HijriCalendar._resetAvailability() }
            #expect(HijriCalendar.g2h(gy: 2026, gm: 8, gd: 24) == nil)
            #expect(SettingsModel.calSystems == ["jalali", "gregorian"])
            #expect(SettingsModel.shownCalSystem("hijri") == "gregorian")
            I18n.setLocale("fa")
            #expect(DateText.format("2026-10-23", calSystem: "hijri") == DateText.format("2026-10-23", calSystem: "gregorian"))
            #expect(CalendarMonth.monthView("hijri", .init(vy: 1405, vm: 8), today: "2026-10-23").kind == "jalali")
        }
        #expect(SettingsModel.calSystems == ["jalali", "gregorian", "hijri"])
    }
}
}
