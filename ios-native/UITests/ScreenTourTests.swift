import XCTest

/// The screen tour (the iOS parity audit, "Simulator pass, 2026-12-02"): opens every screen the first audit never
/// saw, scrolls it, and writes each frame as a PNG for a person to look at. It asserts nothing about the screens; a row
/// in the gaps doc is a person's judgement on those PNGs.
///
/// SKIPPED unless `DASHTAN_TOUR_OUT` is set, so the full scheme stays fast. Run one setup at a time:
///
///     TEST_RUNNER_DASHTAN_TOUR_OUT=/tmp/tour TEST_RUNNER_DASHTAN_TOUR_SETUP=light-fa \
///       xcodebuild -project Dashtan.xcodeproj -scheme Dashtan \
///       -destination 'platform=iOS Simulator,name=Dashtan Audit' -only-testing:DashtanUITests/ScreenTourTests test
///
/// Setups: `dark-fa` (the default), `light-fa`, `en` (English, LTR), `bigtext` (Persian at the largest accessibility
/// size; run it on "Dashtan Audit SE"). Frames land in `<out>/<setup>/<screen>-<n>.png`.
final class ScreenTourTests: DashtanUITestCase {
    private var outDir: URL!
    private var setup = "dark-fa"
    private var words: [String: String] = [:]

