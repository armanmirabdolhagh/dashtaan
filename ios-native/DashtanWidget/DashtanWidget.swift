import AppIntents
import SwiftUI
import WidgetKit

/// The three home-screen widgets (row E1 of the iOS parity audit, 2026-12-04), Android's three
/// (`QuickLogWidgetProvider`, `CycleWidgetProvider`, `MascotWidgetProvider`). They decide NOTHING about her data and
/// never touch the vault: the target compiles no vault, engine or copy (project.yml lists its sources, and
/// WidgetTargetSourcesTests pins that list). What each one may draw comes from the App Group:
///
/// - **Cycle** (`DashtanWidget`, the E1 widget's kind, kept so a placed widget survives the update): the snapshot file
///   `SharedWidgetSnapshot.forApp` wrote, so it is EMPTY while she is PIN-locked (the lock deletes the file), the decoy
///   view's generic line under decoy, and no cycle line, bar or period word unless she turned the detail on with
///   «hide content» off. Off by default.
/// - **Quick log**: one button, her words (`WidgetWords`). It shows no data, so it draws while locked too, as on
///   Android; a tap is only QUEUED (`WidgetLogTap.perform`) and reaches her days when the app is open, unlocked and
///   not in the decoy view.
/// - **Mascot**: Narengi from the clock and the date alone (`NarengiClock.dayLook`), the app's own drawings (dark
///   set), and the same log button. A tap on her plays Android's widget sequence (`NarengiClock.widgetFrame`: a
///   blink, then she sits, then the deadpan, each a redraw), and a log tap shows `happy` for the «در صف» moment.
///
/// Names and descriptions in the gallery are generic in all seven languages (`<lang>.lproj/Localizable.strings`):
/// unlike Android's, they cannot follow the disguised launcher icon. Text is Vazirmatn; the numbers arrive in her
/// digits from the app and shrink before they are cut.
/// UNVERIFIED, NO DEVICE: how they look on a real home screen, and their redraw timing after a lock or a tap.
@main
struct DashtanWidgets: WidgetBundle {
    var body: some Widget {
        QuickLogWidget()
        CycleWidget()
        MascotWidget()
    }
}

// MARK: - The log tap

/// The widgets' log button (Android `WidgetLogReceiver` ACTION_LOG): queue today, nothing else.
struct LogTodayIntent: AppIntent {
    static let title: LocalizedStringResource = "intent.log.title"
    /// Not offered in Shortcuts or Spotlight: a "log my period" action there would name the app's purpose.
    static let isDiscoverable = false

    func perform() async throws -> some IntentResult {
        WidgetLogTap.perform(today: WidgetClock.iso(Date()), nowMs: WidgetClock.ms(Date()))
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}

/// A tap on the mascot (Android ACTION_MASCOT_TAP): the next step of the tap run, from the App Group file only.
struct MascotTapIntent: AppIntent {
    /// Never shown (not discoverable); the gallery name, so no new words go unreviewed.
    static let title: LocalizedStringResource = "widget.mascot.name"
    static let isDiscoverable = false

    func perform() async throws -> some IntentResult {
        let now = Date()
        WidgetMascotTap.perform(hour: WidgetClock.hour(now), today: WidgetClock.iso(now), nowMs: WidgetClock.ms(now))
        WidgetCenter.shared.reloadTimelines(ofKind: MascotWidget.kind)
        return .result()
    }
}

enum WidgetClock {
    static func iso(_ d: Date) -> String {
        let c = Calendar.current.dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }
    static func ms(_ d: Date) -> Int64 { Int64(d.timeIntervalSince1970 * 1000) }
    static func hour(_ d: Date) -> Int { Calendar.current.component(.hour, from: d) }

    /// The moment the «در صف» confirmation ends, when one is showing at `now`.
    static func confirmEnd(_ now: Date) -> Date? {
        guard WidgetLogTap.confirming(nowMs: ms(now)), let at = WidgetPendingQueue.logTapAt() else { return nil }
        return Date(timeIntervalSince1970: Double(at + WidgetLogTap.confirmMs) / 1000 + 0.05)
    }
}

/// The app's dark palette (DashtanTheme / Android `WidgetTrackBitmap`): every widget sits on the app's dark ink.
enum WidgetInk {
    static let bg = Color(red: 0x14 / 255, green: 0x14 / 255, blue: 0x14 / 255)
    static let surface2 = Color(red: 0x24 / 255, green: 0x24 / 255, blue: 0x24 / 255)
    static let signal = Color(red: 0xCC / 255, green: 0x44 / 255, blue: 0x29 / 255)
    static let fertile = Color(red: 0xB0 / 255, green: 0x7F / 255, blue: 0xF7 / 255)
    static let pms = Color(red: 0x5E / 255, green: 0x97 / 255, blue: 0xDD / 255)
    static let text = Color(red: 0xF5 / 255, green: 0xF5 / 255, blue: 0xF5 / 255)

