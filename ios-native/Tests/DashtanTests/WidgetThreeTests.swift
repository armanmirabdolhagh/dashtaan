import Testing
import Foundation
@testable import Dashtan

/// Row E1 extended to Android's three widgets (2026-12-04): cycle (with the Insights bar and the period button),
/// quick log (interactive, queue only) and mascot (clock and date only). Each rule carries its control: the same input
/// with the one condition lifted does show what the rule hides, so a pass cannot come from a widget that shows nothing.
extension DashtanTests {
@Suite("Widgets: cycle, quick log, mascot", .serialized)
struct WidgetThreeTests {
    private static func tempDir() -> URL {
        let d = FileManager.default.temporaryDirectory.appendingPathComponent("dashtan-widgets-\(UUID().uuidString)")
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }

    /// Two real periods, so the bar is drawn; the app's own detailed snapshot of it on 2026-10-05.
    private static func cycleSnapshot(isDecoy: Bool = false) -> NotificationsAndWidgets.WidgetSnapshot {
        NativeContentModelsTests.installBundles()
        I18n.setLocale("fa")
        var days: [String: DayEntry] = [:]
        for i in 0..<4 { days[DateCore.addISO("2026-09-01", i)] = DayEntry(flow: "medium"); days[DateCore.addISO("2026-09-29", i)] = DayEntry(flow: "medium") }
        let prev = DateCore._getRawToday()
        DateCore.setToday("2026-10-05")
        defer { DateCore.setToday(prev) }
        let a = CycleEngine.analyze(days: days)
        return NotificationsAndWidgets.buildAndSaveWidgetSnapshot(a: a, days: days, today: "2026-10-05", isDecoy: isDecoy, widgetDetail: true)
    }

    private static func request(_ snap: NotificationsAndWidgets.WidgetSnapshot, locked: Bool = false, decoy: Bool = false,
                                hide: Bool = false) -> NativeWidgetStore.ShareRequest {
        .init(snapshot: snap, isLocked: locked, isDecoy: decoy, hideContent: hide)
    }

    // MARK: Cycle

    @Test("cycle, locked: NOTHING, bar and period button included (control: unlocked carries all three)")
    func cycleLocked() {
        let dir = Self.tempDir()
        let snap = Self.cycleSnapshot()
        let open = NativeWidgetStore.share(Self.request(snap), dir: dir)
        #expect(open?.track != nil, "control: two periods, detail on, unlocked: the bar is written")
        #expect(open?.button(on: "2026-10-05") == I18n.t("widget.log.period"), "control: the period button beside the lines")
        #expect(open.map { !$0.lines(on: "2026-10-05").isEmpty } == true)

        #expect(NativeWidgetStore.share(Self.request(snap, locked: true), dir: dir) == nil)
        #expect(SharedWidgetFile.read(dir: dir) == nil, "a lock must leave no snapshot for the cycle widget to draw")
    }

    @Test("cycle, decoy: no line, no bar, no period word, even when handed the real snapshot (control: real view has them)")
    func cycleDecoy() {
        let real = Self.cycleSnapshot()
        #expect(real.track != nil && !real.line1.isEmpty, "control")
        for snap in [Self.cycleSnapshot(isDecoy: true), real] {
            let out = NativeWidgetStore.shared(Self.request(snap, decoy: true))
            #expect(out?.track == nil && out?.periodPrompt == "" && out?.line1 == "" && out?.line2 == "")
            #expect(out?.button(on: "2026-10-05") == I18n.t("widget.log.button"))
        }
    }

    @Test("cycle, hideContent: no bar and no period word either (control: with it off they are there)")
    func cycleHideContent() {
        let snap = Self.cycleSnapshot()
        #expect(NativeWidgetStore.shared(Self.request(snap))?.track != nil, "control")
        let out = NativeWidgetStore.shared(Self.request(snap, hide: true))
        #expect(out?.track == nil && out?.periodPrompt == "")
    }

    @Test("cycle: the bar and the period word go stale at midnight with the lines")
    func cycleStale() {
        let out = NativeWidgetStore.shared(Self.request(Self.cycleSnapshot()))!
        #expect(out.track(on: "2026-10-05") != nil)
        #expect(out.track(on: "2026-10-06") == nil)
        #expect(out.button(on: "2026-10-06") == out.prompt)
    }

