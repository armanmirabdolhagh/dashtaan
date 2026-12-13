import Testing
import Foundation
@testable import Dashtan

extension DashtanTests {
@Suite("Dashtan Core Tests", .serialized)
struct DashtanCoreTests {

    init() {
        DateCore.setToday(nil)
        LocaleDigits.setLocale("fa")
    }

    // MARK: - DateCore Tests

    @Test("DateCore basic math and validation")
    func dateCoreBasicMathAndValidation() {
        #expect(DateCore.msPerDay == 86_400_000)
        #expect(DateCore.isValidIsoDate("2026-03-21"))
        #expect(!DateCore.isValidIsoDate("2026-3-21"))
        #expect(!DateCore.isValidIsoDate("invalid"))
        #expect(!DateCore.isValidIsoDate(nil))

        #expect(DateCore.isValidIsoMonth("2026-01"))
        #expect(DateCore.isValidIsoMonth("2026-12"))
        #expect(!DateCore.isValidIsoMonth("2026-00"))
        #expect(!DateCore.isValidIsoMonth("2026-13"))
        #expect(!DateCore.isValidIsoMonth(nil))

        #expect(DateCore.computeSeededHash32("2026-03-21") == 1161725374)

        #expect(DateCore.pad(5) == "05")
        #expect(DateCore.pad(15) == "15")

        #expect(DateCore.isoTime("2026-03-21") == 1774051200000)
        #expect(DateCore.addISO("2026-03-21", 1) == "2026-03-22")
        #expect(DateCore.addISO("2026-03-21", -1) == "2026-03-20")
        #expect(DateCore.addISO("2026-03-21", 0) == "2026-03-21")
        #expect(DateCore.diff("2026-03-20", "2026-03-25") == 5)
        #expect(DateCore.diff("2026-03-25", "2026-03-20") == -5)
    }

    @Test("DateCore deterministic clock")
    func dateCoreDeterministicClock() {
        #expect(DateCore._getRawToday() == nil)
        let defaultToday = DateCore.todayISO()
        #expect(DateCore.isValidIsoDate(defaultToday))

        DateCore.setToday("2026-05-15")
        #expect(DateCore.todayISO() == "2026-05-15")
        #expect(DateCore._getRawToday() == "2026-05-15")

        DateCore.setToday(nil)
        #expect(DateCore.todayISO() == defaultToday)
    }

    @Test("DateCore comparison and range")
    func dateCoreComparisonAndRange() {
        #expect(DateCore.laterISO("2026-01-01", "2026-02-01") == "2026-02-01")
        #expect(DateCore.laterISO("2026-03-01", nil) == "2026-03-01")
        #expect(DateCore.earlierISO("2026-01-01", "2026-02-01") == "2026-01-01")
        #expect(DateCore.earlierISO(nil, "2026-03-01") == "2026-03-01")

        var visited: [String] = []
        DateCore.forEachIsoInRange(from: "2026-01-01", to: "2026-01-03") { iso in
            visited.append(iso)
        }
        #expect(visited == ["2026-01-01", "2026-01-02", "2026-01-03"])

        let days = [
            "2025-12-31": 1,
            "2026-01-05": 2,
            "2026-06-15": 3,
            "2027-01-01": 4,
            "malformed": 5
        ]
        let dates2026 = DateCore.datesInYear(days: days, year: 2026) { iso in
            Int(iso.prefix(4))!
        }
        #expect(dates2026 == ["2026-01-05", "2026-06-15"])
    }

    // MARK: - JalaliCalendar Tests

    @Test("Jalali floor div and mod")
    func floorDivAndMod() {
        #expect(7.floorDiv(3) == 2)
        #expect(7.floorMod(3) == 1)

        #expect((-7).floorDiv(3) == -3)
        #expect((-7).floorMod(3) == 2)

        #expect((-6).floorDiv(3) == -2)
        #expect((-6).floorMod(3) == 0)
    }

    @Test("Jalali conversions and round-trip")
    func jalaliConversionsAndRoundTrip() {
        let j = JalaliCalendar.g2j(gy: 2026, gm: 3, gd: 21)
        #expect(j == JalaliDate(year: 1405, month: 1, day: 1))
        #expect(JalaliCalendar.j2gISO(jy: 1405, jm: 1, jd: 1) == "2026-03-21")

        let g = JalaliCalendar.j2g(jy: 1405, jm: 1, jd: 1)
        #expect(g == GregorianDate(year: 2026, month: 3, day: 21))

        var cur = "2026-01-01"
        for _ in 0..<365 {
            let jd = JalaliCalendar.g2jFromISO(cur)
            let back = JalaliCalendar.j2gISO(jy: jd.year, jm: jd.month, jd: jd.day)
            #expect(cur == back)
            cur = DateCore.addISO(cur, 1)
        }

        #expect(JalaliCalendar.daysIn(jy: 1405, jm: 1) == 31)
        #expect(JalaliCalendar.daysIn(jy: 1405, jm: 7) == 30)

        let formattedNoYear = JalaliCalendar.formatJalaliDateFa("2026-03-21", withYear: false)
        #expect(formattedNoYear == "۱ فروردین")

        let formattedWithYear = JalaliCalendar.formatJalaliDateFa("2026-03-21", withYear: true)
        #expect(formattedWithYear == "۱ فروردین ۱۴۰۵")
    }

