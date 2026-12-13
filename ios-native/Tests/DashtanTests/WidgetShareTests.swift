import Testing
import Foundation
@testable import Dashtan

/// Row E1 (2026-12-04): what the app hands the home-screen widget through the App Group file. Each of the maintainers'
/// conditions (2026-12-01) has a vector here, and each vector carries its control: the same request with the one
/// condition lifted does show her cycle, so a pass cannot come from a widget that never shows anything.
extension DashtanTests {
@Suite("Widget share", .serialized)
struct WidgetShareTests {
    private static func tempDir() -> URL {
        let d = FileManager.default.temporaryDirectory.appendingPathComponent("dashtan-widget-\(UUID().uuidString)")
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }

    /// A real cycle (two periods), and the app's own detailed snapshot of it for 2026-10-05.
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

    private static let cycleWords = ["سیکل", "پریود"]
    private static func fileText(_ dir: URL) -> String {
        (try? String(contentsOf: dir.appendingPathComponent(SharedWidgetFile.fileName), encoding: .utf8)) ?? ""
    }
    private static func fileExists(_ dir: URL) -> Bool {
        FileManager.default.fileExists(atPath: dir.appendingPathComponent(SharedWidgetFile.fileName).path)
    }

    @Test("locked: the file is DELETED, not emptied (negative control: the same request unlocked writes her cycle)")
    func lockedClears() {
        let dir = Self.tempDir()
        let snap = Self.cycleSnapshot()
        let open = NativeWidgetStore.ShareRequest(snapshot: snap, isLocked: false, isDecoy: false, hideContent: false)
        let written = NativeWidgetStore.share(open, dir: dir)
        #expect(written?.line1.isEmpty == false && Self.fileExists(dir), "control: unlocked, her cycle line must be written")
        #expect(SharedWidgetFile.read(dir: dir)?.line1 == snap.line1)

        var locked = open; locked.isLocked = true
        #expect(NativeWidgetStore.share(locked, dir: dir) == nil)
        #expect(!Self.fileExists(dir), "a lock must delete the widget's file, not leave a copy behind")
        #expect(SharedWidgetFile.read(dir: dir) == nil)

        // The lock path itself (AppNavigationState.isLocked's didSet calls clearShared first).
        NativeWidgetStore.share(open, dir: dir)
        NativeWidgetStore.clearShared(dir: dir)
        #expect(!Self.fileExists(dir), "clearShared left the file")
    }

    @Test("decoy: the decoy view's snapshot only, never a cycle line (control: the real view has one)")
    func decoyOnly() {
        let dir = Self.tempDir()
        let real = Self.cycleSnapshot(isDecoy: false)
        #expect(!real.line1.isEmpty, "control: the real snapshot carries a cycle line")
        let decoySnap = Self.cycleSnapshot(isDecoy: true)
        let out = NativeWidgetStore.share(.init(snapshot: decoySnap, isLocked: false, isDecoy: true, hideContent: false), dir: dir)
        #expect(out?.line1 == "" && out?.line2 == "")
        // Even if a caller handed it the REAL snapshot while decoy is on, nothing of hers leaves.
        let leak = NativeWidgetStore.share(.init(snapshot: real, isLocked: false, isDecoy: true, hideContent: false), dir: dir)
        #expect(leak?.line1 == "" && leak?.line2 == "")
        let text = Self.fileText(dir)
        #expect(!text.isEmpty && !text.contains(real.line1) && !Self.cycleWords.contains { text.contains($0) }, "\(text)")
    }

    @Test("hideContent: no cycle words in the file (control: with it off they are there)")
    func hideContentRespected() {
        let dir = Self.tempDir()
        let snap = Self.cycleSnapshot()
        NativeWidgetStore.share(.init(snapshot: snap, isLocked: false, isDecoy: false, hideContent: false), dir: dir)
        #expect(Self.cycleWords.contains { Self.fileText(dir).contains($0) }, "control: with hideContent off the cycle words are written")
        NativeWidgetStore.share(.init(snapshot: snap, isLocked: false, isDecoy: false, hideContent: true), dir: dir)
        let text = Self.fileText(dir)
        #expect(!text.isEmpty)
        #expect(!Self.cycleWords.contains { text.contains($0) } && !text.contains(snap.line1) && !text.contains(snap.line2), "\(text)")
    }

    @Test("by default: cycle lines off, generic wording only")
    func defaults() {
        let v = CoercionSafeStore.VaultState()
        #expect(v.widgetDetail == false)
        #expect(v.notifSettings.hideContent == true)
        NativeContentModelsTests.installBundles()
        I18n.setLocale("fa")
        let generic = NotificationsAndWidgets.buildAndSaveWidgetSnapshot(a: nil, days: [:], today: "2026-10-05", widgetDetail: v.widgetDetail)
        let out = NativeWidgetStore.shared(.init(snapshot: generic, isLocked: false, isDecoy: false, hideContent: v.notifSettings.hideContent))
        #expect(out == SharedWidgetSnapshot(today: "2026-10-05", prompt: I18n.t("widget.log.button"), rtl: true))
        #expect(!Self.cycleWords.contains { (out?.prompt ?? "").contains($0) })
    }

    @Test("the widget drops the day's lines on any other day")
    func staleDay() {
        let s = SharedWidgetSnapshot(today: "2026-10-05", prompt: "p", line1: "a", line2: "b")
        #expect(s.lines(on: "2026-10-05") == ["a", "b"])
        #expect(s.lines(on: "2026-10-06").isEmpty)
    }
}
}