    static func font(_ size: CGFloat, bold: Bool = true) -> Font {
        .custom(bold ? "Vazirmatn-Bold" : "Vazirmatn-Regular", size: size)
    }
}

/// The log button every widget shares: «ثبت امروز», or «در صف…» for a moment after a tap.
struct LogButton: View {
    let label: String
    var body: some View {
        Button(intent: LogTodayIntent()) {
            Text(label)
                .font(WidgetInk.font(13))
                .lineLimit(1).minimumScaleFactor(0.5)
                .foregroundStyle(WidgetInk.bg)
                .padding(.horizontal, 10).padding(.vertical, 6)
                .frame(maxWidth: .infinity)
                .background(Capsule().fill(WidgetInk.text))
        }
        .buttonStyle(.plain)
    }
}

// MARK: - Quick log

struct WordsEntry: TimelineEntry {
    let date: Date
    let words: WidgetWords?
    let confirming: Bool
}

/// The gallery's words (`WidgetWords.forGallery`): the neutral button, never an empty tile, and nothing of her data.
private func galleryWords() -> WidgetWords {
    WidgetWords.forGallery(stored: WidgetWords.read(), neutralLabel: String(localized: "widget.quickLog.name"),
                           rtl: Locale.current.language.characterDirection == .rightToLeft)
}

/// Entries for the widgets that draw her words: now, and the moment the «در صف» confirmation ends.
private func wordsTimeline(_ now: Date, extra: [Date] = []) -> [WordsEntry] {
    let words = WidgetWords.read()
    var out = [WordsEntry(date: now, words: words, confirming: WidgetClock.confirmEnd(now) != nil)]
    if let end = WidgetClock.confirmEnd(now) { out.append(WordsEntry(date: end, words: words, confirming: false)) }
    for d in extra { out.append(WordsEntry(date: d, words: words, confirming: false)) }
    return out.sorted { $0.date < $1.date }
}

struct QuickLogProvider: TimelineProvider {
    func placeholder(in context: Context) -> WordsEntry { WordsEntry(date: Date(), words: galleryWords(), confirming: false) }
    func getSnapshot(in context: Context, completion: @escaping (WordsEntry) -> Void) {
        completion(WordsEntry(date: Date(), words: context.isPreview ? galleryWords() : WidgetWords.read(), confirming: false))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<WordsEntry>) -> Void) {
        completion(Timeline(entries: wordsTimeline(Date()), policy: .never))
    }
}

struct QuickLogView: View {
    let entry: WordsEntry
    var body: some View {
        Group {
            if let w = entry.words {
                VStack { Spacer(minLength: 0); LogButton(label: entry.confirming ? w.logQueued : w.logButton) }
                    .environment(\.layoutDirection, w.rtl ? .rightToLeft : .leftToRight)
            } else {
                Color.clear // the app has never run (or not since a fresh install): nothing to say yet
            }
        }
        .containerBackground(WidgetInk.bg, for: .widget)
    }
}

struct QuickLogWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "DashtanQuickLog", provider: QuickLogProvider()) { QuickLogView(entry: $0) }
            .configurationDisplayName("widget.quickLog.name")
            .description("widget.quickLog.description")
            .supportedFamilies([.systemSmall])
    }
}

// MARK: - Cycle

struct CycleEntry: TimelineEntry {
    let date: Date
    let snapshot: SharedWidgetSnapshot?
    let confirming: Bool
    let queued: String
    /// Gallery and placeholder only: the neutral button where her snapshot would be (none of her data).
    var neutral: WidgetWords? = nil
}

struct CycleProvider: TimelineProvider {
    func placeholder(in context: Context) -> CycleEntry {
        CycleEntry(date: Date(), snapshot: nil, confirming: false, queued: "", neutral: galleryWords())
    }