    @Test("cycle: the bar needs two periods, as in Insights")
    func cycleBarNeedsTwoPeriods() {
        NativeContentModelsTests.installBundles()
        I18n.setLocale("fa")
        var days: [String: DayEntry] = [:]
        for i in 0..<4 { days[DateCore.addISO("2026-09-29", i)] = DayEntry(flow: "medium") }
        let prev = DateCore._getRawToday()
        DateCore.setToday("2026-10-05")
        defer { DateCore.setToday(prev) }
        let a = CycleEngine.analyze(days: days)
        let snap = NotificationsAndWidgets.buildAndSaveWidgetSnapshot(a: a, days: days, today: "2026-10-05", widgetDetail: true)
        #expect(snap.track == nil)
    }

    @Test("cycle: a late period reads as late, never as «next period: 3 days» (Android widgetNextPeriodLine)")
    func lateLine() {
        NativeContentModelsTests.installBundles()
        I18n.setLocale("en")
        defer { I18n.setLocale("fa") }
        let late = ForecastAndProfile.NextPeriodHeadline(key: "calendar.headline.daysOverdue", count: 3, overdue: true, soft: false)
        let line = NotificationsAndWidgets.widgetNextPeriodLine(late)
        #expect(line == I18n.t("widget.cycle.late", ["count": 3]))
        let soon = ForecastAndProfile.NextPeriodHeadline(key: "calendar.headline.daysUntil", count: 5, overdue: false, soft: false)
        #expect(NotificationsAndWidgets.widgetNextPeriodLine(soon) == I18n.t("widget.cycle.nextIn", ["count": 5]))
    }

    // MARK: Quick log

    @Test("quick log: a tap only QUEUES; the queue survives a lock and is drained once")
    func quickLogQueues() {
        let dir = Self.tempDir()
        WidgetLogTap.perform(today: "2026-10-05", nowMs: 1_000, dir: dir)
        WidgetLogTap.perform(today: "2026-10-05", nowMs: 2_000, dir: dir)  // a second tap the same day: one entry
        #expect(WidgetPendingQueue.peek(dir: dir) == ["2026-10-05|period"])
        // The lock clears the snapshot, not the queue: the tap was made behind that lock.
        NativeWidgetStore.clearShared(dir: dir)
        #expect(NativeWidgetStore.peekQueuedOn("2026-10-05", dir: dir))
        let taken = NativeWidgetStore.takePending(dir: dir)
        #expect(taken == [NotificationsAndWidgets.PendingWidgetLog(iso: "2026-10-05", action: "period")])
        #expect(NativeWidgetStore.takePending(dir: dir).isEmpty, "drained twice")
    }

    @Test("quick log: «queued» shows for the confirmation only, then the plain word again")
    func quickLogConfirmation() {
        let dir = Self.tempDir()
        #expect(!WidgetLogTap.confirming(nowMs: 0, dir: dir))
        WidgetLogTap.perform(today: "2026-10-05", nowMs: 10_000, dir: dir)
        #expect(WidgetLogTap.confirming(nowMs: 10_000 + WidgetLogTap.confirmMs - 1, dir: dir))
        #expect(!WidgetLogTap.confirming(nowMs: 10_000 + WidgetLogTap.confirmMs, dir: dir))
    }

    @Test("quick log: under decoy a queued tap is never applied (control: the real view applies it)")
    func quickLogDecoy() {
        let logs = [NotificationsAndWidgets.PendingWidgetLog(iso: "2026-10-04", action: "period")]
        #expect(NotificationsAndWidgets.selectApplicablePendingLogs(logs: logs, days: [:], today: "2026-10-05", isDecoy: false) == ["2026-10-04"])
        #expect(NotificationsAndWidgets.selectApplicablePendingLogs(logs: logs, days: [:], today: "2026-10-05", isDecoy: true).isEmpty)
    }

