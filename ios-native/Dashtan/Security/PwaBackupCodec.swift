import Foundation
#if canImport(CryptoKit)
import CryptoKit
#else
import Crypto
#endif

/// The PWA's backup file format, read and written natively, and used as the on-device vault format.
///
/// Swift twin of `android-native/.../security/PwaBackupCodec.kt`; both are held to
/// `test/fixtures/native-parity/pwa-codec-golden.json`, which the PWA's own import pipeline wrote.
/// ONE codec for importing a PWA backup, exporting one the PWA can restore, and persisting the
/// vault (`VaultFileStore`), so the three cannot drift apart. Every sanitizer is a line-by-line port
/// of `src/engine.js` / `src/breastCheck/breastCheck.js` / `src/backupProfile.js`, keeping JS
/// `typeof` semantics (arrays count as objects). Keys this app has no model for yet are kept
/// verbatim and written back unchanged, so PWA -> native -> PWA loses nothing.
public enum PwaBackupCodec {

    public static let SCHEMA_VERSION = 4
    public static let PBKDF2_ITERATIONS = 600_000
    static let SALT_BYTES = 16
    static let IV_BYTES = 12

    public static let PASSTHROUGH_KEYS = ["twin", "profileName", "tests", "doctors", "visitRecords", "mrsAssessments", "breastCheckReminder", "enabledTabs"]
    static let ATTACHMENTS = "attachments"

