import SwiftUI

/*
 * Narengi on screen (the iOS parity audit batch A, 2026-12-04): the port of android-native ui/NarengiMascot.kt, itself
 * the port of src/NarengiMascot.jsx and the .narengi / .nr-* rules in index.css. The rules (state, look, tap steps,
 * log reaction) are NotificationsAndWidgets section 3, held to the PWA by NarengiGoldenTests; this file is only
 * timing and motion. Decorative: hidden from VoiceOver, nothing to translate.
 *
 * - A2 tap sequence: taps 1–2 react standing (jump, wiggle; a yawn at night), tap 3 sits her down, tap 4 goes
 *   deadpan (not on comfort, rest or night), then she gets up. A pause of TAP_RUN_GAP_MS while she stands starts
 *   a new run; taps during a pose change wait, taps on the deadpan do nothing.
 * - A3 logging today while she is on screen plays a reaction that fits the day (cheer, nod, or a peek at night).
 * - A4 an idle bob (or a slower breath on comfort, rest, night and evening), none on the deadpan; a blink on looks
 *   with a blink frame every BLINK_EVERY_MS, never during a reaction or a pose, nor while the app is not in front.
 * - A5 reduced motion (Settings › Accessibility › Motion): nothing moves and nothing blinks, and a pose swaps at
 *   once; the sequence itself still works, as in the PWA (index.css l.1618) and Android.
 *
 * Every piece of state is keyed on (look, state): a new day, a log or decoy changes the look and drops whatever she
 * was doing, so a seated drawing of a decoy-hidden look can never outlive decoy. No @State (AGENTS.md: it is a macro
 * the Command Line Tools cannot build); the state lives in NarengiMascotModel.
 */

// MARK: - Motion (index.css @keyframes nr-*, one to one)

/// CSS `cubic-bezier(x1, y1, x2, y2)`: the eased progress at `x`.
struct NarengiEasing: Sendable {
    let x1: Double, y1: Double, x2: Double, y2: Double
    static let linear = NarengiEasing(x1: 0, y1: 0, x2: 1, y2: 1)
    static let spring = NarengiEasing(x1: 0.3, y1: 1.4, x2: 0.5, y2: 1)
    static let easeInOut = NarengiEasing(x1: 0.42, y1: 0, x2: 0.58, y2: 1)
    static let easeOut = NarengiEasing(x1: 0, y1: 0, x2: 0.58, y2: 1)

    func callAsFunction(_ x: Double) -> Double {
        if x <= 0 { return 0 }
        if x >= 1 { return 1 }
        func bez(_ t: Double, _ a: Double, _ b: Double) -> Double { 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t }
        var lo = 0.0, hi = 1.0, t = x
        for _ in 0..<30 { // x(t) is monotonic for 0 ≤ x1, x2 ≤ 1: bisection always converges
            let v = bez(t, x1, x2)
            if abs(v - x) < 1e-6 { break }
            if v < x { lo = t } else { hi = t }
            t = (lo + hi) / 2
        }
        return bez(t, y1, y2)
    }
}

/// A keyframe: a fraction of the run and the transform there (translateY in points, scale, rotate in degrees).
struct NarengiFrame: Equatable, Sendable {
    var at: Double = 0, dy: Double = 0, sx: Double = 1, sy: Double = 1, rot: Double = 0
    static let rest = NarengiFrame()
}

struct NarengiMotion: Sendable {
    let ms: Double
    let easing: NarengiEasing
    let frames: [NarengiFrame]

    /// The transform at `t` (0…1), each segment eased on its own, as a CSS animation does.
    func at(_ t: Double) -> NarengiFrame {
        let i = min(max((frames.lastIndex { $0.at <= t } ?? 0), 0), frames.count - 2)
        let a = frames[i], b = frames[i + 1]
        let k = easing(min(max((t - a.at) / (b.at - a.at), 0), 1))
        func mix(_ x: Double, _ y: Double) -> Double { x + (y - x) * k }
        return NarengiFrame(at: t, dy: mix(a.dy, b.dy), sx: mix(a.sx, b.sx), sy: mix(a.sy, b.sy), rot: mix(a.rot, b.rot))
    }