    @Test("gallery preview: the neutral button, not an empty tile, in the gallery name's words; hers win once written")
    func galleryWords() throws {
        let neutral = WidgetWords.forGallery(stored: nil, neutralLabel: "Log today", rtl: false)
        #expect(neutral.logButton == "Log today", "before the app has run, the gallery still draws the button")
        let hers = WidgetWords(logButton: "ثبت امروز", logQueued: "در صف", rtl: true)
        #expect(WidgetWords.forGallery(stored: hers, neutralLabel: "Log today", rtl: false) == hers)
        // The preview borrows the gallery NAME as the button's words, which is only right while the two are the same
        // phrase. If a translator changes one, this fails rather than the gallery showing a button she never sees.
        NativeContentModelsTests.installBundles()
        let widgetDir = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
            .deletingLastPathComponent().appendingPathComponent("DashtanWidget")
        for lang in ["fa", "ar", "ur", "ps", "en", "es", "fr", "hy"] {
            let strings = try String(contentsOf: widgetDir.appendingPathComponent("\(lang).lproj/Localizable.strings"), encoding: .utf8)
            let line = strings.split(separator: "\n").first { $0.hasPrefix("\"widget.quickLog.name\"") }
            let name = line.flatMap { $0.split(separator: "\"").dropFirst(2).first }.map(String.init)
            I18n.setLocale(lang)
            #expect(name == I18n.t("widget.log.button"), "\(lang): gallery name \(name ?? "nil") vs log button")
        }
        I18n.setLocale("fa")
    }

    @Test("quick log: its words are written while locked too (they carry no data); a wipe clears queue and snapshot")
    func wordsAndWipe() {
        let dir = Self.tempDir()
        NativeContentModelsTests.installBundles()
        I18n.setLocale("fa")
        NativeWidgetStore.clearShared(dir: dir)   // the lock path
        #expect(WidgetWords.read(dir: dir) == WidgetWords(logButton: I18n.t("widget.log.button"), logQueued: I18n.t("widget.log.queued"), rtl: true))
        let text = (try? String(contentsOf: dir.appendingPathComponent(WidgetWords.fileName), encoding: .utf8)) ?? ""
        #expect(!["سیکل", "پریود"].contains { text.contains($0) }, "the words file names no cycle: \(text)")

        NativeWidgetStore.share(Self.request(Self.cycleSnapshot()), dir: dir)
        WidgetLogTap.perform(today: "2026-10-05", nowMs: 1, dir: dir)
        #expect(SharedWidgetFile.read(dir: dir) != nil && !WidgetPendingQueue.peek(dir: dir).isEmpty, "control")
        NativeWidgetStore.wipe(dir: dir)
        #expect(SharedWidgetFile.read(dir: dir) == nil)
        #expect(WidgetPendingQueue.peek(dir: dir).isEmpty)
        #expect(WidgetPendingQueue.logTapAt(dir: dir) == nil)
    }

    // MARK: Mascot

    @Test("mascot: only the clock's states, and the same look as the Calendar's Narengi on a day with nothing logged")
    func mascotClockOnly() {
        #expect(NarengiClock.WIDGET_STATES == ["night", "morning", "nudge", "evening"])
        var day = "2026-03-01"
        for _ in 0..<400 {
            for hour in 0..<24 {
                let st = NarengiClock.clockState(hour)
                #expect(NarengiClock.WIDGET_STATES.contains(st))
                // Single source: the app's own state for a day with nothing logged is the widget's.
                #expect(st == NotificationsAndWidgets.computeNarengiState([:], day, hour))
                let app = NotificationsAndWidgets.narengiDisplay(hourOfDay: hour, today: day, displayDays: [:], isDecoy: true)
                #expect(NarengiClock.dayLook(hour: hour, today: day) == app.look, "\(day) \(hour)h")
                #expect(NarengiAssets.name(theme: "dark", look: NarengiClock.dayLook(hour: hour, today: day)) != nil)
            }
            day = DateCore.addISO(day, 1)
        }
    }

    @Test("mascot: never a decoy-hidden look (control: the real view can pick one)")
    func mascotNeverDecoyHidden() {
        var sawHiddenInReal = false
        var day = "2026-01-01"
        for _ in 0..<365 {
            for st in NarengiClock.WIDGET_STATES {
                let looks = NarengiLooks.dailyLooks[st]!
                let hidden = Set(looks.suffix(NarengiLooks.decoyHidden[st] ?? 0))
                if hidden.contains(looks[NarengiClock.variant(st, day, decoy: false)]) { sawHiddenInReal = true }
                #expect(!hidden.contains(looks[NarengiClock.variant(st, day, decoy: true)]))
            }
            day = DateCore.addISO(day, 1)
        }
        if NarengiLooks.decoyHidden.filter({ NarengiClock.WIDGET_STATES.contains($0.key) }).values.contains(where: { $0 > 0 }) {
            #expect(sawHiddenInReal, "control: a clock state with hidden looks shows one somewhere in the real view")
        }
    }