    override func setUpWithError() throws {
        try super.setUpWithError()
        let env = ProcessInfo.processInfo.environment
        guard let out = env["DASHTAN_TOUR_OUT"], !out.isEmpty else {
            throw XCTSkip("the screen tour runs only with DASHTAN_TOUR_OUT set (see the file's header)")
        }
        setup = env["DASHTAN_TOUR_SETUP"] ?? "dark-fa"
        outDir = URL(fileURLWithPath: out).appendingPathComponent(setup)
        try FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)
        // The app's own bundle words, read from the source tree (the runner shares the Mac's file system).
        let i18n = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Dashtan/Resources/i18n/\(locale).json")
        words = (try? JSONSerialization.jsonObject(with: Data(contentsOf: i18n))) as? [String: String] ?? [:]
        XCTAssertFalse(words.isEmpty, "no words for \(locale)")
    }

    private var locale: String { setup == "en" ? "en" : "fa" }
    private func W(_ key: String) -> String { words[key] ?? key }

    // MARK: Launch and capture

    private func tourVault(profile: Bool = true) -> [String: Any] {
        var doc = Self.seedVault()
        var native = doc["native"] as! [String: Any]
        native["locale"] = locale
        native["theme"] = setup == "light-fa" ? "light" : "dark"
        doc["native"] = native
        if !profile { doc["profile"] = NSNull() }
        return doc
    }

    private func start(_ args: [String], profile: Bool = true) {
        app?.terminate()
        app = XCUIApplication()
        var a = ["-dashtanToday", Self.today] + args
        if setup == "bigtext" { a += ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"] }
        app.launchArguments = a
        let data = try! JSONSerialization.data(withJSONObject: ["_rev": 1, "doc": tourVault(profile: profile)])
        app.launchEnvironment["DASHTAN_UITEST_VAULT"] = String(decoding: data, as: UTF8.self)
        app.launch()
        if profile { _ = headerButton("settings").waitForExistence(timeout: 40) }
        sleep(3)   // the Debug build redraws about a second after launch, and sheets slide in
    }

    private func write(_ name: String, _ png: Data) {
        try? png.write(to: outDir.appendingPathComponent("\(name).png"))
    }

    /// The frame, then swipe up and capture again until nothing moves (or `pages` frames).
    private func shoot(_ name: String, pages: Int = 6) {
        var last = XCUIScreen.main.screenshot().pngRepresentation
        write("\(name)-1", last)
        guard pages > 1 else { return }
        for i in 2...pages {
            let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.78))
            from.press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.28)))
            sleep(2)
            let now = XCUIScreen.main.screenshot().pngRepresentation
            if now == last { return }
            write("\(name)-\(i)", now); last = now
        }
    }

    private func tapLabelled(_ text: String, scrolls: Int = 6) -> Bool {
        let e = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", text)).firstMatch
        var n = 0
        while (!e.exists || !e.isHittable) && n < scrolls {
            let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.75))
            from.press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.4)))
            sleep(1); n += 1
        }
        guard e.exists && e.isHittable else { return false }
        e.tap(); sleep(2)
        return true
    }

    // MARK: The screens

    func test01Tabs() {
        for tab in ["calendar", "insights", "data", "games", "screening"] {
            start(["-dashtanOpenTab", tab]); shoot("tab-\(tab)", pages: 10)
        }
    }

    func test02Analysis() {
        start(["-dashtanOpenTab", "insights"])
        if tapLabelled(W("insights.fullAnalysis.title"), scrolls: 8) { shoot("analysis", pages: 12) } else { write("analysis-NOT-FOUND", XCUIScreen.main.screenshot().pngRepresentation) }
    }

    func test03HeaderPages() {
        for p in ["settings", "notifications", "report", "doctor", "tests", "breastcheck"] {
            start(["-dashtanOpenPage", p]); shoot("page-\(p)", pages: 10)
        }
    }

    func test04SettingsRows() {
        let rows = ["language": "settings.language.label", "profile": "settings.profileRow.label", "device": "dataTab.overview.title",
                    "notif": "settings.notifRow.label", "lock": "settings.lockRow.label", "privacy": "settings.privacyRow.label"]
        for (id, key) in rows.sorted(by: { $0.key < $1.key }) {
            start(["-dashtanOpenPage", "settings"])
            if tapLabelled(W(key)) { shoot("settings-\(id)", pages: 8) } else { write("settings-\(id)-NOT-FOUND", XCUIScreen.main.screenshot().pngRepresentation) }
        }
    }

    func test05Games() {
        for g in ["breathing", "yoga", "grounding", "listen", "versus", "simon", "memory"] {
            start(["-dashtanOpenGame", g]); shoot("game-\(g)", pages: 4)
        }
    }

    func test06Screening() {
        for n in 0..<16 {
            start(["-dashtanOpenTab", "screening", "-dashtanOpenTool", String(n)]); shoot("tool-\(n)", pages: 3)
        }
    }

    func test07DaySheet() {
        start(["-dashtanOpenDay", "-dashtanSheetLarge"]); shoot("day-fastlog", pages: 4)
        for row in ["clinical", "bleed", "discharge", "energy", "symptoms", "sex"] {
            start(["-dashtanOpenDay", "-dashtanSheetLarge", "-dashtanOpenRow", row]); shoot("day-\(row)", pages: 8)
        }
    }

    func test08Wiki() {
        start(["-dashtanOpenWiki"]); shoot("wiki-search", pages: 3)
        start(["-dashtanOpenWiki", "menopause"]); shoot("wiki-article", pages: 6)
    }

    func test09Onboarding() {
        start([], profile: false)
        _ = app.buttons[W("onboarding.footer.nextButton")].waitForExistence(timeout: 40)
        sleep(2)
        write("onboarding-0", XCUIScreen.main.screenshot().pngRepresentation)
        // A life stage auto-advances; then «بعدی», or the last-period skip, step by step. Never «شروع».
        _ = tapLabelled(W("lifeStageOption.reproductive.label"), scrolls: 3)
        for i in 1...9 {
            write("onboarding-\(i)", XCUIScreen.main.screenshot().pngRepresentation)
            let next = app.buttons[W("onboarding.footer.nextButton")]
            let skip = app.buttons[W("onboarding.lastPeriod.skipButton")]
            if skip.exists && skip.isHittable { skip.tap() } else if next.exists && next.isEnabled { next.tap() } else if !tapLabelled(W("onboarding.footer.nextButton"), scrolls: 3) { break }
            sleep(2)
        }
    }
}