    static let all: [String: NarengiMotion] = {
        typealias F = NarengiFrame
        let r = F.rest
        return [
            "cheer": .init(ms: 1200, easing: .spring, frames: [r, F(at: 0.2, dy: -12, sx: 1.04, sy: 1.04), F(at: 0.4), F(at: 0.55, dy: -6), F(at: 0.7), F(at: 1)]),
            "jump": .init(ms: 800, easing: .spring, frames: [r, F(at: 0.15, sx: 1.06, sy: 0.92), F(at: 0.45, dy: -12), F(at: 0.75, sx: 1.04, sy: 0.96), F(at: 1)]),
            "wiggle": .init(ms: 800, easing: .easeInOut, frames: [r, F(at: 0.2, rot: -6), F(at: 0.4, rot: 5), F(at: 0.6, rot: -3), F(at: 0.8, rot: 2), F(at: 1)]),
            "nod": .init(ms: 1100, easing: .easeInOut, frames: [r, F(at: 0.25, dy: 2, rot: -1.5), F(at: 0.45), F(at: 0.65, dy: 2, rot: -1.5), F(at: 1)]),
            "yawn": .init(ms: 1200, easing: .easeInOut, frames: [r, F(at: 0.45, sx: 0.98, sy: 1.04), F(at: 0.7, sx: 1.01, sy: 0.99), F(at: 1)]),
            "peek": .init(ms: 1200, easing: .easeInOut, frames: [r, F(at: 0.3, dy: -4), F(at: 0.7, dy: -4), F(at: 1)]),
            "sit": .init(ms: 300, easing: .easeOut, frames: [r, F(at: 0.3, dy: 4, sx: 1.04, sy: 0.9), F(at: 0.62, sx: 0.99, sy: 1.03), F(at: 1)]),
            "stand": .init(ms: 300, easing: .easeOut, frames: [r, F(at: 0.3, dy: -5, sx: 0.97, sy: 1.05), F(at: 0.65, sx: 1.02, sy: 0.97), F(at: 1)]),
            "deadpan": .init(ms: 300, easing: .linear, frames: [r, F(at: 0.3, dy: 1, sy: 0.98), F(at: 1)]),
        ]
    }()
    static let bob = NarengiMotion(ms: 3200, easing: .easeInOut, frames: [.rest, NarengiFrame(at: 0.5, dy: -2), NarengiFrame(at: 1)])
    static let breathe = NarengiMotion(ms: 4800, easing: .easeInOut, frames: [.rest, NarengiFrame(at: 0.5, sx: 1.015, sy: 0.985), NarengiFrame(at: 1)])
    static let breathingStates: Set<String> = ["rest", "night", "comfort", "evening"]
}

// MARK: - The drawing

/// One look in the current theme; an empty frame of the same size if it has no drawing. The look is the
/// accessibility value so the UI tests can read which drawing is up (the element itself stays hidden from
/// VoiceOver outside them: UITestLaunchHooks.exposeDecorations).
struct NarengiDrawing: View {
    let look: String
    var height: CGFloat = 112
    var identifier = "narengi"
    @Environment(\.dashtanColors) private var c

    var body: some View {
        Group {
            if let name = NarengiAssets.name(theme: c.isDark ? "dark" : "light", look: look) {
                Image(name).resizable().scaledToFit()
            } else {
                Color.clear
            }
        }
        .frame(width: height * CGFloat(NarengiAssets.aspect), height: height)
        .narengiDecorative(identifier: identifier, look: look)
    }
}

extension View {
    /// Decorative, as the PWA's aria-hidden figure: hidden from VoiceOver, except under the DEBUG UI-test flag.
    func narengiDecorative(identifier: String, look: String) -> some View {
        #if DEBUG
        let exposed = UITestLaunchHooks.exposeDecorations
        #else
        let exposed = false
        #endif
        return self.accessibilityElement(children: .ignore)
            .accessibilityIdentifier(identifier).accessibilityValue(look)
            .accessibilityHidden(!exposed)
    }
}

/// StillCharacter: one look, no state, no taps, no motion. Decorative; never next to clinical content.
struct NarengiStill: View {
    let look: String
    var height: CGFloat = 112
    var body: some View { NarengiDrawing(look: look, height: height, identifier: "narengi-still") }
}

// MARK: - The Calendar header mascot