    @Test("mascot: the next redraw is the next clock boundary")
    func mascotBoundary() {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = TimeZone(identifier: "UTC")!
        let at = { (h: Int, m: Int) in cal.date(from: DateComponents(year: 2026, month: 10, day: 5, hour: h, minute: m))! }
        #expect(NarengiClock.nextBoundary(after: at(5, 59), calendar: cal) == at(6, 0))
        #expect(NarengiClock.nextBoundary(after: at(6, 0), calendar: cal) == at(11, 0))
        #expect(NarengiClock.nextBoundary(after: at(22, 30), calendar: cal) == cal.date(byAdding: .day, value: 1, to: at(0, 0))!)
    }

    // MARK: Mascot: the tap sequence and the log reaction (Android NarengiWidgetTest, the same vectors)

    private static let start = "2026-03-21"
    private static func dateWith(_ hour: Int, _ look: String) -> String {
        var d = start
        for _ in 0..<800 { if NarengiClock.dayLook(hour: hour, today: d) == look { return d }; d = DateCore.addISO(d, 1) }
        Issue.record("no date draws \(look) at \(hour)h"); return start
    }
    private static func m(_ hour: Int, _ d: String, _ run: NarengiClock.TapRun?, _ logAt: Int64?, _ now: Int64) -> NarengiClock.WidgetMoment {
        .init(hour: hour, today: d, run: run, logAtMs: logAt, nowMs: now)
    }

    @Test("mascot taps: a blink, a blink, she sits, the deadpan (which ignores you), then she stands and a new run starts")
    func mascotTapSequence() {
        let hour = 13, day = "stand-open", d = Self.dateWith(13, "stand-open")
        var now: Int64 = 1_000_000
        var run = NarengiClock.widgetTap(Self.m(hour, d, nil, nil, now))
        #expect(run.count == 1)
        #expect(NarengiClock.widgetFrame(Self.m(hour, d, run, nil, now)) == .init(look: NarengiLooks.blinkLooks[day]!, redrawInMs: NarengiClock.WIDGET_REACTION_MS))
        #expect(NarengiClock.widgetFrame(Self.m(hour, d, run, nil, now + NarengiClock.WIDGET_REACTION_MS)).look == day)
        now += 1000; run = NarengiClock.widgetTap(Self.m(hour, d, run, nil, now)); #expect(run.count == 2)
        now += 1000; run = NarengiClock.widgetTap(Self.m(hour, d, run, nil, now)); #expect(run.count == 3)
        #expect(NarengiClock.widgetFrame(Self.m(hour, d, run, nil, now)) == .init(look: "sit-open", redrawInMs: Int64(NarengiLooks.SIT_HOLD_MS)))
        now += 3000; run = NarengiClock.widgetTap(Self.m(hour, d, run, nil, now)) // still seated: the run goes on
        #expect(run.count == 4)
        #expect(NarengiClock.widgetFrame(Self.m(hour, d, run, nil, now)).look == "sit-deadpan")
        #expect(NarengiClock.widgetTap(Self.m(hour, d, run, nil, now + 500)) == run) // the deadpan ignores you
        now += Int64(NarengiLooks.DEADPAN_HOLD_MS)
        #expect(NarengiClock.widgetFrame(Self.m(hour, d, run, nil, now)) == .init(look: day, redrawInMs: nil)) // she stands up
        #expect(NarengiClock.widgetTap(Self.m(hour, d, run, nil, now + 100)).count == 1)
    }

    @Test("mascot taps: a slow second tap starts a new run; at night she sits but is never deadpan; a stale run is dropped")
    func mascotTapEdges() {
        let d = Self.dateWith(13, "stand-open")
        let first = NarengiClock.widgetTap(Self.m(13, d, nil, nil, 0))
        #expect(NarengiClock.widgetTap(Self.m(13, d, first, nil, Int64(NarengiLooks.TAP_RUN_GAP_MS))).count == 2)
        #expect(NarengiClock.widgetTap(Self.m(13, d, first, nil, Int64(NarengiLooks.TAP_RUN_GAP_MS) + 1)).count == 1)

        let night = Self.dateWith(23, "asleep-v1")
        var run: NarengiClock.TapRun? = nil
        var now: Int64 = 0
        for _ in 0..<3 { now += 500; run = NarengiClock.widgetTap(Self.m(23, night, run, nil, now)) }
        #expect(NarengiClock.widgetFrame(Self.m(23, night, run, nil, now)).look == "sit-asleep")
        now += 1000; run = NarengiClock.widgetTap(Self.m(23, night, run, nil, now))
        #expect(NarengiClock.widgetFrame(Self.m(23, night, run, nil, now)).look == "sit-asleep")

        let stale = NarengiClock.TapRun(look: "asleep-v1", count: 3, lastAtMs: 0)
        #expect(NarengiClock.widgetFrame(Self.m(13, d, stale, nil, 100)).look == "stand-open")
        #expect(NarengiClock.widgetTap(Self.m(13, d, stale, nil, 100)).count == 1)
    }

