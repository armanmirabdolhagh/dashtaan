import Foundation

/// The two App Group files besides the snapshot (row E1's widgets, 2026-12-04), compiled into the app AND the widget
/// extension. Foundation only. Neither holds anything she logged:
///
/// - **`WidgetPendingQueue`**: the log taps, "iso|action" (Android `NativeWidgetStore`'s `pending`). The widget's App
///   Intent ONLY appends here (`WidgetLogTap.perform`); it never reads or writes the vault, so a tap while the app is
///   PIN-locked is queued, never written. The open, unlocked, non-decoy app drains it
///   (`AppNavigationState.drainPendingWidgetLogsIfSafe`, Android `MainActivity`'s LaunchedEffect): under decoy the taps
///   stay queued for the real view, as on Android. A lock does NOT clear it (the tap must survive the lock it was made
///   behind); a wipe does.
/// - **`WidgetWords`**: her language's words for the log button, which the quick-log and mascot widgets draw whether
///   or not the app is locked (they show no data). Display words only, like the locale they follow, so a lock leaves
///   them; a wipe keeps them as it keeps the locale.
public enum WidgetPendingQueue {
    public static let fileName = "widget-pending.json"

    struct Stored: Codable, Equatable {
        var pending: [String] = []
        /// The last log tap (ms since 1970): the button says «در صف» for `WidgetLogTap.confirmMs` after it, and the
        /// mascot widget shows its log reaction for as long.
        var logTapAt: Int64? = nil
        /// The mascot widget's tap run (Android `NativeWidgetStore.mascotRun`): a look id, a count and a time, nothing
        /// she logged. A wipe removes it with the file.
        var mascotRun: NarengiClock.TapRun? = nil
    }

    static func load(dir: URL?) -> Stored {
        guard let file = SharedWidgetFile.fileURL(fileName, dir), let data = try? Data(contentsOf: file),
              let s = try? JSONDecoder().decode(Stored.self, from: data) else { return Stored() }
        return s
    }

    static func save(_ s: Stored, dir: URL?) {
        guard let file = SharedWidgetFile.fileURL(fileName, dir) else { return }
        if s == Stored() { try? FileManager.default.removeItem(at: file); return }
        guard let data = try? JSONEncoder().encode(s) else { return }
        SharedWidgetFile.writeProtected(data, to: file)
    }

    /// Appends "iso|action" once.
    public static func enqueue(iso: String, action: String = "period", dir: URL? = nil) {
        let trimmed = iso.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return }
        var s = load(dir: dir)
        let entry = "\(trimmed)|\(action)"
        if !s.pending.contains(entry) { s.pending.append(entry) }
        save(s, dir: dir)
    }

    /// The queued entries, without removing them.
    public static func peek(dir: URL? = nil) -> [String] { load(dir: dir).pending }

    /// The queued entries as (iso, action); removes them.
    public static func take(dir: URL? = nil) -> [(iso: String, action: String)] {
        var s = load(dir: dir)
        let items = s.pending
        s.pending = []
        save(s, dir: dir)
        return items.compactMap { entry in
            guard let idx = entry.firstIndex(of: "|"), idx != entry.startIndex else { return nil }
            return (String(entry[..<idx]), String(entry[entry.index(after: idx)...]))
        }
    }

    public static func logTapAt(dir: URL? = nil) -> Int64? { load(dir: dir).logTapAt }

    static func markLogTap(_ atMs: Int64, dir: URL?) {
        var s = load(dir: dir); s.logTapAt = atMs; save(s, dir: dir)
    }

    public static func clear(dir: URL? = nil) {
        guard let file = SharedWidgetFile.fileURL(fileName, dir) else { return }
        try? FileManager.default.removeItem(at: file)
    }
}