@MainActor final class NarengiMascotModel: ObservableObject {
    struct Shown: Equatable { var look: String; var pose: String }
    struct Burst: Equatable { let name: String; let n: Int; let start: Date }

    @Published private(set) var shown = Shown(look: "", pose: "stand")
    @Published private(set) var burst: Burst? = nil
    @Published private(set) var blinkOn = false
    private(set) var key = ""
    private(set) var state = ""
    private(set) var dayLook = ""
    private(set) var idleStart = Date()
    var reduced = false
    var active = true

    private var taps = 0
    private var last = Date.distantPast
    private var busy = false // a pose change is playing: taps wait
    private var burstCount = 0
    private var timers: [Task<Void, Never>] = []
    private var hold: Task<Void, Never>? = nil
    private var reaction: Task<Void, Never>? = nil
    private var blink: Task<Void, Never>? = nil
    private var wasLogged: Bool? = nil

    static let reactionMs = 1200, poseSwapMs = 90, poseMs = 300

    /// Follow the day: a new (look, state) drops whatever she was doing. Idempotent.
    func sync(look: String, state: String) {
        let k = "\(look)|\(state)"
        if k != key {
            cancelAll()
            key = k; dayLook = look; self.state = state
            shown = Shown(look: look, pose: "stand"); burst = nil; blinkOn = false
            idleStart = Date()
        }
        startBlink()
    }

    func stop() { cancelAll(); blink?.cancel(); blink = nil; blinkOn = false }

    private func cancelAll() {
        timers.forEach { $0.cancel() }; timers.removeAll()
        hold?.cancel(); reaction?.cancel()
        busy = false; taps = 0; last = .distantPast
    }

    private func after(_ ms: Int, _ block: @escaping @MainActor () -> Void) -> Task<Void, Never> {
        Task { @MainActor in
            if ms > 0 { try? await Task.sleep(nanoseconds: UInt64(ms) * 1_000_000) }
            if !Task.isCancelled { block() }
        }
    }

    private func play(_ name: String) {
        burstCount += 1
        let b = Burst(name: name, n: burstCount, start: Date())
        burst = b
        reaction?.cancel()
        reaction = after(Self.reactionMs) { [weak self] in if self?.burst == b { self?.burst = nil } }
    }

    private func changePose(_ look: String, _ pose: String, then: @escaping @MainActor () -> Void) {
        busy = true
        reaction?.cancel()
        burstCount += 1
        burst = Burst(name: pose, n: burstCount, start: Date())
        timers.append(after(reduced ? 0 : Self.poseSwapMs) { [weak self] in self?.shown = Shown(look: look, pose: pose) })
        timers.append(after(reduced ? 0 : Self.poseMs) { [weak self] in
            guard let self else { return }
            self.burst = nil; self.busy = false; then()
        })
    }

    private func holdFor(_ ms: Int, then: @escaping @MainActor () -> Void) { hold?.cancel(); hold = after(ms, then) }

    private func standUp() { changePose(dayLook, "stand") { [weak self] in self?.taps = 0; self?.last = .distantPast } }

    func onTap() {
        guard !key.isEmpty, !busy, shown.pose != "deadpan" else { return } // the deadpan ignores you; that is the joke
        let now = Date()
        if shown.pose == "stand", now.timeIntervalSince(last) * 1000 > Double(NarengiLooks.TAP_RUN_GAP_MS) { taps = 0 }
        last = now
        taps += 1
        let look: String, pose: String, holdMs: Int
        switch NotificationsAndWidgets.narengiTapStep(state, dayLook, taps) {
        case .stand(let r): play(r); return
        case .sit(let l): (look, pose, holdMs) = (l, "sit", NarengiLooks.SIT_HOLD_MS)
        case .deadpan(let l): (look, pose, holdMs) = (l, "deadpan", NarengiLooks.DEADPAN_HOLD_MS)
        }
        if look == shown.look { holdFor(NarengiLooks.SIT_HOLD_MS) { [weak self] in self?.standUp() }; return } // seated, no deadpan today
        hold?.cancel()
        changePose(look, pose) { [weak self] in self?.holdFor(holdMs) { self?.standUp() } }
    }

