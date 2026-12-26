import Foundation

/**
 * Saved screening results: port of `src/screening/screeningResults.js` (2026-12-16; iOS the same day).
 *
 * A result is saved ONLY when she taps save on the result screen (the maintainers' decision: the tap is the
 * consent). A record is `{id, toolId, date, totalScore, band}` and nothing else: never her answers, so
 * never PHQ-9 item 9. `Record` has no field that could hold an answer, and `sanitize` builds each record
 * field by field, so a backup carrying `items` or `values` cannot get them into the vault.
 *
 * The sanitizer is TOTAL, as the PWA's: one bad record is dropped alone, an unknown band (a newer build's
 * ladder) drops only the band, a duplicate id keeps the first, the list is capped at the archive cap.
 * `PwaBackupCodecTests` holds it to the PWA's own output on `pwa-codec-golden.json`.
 */
public enum ScreeningResults {

    public struct Record: Codable, Equatable, Sendable {
        public let id: String
        public let toolId: String
        public let date: String
        public let totalScore: Int?
        public let band: String?
        public init(id: String, toolId: String, date: String, totalScore: Int?, band: String?) {
            self.id = id; self.toolId = toolId; self.date = date; self.totalScore = totalScore; self.band = band
        }
    }

    /// What saving one result stores beside the tool and the date (Screening.jsx `summarizeResult`).
    public struct Summary: Equatable, Sendable {
        public let totalScore: Int?
        public let band: String?
        public init(totalScore: Int?, band: String?) { self.totalScore = totalScore; self.band = band }
    }

    /// SCREENING_RESULT_TOOL_IDS: every tool the app can score in any locale.
    public static let TOOL_IDS = ["phq9", "gad7", "iof", "breast", "cvd", "thyroid", "uterine", "perinatal",
                                  "endo", "hmb", "isi", "findrisc", "threeiq", "psst", "cervical"]

    /// SCREENING_BAND_KEYS, in the tool's OWN order: the index is the position in the tool's `bands`
    /// (phq9, gad7, findrisc) or its per-tool `branches` (isi, endo, hmb, threeiq, psst). cervical has none
    /// on purpose: its steps encode «pregnant» and «never sexually active».
    public static let BAND_KEYS: [String: [String]] = [
        "phq9": ["minimal", "mild", "moderate", "moderatelySevere", "severe"],
        "gad7": ["minimal", "mild", "moderate", "severe"],
        "findrisc": ["low", "slightlyElevated", "moderate", "high", "veryHigh"],
        "isi": ["none", "subthreshold", "moderate", "severe"],
        "endo": ["high", "moderate", "low"],
        "hmb": ["high", "moderate", "low", "symptomsOnly"],
        "threeiq": ["none", "stress", "urge", "mixed", "atypical"],
        "psst": ["pmdd", "moderatePms", "mild"],
    ]

    static let MAX_SCORE = 999
    static let MAX_ID = 64
    static let MAX_RECORDS = 1000

    /// `key(i)`: the band key at index `i` of the tool's ladder, or nil.
    public static func bandKey(_ toolId: String, _ index: Int?) -> String? {
        guard let i = index, i >= 0, let keys = BAND_KEYS[toolId], i < keys.count else { return nil }
        return keys[i]
    }

    private static func isIso(_ s: String) -> Bool {
        let u = Array(s.utf8)
        guard u.count == 10, u[4] == 45, u[7] == 45 else { return false }
        return u.enumerated().allSatisfy { i, c in i == 4 || i == 7 || (48...57).contains(c) }
    }

    /// One record, or nil. Built from named fields only.
    private static func sanitizeOne(id: String?, toolId: String?, date: String?, totalScore: Int?, band: String?) -> Record? {
        guard let toolId, TOOL_IDS.contains(toolId) else { return nil }
        guard let date, isIso(date) else { return nil }
        // JS `id.length` counts UTF-16 units.
        guard let id, !id.isEmpty, id.utf16.count <= MAX_ID else { return nil }
        if let s = totalScore, !(0...MAX_SCORE).contains(s) { return nil }
        let cleanBand = band.flatMap { (BAND_KEYS[toolId]?.contains($0) == true) ? $0 : nil }
        return Record(id: id, toolId: toolId, date: date, totalScore: totalScore, band: cleanBand)
    }