    func getSnapshot(in context: Context, completion: @escaping (CycleEntry) -> Void) {
        // The gallery preview shows nothing of hers.
        completion(context.isPreview
                   ? CycleEntry(date: Date(), snapshot: nil, confirming: false, queued: "", neutral: galleryWords())
                   : CycleEntry(date: Date(), snapshot: SharedWidgetFile.read(), confirming: false, queued: ""))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<CycleEntry>) -> Void) {
        let now = Date()
        let snap = SharedWidgetFile.read()
        let queued = WidgetWords.read()?.logQueued ?? ""
        // At midnight the day's cycle lines drop (SharedWidgetSnapshot.lines(on:)); the app reloads the timeline
        // whenever it writes or deletes the file.
        let midnight = Calendar.current.nextDate(after: now, matching: DateComponents(hour: 0, minute: 0), matchingPolicy: .nextTime) ?? now
        var entries = [CycleEntry(date: now, snapshot: snap, confirming: WidgetClock.confirmEnd(now) != nil, queued: queued),
                       CycleEntry(date: midnight, snapshot: snap, confirming: false, queued: queued)]
        if let end = WidgetClock.confirmEnd(now) { entries.append(CycleEntry(date: end, snapshot: snap, confirming: false, queued: queued)) }
        completion(Timeline(entries: entries.sorted { $0.date < $1.date }, policy: .never))
    }
}

struct CycleView: View {
    let entry: CycleEntry

    var body: some View {
        Group {
            if let s = entry.snapshot {
                let day = WidgetClock.iso(entry.date)
                let lines = s.lines(on: day)
                VStack(alignment: .leading, spacing: 4) {
                    if let first = lines.first {
                        // The cycle day: one line that shrinks rather than lose its number.
                        Text(first).font(WidgetInk.font(16)).lineLimit(1).minimumScaleFactor(0.4)
                    }
                    if lines.count > 1 {
                        Text(lines[1]).font(WidgetInk.font(12, bold: false)).lineLimit(2).minimumScaleFactor(0.5)
                    }
                    if let t = s.track(on: day), !lines.isEmpty {
                        WidgetTrackView(track: t, rtl: s.rtl).frame(height: 40)
                    }
                    Spacer(minLength: 0)
                    LogButton(label: entry.confirming && !entry.queued.isEmpty ? entry.queued : s.button(on: day))
                }
                .foregroundStyle(WidgetInk.text)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
                .environment(\.layoutDirection, s.rtl ? .rightToLeft : .leftToRight)
            } else if let w = entry.neutral {
                VStack { Spacer(minLength: 0); LogButton(label: w.logButton) }
                    .environment(\.layoutDirection, w.rtl ? .rightToLeft : .leftToRight)
            } else {
                // PIN-locked, off, never written, or unreadable while the phone is locked: an empty tile.
                Color.clear
            }
        }
        .containerBackground(WidgetInk.bg, for: .widget)
    }
}

struct CycleWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "DashtanWidget", provider: CycleProvider()) { CycleView(entry: $0) }
            .configurationDisplayName("widget.cycle.name")
            .description("widget.cycle.description")
            .supportedFamilies([.systemSmall, .systemMedium])
    }
}

/// The Insights phase track (Android `WidgetTrackBitmap`): period, fertile, the unconfirmed fertile tail dashed, PMS,
/// and the numbered "today" disc on its stem. Percentages run from the START edge: right in RTL.
struct WidgetTrackView: View {
    let track: SharedWidgetSnapshot.Track
    let rtl: Bool

    var body: some View {
        GeometryReader { g in
            let w = g.size.width
            let disc: CGFloat = 18, barH: CGFloat = 8, stemH: CGFloat = 4
            let barTop = disc + stemH
            let x: (Double) -> CGFloat = { pct in
                let v = w * CGFloat(pct) / 100
                return rtl ? w - v : v
            }
            let seg: (Double, Double) -> CGRect = { start, width in
                let a = x(start), b = x(start + width)
                return CGRect(x: min(a, b), y: barTop, width: abs(b - a), height: barH)
            }
            ZStack(alignment: .topLeading) {
                Capsule().fill(WidgetInk.surface2).frame(width: w, height: barH).offset(y: barTop)
                segment(seg(0, track.periodW), WidgetInk.signal)
                segment(seg(track.fertileStart, track.fertileW), WidgetInk.fertile)
                if track.fertileOpenW > 0 {
                    let r = seg(track.fertileOpenStart, track.fertileOpenW)
                    Capsule().stroke(WidgetInk.fertile, style: StrokeStyle(lineWidth: 1.2, dash: [4, 3]))
                        .frame(width: r.width, height: r.height).offset(x: r.minX, y: r.minY)
                }
                segment(seg(track.pmsStart, track.pmsW), WidgetInk.pms)
                let cx = min(max(x(track.todayPct), disc / 2), w - disc / 2)
                Rectangle().fill(WidgetInk.text).frame(width: 2, height: stemH + 1).offset(x: cx - 1, y: disc - 1)
                Circle().fill(WidgetInk.text).frame(width: disc, height: disc).offset(x: cx - disc / 2)
                Text(track.todayLabel).font(WidgetInk.font(10)).foregroundStyle(WidgetInk.bg)
                    .lineLimit(1).minimumScaleFactor(0.5)
                    .frame(width: disc, height: disc).offset(x: cx - disc / 2)
                ForEach(Array(zip(track.tickPcts, track.tickLabels).enumerated()), id: \.offset) { _, tick in
                    let atStart = tick.0 < 50
                    Text(tick.1).font(WidgetInk.font(9, bold: false)).foregroundStyle(WidgetInk.text)
                        .frame(width: w, alignment: atStart != rtl ? .leading : .trailing)
                        .offset(y: barTop + barH + 1)
                }
            }
            .environment(\.layoutDirection, .leftToRight) // the geometry above already places RTL itself
        }
    }