    // MARK: - HijriCalendar Tests

    @Test("HijriCalendar Umm al-Qura")
    func hijriCalendarUmmAlQura() {
        #expect(HijriCalendar.isAvailable())

        let h = HijriCalendar.g2h(gy: 2026, gm: 8, gd: 24)
        #expect(h != nil)
        #expect(h?.year == 1448)
        #expect(h?.month == 3)
        #expect(h?.day == 11)

        let g = HijriCalendar.h2g(hy: 1448, hm: 3, hd: 11)
        #expect(g != nil)
        #expect(g == GregorianDate(year: 2026, month: 8, day: 24))

        let days = HijriCalendar.daysIn(hy: 1448, hm: 3)
        #expect(days != nil)
        #expect(days == 29 || days == 30)
    }

    // MARK: - LocaleDigits Tests

    @Test("LocaleDigits conversions")
    func localeDigitsConversions() {
        #expect(LocaleDigits.toLocaleDigits(123, locale: "fa") == "۱۲۳")
        #expect(LocaleDigits.toLocaleDigits(123, locale: "ar") == "١٢٣")
        #expect(LocaleDigits.toLocaleDigits(123, locale: "en") == "123")
        #expect(LocaleDigits.toLocaleDigits(123, locale: "es") == "123")
        #expect(LocaleDigits.toLocaleDigits(123, locale: "fr") == "123")
        #expect(LocaleDigits.toLocaleDigits(123, locale: "ur") == "۱۲۳")
        #expect(LocaleDigits.toLocaleDigits(123, locale: "ps") == "۱۲۳")

        #expect(LocaleDigits.toLatinDigits("۱۲۳٤٥٦") == "123456")
        #expect(LocaleDigits.toPersianDigits("123456") == "۱۲۳۴۵۶")
        #expect(LocaleDigits.toPersianDigits("١٢٣٤٥٦") == "۱۲۳۴۵۶")
    }

    @Test("LocaleDigits navigation and RTL")
    func localeDigitsNavigationAndRtl() {
        #expect(LocaleDigits.isRtl("fa-IR"))
        #expect(LocaleDigits.isRtl("ar"))
        #expect(LocaleDigits.isRtl("ur"))
        #expect(LocaleDigits.isRtl("ps"))
        #expect(!LocaleDigits.isRtl("en-US"))
        #expect(!LocaleDigits.isRtl("es"))
        #expect(!LocaleDigits.isRtl("fr"))

        #expect(LocaleDigits.getDirection("fa") == "rtl")
        #expect(LocaleDigits.getDirection("en") == "ltr")

        #expect(LocaleDigits.arrowKeyStep(key: "ArrowLeft", locale: "fa") == "next")
        #expect(LocaleDigits.arrowKeyStep(key: "ArrowRight", locale: "fa") == "prev")
        #expect(LocaleDigits.arrowKeyStep(key: "ArrowRight", locale: "en") == "next")
        #expect(LocaleDigits.arrowKeyStep(key: "ArrowLeft", locale: "en") == "prev")
        #expect(LocaleDigits.arrowKeyStep(key: "ArrowUp", locale: "fa") == nil)

        #expect(LocaleDigits.swipeStep(dx: 10.0, locale: "fa") == "next")
        #expect(LocaleDigits.swipeStep(dx: -10.0, locale: "fa") == "prev")
        #expect(LocaleDigits.swipeStep(dx: 10.0, locale: "en") == "prev")
        #expect(LocaleDigits.swipeStep(dx: -10.0, locale: "en") == "next")
        #expect(LocaleDigits.swipeStep(dx: 0.0, locale: "fa") == nil)
    }

    // MARK: - CycleEngine Models and Merge Tests

