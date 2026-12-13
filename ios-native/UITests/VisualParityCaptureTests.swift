import XCTest

/// The iOS side of `scripts/visual-parity.mjs` for the states no launch argument reaches (docs/VISUAL_PARITY.md,
/// "iOS"): the PIN entry, the dialogs, the tours, the pages two taps deep, the first run and the home-screen widgets.
/// The script writes the resolved states to a JSON file and runs this test; each state is launched on its own seeded
/// vault and its `steps` are replayed by the words she sees, as ScreenTourTests and BatchYTests drive the app, then
/// the screen is written to `<out>/<id>.png`. A state that cannot be finished leaves `<out>/<id>.error.txt` (and the
/// screen it stopped on as `<id>.stopped.png`) and the run goes on to the next. It asserts nothing about the
/// screens: a row in the gaps docs is a person's judgement on the composites.
///
/// SKIPPED unless `DASHTAN_VP_STATES` (the JSON file) and `DASHTAN_VP_OUT` are set; the script passes them as
/// `TEST_RUNNER_DASHTAN_VP_*`. Run it through the script, on "Dashtan Audit":
///
///     node scripts/visual-parity.mjs --skip-pwa --skip-android
///
/// Each state, as the script writes it: `id`, `args` (launch arguments, `-dashtanToday` first), `vault` (the
/// `primary.json` document, or null for a first run), `locale`, `widget` (null, or quicklog | cycle | mascot),
/// `pages` (optional: frames to scroll through below the first, for the script's --ios-scroll) and
/// `steps`, each one of `{tap, label, nth?, prefix?, optional?, params?}`, `{type, field?}`,
/// `{waitFor, label, prefix?}`, `{wait}` (ms) or `{day, monthsBack}`. `tap`/`waitFor` carry the i18n KEY; the words
/// are read from the app's own bundle (`Dashtan/Resources/i18n/<locale>.json`), the script's `label` only when the
/// key is missing there.
final class VisualParityCaptureTests: DashtanUITestCase {
    private var outDir: URL!
    private var states: [[String: Any]] = []
    private var words: [String: [String: String]] = [:]