    private enum Score { case value(Int?), malformed }

    /// JS `cleanScore`: null/absent is nil; an integer in range is kept; anything else (a string, a fraction,
    /// a negative) makes the record malformed.
    private static func score(_ v: JSONValue?) -> Score {
        guard let v else { return .value(nil) }
        if case .null = v { return .value(nil) }
        guard let d = v.number, d.isFinite, d == d.rounded(.down), d >= 0, d <= Double(MAX_SCORE) else { return .malformed }
        return .value(Int(d))
    }

    /// `sanitizeScreeningResults`: never throws, never drops the list for one bad record.
    public static func sanitize(_ raw: JSONValue?) -> [Record] {
        var out: [Record] = []
        var seen = Set<String>()
        for r in raw?.array ?? [] {
            guard let o = r.object else { continue }
            guard case .value(let s) = score(o["totalScore"]) else { continue }
            guard let clean = sanitizeOne(id: o["id"]?.string, toolId: o["toolId"]?.string, date: o["date"]?.string,
                                          totalScore: s, band: o["band"]?.string) else { continue }
            if seen.insert(clean.id).inserted { out.append(clean) }
        }
        return Array(out.suffix(MAX_RECORDS))
    }

    /// The same rules over records already in memory (a save, an undo, a loaded vault).
    public static func sanitize(_ list: [Record]) -> [Record] {
        var seen = Set<String>()
        let out = list.compactMap { sanitizeOne(id: $0.id, toolId: $0.toolId, date: $0.date, totalScore: $0.totalScore, band: $0.band) }
            .filter { seen.insert($0.id).inserted }
        return Array(out.suffix(MAX_RECORDS))
    }

    /// `makeScreeningResult`: the one way a record is made; nil rather than a half-valid record.
    public static func make(id: String, toolId: String, date: String, summary: Summary) -> Record? {
        sanitizeOne(id: id, toolId: toolId, date: date, totalScore: summary.totalScore, band: summary.band)
    }

    /// `resultsForTool`: her saved results for one tool, newest first; a same-day tie keeps the later save first.
    public static func forTool(_ results: [Record], _ toolId: String) -> [Record] {
        results.enumerated().filter { $0.element.toolId == toolId }
            .sorted { x, y in x.element.date == y.element.date ? x.offset > y.offset : x.element.date > y.element.date }
            .map(\.element)
    }

    /// `mergeScreeningResults`' inputs: the raw on-device list, the file's raw array, and an id maker (engine.js genRecordId).
    public struct MergeRequest {
        public let local: [Record]
        public let incoming: JSONValue?
        public let newId: () -> String
        public init(local: [Record], incoming: JSONValue?, newId: @escaping () -> String) {
            self.local = local; self.incoming = incoming; self.newId = newId
        }
    }

    /// Merge-import (2026-12-16): the UNION of the device's list and the file's. Same result when
    /// {toolId, date, totalScore, band} match (ids not compared). LOCAL WINS: every on-device record kept, in
    /// order; a same id with different content gets a fresh id; past the cap, file records are left out.
    public static func merge(_ req: MergeRequest) -> [Record] {
        let mine = sanitize(req.local)
        let theirs = sanitize(req.incoming)
        func sig(_ r: Record) -> String { [r.toolId, r.date, r.totalScore.map(String.init) ?? "", r.band ?? ""].joined(separator: "|") }
        var seenSig = Set(mine.map(sig))
        var seenId = Set(mine.map(\.id))
        var added: [Record] = []
        for r in theirs {
            guard seenSig.insert(sig(r)).inserted else { continue }
            var rec = r
            if seenId.contains(r.id) { rec = Record(id: req.newId(), toolId: r.toolId, date: r.date, totalScore: r.totalScore, band: r.band) }
            seenId.insert(rec.id)
            added.append(rec)
        }
        let room = max(0, MAX_RECORDS - mine.count)
        return room > 0 ? mine + added.suffix(room) : mine
    }

    /// The backup file's shape.
    public static func toJSON(_ list: [Record]) -> JSONValue {
        .array(list.map { r in
            .object(["id": .string(r.id), "toolId": .string(r.toolId), "date": .string(r.date),
                     "totalScore": r.totalScore.map { .number(Double($0)) } ?? .null,
                     "band": r.band.map(JSONValue.string) ?? .null])
        })
    }
}
