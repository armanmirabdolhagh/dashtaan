import Foundation

/// The doctor and lab archives (tabs/DoctorPage.jsx, tabs/TestsPage.jsx, engine.js sanitizeDoctors /
/// sanitizeVisitRecords / sanitizeTests, defaultDoctors.js, digital-twin.js computeOvarianHorizon), stored
/// where the PWA backup keeps them (`doctors`, `visitRecords`, `tests`, `twin` in the vault's passthrough
/// JSON), so a backup round-trips them either way. analyze() never reads them.
///
/// Under decoy every list shown is EMPTY (`visible`); writes always build on the RAW lists, so a filtered
/// view can never be spread back over her real records. Twin of `ArchiveModel.kt`.
public enum ArchiveModel {
    /// engine.js MAX_ARCHIVE_RECORDS.
    public static let maxRecords = 1000
    /// DoctorPage.jsx DEFAULT_PHONE_PREFIX: the phone field starts with it.
    public static let defaultPhonePrefix = "+98"
    /// DoctorPage.jsx: a visit note longer than this is cut, with «بیشتر».
    public static let notePreviewChars = 140
    /// defaultDoctors.js: the pre-seeded suggestions' ids start with this (derived, never stored).
    private static let suggestedIdPrefix = "safe-doc-"

    public struct Doctor: Equatable, Sendable { public let id: String; public let name: String; public let phone: String; public let address: String; public let createdAt: Int64 }
    public struct Visit: Equatable, Sendable { public let id: String; public let date: String; public let doctorId: String?; public let notes: String; public let attachmentId: String?; public let createdAt: Int64 }
    public struct LabTest: Equatable, Sendable { public let id: String; public let date: String; public let category: String; public let label: String; public let attachmentId: String?; public let createdAt: Int64 }

    // MARK: Reading (the sanitizers, per record: a bad record is dropped, never the archive)

    private static func objects(_ raw: JSONValue?) -> [(Int, [String: JSONValue])] {
        (raw?.array ?? []).enumerated().compactMap { i, el in el.object.map { (i, $0) } }
    }
    private static func id(_ o: [String: JSONValue], _ fallback: String) -> String { o["id"]?.string.flatMap { $0.isEmpty ? nil : $0 } ?? fallback }
    private static func num(_ o: [String: JSONValue], _ k: String) -> Int64 { o[k]?.number.map { Int64($0) } ?? 0 }
    private static func attachmentId(_ o: [String: JSONValue]) -> String? { o["attachmentId"]?.string.flatMap { !$0.isEmpty && $0.count < 200 ? $0 : nil } }
    private static func cut(_ s: String?, _ n: Int) -> String { String((s ?? "").prefix(n)) }