/// What a log tap on any of the widgets does (Android `WidgetLogReceiver` ACTION_LOG): queue today as a period day
/// and note the moment, nothing else. The App Intent in DashtanWidget calls only this.
public enum WidgetLogTap {
    /// How long the button says «در صف» after a tap (Android `NarengiWidget.LOG_REACTION_MS`), then the plain word
    /// again: a label that stayed all day would mark the day on the home screen.
    public static let confirmMs: Int64 = 3000

    public static func perform(today: String, nowMs: Int64, dir: URL? = nil) {
        WidgetPendingQueue.enqueue(iso: today, action: "period", dir: dir)
        WidgetPendingQueue.markLogTap(nowMs, dir: dir)
    }

    public static func confirming(nowMs: Int64, dir: URL? = nil) -> Bool {
        guard let at = WidgetPendingQueue.logTapAt(dir: dir) else { return false }
        return nowMs >= at && nowMs - at < confirmMs
    }
}

/// A tap on the mascot widget's Narengi (Android `WidgetLogReceiver` ACTION_MASCOT_TAP): the next run from the clock,
/// the date, the stored run and the last log tap, stored for the next frame. Reads and writes the App Group file only.
public enum WidgetMascotTap {
    public static func moment(hour: Int, today: String, nowMs: Int64, dir: URL? = nil) -> NarengiClock.WidgetMoment {
        let s = WidgetPendingQueue.load(dir: dir)
        return NarengiClock.WidgetMoment(hour: hour, today: today, run: s.mascotRun, logAtMs: s.logTapAt, nowMs: nowMs)
    }

    public static func perform(hour: Int, today: String, nowMs: Int64, dir: URL? = nil) {
        var s = WidgetPendingQueue.load(dir: dir)
        s.mascotRun = NarengiClock.widgetTap(NarengiClock.WidgetMoment(hour: hour, today: today, run: s.mascotRun,
                                                                       logAtMs: s.logTapAt, nowMs: nowMs))
        WidgetPendingQueue.save(s, dir: dir)
    }

    /// What the mascot widget draws at `nowMs`.
    public static func frame(hour: Int, today: String, nowMs: Int64, dir: URL? = nil) -> NarengiClock.Frame {
        NarengiClock.widgetFrame(moment(hour: hour, today: today, nowMs: nowMs, dir: dir))
    }
}

/// The log button's words in her app language (`widget.log.button`, `widget.log.queued`), for the widgets that show
/// no data and so draw while the app is locked too.
public struct WidgetWords: Codable, Equatable, Sendable {
    public static let fileName = "widget-words.json"
    public var logButton: String
    public var logQueued: String
    public var rtl: Bool

    public init(logButton: String, logQueued: String, rtl: Bool) {
        self.logButton = logButton; self.logQueued = logQueued; self.rtl = rtl
    }

    public static func write(_ w: WidgetWords, dir: URL? = nil) {
        guard let file = SharedWidgetFile.fileURL(fileName, dir) else { return }
        if read(dir: dir) == w { return }
        guard let data = try? JSONEncoder().encode(w) else { return }
        SharedWidgetFile.writeProtected(data, to: file)
    }

    public static func read(dir: URL? = nil) -> WidgetWords? {
        guard let file = SharedWidgetFile.fileURL(fileName, dir), let data = try? Data(contentsOf: file) else { return nil }
        return try? JSONDecoder().decode(WidgetWords.self, from: data)
    }

    /// What the widget gallery (and a widget still loading) draws: her words if the app has written them, else the
    /// neutral button, as Android's picker shows (`widget_log_neutral`). Before 2026-12-16 the gallery showed empty
    /// tiles, since the words exist only once the app has run. `neutralLabel` is the gallery name
    /// `widget.quickLog.name`, the same words as `widget.log.button` in all seven languages, so no new words.
    public static func forGallery(stored: WidgetWords?, neutralLabel: String, rtl: Bool) -> WidgetWords {
        stored ?? WidgetWords(logButton: neutralLabel, logQueued: neutralLabel, rtl: rtl)
    }
}
