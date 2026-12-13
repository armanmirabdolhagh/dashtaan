import Foundation

/// What the home-screen widget may show, and the one file it is passed in (row E1 of the iOS parity audit,
/// 2026-12-04). This file is compiled into BOTH targets: the app (which decides and writes) and DashtanWidget (which
/// only reads and draws). Foundation only, so `swift test` holds it on macOS. The decisions are the maintainers'
/// (2026-12-01), one function each:
///
/// - **Nothing while PIN-locked.** Locking DELETES the file (`clear`), it does not merely make it unreadable; a
///   missing file draws an empty widget. `forApp` returns nil when locked, so no writer can put it back.
/// - **Decoy content only under decoy.** Under decoy the snapshot is built from the decoy view (`isDecoy`), which
///   never carries cycle lines.
/// - **`hideContent` is respected.** With «hide content» on (the default), no cycle line is written at all.
/// - **Generic wording by default, cycle lines off by default.** The default shows only «ثبت امروز»; the cycle day
///   and next period appear only once she turns on Settings › «نمایش سیکل در ویجت صفحهٔ اصلی» (`widgetDetail`,
///   default off) AND has turned «hide content» off.
/// - **An App Group shared by both targets** (`appGroupId`), the file excluded from backup and written with
///   complete file protection: while the phone itself is locked the widget cannot read it and draws nothing.
public struct SharedWidgetSnapshot: Codable, Equatable, Sendable {
    /// The day the lines describe; the widget drops them on any other day (Android's `detailFreshFor`).
    public var today: String
    /// The generic wording: what the widget says when it says nothing about her cycle.
    public var prompt: String
    public var line1: String
    public var line2: String
    public var rtl: Bool
    /// The cycle widget's button with the detail on («امروز پریودمه», Android's `widget.log.period`); empty
    /// otherwise, when the button says the generic `prompt`. It names a period, so it travels with the cycle lines.
    public var periodPrompt: String
    /// The Insights bar (Android's cycle widget, 20689b4), only with the cycle lines and only from two periods.
    public var track: Track?

    /// InsightsModel.PhaseTrack as the widget draws it: percentages from the START edge, labels already in her digits.
    public struct Track: Codable, Equatable, Sendable {
        public var todayPct: Double
        public var todayLabel: String
        public var periodW: Double
        public var pmsStart: Double
        public var pmsW: Double
        public var fertileStart: Double
        public var fertileW: Double
        public var fertileOpenStart: Double
        public var fertileOpenW: Double
        public var tickPcts: [Double]
        public var tickLabels: [String]
        public init(todayPct: Double, todayLabel: String, periodW: Double, pmsStart: Double, pmsW: Double,
                    fertileStart: Double, fertileW: Double, fertileOpenStart: Double, fertileOpenW: Double,
                    tickPcts: [Double], tickLabels: [String]) {
            self.todayPct = todayPct; self.todayLabel = todayLabel; self.periodW = periodW; self.pmsStart = pmsStart
            self.pmsW = pmsW; self.fertileStart = fertileStart; self.fertileW = fertileW
            self.fertileOpenStart = fertileOpenStart; self.fertileOpenW = fertileOpenW
            self.tickPcts = tickPcts; self.tickLabels = tickLabels
        }
    }

    public init(today: String, prompt: String, line1: String = "", line2: String = "", rtl: Bool = true,
                periodPrompt: String = "", track: Track? = nil) {
        self.today = today; self.prompt = prompt; self.line1 = line1; self.line2 = line2; self.rtl = rtl
        self.periodPrompt = periodPrompt; self.track = track
    }

    /// The cycle widget's button word on `day`: the period wording only beside that day's cycle lines.
    public func button(on day: String) -> String {
        day == today && !periodPrompt.isEmpty && !lines(on: day).isEmpty ? periodPrompt : prompt
    }

    /// The bar on `day`, or nil: like the lines, only on the day it was written for.
    public func track(on day: String) -> Track? { day == today ? track : nil }

    /// The lines to draw on `day`: the cycle lines only on the day they were written for.
    public func lines(on day: String) -> [String] {
        guard day == today else { return [] }
        return [line1, line2].filter { !$0.isEmpty }
    }

    /// What the app may hand the widget. nil = nothing (and the file is deleted).
    public struct Input: Sendable {
        public var isLocked: Bool
        public var isDecoy: Bool
        public var hideContent: Bool
        /// The app's own snapshot (NotificationsAndWidgets.buildAndSaveWidgetSnapshot), already decoy-aware.
        public var today: String
        public var detail: Bool
        public var line1: String
        public var line2: String
        public var prompt: String
        public var rtl: Bool
        public var periodPrompt: String
        public var track: Track?
        public init(isLocked: Bool, isDecoy: Bool, hideContent: Bool, today: String, detail: Bool,
                    line1: String, line2: String, prompt: String, rtl: Bool, periodPrompt: String = "", track: Track? = nil) {
            self.isLocked = isLocked; self.isDecoy = isDecoy; self.hideContent = hideContent; self.today = today
            self.detail = detail; self.line1 = line1; self.line2 = line2; self.prompt = prompt; self.rtl = rtl
            self.periodPrompt = periodPrompt; self.track = track
        }
    }

    public static func forApp(_ i: Input) -> SharedWidgetSnapshot? {
        if i.isLocked { return nil }
        let cycle = i.detail && !i.isDecoy && !i.hideContent
        return SharedWidgetSnapshot(today: i.today, prompt: i.prompt,
                                    line1: cycle ? i.line1 : "", line2: cycle ? i.line2 : "", rtl: i.rtl,
                                    periodPrompt: cycle ? i.periodPrompt : "", track: cycle ? i.track : nil)
    }
}

/// The App Group file. `dir` defaults to the group container; tests pass a temporary directory.
public enum SharedWidgetFile {
    public static let appGroupId = "group.app.dashtaan"
    public static let fileName = "widget-snapshot.json"

    public static func containerURL() -> URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroupId)
    }

    private static func url(_ dir: URL?) -> URL? { fileURL(fileName, dir) }

    /// A file in the group container (or in `dir`, for tests).
    static func fileURL(_ name: String, _ dir: URL?) -> URL? { (dir ?? containerURL())?.appendingPathComponent(name) }

    /// Atomic, completely protected, excluded from backup: every App Group file is written this way.
    static func writeProtected(_ data: Data, to file: URL) {
        #if os(iOS)
        try? data.write(to: file, options: [.atomic, .completeFileProtection])
        #else
        try? data.write(to: file, options: [.atomic])
        #endif
        var f = file
        var values = URLResourceValues(); values.isExcludedFromBackup = true
        try? f.setResourceValues(values)
    }

    /// Writes `snapshot`, or deletes the file when it is nil.
    public static func write(_ snapshot: SharedWidgetSnapshot?, dir: URL? = nil) {
        guard let file = url(dir) else { return }
        guard let snapshot, let data = try? JSONEncoder().encode(snapshot) else { return clear(dir: dir) }
        writeProtected(data, to: file)
    }

    /// Deletes the file. Locking calls this: an empty widget, not an unreadable one.
    public static func clear(dir: URL? = nil) {
        guard let file = url(dir) else { return }
        try? FileManager.default.removeItem(at: file)
    }

    public static func read(dir: URL? = nil) -> SharedWidgetSnapshot? {
        guard let file = url(dir), let data = try? Data(contentsOf: file) else { return nil }
        return try? JSONDecoder().decode(SharedWidgetSnapshot.self, from: data)
    }
}