    /// engine.js sanitizeProfileName: a string cut to 60 UTF-16 units, then trimmed; anything else is "".
    /// Twin of `PwaBackupCodec.sanitizeProfileName` in Kotlin.
    public static let PROFILE_NAME_MAX = 60
    public static func sanitizeProfileName(_ raw: JSONValue?) -> String {
        guard let s = raw?.string else { return "" }
        return String(decoding: Array(s.utf16.prefix(PROFILE_NAME_MAX)), as: UTF16.self)
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    static let FLOWS: Set<String> = ["spotting", "light", "medium", "heavy"]
    static let LHS: Set<String> = ["negative", "positive", "peak"]
    /// engine.js _MUCUS_SET. A value missing here is DROPPED on restore: "moist" (2026-12-05) came in the same release.
    static let MUCUS: Set<String> = ["dry", "moist", "sticky", "creamy", "eggwhite"]
    static let DISCHARGE_CONSISTENCY: Set<String> = ["thick_curd_white", "thin_gray", "frothy_yellow_green", "normal"]
    static let DISCHARGE_ODOR: Set<String> = ["fishy", "yeasty_sweet", "none"]
    static let DISTURBANCES: Set<String> = ["illness", "alcohol", "poor_sleep", "late_wake", "travel", "stress", "fasting"]
    static let PAIN_SIDES: Set<String> = ["left", "right", "center", "unsure"]
    static let PAIN_LOCATIONS: Set<String> = ["upper_abdomen", "lower_abdomen", "pelvic", "lower_back"]
    static let PAIN_DURATIONS: Set<String> = ["brief", "hours", "all_day"]
    static let PAIN_RELIEF: Set<String> = ["not_taken", "helped", "not_helped"]
    static let PAIN_IMPACT: Set<String> = ["none", "limited", "stopped"]
    static let CONTRACEPTION_METHODS: Set<String> = ["shortActing", "larc", "injectable", "copperIud"]
    static let LIFE_STAGES: Set<String> = ["menarche", "reproductive", "perimenopause", "pregnant", "postpartum", "undisclosed"]
    static let INTENTS: Set<String> = ["literacy", "avoid", "conceive", "symptoms", "patterns", "bleeding", "clinical", "undecided"]
    static let EFFORTS: Set<String> = ["minimal", "moderate", "full"]
    static let BREAST_SIDES: Set<String> = ["right", "left", "both"]
    static let BREAST_SIGNS = ["lump", "armpit", "shape", "skin", "redness", "nipple", "discharge", "pain", "other"]
    static let BREAST_NOTE_MAX = 280
    static let MAX_ARCHIVE_RECORDS = 1000
    static let HISTORY_CAP = 24
    static let MENARCHE_MAX_YEARS_AGO = 50

    // MARK: - Small JS-semantics helpers

    static func isIso(_ v: JSONValue?) -> Bool { v?.string.map(DateCore.isValidIsoDate) ?? false }
    static func iso(_ v: JSONValue?) -> String? { isIso(v) ? v?.string : nil }
    static func isJsInteger(_ d: Double) -> Bool { d.isFinite && d == d.rounded(.down) }
    static func int(_ v: JSONValue?, _ range: ClosedRange<Int>) -> Int? {
        guard let d = v?.number, isJsInteger(d), d >= Double(range.lowerBound), d <= Double(range.upperBound) else { return nil }
        return Int(d)
    }
    /// `s.slice(0, n)` counts UTF-16 code units, like JS.
    static func jsSlice(_ s: String, _ n: Int) -> String {
        let units = Array(s.utf16.prefix(n))
        return String(utf16CodeUnits: units, count: units.count)
    }
    static func isoMonth(_ s: String) -> Bool { DateCore.isValidIsoMonth(s) }

    // MARK: - Ports of src/engine.js

    /// A backup from a newer app version: data this one does not know would be lost silently (PWA 2026-12-23, E12).
    public static func isFromNewerVersion(_ backup: [String: JSONValue]) -> Bool {
        (backup["schemaVersion"]?.number ?? 0) > Double(SCHEMA_VERSION)
    }

    /// `migrateBackup`: schema 1 stored a numeric `cramp`; it becomes the `cramps` symptom.
    public static func migrateDays(_ backup: [String: JSONValue]) -> JSONValue {
        let sv: Int = backup["schemaVersion"]?.number.map { Int($0) } ?? (backup["v"]?.number == 2 ? 2 : 1)
        guard let days = backup["days"]?.object else { return .object([:]) }
        if sv >= 2 { return .object(days) }
        var out: [String: JSONValue] = [:]
        for (k, raw) in days {
            guard var e = raw.object else { out[k] = raw; continue }
            let cramp = e["cramp"]?.number
            e["cramp"] = nil
            if let c = cramp, c > 0 {
                var sym = e["symptoms"]?.array ?? []
                if !sym.contains(.string("cramps")) { sym.append(.string("cramps")) }
                e["symptoms"] = .array(sym)
            }
            out[k] = .object(e)
        }
        return .object(out)
    }

    public static func sanitizeEntry(_ e: JSONValue?) -> DayEntry? {
        guard let e, e.isObjectLike else { return nil }
        var any = false
        func keep<T>(_ v: T?) -> T? { if v != nil { any = true }; return v }
        let flow = keep(e["flow"]?.string.flatMap { FLOWS.contains($0) ? $0 : nil })
        let energy = keep(int(e["energy"], 1...5))
        func strList(_ k: String) -> [String]? { e[k]?.array.map { Array($0.compactMap { $0.string }.prefix(60)) } }
        let symptoms = keep(strList("symptoms"))
        let pms = keep(strList("pmsSymptoms"))
        let post = keep(strList("postSymptoms"))
        let sympLevels: [String: Int]? = keep(e["sympLevels"].flatMap { v -> [String: Int]? in
            guard v.isObjectLike else { return nil }
            var o: [String: Int] = [:]
            for (k, x) in v.entriesJS { if let n = int(x, 1...3) { o[k] = n } }
            return o
        })
        let bbt = keep(e["bbt"]?.number.flatMap { $0 >= 30 && $0 <= 45 ? $0 : nil })
        let lh = keep(e["lh"]?.string.flatMap { LHS.contains($0) ? $0 : nil })
        let mucus = keep(e["mucus"]?.string.flatMap { MUCUS.contains($0) ? $0 : nil })
        let discharge = keep(e["discharge"].flatMap { d -> DischargeEntry? in
            guard d.isObjectLike else { return nil }
            let c = d["consistency"]?.string.flatMap { DISCHARGE_CONSISTENCY.contains($0) ? $0 : nil }
            let o = d["odor"]?.string.flatMap { DISCHARGE_ODOR.contains($0) ? $0 : nil }
            return (c == nil && o == nil) ? nil : DischargeEntry(consistency: c, odor: o)
        })
        let disturbances = keep(e["disturbances"]?.array.map { $0.compactMap { $0.string }.filter { DISTURBANCES.contains($0) } })
        let hormonal: Bool? = keep(e["hormonalContraception"]?.isTrue == true ? true : nil)
        let notPeriod: Bool? = keep(e["notPeriod"]?.isTrue == true ? true : nil)
        let isPeriod: Bool? = keep(e["isPeriod"]?.isTrue == true && notPeriod != true ? true : nil)
        let noMissedPeriod: Bool? = keep(e["noMissedPeriod"]?.isTrue == true ? true : nil)
        let sex = keep(e["sex"].flatMap { s -> SexEntry? in
            guard s.isObjectLike, let happened = s["happened"]?.bool else { return nil }
            let prot = s["protected"]?.bool
            return SexEntry(happened: happened, protection: happened ? prot.map { $0 ? "protected" : "unprotected" } : nil)
        })
        let notes = keep(e["notes"]?.string.map { jsSlice($0, 2000) })
        let modifiedAt = keep(e["_m"]?.number.flatMap { $0.isFinite ? Int64($0) : nil })
        let pain = keep(e["pain"].flatMap { p -> PainEntry? in
            guard p.isObjectLike else { return nil }
            let side = p["side"]?.string.flatMap { PAIN_SIDES.contains($0) ? $0 : nil }
            let location = p["location"]?.string.flatMap { PAIN_LOCATIONS.contains($0) ? $0 : nil }
            let severity = int(p["severity"], 1...3)
            let duration = p["duration"]?.string.flatMap { PAIN_DURATIONS.contains($0) ? $0 : nil }
            let relief = p["relief"]?.string.flatMap { PAIN_RELIEF.contains($0) ? $0 : nil }
            let impact = p["impact"]?.string.flatMap { PAIN_IMPACT.contains($0) ? $0 : nil }
            let note = p["note"]?.string.flatMap { $0.isEmpty ? nil : jsSlice($0, 80) }
            let radiatesToLeg: Bool? = p["radiatesToLeg"]?.bool == true ? true : nil
            if side == nil && location == nil && severity == nil && duration == nil && relief == nil && impact == nil && note == nil && radiatesToLeg == nil { return nil }
            return PainEntry(severity: severity, location: location, side: side, duration: duration, impact: impact, relief: relief, note: note, radiatesToLeg: radiatesToLeg)
        })
        let drsp = keep(e["drsp"].flatMap { d -> [Int: Int]? in
            guard d.isObjectLike else { return nil }
            var out: [Int: Int] = [:]
            for (k, v) in d.entriesJS {
                if out.count >= 24 { break }
                guard let n = Double(k), isJsInteger(n), n >= 1, n <= 24, let score = int(v, 1...6) else { continue }
                out[Int(n)] = score
            }
            return out.isEmpty ? nil : out
        })
        let pbac = keep(sanitizePbac(e))
        guard any else { return nil }
        return DayEntry(
            flow: flow, notPeriod: notPeriod == true, isPeriod: isPeriod == true, noMissedPeriod: noMissedPeriod == true, bbt: bbt, lh: lh, mucus: mucus, energy: energy,
            symptoms: symptoms ?? [], pmsSymptoms: pms ?? [], postSymptoms: post ?? [], sympLevels: sympLevels ?? [:],
            disturbances: disturbances ?? [], hormonalContraception: hormonal == true, pbac: pbac, pain: pain,
            discharge: discharge, sex: sex, drsp: drsp ?? [:], notes: notes, modifiedAt: modifiedAt
        )
    }

    /// The PBAC tally: a malformed group drops the WHOLE field; an absent group counts as zeros.
    static func sanitizePbac(_ e: JSONValue) -> PbacEntry? {
        guard let raw = e["pbac"], raw.isObjectLike else { return nil }
        func group(_ g: JSONValue?, _ keys: [String]) -> [Int]? {
            guard let g else { return keys.map { _ in 0 } }
            guard g.isObjectLike else { return nil }
            var out: [Int] = []
            for k in keys {
                guard let v = g[k] else { out.append(0); continue }
                guard let n = int(v, 0...20) else { return nil }
                out.append(n)
            }
            return out
        }
        guard let pads = group(raw["pads"], ["light", "moderate", "soaked"]),
              let tampons = group(raw["tampons"], ["light", "moderate", "soaked"]),
              let clots = group(raw["clots"], ["small", "large"]) else { return nil }
        let flooding: Int
        if let f = raw["flooding"] { guard let n = int(f, 0...20) else { return nil }; flooding = n } else { flooding = 0 }
        if (pads + tampons + clots).allSatisfy({ $0 == 0 }) && flooding == 0 { return nil }
        return PbacEntry(
            pads: PbacCounts(light: pads[0], moderate: pads[1], soaked: pads[2]),
            tampons: PbacCounts(light: tampons[0], moderate: tampons[1], soaked: tampons[2]),
            clots: PbacClots(small: clots[0], large: clots[1]), flooding: flooding)
    }

    public static func sanitizeDays(_ raw: JSONValue?) -> [String: DayEntry] {
        guard let raw, raw.isObjectLike else { return [:] }
        var out: [String: DayEntry] = [:]
        for (k, v) in raw.entriesJS where DateCore.isValidIsoDate(k) { if let e = sanitizeEntry(v) { out[k] = e } }
        return out
    }

    public static func sanitizeDeleted(_ raw: JSONValue?) -> [String: Int64] {
        guard let raw, raw.isObjectLike else { return [:] }
        var out: [String: Int64] = [:]
        for (k, v) in raw.entriesJS where DateCore.isValidIsoDate(k) { if let n = v.number, n.isFinite { out[k] = Int64(n) } }
        return out
    }

    public static func sanitizeVisits(_ raw: JSONValue?) -> [String] {
        Array(Set((raw?.array ?? []).compactMap { $0.string }.filter(DateCore.isValidIsoDate))).sorted()
    }

    struct Episode { let method: String; let since: String; let stoppedAt: String? }

    static func sanitizeContraceptionEpisode(_ raw: JSONValue?) -> Episode? {
        guard let raw, raw.isObjectLike, let method = raw["method"]?.string, CONTRACEPTION_METHODS.contains(method),
              let since = iso(raw["since"]) else { return nil }
        let stopped = raw["stoppedAt"]
        if let st = stopped, st != .null, !isIso(st) { return nil }
        return Episode(method: method, since: since, stoppedAt: stopped?.string)
    }

    static func sanitizeContraceptionHistory(_ raw: JSONValue?) -> [ContraceptionEpoch] {
        let kept = (raw?.array ?? []).compactMap(sanitizeContraceptionEpisode).filter { $0.stoppedAt != nil }
        return kept.suffix(HISTORY_CAP).map { ContraceptionEpoch(method: $0.method, since: $0.since, stoppedAt: $0.stoppedAt!) }
    }

    static func sanitizeEmergency(_ raw: JSONValue?) -> EmergencyContraceptionEvent? {
        guard let raw, raw.isObjectLike, let takenOn = iso(raw["takenOn"]),
              let type = raw["type"]?.string, type == "lng" || type == "upa" else { return nil }
        return EmergencyContraceptionEvent(takenOn: takenOn, type: type)
    }

    static func sanitizeMissedDose(_ raw: JSONValue?) -> MissedDoseEvent? {
        guard let raw, raw.isObjectLike, let on = iso(raw["loggedOn"]) else { return nil }
        return MissedDoseEvent(loggedOn: on)
    }

    static func sanitizePostpartum(_ raw: JSONValue?) -> (String, Bool)? {
        guard let raw, raw.isObjectLike, let since = iso(raw["since"]) else { return nil }
        return (since, raw["breastfeeding"]?.isTrue == true)
    }

    static func sanitizePostpartumHistory(_ raw: JSONValue?) -> [PostpartumEpoch] {
        Array((raw?.array ?? []).compactMap { ep -> PostpartumEpoch? in
            guard ep.isObjectLike, let s = iso(ep["since"]) else { return nil }
            return PostpartumEpoch(since: s)
        }.suffix(HISTORY_CAP))
    }

    static func sanitizePregnancyHistory(_ raw: JSONValue?) -> [PregnancyEpisode] {
        Array((raw?.array ?? []).compactMap { ep -> PregnancyEpisode? in
            guard ep.isObjectLike, let s = iso(ep["since"]), let end = iso(ep["endedOn"]), end >= s else { return nil }
            return PregnancyEpisode(since: s, endedOn: end)
        }.suffix(HISTORY_CAP))
    }

    static func sanitizeMenarcheApprox(_ raw: JSONValue?) -> String? {
        guard let m = raw?.string, isoMonth(m) else { return nil }
        let today = DateCore.todayISO()
        if m > String(today.prefix(7)) { return nil }
        if DateCore.diff("\(m)-01", today) > MENARCHE_MAX_YEARS_AGO * 366 { return nil }
        return m
    }

    /// `sanitizeProfile`: total for any object, nil for anything else (arrays included).
    public static func sanitizeProfile(_ raw: JSONValue?) -> CoercionSafeStore.UserProfile? {
        guard let o = raw?.object else { return nil }
        var seen = Set<String>()
        let intents = (o["intents"]?.array ?? []).compactMap { $0.string }.filter { INTENTS.contains($0) && seen.insert($0).inserted }
        return CoercionSafeStore.UserProfile(
            lifeStage: o["lifeStage"]?.string.flatMap { LIFE_STAGES.contains($0) ? $0 : nil } ?? "undisclosed",
            intents: intents,
            menarcheApprox: sanitizeMenarcheApprox(o["menarcheApprox"]),
            effort: o["effort"]?.string.flatMap { EFFORTS.contains($0) ? $0 : nil } ?? "minimal",
            version: 1,
            completedAt: iso(o["completedAt"]),
            lastReviewedAt: iso(o["lastReviewedAt"]),
            drspPromptSince: iso(o["drspPromptSince"]),
            conceiveSince: iso(o["conceiveSince"]))
    }

    /// `sanitizeBreastChecks`: drops per record, never the archive.
    public static func sanitizeBreastChecks(_ raw: JSONValue?, nowMillis: Int64 = Int64(Date().timeIntervalSince1970 * 1000)) -> [BreastCheckTwinAndImporters.BreastCheckRecord] {
        let records = (raw?.array ?? []).compactMap { r -> BreastCheckTwinAndImporters.BreastCheckRecord? in
            guard r.isObjectLike, let date = iso(r["date"]), let result = r["result"]?.string, result == "usual" || result == "changed" else { return nil }
            let changed = result == "changed"
            let signsRaw = (r["signs"]?.array ?? []).compactMap { $0.string }
            let id = r["id"]?.string.flatMap { $0.isEmpty ? nil : $0 } ?? "bc_\(nowMillis)\(Int.random(in: 0...99999))"
            return BreastCheckTwinAndImporters.BreastCheckRecord(
                id: id, date: date, result: result,
                signs: changed ? BREAST_SIGNS.filter(signsRaw.contains) : [],
                side: changed ? r["side"]?.string.flatMap { BREAST_SIDES.contains($0) ? $0 : nil } : nil,
                note: changed ? jsSlice((r["note"]?.string ?? "").trimmingCharacters(in: .whitespacesAndNewlines), BREAST_NOTE_MAX) : "",
                followedUp: changed && r["followedUp"]?.isTrue == true,
                createdAt: r["createdAt"]?.number.flatMap { $0.isFinite ? Int64($0) : nil } ?? nowMillis)
        }
        return Array(records.suffix(MAX_ARCHIVE_RECORDS))
    }

    // MARK: - Document <-> VaultState

    typealias VaultState = CoercionSafeStore.VaultState

    static func parsePassthrough(_ raw: String?) -> [String: JSONValue] {
        raw.flatMap { JSONValue.parse($0)?.object } ?? [:]
    }

    /// A REPLACE import of `backup` applied over `base` (DataTab.applyImport + extractProfileFields):
    /// a field the file does not carry leaves the device's value alone.
    public static func applyDocument(base: CoercionSafeStore.VaultState, backup: [String: JSONValue]) -> CoercionSafeStore.VaultState {
        var s = base
        let days = sanitizeDays(migrateDays(backup))
        s.days = days
        s.deleted = sanitizeDeleted(backup["deleted"]).filter { days[$0.key] == nil }
        if backup["doctorVisits"]?.array != nil { s.doctorVisits = sanitizeVisits(backup["doctorVisits"]) }

        var method = base.contraceptionState?.method, since = base.contraceptionState?.since, stopped = base.contraceptionState?.stoppedAt
        var history = base.contraceptionState?.history ?? []
        if backup.keys.contains("contraception") {
            let ep = sanitizeContraceptionEpisode(backup["contraception"])
            method = ep?.method; since = ep?.since; stopped = ep?.stoppedAt
        }
        if backup.keys.contains("contraceptionHistory") { history = sanitizeContraceptionHistory(backup["contraceptionHistory"]) }
        s.contraceptionState = (method == nil && history.isEmpty) ? nil : ContraceptionState(method: method, since: since, stoppedAt: stopped, history: history)

        var events = base.contraceptionEvents ?? ContraceptionEvents()
        if backup.keys.contains("emergencyContraception") { events.emergencyContraception = sanitizeEmergency(backup["emergencyContraception"]) }
        if backup.keys.contains("missedContraceptionDose") { events.missedDose = sanitizeMissedDose(backup["missedContraceptionDose"]) }
        s.contraceptionEvents = (events.emergencyContraception == nil && events.missedDose == nil) ? nil : events

        var ppSince = base.postpartum?.since, ppBf = base.postpartum?.breastfeeding ?? false, ppHistory = base.postpartum?.history ?? []
        if backup.keys.contains("postpartum") {
            let pp = sanitizePostpartum(backup["postpartum"])
            ppSince = pp?.0; ppBf = pp?.1 ?? false
        }
        if backup.keys.contains("postpartumHistory") { ppHistory = sanitizePostpartumHistory(backup["postpartumHistory"]) }
        s.postpartum = (ppSince == nil && ppHistory.isEmpty) ? nil : PostpartumState(since: ppSince, breastfeeding: ppBf, history: ppHistory)

        if backup.keys.contains("pregnantSince") { s.pregnantSince = iso(backup["pregnantSince"]) }
        if backup.keys.contains("pregnancyHistory") { s.pregnancyHistory = sanitizePregnancyHistory(backup["pregnancyHistory"]) }
        if backup.keys.contains("breastChecks") { s.breastChecks = sanitizeBreastChecks(backup["breastChecks"]) }
        // screeningResults (2026-12-16): replace-only like every archive. A file without the key (any backup
        // before that date) leaves hers alone; a merge never reaches this function.
        if backup.keys.contains("screeningResults") { s.screeningResults = ScreeningResults.sanitize(backup["screeningResults"]) }
        if backup.keys.contains("profile") {
            // trackingGoal is not in the PWA's profile; keep this device's.
            var p = sanitizeProfile(backup["profile"])
            p?.trackingGoal = base.profile?.trackingGoal ?? base.trackingGoal
            s.profile = p
        }
        var keep = parsePassthrough(base.backupPassthroughJson)
        for k in PASSTHROUGH_KEYS + [ATTACHMENTS] { if let v = backup[k] { keep[k] = v } }
        // backupProfile.js: a carried profileName goes through sanitizeProfileName, as on the PWA.
        if backup.keys.contains("profileName") { keep["profileName"] = .string(sanitizeProfileName(backup["profileName"])) }
        s.backupPassthroughJson = keep.isEmpty ? nil : JSONValue.object(keep).encoded()
        return s
    }

    /// Days in the backup file's shape (for a parsed foreign file offered through the import drawer).
    public static func daysToJSON(_ days: [String: DayEntry]) -> JSONValue { .object(days.mapValues(dayToJSON)) }

    static func dayToJSON(_ e: DayEntry) -> JSONValue {
        var o: [String: JSONValue] = [:]
        if let v = e.flow { o["flow"] = .string(v) }
        if let v = e.energy { o["energy"] = .number(Double(v)) }
        if !e.symptoms.isEmpty { o["symptoms"] = .array(e.symptoms.map(JSONValue.string)) }
        if !e.pmsSymptoms.isEmpty { o["pmsSymptoms"] = .array(e.pmsSymptoms.map(JSONValue.string)) }
        if !e.postSymptoms.isEmpty { o["postSymptoms"] = .array(e.postSymptoms.map(JSONValue.string)) }
        if !e.sympLevels.isEmpty { o["sympLevels"] = .object(e.sympLevels.mapValues { .number(Double($0)) }) }
        if let v = e.bbt { o["bbt"] = .number(v) }
        if let v = e.lh { o["lh"] = .string(v) }
        if let v = e.mucus { o["mucus"] = .string(v) }
        if let d = e.discharge {
            var x: [String: JSONValue] = [:]
            if let c = d.consistency { x["consistency"] = .string(c) }
            if let od = d.odor { x["odor"] = .string(od) }
            o["discharge"] = .object(x)
        }
        if !e.disturbances.isEmpty { o["disturbances"] = .array(e.disturbances.map(JSONValue.string)) }
        if e.hormonalContraception { o["hormonalContraception"] = .bool(true) }
        if e.notPeriod { o["notPeriod"] = .bool(true) }
        if e.isPeriod { o["isPeriod"] = .bool(true) }
        if e.noMissedPeriod { o["noMissedPeriod"] = .bool(true) }
        if let sx = e.sex, let happened = sx.happened {
            let prot: JSONValue = happened ? (sx.protection == "protected" ? .bool(true) : sx.protection == "unprotected" ? .bool(false) : .null) : .null
            o["sex"] = .object(["happened": .bool(happened), "protected": prot])
        }
        if let v = e.notes { o["notes"] = .string(v) }
        if let v = e.modifiedAt { o["_m"] = .number(Double(v)) }
        if let p = e.pain {
            var x: [String: JSONValue] = [:]
            if let v = p.side { x["side"] = .string(v) }
            if let v = p.location { x["location"] = .string(v) }
            if let v = p.severity { x["severity"] = .number(Double(v)) }
            if let v = p.duration { x["duration"] = .string(v) }
            if let v = p.relief { x["relief"] = .string(v) }
            if let v = p.impact { x["impact"] = .string(v) }
            if let v = p.note { x["note"] = .string(v) }
            if p.radiatesToLeg == true { x["radiatesToLeg"] = .bool(true) }
            o["pain"] = .object(x)
        }
        if !e.drsp.isEmpty { o["drsp"] = .object(Dictionary(uniqueKeysWithValues: e.drsp.map { (String($0.key), JSONValue.number(Double($0.value))) })) }
        if let b = e.pbac {
            func counts(_ c: PbacCounts) -> JSONValue { .object(["light": .number(Double(c.light)), "moderate": .number(Double(c.moderate)), "soaked": .number(Double(c.soaked))]) }
            o["pbac"] = .object(["pads": counts(b.pads), "tampons": counts(b.tampons),
                                 "clots": .object(["small": .number(Double(b.clots.small)), "large": .number(Double(b.clots.large))]),
                                 "flooding": .number(Double(b.flooding))])
        }
        return .object(o)
    }

    static func str(_ s: String?) -> JSONValue { s.map(JSONValue.string) ?? .null }

    static func profileToJSON(_ p: CoercionSafeStore.UserProfile) -> JSONValue {
        .object(["lifeStage": .string(p.lifeStage), "menarcheApprox": str(p.menarcheApprox), "intents": .array(p.intents.map(JSONValue.string)),
                 "effort": .string(p.effort), "version": .number(Double(p.version)), "completedAt": str(p.completedAt),
                 "lastReviewedAt": str(p.lastReviewedAt), "drspPromptSince": str(p.drspPromptSince), "conceiveSince": str(p.conceiveSince)])
    }

    public struct DocumentOptions: Sendable {
        public var isDecoy: Bool
        public var exportedIso: String
        public var includeNativeSection: Bool
        public init(isDecoy: Bool = false, exportedIso: String = "", includeNativeSection: Bool = false) {
            self.isDecoy = isDecoy; self.exportedIso = exportedIso; self.includeNativeSection = includeNativeSection
        }
    }

    /// The vault as a PWA backup document (DataTab.exportBackup's keys). Under decoy the view is
    /// `displayVaultState(forExport:)`, and the archives the decoy view empties are written empty.
    /// Storage (`includeNativeSection`) keeps passthrough keys exactly as they came.
    public static func toDocument(_ state: CoercionSafeStore.VaultState, _ options: DocumentOptions = DocumentOptions()) -> [String: JSONValue] {
        let view = options.isDecoy ? CoercionSafeStore.displayVaultState(rawState: state, isDecoy: true, forExport: true) : state
        let pass = options.isDecoy ? [:] : parsePassthrough(view.backupPassthroughJson)
        let real = parsePassthrough(state.backupPassthroughJson)
        var o: [String: JSONValue] = [
            "app": .string("dashtan"), "schemaVersion": .number(Double(SCHEMA_VERSION)), "v": .number(2), "exported": .string(options.exportedIso),
        ]
        func passKey(_ k: String, _ def: JSONValue) { if let v = pass[k] ?? (options.includeNativeSection ? nil : def) { o[k] = v } }
        passKey("twin", .null)
        o["days"] = .object(view.days.mapValues(dayToJSON))
        o["deleted"] = .object(view.deleted.mapValues { .number(Double($0)) })
        o["doctorVisits"] = .array(view.doctorVisits.map(JSONValue.string))
        let c = view.contraceptionState
        if let m = c?.method, let since = c?.since {
            o["contraception"] = .object(["method": .string(m), "since": .string(since), "stoppedAt": str(c?.stoppedAt)])
        } else { o["contraception"] = .null }
        o["contraceptionHistory"] = .array((c?.history ?? []).map { .object(["method": .string($0.method), "since": .string($0.since), "stoppedAt": .string($0.stoppedAt)]) })
        o["emergencyContraception"] = view.contraceptionEvents?.emergencyContraception.map { .object(["takenOn": str($0.takenOn), "type": str($0.type)]) } ?? .null
        o["missedContraceptionDose"] = view.contraceptionEvents?.missedDose.map { .object(["loggedOn": str($0.loggedOn)]) } ?? .null
        if let pp = view.postpartum, let since = pp.since { o["postpartum"] = .object(["since": .string(since), "breastfeeding": .bool(pp.breastfeeding)]) } else { o["postpartum"] = .null }
        o["postpartumHistory"] = .array((view.postpartum?.history ?? []).map { .object(["since": .string($0.since)]) })
        o["pregnantSince"] = str(view.pregnantSince)
        o["pregnancyHistory"] = .array(view.pregnancyHistory.map { .object(["since": .string($0.since), "endedOn": .string($0.endedOn)]) })
        // profileName and enabledTabs are not hidden by decoy in the PWA either.
        if let v = real["profileName"] ?? (options.includeNativeSection ? nil : .string("")) { o["profileName"] = v }
        for k in ["tests", "doctors", "visitRecords", "mrsAssessments"] { passKey(k, .array([])) }
        o["breastChecks"] = .array(view.breastChecks.map { r in
            .object(["id": .string(r.id), "date": .string(r.date), "result": .string(r.result), "signs": .array(r.signs.map(JSONValue.string)),
                     "side": str(r.side), "note": .string(r.note), "followedUp": .bool(r.followedUp), "createdAt": .number(Double(r.createdAt))])
        })
        // [] under decoy: view is displayVaultState(forExport), which empties it.
        o["screeningResults"] = ScreeningResults.toJSON(view.screeningResults)
        passKey("breastCheckReminder", .null)
        o["profile"] = view.profile.map(profileToJSON) ?? .null
        if let v = real["enabledTabs"] ?? (options.includeNativeSection ? nil : .array([.string("games")])) { o["enabledTabs"] = v }
        passKey(ATTACHMENTS, .object([:]))
        if options.includeNativeSection { o["native"] = nativeSection(state) }
        return o
    }

    static func nativeSection(_ s: CoercionSafeStore.VaultState) -> JSONValue {
        .object([
            "trackingGoal": .string(s.trackingGoal), "profileTrackingGoal": str(s.profile?.trackingGoal), "cycleStage": str(s.cycleStage),
            "perimenopauseFlag": .bool(s.perimenopauseFlag), "drspEnabled": s.drspEnabled.map(JSONValue.bool) ?? .null,
            "theme": .string(s.displayPrefs.theme), "calSystem": .string(s.displayPrefs.calSystem), "locale": .string(s.displayPrefs.locale),
            "pinHash": str(s.pinHash), "pinSalt": str(s.pinSalt), "decoyHash": str(s.decoyHash), "decoySalt": str(s.decoySalt),
            "widgetDetail": .bool(s.widgetDetail),
            "noteDismissals": .object(s.noteDismissals.mapValues(JSONValue.string)),
            "notifRead": .object(s.notifRead.mapValues { .object(["title": .string($0.title), "readAt": str($0.readAt), "text": str($0.text)]) }),
            "lastExportMillis": s.lastExportMillis.map { .number(Double($0)) } ?? .null,
            "lastOpenedAtMillis": s.lastOpenedAtMillis.map { .number(Double($0)) } ?? .null,
            "games": str(s.gamesJson),
            "notifSettings": jsonValue(s.notifSettings),
            "notifCadence": jsonValue(s.notifCadence),
            "onboardingPending": .bool(s.onboardingPending),
            "seenTours": .array(s.seenTours.sorted().map(JSONValue.string)),
            "enabledSymptoms": s.enabledSymptoms.map { .array($0.sorted().map(JSONValue.string)) } ?? .null,
            "defaultDoctorsSeeded": .bool(s.defaultDoctorsSeeded),
            "reportInclude": .array(s.reportInclude.sorted().map(JSONValue.string)),
            "autoBackup": jsonValue(s.autoBackup),
        ])
    }

    /// A Codable value as a JSON object for the vault document, and back; unreadable falls back to `def`.
    static func jsonValue<T: Encodable>(_ v: T) -> JSONValue {
        (try? JSONEncoder().encode(v)).flatMap { try? JSONDecoder().decode(JSONValue.self, from: $0) } ?? .null
    }
    static func decoded<T: Decodable>(_ v: JSONValue?, _ def: T) -> T {
        guard let v, v.object != nil, let d = v.encoded().data(using: .utf8) else { return def }
        return (try? JSONDecoder().decode(T.self, from: d)) ?? def
    }

    /// Reads a vault document written by `toDocument` with `includeNativeSection`.
    public static func fromVaultDocument(_ doc: [String: JSONValue]) -> CoercionSafeStore.VaultState {
        let n = doc["native"]?.object ?? [:]
        var base = CoercionSafeStore.VaultState()
        base.trackingGoal = n["trackingGoal"]?.string ?? "track"
        base.cycleStage = n["cycleStage"]?.string
        base.perimenopauseFlag = n["perimenopauseFlag"]?.isTrue == true
        base.drspEnabled = n["drspEnabled"]?.bool
        base.displayPrefs = CoercionSafeStore.DisplayPreferences(
            theme: n["theme"]?.string ?? "dark", calSystem: n["calSystem"]?.string ?? "jalali", locale: n["locale"]?.string ?? "fa")
        base.pinHash = n["pinHash"]?.string; base.pinSalt = n["pinSalt"]?.string
        base.decoyHash = n["decoyHash"]?.string; base.decoySalt = n["decoySalt"]?.string
        base.widgetDetail = n["widgetDetail"]?.isTrue == true
        base.noteDismissals = (n["noteDismissals"]?.object ?? [:]).compactMapValues { $0.string }
        base.notifRead = (n["notifRead"]?.object ?? [:]).compactMapValues { v in
            v["title"]?.string.map { NotificationsAndWidgets.NotifReadEntry(title: $0, readAt: v["readAt"]?.string, text: v["text"]?.string) }
        }
        base.lastExportMillis = n["lastExportMillis"]?.number.map { Int64($0) }
        base.lastOpenedAtMillis = n["lastOpenedAtMillis"]?.number.map { Int64($0) }
        base.gamesJson = n["games"]?.string
        base.notifSettings = decoded(n["notifSettings"], NotificationsAndWidgets.NotificationSettings())
        base.notifCadence = decoded(n["notifCadence"], NotificationsAndWidgets.NotifCadence())
        base.onboardingPending = n["onboardingPending"]?.isTrue == true
        base.seenTours = Set((n["seenTours"]?.array ?? []).compactMap { $0.string })
        base.enabledSymptoms = n["enabledSymptoms"]?.array.map { Set($0.compactMap { $0.string }) }
        base.defaultDoctorsSeeded = n["defaultDoctorsSeeded"]?.isTrue == true
        base.reportInclude = Set((n["reportInclude"]?.array ?? []).compactMap { $0.string }.filter { ["sex", "drsp", "drspDetail"].contains($0) })
        base.autoBackup = decoded(n["autoBackup"], AutoBackupConfig())
        var s = applyDocument(base: base, backup: doc)
        s.profile?.trackingGoal = n["profileTrackingGoal"]?.string ?? s.trackingGoal
        return s
    }

    // MARK: - The encrypted file
    // base64( salt[16] | iv[12] | AES-256-GCM(ciphertext+tag) ), key = PBKDF2-HMAC-SHA256(600k),
    // exactly deferredPanels.jsx encryptBackup/decryptBackup.

    public enum BackupError: Error, Equatable {
        case wrongPassphraseOrCorrupt
        case notDashtan
        case needsPassphrase
    }

    public static func encryptBlob(_ plaintextJson: String, passphrase: String, iterations: Int = PBKDF2_ITERATIONS) throws -> String {
        precondition(!passphrase.isEmpty, "passphrase must not be empty")
        let salt = Data((0..<SALT_BYTES).map { _ in UInt8.random(in: 0...255) })
        let key = SymmetricKey(data: CoercionSafeStore.derivePbkdf2KeyBytes(secret: passphrase, salt: salt, iterations: iterations, keyLengthBits: 256))
        let sealed = try AES.GCM.seal(Data(plaintextJson.utf8), using: key, nonce: AES.GCM.Nonce(data: Data((0..<IV_BYTES).map { _ in UInt8.random(in: 0...255) })))
        var out = salt
        out.append(contentsOf: sealed.nonce)
        out.append(sealed.ciphertext)
        out.append(sealed.tag)
        return out.base64EncodedString()
    }

    public static func decryptBlob(_ blob: String, passphrase: String, iterations: Int = PBKDF2_ITERATIONS) throws -> String {
        let compact = blob.filter { !$0.isWhitespace }
        guard let bytes = Data(base64Encoded: compact), bytes.count > SALT_BYTES + IV_BYTES + 16 else { throw BackupError.wrongPassphraseOrCorrupt }
        let salt = bytes.prefix(SALT_BYTES)
        let iv = bytes.dropFirst(SALT_BYTES).prefix(IV_BYTES)
        let body = bytes.dropFirst(SALT_BYTES + IV_BYTES)
        let key = SymmetricKey(data: CoercionSafeStore.derivePbkdf2KeyBytes(secret: passphrase, salt: Data(salt), iterations: iterations, keyLengthBits: 256))
        do {
            let box = try AES.GCM.SealedBox(nonce: AES.GCM.Nonce(data: iv), ciphertext: body.dropLast(16), tag: body.suffix(16))
            let plain = try AES.GCM.open(box, using: key)
            return String(decoding: plain, as: UTF8.self)
        } catch {
            throw BackupError.wrongPassphraseOrCorrupt
        }
    }

    /// Reads a backup file's text: plaintext JSON needs a `days` object; base64 text is the
    /// encrypted format and needs `passphrase`. Returns the inner backup object.
    public static func readBackupFile(_ text: String, passphrase: String?) throws -> [String: JSONValue] {
        let first = text.drop(while: { $0.isWhitespace }).first
        if first == "{" || first == "[" {
            guard let o = JSONValue.parse(text)?.object, o["days"]?.object != nil else { throw BackupError.notDashtan }
            return o
        }
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        let base64Chars = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=").union(.whitespacesAndNewlines)
        guard trimmed.count > 40, trimmed.unicodeScalars.allSatisfy(base64Chars.contains) else { throw BackupError.notDashtan }
        guard let passphrase else { throw BackupError.needsPassphrase }
        guard let inner = JSONValue.parse(try decryptBlob(trimmed, passphrase: passphrase))?.object else { throw BackupError.wrongPassphraseOrCorrupt }
        guard inner["app"]?.string == "dashtan" else { throw BackupError.notDashtan }
        let src = inner["data"]?.object ?? inner
        guard src["days"]?.object != nil else { throw BackupError.notDashtan }
        return src
    }

    /// The encrypted export: the PWA's v3 envelope around the plaintext document's keys.
    public static func encryptedExport(_ doc: [String: JSONValue], passphrase: String, iterations: Int = PBKDF2_ITERATIONS) throws -> String {
        let data = doc.filter { !["app", "schemaVersion", "v", "exported", "native"].contains($0.key) }
        let envelope: JSONValue = .object(["app": .string("dashtan"), "schemaVersion": .number(Double(SCHEMA_VERSION)), "v": .number(3),
                                           "encrypted": .bool(true), "exported": doc["exported"] ?? .string(""), "data": .object(data)])
        return try encryptBlob(envelope.encoded(), passphrase: passphrase, iterations: iterations)
    }

    // MARK: - Import into a live vault

    public enum ImportMode: Sendable { case merge, replace }

    public struct ImportRequest: Sendable {
        public var state: CoercionSafeStore.VaultState
        public var backup: [String: JSONValue]
        public var mode: ImportMode
        public var isDecoy: Bool
        public var nowMillis: Int64
        public init(state: CoercionSafeStore.VaultState, backup: [String: JSONValue], mode: ImportMode, isDecoy: Bool, nowMillis: Int64) {
            self.state = state; self.backup = backup; self.mode = mode; self.isDecoy = isDecoy; self.nowMillis = nowMillis
        }
    }

    public enum ImportOutcome: Equatable, Sendable {
        case applied(CoercionSafeStore.VaultState)
        /// A replace from the decoy view would destroy what decoy hides; refused, as in DataTab.
        case refusedUnderDecoy
    }

    /// DataTab.applyImport: merge goes through `CycleEngine.mergeDays` with preferLocalOnConflict;
    /// entries without their own `_m` are stamped `nowMillis`; profile-shaped fields are replace-only.
    public static func applyImport(_ request: ImportRequest) -> ImportOutcome {
        if request.mode == .replace && request.isDecoy { return .refusedUnderDecoy }
        let stamped = sanitizeDays(migrateDays(request.backup)).mapValues { e -> DayEntry in
            var x = e; if x.modifiedAt == nil { x.modifiedAt = request.nowMillis }; return x
        }
        if request.mode == .replace {
            var replaced = applyDocument(base: request.state, backup: request.backup)
            replaced.days = stamped
            return .applied(replaced)
        }
        let merged = CycleEngine.mergeDays(CycleEngine.MergeDaysRequest(
            remoteDays: stamped, localDays: request.state.days,
            remoteDel: sanitizeDeleted(request.backup["deleted"]), localDel: request.state.deleted,
            preferLocalOnConflict: true))
        var s = request.state
        s.days = merged.days
        s.deleted = merged.deleted
        if request.backup["doctorVisits"]?.array != nil {
            s.doctorVisits = Array(Set(s.doctorVisits + sanitizeVisits(request.backup["doctorVisits"]))).sorted()
        }
        // Saved screening results UNION on merge (PWA mergeScreeningResults, 2026-12-16), against the RAW
        // on-device list, so a merge under decoy keeps hers. Only when the file carries an array.
        if request.backup["screeningResults"]?.array != nil {
            s.screeningResults = ScreeningResults.merge(.init(local: request.state.screeningResults, incoming: request.backup["screeningResults"]) {
                MrsArchive.newId(now: request.nowMillis)
            })
        }
        return .applied(s)
    }
}