    @ViewBuilder private func segment(_ r: CGRect, _ color: Color) -> some View {
        if r.width > 0 { Capsule().fill(color).frame(width: r.width, height: r.height).offset(x: r.minX, y: r.minY) }
    }
}

// MARK: - Mascot

struct MascotEntry: TimelineEntry {
    let date: Date
    let look: String
    let words: WidgetWords?
    let confirming: Bool
}

struct MascotProvider: TimelineProvider {
    /// The plain look for the hour (placeholder, gallery, clock boundaries): no tap run or log reaction in it.
    private func entry(_ d: Date, confirming: Bool = false, gallery: Bool = false) -> MascotEntry {
        MascotEntry(date: d, look: NarengiClock.dayLook(hour: WidgetClock.hour(d), today: WidgetClock.iso(d)),
                    words: gallery ? galleryWords() : WidgetWords.read(), confirming: confirming)
    }

    /// The frame at `d` with the tap run and the last log tap, and when it ends.
    private func frameEntry(_ d: Date) -> (MascotEntry, Date?) {
        let f = WidgetMascotTap.frame(hour: WidgetClock.hour(d), today: WidgetClock.iso(d), nowMs: WidgetClock.ms(d))
        let e = MascotEntry(date: d, look: f.look, words: WidgetWords.read(), confirming: WidgetClock.confirmEnd(d) != nil)
        return (e, f.redrawInMs.map { d.addingTimeInterval(Double($0) / 1000 + 0.05) })
    }

    func placeholder(in context: Context) -> MascotEntry { entry(Date(), gallery: true) }
    func getSnapshot(in context: Context, completion: @escaping (MascotEntry) -> Void) {
        completion(entry(Date(), gallery: context.isPreview))
    }

    /// Now, then each moment a tap's or a log's frame ends (Android redraws when `Frame.redrawInMs` is due), then one
    /// entry per clock boundary for a day ahead (Android schedules one inexact alarm per boundary): no polling.
    func getTimeline(in context: Context, completion: @escaping (Timeline<MascotEntry>) -> Void) {
        let now = Date()
        var entries: [MascotEntry] = []
        var at: Date? = now
        // A sit is followed by nothing more (the run ends when she stands), so a few frames always reach the plain look.
        for _ in 0..<4 {
            guard let d = at else { break }
            let (e, next) = frameEntry(d)
            entries.append(e)
            at = next
        }
        if let end = WidgetClock.confirmEnd(now), !entries.contains(where: { $0.date == end }) { entries.append(frameEntry(end).0) }
        var t = now
        for _ in 0..<NarengiClock.BOUNDARY_HOURS.count {
            t = NarengiClock.nextBoundary(after: t)
            entries.append(entry(t))
        }
        completion(Timeline(entries: entries.sorted { $0.date < $1.date }, policy: .atEnd))
    }
}

struct MascotView: View {
    let entry: MascotEntry
    var body: some View {
        VStack(spacing: 4) {
            if let name = NarengiAssets.name(theme: "dark", look: entry.look) {
                // A tap plays her sequence (MascotTapIntent); like the app's mascot it is decoration to VoiceOver.
                Button(intent: MascotTapIntent()) {
                    Image(name).resizable().aspectRatio(NarengiAssets.aspect, contentMode: .fit)
                        .frame(maxHeight: .infinity)
                }
                .buttonStyle(.plain)
                .accessibilityHidden(true)
            } else {
                Spacer(minLength: 0)
            }
            if let w = entry.words {
                LogButton(label: entry.confirming ? w.logQueued : w.logButton)
                    .environment(\.layoutDirection, w.rtl ? .rightToLeft : .leftToRight)
            }
        }
        .containerBackground(WidgetInk.bg, for: .widget)
    }
}

struct MascotWidget: Widget {
    nonisolated static let kind = "DashtanMascot"
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: Self.kind, provider: MascotProvider()) { MascotView(entry: $0) }
            .configurationDisplayName("widget.mascot.name")
            .description("widget.mascot.description")
            .supportedFamilies([.systemSmall])
    }
}
