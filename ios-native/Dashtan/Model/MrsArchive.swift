import Foundation

/// The Menopause Rating Scale archive (MrsSettings.jsx + engine.js sanitizeMrsAssessments), stored where
/// the PWA backup keeps it (`mrsAssessments`, in the vault's passthrough JSON), so a backup round-trips it
/// either way. analyze() never reads it: the trend is computed here, at the display layer, as the PWA
/// does. Under decoy the list is EMPTY (`visible`), as applyArchiveDecoy empties it. Twin of `MrsArchive.kt`.
public enum MrsArchive {
    private static let key = "mrsAssessments"
    /// engine.js MAX_ARCHIVE_RECORDS: a defensive cap, not a usage ceiling.
    public static let maxRecords = 1000
    /// engine.js MRS_SEVERITY_SCALE: 0..4, each with its bundle label.
    public static let severity: [(v: Int, labelKey: String)] = (0...4).map { ($0, "mrsScale.v\($0).label") }
    /// MrsSettings.jsx MRS_DOMAIN_ORDER / MRS_DOMAIN_LABELS.
    public static let domains: [(id: String, labelKey: String)] = [
        ("somatic", "mrsSettings.domain.somatic"), ("psychological", "mrsSettings.domain.psychological"),
        ("urogenital", "mrsSettings.domain.urogenital"),
    ]

    public struct Assessment: Equatable, Sendable {
        public let id: String
        public let date: String
        public let items: [Int: Int]
        public let createdAt: Int64
        public var score: DrspAndMrsEngine.MrsScore { DrspAndMrsEngine.mrsScoreFor(items) }
    }

    /// One history row: the assessment and its total's change from the chronologically previous one.
    public struct Row: Equatable, Sendable { public let assessment: Assessment; public let delta: Int? }

    public struct NewAssessment: Sendable { public let draft: [Int: Int]; public let today: String; public let id: String; public let now: Int64 }

    public static func read(_ passthroughJson: String?) -> [Assessment] { sanitize(Passthrough.get(passthroughJson, key)) }

    /// What the screens may show: nothing under decoy.
    public static func visible(_ passthroughJson: String?, isDecoy: Bool) -> [Assessment] { isDecoy ? [] : read(passthroughJson) }

    public static func write(_ passthroughJson: String?, _ list: [Assessment]) -> String {
        return Passthrough.with(passthroughJson, key, .array(list.suffix(maxRecords).map { a in
            var items: [String: JSONValue] = [:]
            for (n, v) in a.items { items[String(n)] = .number(Double(v)) }
            return .object(["id": .string(a.id), "date": .string(a.date), "items": .object(items), "createdAt": .number(Double(a.createdAt))])
        }))
    }

    /// sanitizeMrsAssessments: a record needs an ISO date and at least one item in 0..4 (a PARTIAL one is
    /// kept — mrsScoreFor scores a missing item 0, "unrated", not "absent"). A missing id gets a stable one.
    public static func sanitize(_ raw: JSONValue?) -> [Assessment] {
        guard let arr = raw?.array else { return [] }
        var out: [Assessment] = []
        for (index, el) in arr.enumerated() {
            guard let o = el.object, let date = o["date"]?.string, DateCore.isValidIsoDate(date), let itemsObj = o["items"]?.object else { continue }
            var items: [Int: Int] = [:]
            for item in DrspAndMrsEngine.MRS_ITEMS {
                if let d = itemsObj[String(item.n)]?.number, d == d.rounded(), d >= 0, d <= 4 { items[item.n] = Int(d) }
            }
            if items.isEmpty { continue }
            let createdAt = o["createdAt"]?.number.map { Int64($0) } ?? 0
            let id = o["id"]?.string.flatMap { $0.isEmpty ? nil : $0 } ?? "mrs-\(date)-\(index)"
            out.append(Assessment(id: id, date: date, items: items, createdAt: createdAt))
        }
        return Array(out.suffix(maxRecords))
    }

    /// engine.js genRecordId: base-36 time plus eight random base-36 characters.
    public static func newId(now: Int64) -> String {
        let alphabet = Array("0123456789abcdefghijklmnopqrstuvwxyz")
        return String(now, radix: 36) + String((0..<8).map { _ in alphabet[Int.random(in: 0..<36)] })
    }

    /// The form enforces completeness before submit; the sanitizer does not.
    public static func isComplete(_ draft: [Int: Int]) -> Bool {
        DrspAndMrsEngine.MRS_ITEMS.allSatisfy { draft[$0.n].map { (0...4).contains($0) } ?? false }
    }

    public static func added(_ list: [Assessment], _ new: NewAssessment) -> [Assessment] {
        precondition(isComplete(new.draft), "an MRS assessment is saved only when every item is answered")
        return list + [Assessment(id: new.id, date: new.today, items: new.draft, createdAt: new.now)]
    }

    public static func removed(_ list: [Assessment], id: String) -> [Assessment] { list.filter { $0.id != id } }

    /// Newest first (stable for equal dates), each with its change from the one before it in time (the next row).
    public static func history(_ list: [Assessment]) -> [Row] {
        let sorted = list.enumerated().sorted { $0.element.date != $1.element.date ? $0.element.date > $1.element.date : $0.offset < $1.offset }.map(\.element)
        return sorted.enumerated().map { i, a in
            Row(assessment: a, delta: i + 1 < sorted.count ? a.score.total - sorted[i + 1].score.total : nil)
        }
    }

    /// MrsSettings.jsx: the form opens by itself only when there is no history yet.
    public static func formOpensFirst(_ list: [Assessment]) -> Bool { list.isEmpty }

    /// ProfileSettings.jsx: the row shows for the perimenopause flag, OR when she already has assessments (demote, don't hide).
    public static func rowVisible(perimenopauseFlag: Bool, _ list: [Assessment]) -> Bool { perimenopauseFlag || !list.isEmpty }
}