    /// The log reaction: keyed on today going from not logged to logged, not on a state change, so a log at
    /// night (whose state never changes) is seen too. A log outranks a tap sequence.
    func logged(_ isLogged: Bool, look: String, state: String) {
        sync(look: look, state: state)
        let was = wasLogged
        wasLogged = isLogged
        guard let was, let r = NotificationsAndWidgets.narengiLogReaction(wasLogged: was, isLogged: isLogged, state: state) else { return }
        cancelAll()
        shown = Shown(look: dayLook, pose: "stand")
        play(r)
    }

    private func startBlink() {
        guard blink == nil else { return }
        blink = Task { @MainActor [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: UInt64(NarengiLooks.BLINK_EVERY_MS) * 1_000_000)
                guard let self, !Task.isCancelled else { return }
                if self.reduced || !self.active || NarengiLooks.blinkLooks[self.dayLook] == nil { continue }
                self.blinkOn = true
                try? await Task.sleep(nanoseconds: UInt64(NarengiLooks.BLINK_MS) * 1_000_000)
                self.blinkOn = false
            }
        }
    }

    /// The drawing to show now: the blink frame while blinking on her day look, outside a reaction or a pose.
    var drawnLook: String {
        if blinkOn, !reduced, burst == nil, shown.look == dayLook, let b = NarengiLooks.blinkLooks[dayLook] { return b }
        return shown.look
    }

    /// The transform at `date`: the burst's keyframes while one plays, otherwise the idle loop; none when reduced.
    func frame(at date: Date) -> NarengiFrame {
        if reduced { return .rest }
        if let b = burst, let m = NarengiMotion.all[b.name] {
            return m.at(min(date.timeIntervalSince(b.start) * 1000 / m.ms, 1))
        }
        if shown.pose == "deadpan" { return .rest }
        let idle = NarengiMotion.breathingStates.contains(state) ? NarengiMotion.breathe : NarengiMotion.bob
        let t = (date.timeIntervalSince(idleStart) * 1000).truncatingRemainder(dividingBy: idle.ms) / idle.ms
        return idle.at(t)
    }
}

/// `.narengi-tap:active`: press feedback on the button, apart from the figure's own motion; none when reduced.
private struct NarengiPressStyle: ButtonStyle {
    let reduced: Bool
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(x: configuration.isPressed && !reduced ? 0.96 : 1, y: configuration.isPressed && !reduced ? 0.92 : 1, anchor: .bottom)
            .animation(reduced ? nil : .easeOut(duration: 0.08), value: configuration.isPressed)
    }
}

/// The Calendar header mascot. `look` and `state` are NotificationsAndWidgets.narengiDisplay's; `logged` is whether
/// today is logged (for the one-off reaction when she logs while Narengi is on screen).
struct NarengiMascot: View {
    let look: String
    let state: String
    let logged: Bool
    var height: CGFloat = 112
    @StateObject private var model = NarengiMascotModel()
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        // Before the first sync the model has no day yet: draw the day's look standing.
        let synced = model.key == "\(look)|\(state)"
        Button(action: model.onTap) {
            TimelineView(.animation(minimumInterval: 1.0 / 60, paused: reduceMotion)) { ctx in
                let f = synced ? model.frame(at: ctx.date) : .rest
                NarengiDrawing(look: synced ? model.drawnLook : look, height: height)
                    .scaleEffect(x: f.sx, y: f.sy, anchor: .bottom)
                    .rotationEffect(.degrees(f.rot), anchor: .bottom)
                    .offset(y: f.dy)
            }
        }
        .buttonStyle(NarengiPressStyle(reduced: reduceMotion))
        .narengiDecorative(identifier: "narengi-mascot", look: synced ? model.drawnLook : look)
        .onAppear {
            model.reduced = reduceMotion
            model.active = scenePhase == .active
            model.sync(look: look, state: state)
            model.logged(logged, look: look, state: state)
        }
        .onDisappear { model.stop() }
        .onChange(of: "\(look)|\(state)") { _, _ in model.sync(look: look, state: state) }
        .onChange(of: logged) { _, now in model.logged(now, look: look, state: state) }
        .onChange(of: reduceMotion) { _, r in model.reduced = r }
        .onChange(of: scenePhase) { _, p in model.active = p == .active }
    }
}