    @Test("mascot log reaction: `happy` for the «queued» moment only, never at night (control: the plain look after it)")
    func mascotLogReaction() {
        let d = Self.start
        #expect(NarengiClock.WIDGET_LOG_REACTION_MS == WidgetLogTap.confirmMs)
        #expect(NarengiClock.widgetFrame(Self.m(13, d, nil, 10_000, 10_000)) == .init(look: NarengiClock.WIDGET_LOG_LOOK, redrawInMs: NarengiClock.WIDGET_LOG_REACTION_MS))
        #expect(NarengiClock.widgetFrame(Self.m(13, d, nil, 10_000, 10_000 + NarengiClock.WIDGET_LOG_REACTION_MS)).look == NarengiClock.dayLook(hour: 13, today: d))
        #expect(NarengiClock.widgetFrame(Self.m(23, d, nil, 10_000, 10_000)).look == NarengiClock.dayLook(hour: 23, today: d))
    }

    /// Every look a tap or a log can put on the home screen is on an ALLOWLIST: a frame (the look, its blink, its sit,
    /// its deadpan) of a look the decoy view can show in a clock state, an occasion's, or the log look. The log look
    /// must itself be no state's decoy-hidden look and no look of the body states (rest, comfort), which only her
    /// data reaches. Each has a drawing in the dark set. Control: the hidden looks have frames outside the allowlist.
    @Test("mascot taps and log: every frame is on the decoy-safe allowlist, with a drawing (control: hidden looks fall outside it)")
    func mascotFramesDecoySafe() {
        func frames(_ st: String, _ look: String) -> [String] {
            var out = [look]
            if let b = NarengiLooks.blinkLooks[look] { out.append(b) }
            for n in 3...4 { switch NarengiClock.tapStep(st, look, n) { case .sit(let l), .deadpan(let l): out.append(l); default: break } }
            return out
        }
        var allowed: Set<String> = [NarengiClock.WIDGET_LOG_LOOK]
        var hiddenFrames = Set<String>()
        for st in NarengiClock.WIDGET_STATES {
            let looks = NarengiLooks.dailyLooks[st]!
            let cut = looks.count - (NarengiLooks.decoyHidden[st] ?? 0)
            for (i, look) in looks.enumerated() { if i < cut { allowed.formUnion(frames(st, look)) } else { hiddenFrames.formUnion(frames(st, look)) } }
            for o in NarengiLooks.occasions.values { for l in [o.day, o.evening] where NarengiLooks.tapLooks[l] != nil { allowed.formUnion(frames(st, l)) } }
        }
        // The log look is not a hidden look of any state, nor a body state's.
        for (st, looks) in NarengiLooks.dailyLooks {
            let hidden = looks.suffix(NarengiLooks.decoyHidden[st] ?? 0)
            #expect(!hidden.contains(NarengiClock.WIDGET_LOG_LOOK), "the log look is \(st)'s decoy-hidden look")
            if ["rest", "comfort"].contains(st) { #expect(!looks.contains(NarengiClock.WIDGET_LOG_LOOK), "the log look is a \(st) look") }
        }
        var day = Self.start
        for _ in 0..<400 {
            for hour in 0..<24 {
                var run: NarengiClock.TapRun? = nil
                var now: Int64 = 0
                var seen = [NarengiClock.widgetFrame(Self.m(hour, day, nil, 0, 0)).look]
                for _ in 0..<4 { now += 500; run = NarengiClock.widgetTap(Self.m(hour, day, run, nil, now)); seen.append(NarengiClock.widgetFrame(Self.m(hour, day, run, nil, now)).look) }
                for look in seen {
                    #expect(allowed.contains(look), "\(day) \(hour)h: \(look) is not a look the decoy view can show")
                    #expect(NarengiAssets.name(theme: "dark", look: look) != nil, "\(look) has no dark drawing")
                }
            }
            day = DateCore.addISO(day, 1)
        }
        if NarengiLooks.decoyHidden.filter({ NarengiClock.WIDGET_STATES.contains($0.key) }).values.contains(where: { $0 > 0 }) {
            #expect(!hiddenFrames.subtracting(allowed).isEmpty, "control: the hidden looks have frames outside the allowlist")
        }
    }

    @Test("mascot: a tap is stored in the App Group file only, survives the log queue's drain, and a wipe removes it")
    func mascotRunStored() {
        let dir = Self.tempDir()
        let d = Self.dateWith(13, "stand-open")
        WidgetLogTap.perform(today: d, nowMs: 1_000, dir: dir)
        WidgetMascotTap.perform(hour: 13, today: d, nowMs: 5_000, dir: dir)
        WidgetMascotTap.perform(hour: 13, today: d, nowMs: 5_500, dir: dir)
        #expect(WidgetMascotTap.moment(hour: 13, today: d, nowMs: 5_500, dir: dir).run?.count == 2)
        _ = WidgetPendingQueue.take(dir: dir) // the app drains her log taps; the run stays
        #expect(WidgetMascotTap.moment(hour: 13, today: d, nowMs: 5_500, dir: dir).run?.count == 2)
        #expect(WidgetMascotTap.frame(hour: 13, today: d, nowMs: 5_500, dir: dir).look == NarengiLooks.blinkLooks["stand-open"])
        WidgetPendingQueue.clear(dir: dir) // what a wipe does to this file
        #expect(WidgetMascotTap.moment(hour: 13, today: d, nowMs: 5_500, dir: dir).run == nil)
    }

    // MARK: The extension can see nothing of hers

    @Test("the widget target compiles only the files listed, none of which reads the vault, the engine or a store")
    func widgetTargetSources() throws {
        let root = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        let yml = try String(contentsOf: root.appendingPathComponent("project.yml"), encoding: .utf8)
        let start = try #require(yml.range(of: "\n  DashtanWidget:\n"))
        let end = yml.range(of: "\n  DashtanTests:\n", range: start.upperBound..<yml.endIndex)?.lowerBound ?? yml.endIndex
        let target = String(yml[start.upperBound..<end])
        let listed = target.split(separator: "\n").compactMap { line -> String? in
            let t = line.trimmingCharacters(in: .whitespaces)
            return t.hasPrefix("- path: Dashtan/") ? String(t.dropFirst("- path: ".count)) : nil
        }
        let allowed: Set<String> = [
            "Dashtan/Widget/SharedWidgetSnapshot.swift", "Dashtan/Widget/WidgetQueue.swift", "Dashtan/Widget/NarengiClock.swift",
            "Dashtan/Core/DateBasics.swift", "Dashtan/Core/JalaliCalendar.swift", "Dashtan/Core/LocaleDigits.swift",
            "Dashtan/Core/NarengiLooks.swift", "Dashtan/UI/NarengiAssets.swift", "Dashtan/Resources/Narengi.xcassets",
            "Dashtan/Resources/Fonts/Vazirmatn-Regular.ttf", "Dashtan/Resources/Fonts/Vazirmatn-Bold.ttf",
        ]
        #expect(Set(listed) == allowed, "the widget target's sources changed: \(listed)")
        let forbidden = ["Vault", "CoercionSafeStore", "CycleEngine", "PinKeyring", "NativeVaultPersistence", "UserDefaults", "I18n."]
        var swiftFiles = listed.filter { $0.hasSuffix(".swift") }.map { root.appendingPathComponent($0) }
        swiftFiles += try FileManager.default.contentsOfDirectory(at: root.appendingPathComponent("DashtanWidget"), includingPropertiesForKeys: nil)
            .filter { $0.pathExtension == "swift" }
        for f in swiftFiles {
            let code = try String(contentsOf: f, encoding: .utf8).split(separator: "\n")
                .filter { !$0.trimmingCharacters(in: .whitespaces).hasPrefix("//") }.joined(separator: "\n")
            for word in forbidden { #expect(!code.contains(word), "\(f.lastPathComponent) mentions \(word)") }
        }
    }
}
}