    override func setUpWithError() throws {
        try super.setUpWithError()
        let env = ProcessInfo.processInfo.environment
        guard let path = env["DASHTAN_VP_STATES"], !path.isEmpty, let out = env["DASHTAN_VP_OUT"], !out.isEmpty else {
            throw XCTSkip("the visual-parity capture runs only from scripts/visual-parity.mjs (DASHTAN_VP_STATES, DASHTAN_VP_OUT)")
        }
        continueAfterFailure = true
        outDir = URL(fileURLWithPath: out)
        try FileManager.default.createDirectory(at: outDir, withIntermediateDirectories: true)
        let data = try Data(contentsOf: URL(fileURLWithPath: path))
        states = try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [[String: Any]], "\(path) is not a JSON array")
    }

    private static let sourceRoot = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()

    /// The app's words for `locale`, read from the source tree (the runner shares the Mac's file system).
    private func words(_ locale: String) -> [String: String] {
        if let w = words[locale] { return w }
        let url = Self.sourceRoot.appendingPathComponent("Dashtan/Resources/i18n/\(locale).json")
        let w = (try? JSONSerialization.jsonObject(with: Data(contentsOf: url))) as? [String: String] ?? [:]
        words[locale] = w
        return w
    }

    /// The words for a step's key, its `{name}` placeholders filled from `params` (digits as the script passed them).
    private func text(_ step: [String: Any], _ kind: String, _ locale: String) -> String {
        let key = step[kind] as? String ?? ""
        guard var s = words(locale)[key] else { return step["label"] as? String ?? key }
        for (k, v) in step["params"] as? [String: Any] ?? [:] { s = s.replacingOccurrences(of: "{\(k)}", with: "\(v)") }
        return s
    }

    // MARK: The run

    func testCaptureStates() {
        XCTAssertFalse(states.isEmpty, "no states to capture")
        for state in states {
            let id = state["id"] as? String ?? "?"
            for f in ["\(id).png", "\(id).error.txt", "\(id).stopped.png"] + (2...12).map({ "\(id)-\($0).png" }) { try? FileManager.default.removeItem(at: outDir.appendingPathComponent(f)) }
            do {
                if let widget = state["widget"] as? String { try captureWidget(state, widget) } else { try capture(state) }
                NSLog("DASHTAN-VP captured %@", id)
            } catch {
                NSLog("DASHTAN-VP %@ failed: %@", id, "\(error)")
                try? "\(error)\n".write(to: outDir.appendingPathComponent("\(id).error.txt"), atomically: true, encoding: .utf8)
                try? XCUIScreen.main.screenshot().pngRepresentation.write(to: outDir.appendingPathComponent("\(id).stopped.png"))
                if state["widget"] is String { XCUIDevice.shared.press(.home); sleep(1); XCUIDevice.shared.press(.home) }   // out of the gallery
            }
            app?.terminate()
        }
    }

    private struct StepFailure: Error, CustomStringConvertible {
        let description: String
        init(_ d: String) { description = d }
    }

    private func start(_ state: [String: Any]) throws {
        app?.terminate()
        app = XCUIApplication()
        app.launchArguments = state["args"] as? [String] ?? ["-dashtanToday", Self.today]
        if let vault = state["vault"] as? [String: Any] {
            let data = try JSONSerialization.data(withJSONObject: vault)
            app.launchEnvironment["DASHTAN_UITEST_VAULT"] = String(decoding: data, as: UTF8.self)
        } else {
            app.launchEnvironment["DASHTAN_UITEST_VAULT"] = ""   // a first install (UITestLaunchHooks)
        }
        app.launch()
        if state["vault"] is [String: Any] {
            guard headerButton("settings").waitForExistence(timeout: 40) else { throw StepFailure("the app did not reach its tabs") }
        }
        sleep(3)   // the Debug build redraws about a second after launch
    }

    private func capture(_ state: [String: Any]) throws {
        try start(state)
        let locale = state["locale"] as? String ?? "fa"
        for (i, step) in (state["steps"] as? [[String: Any]] ?? []).enumerated() {
            do { try run(step, locale) } catch { throw StepFailure("step \(i + 1) \(step): \(error)") }
        }
        sleep(2)   // sheets and drawers slide in
        let id = state["id"] as? String ?? "?"
        var last = XCUIScreen.main.screenshot().pngRepresentation
        try last.write(to: outDir.appendingPathComponent("\(id).png"))
        // `pages` > 1 (the script's --ios-scroll): what lies below the first screen, as ScreenTourTests scrolls,
        // until nothing moves. `<id>-2.png`, `<id>-3.png`…
        let pages = state["pages"] as? Int ?? 1
        guard pages > 1 else { return }
        for i in 2...pages {
            let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.78))
            from.press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.28)))
            sleep(2)
            let now = XCUIScreen.main.screenshot().pngRepresentation
            if now == last { return }
            try now.write(to: outDir.appendingPathComponent("\(id)-\(i).png")); last = now
        }
    }

    // MARK: Steps

    private func run(_ step: [String: Any], _ locale: String) throws {
        if step["tap"] != nil {
            let words = text(step, "tap", locale)
            guard let e = find(words, nth: step["nth"] as? Int ?? 0, prefix: step["prefix"] as? Bool == true) else {
                if step["optional"] as? Bool == true { return }
                throw StepFailure("nothing hittable labelled «\(words)»")
            }
            e.tap()
        } else if let typed = step["type"] as? String {
            let n = step["field"] as? Int ?? 0
            let fields = app.descendants(matching: .any).matching(NSPredicate(format: "elementType == %d OR elementType == %d OR elementType == %d",
                XCUIElement.ElementType.secureTextField.rawValue, XCUIElement.ElementType.textField.rawValue, XCUIElement.ElementType.textView.rawValue))
            let field = fields.element(boundBy: n)
            guard field.waitForExistence(timeout: 10) else { throw StepFailure("no text field #\(n)") }
            type(typed, into: field)
        } else if step["waitFor"] != nil {
            let words = text(step, "waitFor", locale)
            let end = Date().addingTimeInterval(60)
            while Date() < end {
                if matches(words, prefix: step["prefix"] as? Bool == true).allElementsBoundByIndex.contains(where: { $0.exists }) { break }
                sleep(1)
            }
            if Date() >= end { throw StepFailure("«\(words)» never appeared") }
        } else if let ms = step["wait"] as? Int {
            usleep(useconds_t(ms) * 1000)
        } else if let iso = step["day"] as? String {
            for _ in 0..<(step["monthsBack"] as? Int ?? 0) {
                guard let prev = find(words(locale)["calendar.nav.prevMonth"] ?? "", nth: 0, prefix: false) else { throw StepFailure("no previous-month button") }
                prev.tap(); sleep(1)
            }
            let cell = app.buttons.matching(NSPredicate(format: "identifier == %@", "calendar.day.\(iso)")).firstMatch
            guard cell.waitForExistence(timeout: 10) else { throw StepFailure("no calendar cell for \(iso)") }
            cell.tap()
        } else if step["pick"] != nil {
            // A date picker's select (`MenuField`, labelled "<aria>: <shown>"): open its menu, then choose the option
            // drawn as the number in her digits (the script passes `optionLabel`).
            let words = text(step, "pick", locale)
            // SwiftUI's interpolated label wraps each part in bidi isolates (U+2068 … U+2069): «⁨روز⁩: ⁨—⁩». Compare
            // without them, as she reads it.
            let isolates = CharacterSet(charactersIn: "\u{2066}\u{2067}\u{2068}\u{2069}")
            let bare = { (l: String) in String(l.unicodeScalars.filter { !isolates.contains($0) }) }
            guard let field = app.buttons.allElementsBoundByIndex.first(where: { bare($0.label).hasPrefix("\(words):") && $0.isHittable }) else {
                throw StepFailure("no select labelled «\(words): …»")
            }
            field.tap()
            let option = step["optionLabel"] as? String ?? "\(step["option"] ?? "")"
            sleep(1)  // the system menu animates in
            let row = app.descendants(matching: .any).allElementsBoundByIndex.last { bare($0.label) == option && $0.isHittable }
            guard let row else { throw StepFailure("no option «\(option)» in «\(words)»") }
            row.tap()
        } else {
            throw StepFailure("unknown step")
        }
        usleep(800_000)
    }

    private func matches(_ words: String, prefix: Bool) -> XCUIElementQuery {
        app.descendants(matching: .any).matching(NSPredicate(format: prefix ? "label BEGINSWITH %@" : "label == %@", words))
    }

    /// The element labelled `words` to tap (one per place on screen: a button and the text inside it are one match),
    /// scrolling down the page up to four times to bring it into reach, as she would. `nth` 0 is the first HITTABLE
    /// match. A higher `nth` counts by LAYER, as the PWA driver and Android's tree order do: covered matches first
    /// (top to bottom), hittable ones after. «ذخیره» in a confirm drawer is the second: the panel's under the
    /// drawer's dim is no longer hittable.
    private func find(_ words: String, nth: Int, prefix: Bool) -> XCUIElement? {
        for attempt in 0...4 {
            var seen: [CGRect] = []
            var hits: [XCUIElement] = []
            let all = matches(words, prefix: prefix).allElementsBoundByIndex.filter { $0.exists && !$0.frame.isEmpty }
            let pool = nth == 0 ? all.filter { $0.isHittable }
                : all.map { ($0, $0.isHittable) }.sorted { ($0.1 ? 1 : 0, $0.0.frame.minY) < ($1.1 ? 1 : 0, $1.0.frame.minY) }.map(\.0)
            for e in pool {
                let f = e.frame
                if seen.contains(where: { $0.intersects(f) && ($0.contains(f) || f.contains($0)) }) { continue }
                seen.append(f); hits.append(e)
            }
            if hits.count > nth, hits[nth].isHittable { return hits[nth] }
            if attempt < 4 {
                let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.72))
                from.press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.4)))
                sleep(1)
            }
        }
        return nil
    }

    // MARK: Widgets

    /// The widget's name in the gallery, in the simulator's own language (DashtanWidget/<lang>.lproj).
    private func galleryName(_ widget: String) -> String {
        let key = ["quicklog": "widget.quickLog.name", "cycle": "widget.cycle.name", "mascot": "widget.mascot.name"][widget] ?? widget
        let lang = (Locale.preferredLanguages.first ?? "en").components(separatedBy: "-").first ?? "en"
        for l in [lang, "en"] {
            let url = Self.sourceRoot.appendingPathComponent("DashtanWidget/\(l).lproj/Localizable.strings")
            if let d = try? Data(contentsOf: url),
               let dict = try? PropertyListSerialization.propertyList(from: d, format: nil) as? [String: String],
               let name = dict[key] { return name }
        }
        return key
    }

    /// Launches the app on the state's vault (so the App Group file the widget reads is written), goes home, adds the
    /// widget through SpringBoard's own gallery, photographs the home screen and takes the widget off again.
    private func captureWidget(_ state: [String: Any], _ widget: String) throws {
        try start(state)
        sleep(2)
        XCUIDevice.shared.press(.home)
        sleep(2)
        let sb = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        // Long-press an empty spot of the home screen: the icons jiggle and «Edit» appears.
        sb.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.6)).press(forDuration: 1.6)
        sleep(1)
        let edit = sb.buttons["Edit"]
        if edit.waitForExistence(timeout: 5) {
            edit.tap()
            let add = sb.buttons["Add Widget"]
            guard add.waitForExistence(timeout: 5) else { throw StepFailure("SpringBoard showed no «Add Widget»") }
            add.tap()
        } else {
            let plus = sb.buttons["Add Widget"]
            guard plus.waitForExistence(timeout: 5) else { throw StepFailure("SpringBoard showed neither «Edit» nor «Add Widget»") }
            plus.tap()
        }
        sleep(2)
        let search = sb.searchFields.firstMatch
        guard search.waitForExistence(timeout: 8) else { throw StepFailure("no search field in the widget gallery") }
        search.tap()
        search.typeText("دشتان")
        sleep(2)
        let appRow = sb.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "دشتان"))
            .allElementsBoundByIndex.first(where: { $0.isHittable && $0.elementType != .searchField })
        guard let row = appRow else { throw StepFailure("the gallery did not list the app") }
        row.tap()
        sleep(2)
        // The app's page: swipe through its widgets until the name is on screen, then «Add Widget».
        let name = galleryName(widget)
        let title = sb.staticTexts[name]
        var swipes = 0
        // One page per widget kind, side by side (the simulator runs SpringBoard in English, left to right).
        while !(title.exists && title.isHittable) && swipes < 6 { sb.swipeLeft(); sleep(1); swipes += 1 }
        guard title.exists else { throw StepFailure("the gallery has no widget named «\(name)»") }
        // The page's button is «⊕ Add Widget»: its label may carry the glyph, so match on the words.
        let addWidget = sb.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "Add Widget")).allElementsBoundByIndex
            .filter { $0.isHittable }.max(by: { $0.frame.minY < $1.frame.minY })
        guard let addButton = addWidget else { throw StepFailure("no «Add Widget» on the widget's page") }
        addButton.tap()
        sleep(2)
        let done = sb.buttons["Done"]
        if done.waitForExistence(timeout: 4) { done.tap() } else { XCUIDevice.shared.press(.home) }
        sleep(4)   // the timeline's first entry
        try XCUIScreen.main.screenshot().pngRepresentation.write(to: outDir.appendingPathComponent("\(state["id"] as? String ?? "?").png"))
        removeWidget(sb, name)
    }

    /// Takes the widget off the home screen again, so the next capture starts from the same page. Best effort.
    private func removeWidget(_ sb: XCUIApplication, _ name: String) {
        let w = sb.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@ OR label CONTAINS %@", "دشتان", name)).firstMatch
        guard w.waitForExistence(timeout: 3) else { return }
        w.press(forDuration: 1.6)
        let remove = sb.buttons["Remove Widget"]
        guard remove.waitForExistence(timeout: 4) else { XCUIDevice.shared.press(.home); return }
        remove.tap()
        let confirm = sb.buttons["Remove"]
        if confirm.waitForExistence(timeout: 4) { confirm.tap() }
        sleep(1)
        XCUIDevice.shared.press(.home)
    }
}