    public static func doctors(_ passthroughJson: String?) -> [Doctor] {
        Array(objects(Passthrough.get(passthroughJson, "doctors")).compactMap { i, o -> Doctor? in
            guard let name = o["name"]?.string, !name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return nil }
            return Doctor(id: id(o, "doc-\(i)"), name: cut(name, 120), phone: cut(o["phone"]?.string, 40), address: cut(o["address"]?.string, 300), createdAt: num(o, "createdAt"))
        }.suffix(maxRecords))
    }

    public static func visits(_ passthroughJson: String?) -> [Visit] {
        Array(objects(Passthrough.get(passthroughJson, "visitRecords")).compactMap { i, o -> Visit? in
            guard let date = o["date"]?.string, DateCore.isValidIsoDate(date) else { return nil }
            return Visit(id: id(o, "visit-\(date)-\(i)"), date: date, doctorId: o["doctorId"]?.string.flatMap { $0.isEmpty ? nil : $0 },
                         notes: cut(o["notes"]?.string, 4000), attachmentId: attachmentId(o), createdAt: num(o, "createdAt"))
        }.suffix(maxRecords))
    }

    public static func tests(_ passthroughJson: String?) -> [LabTest] {
        Array(objects(Passthrough.get(passthroughJson, "tests")).compactMap { i, o -> LabTest? in
            guard let date = o["date"]?.string, DateCore.isValidIsoDate(date) else { return nil }
            return LabTest(id: id(o, "test-\(date)-\(i)"), date: date, category: cut(o["category"]?.string, 60), label: cut(o["label"]?.string, 120),
                           attachmentId: attachmentId(o), createdAt: num(o, "createdAt"))
        }.suffix(maxRecords))
    }

    // MARK: Writing

    private static func opt(_ v: String?) -> JSONValue { v.map { .string($0) } ?? .null }

    public static func withDoctors(_ passthroughJson: String?, _ list: [Doctor]) -> String {
        Passthrough.with(passthroughJson, "doctors", .array(list.suffix(maxRecords).map {
            .object(["id": .string($0.id), "name": .string($0.name), "phone": .string($0.phone), "address": .string($0.address), "createdAt": .number(Double($0.createdAt))])
        }))
    }

    public static func withVisits(_ passthroughJson: String?, _ list: [Visit]) -> String {
        Passthrough.with(passthroughJson, "visitRecords", .array(list.suffix(maxRecords).map {
            .object(["id": .string($0.id), "date": .string($0.date), "doctorId": opt($0.doctorId), "notes": .string($0.notes),
                     "attachmentId": opt($0.attachmentId), "createdAt": .number(Double($0.createdAt))])
        }))
    }

    public static func withTests(_ passthroughJson: String?, _ list: [LabTest]) -> String {
        Passthrough.with(passthroughJson, "tests", .array(list.suffix(maxRecords).map {
            .object(["id": .string($0.id), "date": .string($0.date), "category": .string($0.category), "label": .string($0.label),
                     "attachmentId": opt($0.attachmentId), "createdAt": .number(Double($0.createdAt))])
        }))
    }

    private static func trim(_ s: String) -> String { s.trimmingCharacters(in: .whitespacesAndNewlines) }

    public struct NewDoctor: Sendable { public let name: String; public let phone: String; public let address: String; public let id: String; public let now: Int64 }

    /// addDoctor: a name is required; every field is trimmed. Nil when the name is blank (the form pings).
    public static func addedDoctor(_ list: [Doctor], _ d: NewDoctor) -> [Doctor]? {
        let name = trim(d.name)
        guard !name.isEmpty else { return nil }
        return list + [Doctor(id: d.id, name: cut(name, 120), phone: cut(trim(d.phone), 40), address: cut(trim(d.address), 300), createdAt: d.now)]
    }

    public struct NewVisit: Sendable { public let date: String; public let doctorId: String?; public let notes: String; public let attachmentId: String?; public let id: String; public let now: Int64 }

    public static func addedVisit(_ list: [Visit], _ v: NewVisit) -> [Visit]? {
        guard DateCore.isValidIsoDate(v.date) else { return nil }
        return list + [Visit(id: v.id, date: v.date, doctorId: v.doctorId.flatMap { $0.isEmpty ? nil : $0 }, notes: cut(trim(v.notes), 4000),
                             attachmentId: v.attachmentId, createdAt: v.now)]
    }

    public struct NewTest: Sendable { public let date: String; public let label: String; public let attachmentId: String?; public let id: String; public let now: Int64 }

    /// TestsPage.jsx addTest: every new record is category 'other'; the label is optional.
    public static func addedTest(_ list: [LabTest], _ t: NewTest) -> [LabTest]? {
        guard DateCore.isValidIsoDate(t.date) else { return nil }
        return list + [LabTest(id: t.id, date: t.date, category: "other", label: cut(trim(t.label), 120), attachmentId: t.attachmentId, createdAt: t.now)]
    }

    // MARK: What the pages show

    public static func isSuggested(_ d: Doctor) -> Bool { d.id.hasPrefix(suggestedIdPrefix) }

    /// defaultDoctors.js shouldShowSuggestedDoctors: the suggestions are Iran-specific, so Persian only.
    public static func showsSuggested(_ locale: String) -> Bool { I18n.baseLanguage(locale) == "fa" }

    public struct View: Sendable { public let isDecoy: Bool; public let locale: String }

    /// visibleDoctorList: nothing under decoy; outside Persian, only HER doctors. Filters the render, never the store.
    public static func visibleDoctors(_ list: [Doctor], _ view: View) -> [Doctor] {
        if view.isDecoy { return [] }
        return showsSuggested(view.locale) ? list : list.filter { !isSuggested($0) }
    }

    /// The search: name, address or phone, case- and digit-script-insensitive.
    public static func search(_ list: [Doctor], _ query: String) -> [Doctor] {
        let q = LocaleDigits.toLatinDigits(trim(query).lowercased())
        guard !q.isEmpty else { return list }
        func matches(_ f: String) -> Bool { !f.isEmpty && LocaleDigits.toLatinDigits(f.lowercased()).contains(q) }
        return list.filter { matches($0.name) || matches($0.address) || matches($0.phone) }
    }

    /// renderPhoneLinks: each " / "-separated number, dialable (Latin digits, + and digits only).
    public static func dialable(_ phone: String) -> [(shown: String, dial: String)] {
        phone.components(separatedBy: " / ").map { part in (part, LocaleDigits.toLatinDigits(part).filter { $0.isNumber || $0 == "+" }) }
    }

    public static func visible<T>(_ list: [T], isDecoy: Bool) -> [T] { isDecoy ? [] : list }

    public static func visitsNewestFirst(_ list: [Visit]) -> [Visit] { list.enumerated().sorted { $0.element.date != $1.element.date ? $0.element.date > $1.element.date : $0.offset < $1.offset }.map(\.element) }
    public static func testsNewestFirst(_ list: [LabTest]) -> [LabTest] { list.enumerated().sorted { $0.element.date != $1.element.date ? $0.element.date > $1.element.date : $0.offset < $1.offset }.map(\.element) }

    /// TestsPage.jsx categoryLabel: the four categories, anything else is «سایر».
    public static func categoryLabelKey(_ category: String) -> String {
        switch category {
        case "pregnancy": return "testsPage.category.pregnancy"
        case "hormone": return "testsPage.category.hormone"
        case "sti": return "testsPage.category.sti"
        default: return "testsPage.category.misc"
        }
    }

    // MARK: The suggested doctors (defaultDoctors.js DEFAULT_FA_DOCTORS, Resources/content/defaultDoctors.json)

    /// App.jsx's load-time seeding: suggestions whose name she already has are skipped. Run once ever: the
    /// caller's seeded flag, not the list, says it happened, so a deletion sticks.
    public static func seeded(_ list: [Doctor], _ suggested: [Doctor]) -> [Doctor] {
        let have = Set(list.map { trim($0.name) })
        return list + suggested.filter { !have.contains(trim($0.name)) }
    }

    public static func parseSuggested(_ data: Data) -> [Doctor] {
        guard let text = String(data: data, encoding: .utf8), let arr = JSONValue.parse(text) else { return [] }
        return doctors(JSONValue.object(["doctors": arr]).encoded())
    }

    // MARK: The lab values and the ovarian horizon (TestsPage.jsx ClinicalLabsPanel, digital-twin.js)

    public struct Labs: Equatable, Sendable { public let amh: Double?; public let fsh: Double? }

    public static func labs(_ passthroughJson: String?) -> Labs {
        let l = Passthrough.get(passthroughJson, "twin")?.object?["clinicalLabs"]?.object
        return Labs(amh: l?["amh"]?.number, fsh: l?["fsh"]?.number)
    }

    /// updateLab: one value; empty clears it; anything not a number is ignored (nil). Every other twin field is kept.
    public static func withLab(_ passthroughJson: String?, key: String, raw: String) -> String? {
        precondition(key == "amh" || key == "fsh", "unknown lab \(key)")
        let text = trim(LocaleDigits.toLatinDigits(raw))
        let value: JSONValue
        if text.isEmpty { value = .null } else if let d = Double(text) { value = .number(d) } else { return nil }
        var twin = Passthrough.get(passthroughJson, "twin")?.object ?? [:]
        var labs = twin["clinicalLabs"]?.object ?? [:]
        labs[key] = value
        twin["clinicalLabs"] = .object(labs)
        return Passthrough.with(passthroughJson, "twin", .object(twin))
    }

    public struct Horizon: Equatable, Sendable { public let statusKey: String; public let descKey: String; public let isTransition: Bool }

    /// computeOvarianHorizon: counts independent signals (perimenopause stage 2, irregular 1, FSH > 25 1,
    /// AMH < 1.0 1, both labs agreeing 1). Three or more: late transition; one or more: early shift.
    /// A corroboration count, never a single-value cutoff — and it says "discuss", not "you are".
    public static func horizon(_ labs: Labs, regularity: String, cycleStage: String?) -> Horizon {
        var signals = 0
        if cycleStage == "perimenopause" { signals += 2 }
        if regularity == "irregular" { signals += 1 }
        let highFsh = (labs.fsh ?? 0) > 25
        let lowAmh = labs.amh.map { $0 < 1.0 } ?? false
        if highFsh { signals += 1 }
        if lowAmh { signals += 1 }
        if highFsh && lowAmh { signals += 1 }
        if signals >= 3 { return Horizon(statusKey: "twin.horizon.status.late_transition", descKey: "twin.horizon.desc.late_transition", isTransition: true) }
        if signals >= 1 { return Horizon(statusKey: "twin.horizon.status.early_shift", descKey: "twin.horizon.desc.early_shift", isTransition: false) }
        return Horizon(statusKey: "twin.horizon.status.optimal", descKey: "twin.horizon.desc.optimal", isTransition: false)
    }
}