    @Test("CycleEngine constants and jsRound")
    func cycleEngineConstantsAndJsRound() {
        #expect(CycleEngine.SCHEMA_VERSION == 4)
        #expect(CycleEngine.jsRound(11.8) == 12)
        #expect(CycleEngine.jsRound(2.5) == 3)
        #expect(CycleEngine.jsRound(-2.5) == -2)
        #expect(CycleEngine.POP_LUTEAL_DEFAULT == 12)
        #expect(CycleEngine.POP_LUTEAL_CALENDAR == 14)
    }

    @Test("MergeDays superseded tombstone cleanup")
    func mergeDaysSupersededTombstoneCleanup() {
        let remoteDays: [String: DayEntry] = [:]
        let localDays: [String: DayEntry] = [
            "2026-05-10": DayEntry(flow: "medium", modifiedAt: 2000)
        ]
        let remoteDel: [String: Int64] = [
            "2026-05-10": 1000,
            "2026-05-11": 1500
        ]
        let localDel: [String: Int64] = [:]

        let result = CycleEngine.mergeDays(
            remoteDays: remoteDays,
            localDays: localDays,
            remoteDel: remoteDel,
            localDel: localDel
        )

        #expect(result.days["2026-05-10"] != nil)
        #expect(result.deleted["2026-05-10"] == nil, "Superseded tombstone must be removed from deleted map")
        #expect(result.deleted["2026-05-11"] == 1500)
    }

    @Test("MergeDays delete wins on tie")
    func mergeDaysDeleteWinsOnTie() {
        let remoteDays: [String: DayEntry] = [
            "2026-05-10": DayEntry(flow: "heavy", modifiedAt: 1000)
        ]
        let localDays: [String: DayEntry] = [:]
        let remoteDel: [String: Int64] = [:]
        let localDel: [String: Int64] = [
            "2026-05-10": 1000
        ]

        let result = CycleEngine.mergeDays(
            remoteDays: remoteDays,
            localDays: localDays,
            remoteDel: remoteDel,
            localDel: localDel
        )

        #expect(result.days["2026-05-10"] == nil, "Delete must win on tie")
        #expect(result.deleted["2026-05-10"] == 1000)
    }

    @Test("MergeDays preferLocalOnConflict")
    func mergeDaysPreferLocalOnConflict() {
        let remoteDays: [String: DayEntry] = [
            "2026-05-10": DayEntry(flow: "heavy", modifiedAt: 5000)
        ]
        let localDays: [String: DayEntry] = [
            "2026-05-10": DayEntry(flow: "light", modifiedAt: 3000)
        ]

        let result = CycleEngine.mergeDays(
            remoteDays: remoteDays,
            localDays: localDays,
            remoteDel: [:],
            localDel: [:],
            preferLocalOnConflict: true
        )

        #expect(result.days["2026-05-10"]?.flow == "light")
    }

    @Test("DataModels Codable serialization")
    func dataModelsCodableSerialization() throws {
        let entry = DayEntry(
            flow: "heavy",
            notPeriod: false,
            bbt: 36.65,
            lh: "positive",
            mucus: "eggwhite",
            energy: 4,
            symptoms: ["cramps", "fatigue"],
            pbac: PbacEntry(
                pads: PbacCounts(light: 1, moderate: 2, soaked: 0),
                tampons: PbacCounts(light: 0, moderate: 1, soaked: 0),
                clots: PbacClots(small: 1, large: 0),
                flooding: 1
            ),
            pain: PainEntry(severity: 2, location: "pelvic", side: "left"),
            discharge: DischargeEntry(consistency: "watery", odor: "none"),
            sex: SexEntry(happened: true, protection: "condom"),
            drsp: [1: 4, 2: 3],
            notes: "Clinical note",
            modifiedAt: 1774051200000
        )

        let encoder = JSONEncoder()
        let data = try encoder.encode(entry)
        let decoder = JSONDecoder()
        let decoded = try decoder.decode(DayEntry.self, from: data)

        #expect(entry == decoded)
        #expect(CycleEngine.hasLoggedDay(decoded))

        let analyzeResult = AnalyzeResult(
            hasData: true,
            cycleLength: 29,
            periodLength: 5,
            cycleLengthMeasured: true,
            starts: ["2026-01-01", "2026-01-30"],
            lens: [5, 5],
            lastStart: "2026-01-30",
            nextStart: "2026-02-28",
            cycleDay: 15,
            ovulation: "2026-02-14",
            isOvulationConfirmed: true,
            ovulationEvaluation: OvulationEvaluation(evaluated: 2, confirmed: 2),
            clinicalCoOccurrence: ClinicalCoOccurrence(axes: ["pain", "bleedVolume"], count: 2)
        )

        let resultData = try encoder.encode(analyzeResult)
        let decodedResult = try decoder.decode(AnalyzeResult.self, from: resultData)
        #expect(analyzeResult == decodedResult)
    }
}
}
