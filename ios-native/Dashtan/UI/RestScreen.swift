import SwiftUI
import AVFoundation
#if canImport(UIKit)
import UIKit
#endif

private let almond = Color(red: 0xED / 255, green: 0xDC / 255, blue: 0xC6 / 255)
private let simonBlue = Color(red: 0x2F / 255, green: 0x68 / 255, blue: 0xFA / 255)
private let simonGrey = Color(red: 0xD9 / 255, green: 0xD9 / 255, blue: 0xD9 / 255)
private let ink = Color(red: 0x14 / 255, green: 0x14 / 255, blue: 0x14 / 255)

private func digits(_ n: Int) -> String { LocaleDigits.toLocaleDigits(String(n), locale: I18n.locale) }

/// A file the Rest tab ships in Resources/games (scripts/native-games.mjs).
private func gamesResource(_ name: String, _ ext: String) -> URL? {
    Bundle.main.url(forResource: name, withExtension: ext, subdirectory: "games")
}

// MARK: - Audio (AmbientPlayer.jsx useAmbientSound; SimonGame.jsx tones)

/// The Listen page's engine. Owned by the Rest screen, not the Listen page, so sound keeps playing while
/// she opens another activity and stops when she leaves the tab. Rain, waves and piano are the PWA's
/// public-domain recordings; noise is synthesized from the ported softNoise generator, as in the PWA.
@MainActor final class AmbientSound: ObservableObject {
    @Published private(set) var playing = false
    private var player: AVAudioPlayer?
    private let engine = AVAudioEngine()
    private let noiseNode = AVAudioPlayerNode()
    private var volume: Float = 0.6
    private static let noiseRate = 22_050.0

    init() {
        engine.attach(noiseNode)
        let format = AVAudioFormat(standardFormatWithSampleRate: Self.noiseRate, channels: 1)
        engine.connect(noiseNode, to: engine.mainMixerNode, format: format)
    }

    func play(_ id: String) {
        stop()
        #if os(iOS)
        // iOS routes audio through a session; macOS (where `swift build` compiles this) has none.
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default, options: [.mixWithOthers])
        try? AVAudioSession.sharedInstance().setActive(true)
        #endif
        if id == "noise" { playNoise() } else { playRecording(id) }
        playing = true
    }

    private func playRecording(_ id: String) {
        guard let url = gamesResource("ambient-\(id)", "mp3"), let p = try? AVAudioPlayer(contentsOf: url) else { return }
        p.numberOfLoops = -1
        p.volume = volume
        p.play()
        player = p
    }

    private func playNoise() {
        let samples = BreastCheckTwinAndImporters.generateSoftNoiseChannel(loopLength: Int(Self.noiseRate) * 12, crossfadeLength: Int(Self.noiseRate) / 2)
        guard let format = AVAudioFormat(standardFormatWithSampleRate: Self.noiseRate, channels: 1),
              let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(samples.count)) else { return }
        buffer.frameLength = AVAudioFrameCount(samples.count)
        samples.withUnsafeBufferPointer { src in buffer.floatChannelData![0].update(from: src.baseAddress!, count: samples.count) }
        noiseNode.volume = volume
        do { try engine.start() } catch { return }
        noiseNode.scheduleBuffer(buffer, at: nil, options: .loops)
        noiseNode.play()
    }

    func setVolume(_ v: Double) {
        volume = Float(v)
        player?.volume = volume
        noiseNode.volume = volume
    }

    func stop() {
        player?.stop(); player = nil
        noiseNode.stop()
        if engine.isRunning { engine.stop() }
        playing = false
    }
}

/// Simon's pad tones (SimonGame.jsx PAD_FREQS): a 0.35 s sine with a fast attack and an exponential fade.
@MainActor final class PadTone {
    static let shared = PadTone()
    private static let freqs = [261.63, 329.63, 392.0, 523.25]
    private static let rate = 22_050.0
    private let engine = AVAudioEngine()
    private let node = AVAudioPlayerNode()
    private let format = AVAudioFormat(standardFormatWithSampleRate: rate, channels: 1)!

    private init() {
        engine.attach(node)
        engine.connect(node, to: engine.mainMixerNode, format: format)
    }

    func play(_ pad: Int) {
        let n = Int(Self.rate * 0.35)
        guard let buffer = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(n)) else { return }
        buffer.frameLength = AVAudioFrameCount(n)
        let out = buffer.floatChannelData![0]
        for i in 0..<n {
            let t = Double(i) / Self.rate
            let env = t < 0.02 ? t / 0.02 : exp(-(t - 0.02) * 12)
            out[i] = Float(0.25 * env * sin(2 * .pi * Self.freqs[pad] * t))
        }
        if !engine.isRunning { try? engine.start() } // audio unavailable — the pads still light, as in the PWA
        node.scheduleBuffer(buffer, at: nil)
        if !node.isPlaying { node.play() }
    }
}

// MARK: - The screen

@MainActor final class RestViewState: ObservableObject {
    @Published var open: String? = nil
    /// The tile she chose last stays tangerine on the hub (GamesHub.jsx `chosen`); session-only.
    @Published var chosen: String? = nil
    @Published var confirmReset = false
    /// useFitBoard's measurements (4e52c26): the scroll viewport, the open game's top and height in the scroll
    /// content, and its board's height. Reset whenever another game opens.
    @Published var viewportH = 0.0
    @Published var detailTop = 0.0
    @Published var detailH = 0.0
    @Published var boardH = 0.0
}

/// What a Rest board may take (BoardFit.maxHeight; infinite until measured) and where it reports its own height.
struct BoardFitRequest: Sendable {
    var maxH = Double.infinity
    var report: @MainActor @Sendable (Double) -> Void = { _ in }
}

private struct BoardFitKey: EnvironmentKey { static let defaultValue = BoardFitRequest() }

extension EnvironmentValues {
    var boardFit: BoardFitRequest {
        get { self[BoardFitKey.self] }
        set { self[BoardFitKey.self] = newValue }
    }
}

private struct GameBoardModifier: ViewModifier {
    @Environment(\.boardFit) private var fit
    func body(content: Content) -> some View {
        content.onGeometryChange(for: Double.self) { $0.size.height } action: { fit.report($0) }
    }
}

extension View {
    /// Marks a Rest board: it reports its height so useFitBoard can tell the board from the rest of the game.
    fileprivate func gameBoard() -> some View { modifier(GameBoardModifier()) }
}

/// The Rest tab, «وقت آرامش» (src/games/GamesHub.jsx and its eight pages), to the PWA's frames. Scores
/// and choices persist in the vault's device-only `gamesJson` (GamesModel.read/write, the PWA's
/// sanitizeGames). Twin of android-native's `ui/RestScreen.kt`.
struct RestScreenView: View {
    @ObservedObject var navigationState: AppNavigationState
    @StateObject private var s = RestViewState()
    @StateObject private var sound = AmbientSound()
    @Environment(\.dashtanColors) private var c
    @Environment(\.profileName) private var profileName

    private var state: GamesModel.State { GamesModel.read(navigationState.vaultState.gamesJson) }
    private func update(_ next: GamesModel.State) {
        var v = navigationState.vaultState
        v.gamesJson = GamesModel.write(next)
        navigationState.updateVaultState(v)
    }
    private var content: GamesModel.Content? {
        guard let url = Bundle.main.url(forResource: "games.\(I18n.baseLanguage(navigationState.locale))", withExtension: "json", subdirectory: "content"),
              let text = try? String(contentsOf: url, encoding: .utf8) else { return nil }
        return try? GamesModel.parseContent(text)
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 14) {
                if let open = s.open, let content {
                    let maxH = BoardFit.maxHeight(viewport: s.viewportH, navClearance: navClearance, detailTop: s.detailTop,
                                                  detailHeight: s.detailH, boardHeight: s.boardH)
                    // GamesHub.jsx: an open game sits in the same outlined panel as the hub.
                    VStack(spacing: 14) {
                        HStack {
                            Spacer()
                            Button { s.open = nil } label: { DIcon(name: "close", size: 22).foregroundStyle(c.text).frame(width: 44, height: 44) }
                                .buttonStyle(.plain).accessibilityLabel(tr("gamesHub.actions.close"))
                        }
                        page(open, content)
                    }
                    .padding(18)
                    .overlay(RoundedRectangle(cornerRadius: DashtanDimens.rCard).stroke(c.line, lineWidth: 1))
                    // GamesHub.jsx useFitBoard: the board gets the height left above the nav once the rest is measured.
                    // Written through MeasuredWrite (row S4 of the iOS parity audit): each write redraws the panel, and
                    // on an iPhone 17 the redraw moved its frame by a fraction of a point every time, so the two fed each
                    // other forever: the versus game never let the app go idle.
                    .onGeometryChange(for: CGRect.self) { $0.frame(in: .named("restContent")) } action: { f in
                        MeasuredWrite.store(Double(f.minY), s, \.detailTop)
                        MeasuredWrite.store(Double(f.height), s, \.detailH)
                    }
                    .environment(\.boardFit, BoardFitRequest(maxH: maxH, report: { h in MeasuredWrite.store(h, s, \.boardH) }))
                    .id(open)
                    .padding(.top, 8)
                } else {
                    hub
                }
                Color.clear.frame(height: navClearance)
            }
            .padding(.horizontal, DashtanDimens.gutter)
            .coordinateSpace(.named("restContent"))
        }
        .onGeometryChange(for: Double.self) { $0.size.height } action: { MeasuredWrite.store($0, s, \.viewportH) }
        .onChange(of: s.open) { s.detailH = 0; s.boardH = 0 }
        #if DEBUG
        // Simulator checks only (see ContentView's `-dashtanOpenGame`).
        .onAppear {
            let args = ProcessInfo.processInfo.arguments
            if let k = args.firstIndex(of: "-dashtanOpenGame"), k + 1 < args.count, s.open == nil { s.open = args[k + 1] }
        }
        #endif
        .background(c.bg)
        .onDisappear { sound.stop() }
        // The drawer, as every other question (aeede39; the PWA's ConfirmDialog.jsx asks the same way).
        .pwaDrawer(isPresented: $s.confirmReset) {
            ConfirmDrawer(question: ConfirmQuestion(message: tr("gamesHub.resetScores.confirm"), confirmLabel: tr("gamesHub.resetScores.button"),
                                                    cancelLabel: tr("lockSettings.panel.cancelButton"), destructive: true),
                          onConfirm: { s.confirmReset = false; update(GamesModel.resetScores(state)) }, onCancel: { s.confirmReset = false })
        }
    }

    @ViewBuilder private func page(_ id: String, _ content: GamesModel.Content) -> some View {
        switch id {
        case "breathing": BreathingView(patterns: content.breath, patternId: state.breathingPattern) { var n = state; n.breathingPattern = $0; update(n) }
        case "yoga": YogaView(poses: content.poses)
        case "grounding": GroundingView(steps: content.grounding)
        case "listen": ListenView(tracks: content.tracks, state: state, sound: sound, update: update)
        case "versus": VersusView(state: state, update: update)
        case "simon": SimonView(best: state.simonBest) { var n = state; n.simonBest = $0; update(n) }
        case "memory": MemoryView(best: state.memoryBest) { var n = state; n.memoryBest = $0; update(n) }
        default: CareView(orgs: content.orgs)
        }
    }

    private var hub: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(NameCopy.tName("gamesHub.header.title.named", "gamesHub.header.title", profileName)).font(.dashtan(DashtanDimens.fsXl, .bold)).foregroundStyle(c.text)
                .hubRiseIn(0)
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 14), GridItem(.flexible(), spacing: 14)], spacing: 14) {
                ForEach(Array(GamesModel.hub.enumerated()), id: \.element) { i, id in
                    Button { s.chosen = id; s.open = id } label: { HubTileView(id: id, playing: sound.playing && id == "listen") }
                        .buttonStyle(HubTileStyle(chosen: s.chosen == id))
                        .hubRiseIn(i) // ghub-in, 40 ms apart (C3)
                }
            }
            if GamesModel.hasScores(state) {
                Button { s.confirmReset = true } label: {
                    HStack(spacing: 6) {
                        DIcon(name: "trash", size: 14)
                        Text(tr("gamesHub.resetScores.button")).font(.dashtan(DashtanDimens.fsSm))
                    }
                    .foregroundStyle(c.textDim).frame(maxWidth: .infinity, minHeight: 44)
                }
                .buttonStyle(.plain)
                .hubRiseIn(10) // .games-hub-foot{--i:10}
            }
        }
        .padding(18)
        .overlay(RoundedRectangle(cornerRadius: DashtanDimens.rCard).stroke(c.line, lineWidth: 1))
        .padding(.top, 8)
    }
}

private enum GamesText {
    /// Literal keys (a template key is invisible to a key scan).
    static func title(_ id: String) -> String {
        switch id {
        case "breathing": return tr("gamesHub.titles.breathing")
        case "yoga": return tr("gamesHub.titles.yoga")
        case "grounding": return tr("gamesHub.titles.grounding")
        case "listen": return tr("gamesHub.titles.listen")
        case "versus": return tr("gamesHub.titles.versus")
        case "simon": return tr("gamesHub.titles.simon")
        case "memory": return tr("gamesHub.titles.memory")
        default: return tr("gamesHub.titles.care")
        }
    }
}

/// .game-card.accent / .game-card:active: tangerine while pressed and when it is the tile chosen last.
private struct HubTileStyle: ButtonStyle {
    let chosen: Bool
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.environment(\.hubTileAccent, chosen || configuration.isPressed)
    }
}

private struct HubTileAccentKey: EnvironmentKey { static let defaultValue = false }
private extension EnvironmentValues {
    var hubTileAccent: Bool { get { self[HubTileAccentKey.self] } set { self[HubTileAccentKey.self] = newValue } }
}

private struct HubTileView: View {
    let id: String
    let playing: Bool
    @Environment(\.dashtanColors) private var c
    @Environment(\.hubTileAccent) private var accent
    var body: some View {
        ZStack(alignment: .topTrailing) {
            VStack(spacing: 12) {
                // The tile's own glyph (hubTileIcons.jsx game_tile_* asset), at HUB_TILE_ICON_SIZE.
                DIcon(name: "game_tile_\(id)", size: 72).foregroundStyle(.white)
                Text(GamesText.title(id)).font(.dashtan(DashtanDimens.fsBase, .medium)).foregroundStyle(.white) // .game-card-title, 2026-12-25
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            if playing {
                EqualiserBars(color: .white).padding(12) // .ambient-eq.on, bouncing while she listens (C3)
            }
        }
        .aspectRatio(145 / 130, contentMode: .fit)
        .background(accent ? c.signal : ink, in: RoundedRectangle(cornerRadius: 17))
        .overlay(RoundedRectangle(cornerRadius: 17).stroke(accent ? c.signal : (c.isDark ? c.line : ink), lineWidth: 1))
        .contentShape(Rectangle())
    }
}

// MARK: - Shared bits

/// .seg-toggle: one outlined pill split into equal segments, the chosen one filled.
private struct RestSeg: View {
    let ids: [String]
    let selected: String
    var maxWidth: CGFloat = 280
    let label: (String) -> String
    let onSelect: (String) -> Void
    @Environment(\.dashtanColors) private var c
    var body: some View {
        HStack(spacing: 0) {
            ForEach(ids.indices, id: \.self) { i in
                let id = ids[i], on = id == selected
                if i > 0 { Rectangle().fill(c.line).frame(width: 1) }
                Button { onSelect(id) } label: {
                    Text(label(id)).font(.dashtan(DashtanDimens.fsSm, on ? .medium : .regular)).foregroundStyle(on ? .white : c.textDim)
                        .lineLimit(1).minimumScaleFactor(0.8)
                        .frame(maxWidth: .infinity, minHeight: 44).background(on ? c.signal : Color.clear).contentShape(Rectangle())
                }
                .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        .fixedSize(horizontal: false, vertical: true)
        .background(c.surface2).clipShape(Capsule()).overlay(Capsule().stroke(c.line, lineWidth: 1))
        .frame(maxWidth: maxWidth)
        .padding(.bottom, 2)
    }
}

private struct RestPill: View {
    let label: String
    var primary = true
    let action: () -> Void
    @Environment(\.dashtanColors) private var c
    var body: some View {
        Button(action: action) {
            // .btn-signal is the CTA colour (near-white in dark mode), .btn-quiet an outline.
            Text(label).font(.dashtan(DashtanDimens.fsBase, .medium)).foregroundStyle(primary ? c.ctaText : c.text)
                .frame(maxWidth: 200, minHeight: 48).background(primary ? c.cta : Color.clear, in: Capsule())
                .overlay(Capsule().stroke(primary ? Color.clear : c.line, lineWidth: 1))
        }
        .buttonStyle(.plain)
    }
}

// MARK: - تنفس (BreathingGuide.jsx): six petals open on the in-breath and close on the out-breath

@MainActor final class BreathingState: ObservableObject {
    @Published var running = false
    @Published var finished = false
    @Published var step = 0
    private var task: Task<Void, Never>?

    func start(_ p: GamesModel.BreathPattern) {
        stop(); finished = false; running = true
        task = Task { [weak self] in
            while let self, self.running {
                let phase = p.phases[self.step % p.phases.count]
                Haptics.pulse(HapticRule.Game.phase)          // BreathingGuide.jsx: as each phase starts
                try? await Task.sleep(nanoseconds: UInt64(phase.ms) * 1_000_000)
                guard self.running else { return }
                if self.step + 1 >= GamesModel.breathRounds * p.phases.count { self.running = false; self.finished = true }
                self.step += 1
            }
        }
    }

    func stop() { task?.cancel(); task = nil; running = false; step = 0 }
}

private struct BreathingView: View {
    let patterns: [GamesModel.BreathPattern]
    let patternId: String
    let onPattern: (String) -> Void
    @StateObject private var s = BreathingState()
    @Environment(\.boardFit) private var fit
    @Environment(\.dashtanColors) private var c
    @Environment(\.profileName) private var profileName

    var body: some View {
        let def = patterns.first { $0.id == patternId } ?? patterns[0]
        let phase = def.phases[s.step % def.phases.count]
        let roundsDone = min(GamesModel.breathRounds, s.step / def.phases.count)
        let open: CGFloat = !s.running ? 1 : (phase.key == "in" || phase.key == "hold1" ? 1.25 : 0.12)
        let label = s.running ? phase.label : s.finished ? NameCopy.tName("breathingGuide.done.message.named", "breathingGuide.done.message", profileName) : tr("breathingGuide.circle.ready")
        // .breathe-circle: 220, down to 150 on a short screen; the petals keep their 124:62:220 proportions (4e52c26).
        let flower = BoardFit.flower(fit.maxH), scale: CGFloat = flower / 220
        VStack(spacing: 14) {
            RestSeg(ids: patterns.map(\.id), selected: def.id, label: { id in patterns.first { $0.id == id }?.label ?? id }) { s.stop(); onPattern($0) }
            ZStack {
                ForEach(0..<6, id: \.self) { k in
                    let a = Double(k) * .pi / 3
                    let r: CGFloat = 62 * scale * open
                    Circle().stroke(c.text, lineWidth: 1.2).frame(width: 124 * scale, height: 124 * scale)
                        .offset(x: r * sin(a), y: -r * cos(a))
                }
            }
            .frame(width: flower, height: flower)
            .gameBoard()
            // .breathe-circle's margin: the open petals reach past the 220pt box, so the label sat on them.
            .padding(.top, 24).padding(.bottom, 28)
            .motionAnimation(.easeInOut(duration: s.running ? Double(phase.ms) / 1000 : 0.6), value: open)
            .contentShape(Rectangle())
            .onTapGesture { if !s.running { s.start(def) } }
            .accessibilityLabel(label)
            .accessibilityAddTraits(s.running ? [] : .isButton)
            Text(label).font(.dashtan(DashtanDimens.fsLg, .bold)).foregroundStyle(c.text).multilineTextAlignment(.center)
            HStack(spacing: 8) {
                ForEach(0..<GamesModel.breathRounds, id: \.self) { r in
                    Circle().fill(r < roundsDone ? c.text : Color.clear).overlay(Circle().stroke(c.text, lineWidth: 1)).frame(width: 22, height: 22)
                }
            }
            .accessibilityElement().accessibilityLabel(tr("breathingGuide.rounds.ariaLabel", ["done": roundsDone, "total": GamesModel.breathRounds]))
            if s.running { RestPill(label: tr("breathingGuide.actions.stop"), primary: false) { s.stop() } }
        }
        .frame(maxWidth: .infinity)
        .onDisappear { s.stop() }
    }
}

// MARK: - کشش (YogaFlow.jsx)

@MainActor final class YogaState: ObservableObject {
    @Published var index = 0
    @Published var remaining = 0
    @Published var running = false
    private var task: Task<Void, Never>?

    func show(_ i: Int, hold: Int) { task?.cancel(); index = i; remaining = hold; running = false }

    func toggle(hold: Int) {
        if remaining <= 0 { remaining = hold; run(); return }
        if running { task?.cancel(); running = false } else { run() }
    }

    private func run() {
        running = true
        task = Task { [weak self] in
            while let self, self.running {
                try? await Task.sleep(nanoseconds: 1_000_000_000)
                guard self.running else { return }
                if self.remaining <= 1 { self.remaining = 0; self.running = false } else { self.remaining -= 1 }
            }
        }
    }
}

private struct YogaView: View {
    let poses: [GamesModel.Pose]
    @StateObject private var s = YogaState()
    @Environment(\.dashtanColors) private var c
    @Environment(\.shellInsets) private var insets

    var body: some View {
        let pose = poses[s.index]
        VStack(spacing: 14) {
          // .yoga-swipe: the dots, the count and the pose; «قبلی» and «بعدی» stay.
          VStack(spacing: 14) {
            HStack(spacing: 6) {
                ForEach(poses.indices, id: \.self) { k in Circle().fill(k <= s.index ? c.text : c.line).frame(width: k == s.index ? 10 : 8, height: k == s.index ? 10 : 8) }
            }
            Text(tr("yogaFlow.progress.label", ["current": digits(s.index + 1), "total": digits(poses.count)])).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
            VStack(spacing: 10) {
                #if canImport(UIKit)
                if let url = gamesResource("pose-\(pose.id)", "webp"), let img = UIImage(contentsOfFile: url.path) {
                    // At most 22% of the screen's height (S17, 2026-12-04): at the card's full width the picture pushed
                    // «بعدی» under the floating bottom bar at first view, on an iPhone 17 as on an SE.
                    Image(uiImage: img).resizable().scaledToFit().clipShape(RoundedRectangle(cornerRadius: 12)).accessibilityLabel(pose.label)
                        .frame(maxHeight: insets.vh * 22)
                }
                #endif
                Text(pose.label).font(.dashtan(DashtanDimens.fsMd, .bold)).foregroundStyle(c.text).multilineTextAlignment(.center)
                Text(pose.cue).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text).multilineTextAlignment(.center)
                if let note = pose.note { Text(note).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.signalText).multilineTextAlignment(.center) }
                HStack(spacing: 10) {
                    SwipeSafeButton { s.toggle(hold: pose.holdSec) } label: {
                        DIcon(name: s.running ? "pause" : "play", size: 18).foregroundStyle(c.text).frame(width: 44, height: 44).background(c.surface2, in: Circle())
                    }
                    .buttonStyle(.plain).accessibilityLabel(tr(s.running ? "yogaFlow.timer.stop" : "yogaFlow.timer.start"))
                    Text(s.remaining > 0 ? tr("yogaFlow.hold.remaining", ["value": digits(s.remaining)]) : tr("yogaFlow.hold.done"))
                        .font(.dashtan(DashtanDimens.fsBase)).foregroundStyle(c.text)
                }
            }
            .padding(18).frame(maxWidth: .infinity)
            .overlay(RoundedRectangle(cornerRadius: 17).stroke(c.line, lineWidth: 1))
          }
          .swipeArea(onPrev: { go(s.index - 1) }, onNext: { go(s.index + 1) })
            HStack(spacing: 10) {
                if s.index > 0 { RestPill(label: tr("yogaFlow.nav.previous"), primary: false) { s.show(s.index - 1, hold: poses[s.index - 1].holdSec) }.frame(width: 140) }
                if s.index < poses.count - 1 { RestPill(label: tr("yogaFlow.nav.next")) { s.show(s.index + 1, hold: poses[s.index + 1].holdSec) }.frame(width: 140) }
                else { RestPill(label: tr("yogaFlow.nav.restart")) { s.show(0, hold: poses[0].holdSec) }.frame(width: 140) }
            }
        }
        .onAppear { if s.remaining == 0 && !s.running { s.show(0, hold: poses[0].holdSec) } }
    }

    /// YogaFlow.jsx goPrev/goNext: false past the first or the last pose, so the swipe eases back.
    private func go(_ i: Int) -> Bool {
        guard poses.indices.contains(i) else { return false }
        s.show(i, hold: poses[i].holdSec)
        return true
    }
}

// MARK: - حس کن (Grounding.jsx): 5-4-3-2-1

@MainActor final class IndexState: ObservableObject { @Published var index = 0 }

private struct GroundingView: View {
    let steps: [GamesModel.Step]
    @StateObject private var s = IndexState()
    @Environment(\.dashtanColors) private var c
    @Environment(\.profileName) private var profileName

    var body: some View {
        VStack(spacing: 14) {
            if s.index >= steps.count {
                Text(NameCopy.tName("grounding.done.message.named", "grounding.done.message", profileName)).font(.dashtan(DashtanDimens.fsLg, .bold)).foregroundStyle(c.text).multilineTextAlignment(.center).padding(.top, 40)
                RestPill(label: tr("games.common.restartButton"), primary: false) { s.index = 0 }
            } else {
                let step = steps[s.index]
                // Grounding.jsx: the prompt small and dim, the count in a ringed circle, the sense between plain arrows.
                Text(step.prompt).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).multilineTextAlignment(.center)
                    .cssLine(DashtanDimens.fsSm, 1.8).frame(maxWidth: 280, minHeight: 50).padding(.top, 24)
                Text(digits(step.n)).font(.dashtan(56, .bold)).foregroundStyle(c.text)
                    .frame(width: 112, height: 112).overlay(Circle().stroke(c.text, lineWidth: 1)).padding(.vertical, 8)
                HStack(spacing: 16) {
                    arrow(tr("grounding.nav.previous"), pointsStart: true, enabled: s.index > 0) { Haptics.pulse(HapticRule.Game.phase); s.index -= 1 }
                    Text(step.sense).font(.dashtan(DashtanDimens.fsLg, .bold)).foregroundStyle(c.text).frame(minWidth: 110)
                    arrow(tr("grounding.nav.next"), pointsStart: false, enabled: true) { Haptics.pulse(HapticRule.Game.phase); s.index += 1 }
                }
            }
        }
        .frame(maxWidth: .infinity)
    }

    private func arrow(_ label: String, pointsStart: Bool, enabled: Bool, _ action: @escaping () -> Void) -> some View {
        // index.css .ground-arrow: «previous» points to the start, «next» to the end (Grounding.jsx).
        Button(action: action) {
            DIcon(name: "chevron_left", size: 22).foregroundStyle(c.text).opacity(enabled ? 1 : 0.25).pointing(pointsStart ? .start : .end)
                .frame(width: 44, height: 44)
        }
        .buttonStyle(.plain).disabled(!enabled).accessibilityLabel(label)
    }
}

// MARK: - گوش بده (AmbientPlayer.jsx ListenPlayer)

@MainActor final class ListenState: ObservableObject {
    @Published var currentId: String? = nil
    @Published var volume: Double? = nil
}

private struct ListenView: View {
    let tracks: [GamesModel.Track]
    let state: GamesModel.State
    @ObservedObject var sound: AmbientSound
    let update: (GamesModel.State) -> Void
    @StateObject private var s = ListenState()
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let ordered = GamesModel.orderTracks(tracks.map(\.id), favorites: state.favorites).compactMap { id in tracks.first { $0.id == id } }
        let currentId = s.currentId ?? state.lastTrack ?? ordered[0].id
        let index = max(0, ordered.firstIndex { $0.id == currentId } ?? 0)
        let current = ordered[index]
        let fav = state.favorites.contains(current.id)
        VStack(spacing: 18) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(current.tagline).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
                    Text(current.label).font(.dashtan(DashtanDimens.fsXl, .bold)).foregroundStyle(c.text)
                }
                Spacer()
                Button { update(GamesModel.toggleFavorite(state, current.id)) } label: {
                    DIcon(name: "heart", size: 22).foregroundStyle(fav ? c.signalText : c.text).frame(width: 44, height: 44)
                }
                .buttonStyle(.plain).accessibilityLabel(tr(fav ? "ambientPlayer.favorite.remove" : "ambientPlayer.favorite.add"))
            }
            .padding(.top, 24)
            HStack(spacing: 24) {
                round("skip_prev", tr("ambientPlayer.skip.previous"), 52) { select(ordered, index, -1) }
                round(sound.playing ? "pause" : "play", tr(sound.playing ? "ambientPlayer.toggle.stop" : "ambientPlayer.toggle.play"), 72, filled: true) {
                    if sound.playing { sound.stop() } else {
                        sound.setVolume(state.volume); sound.play(current.id)
                        var n = state; n.lastTrack = current.id; update(n)
                    }
                }
                round("skip_next", tr("ambientPlayer.skip.next"), 52) { select(ordered, index, 1) }
            }
            Slider(value: Binding(get: { s.volume ?? state.volume }, set: { s.volume = $0; sound.setVolume($0) }), in: 0...1, step: 0.05) { editing in
                if !editing, let v = s.volume { var n = state; n.volume = v; update(n) }
            }
            .tint(c.signal).accessibilityLabel(tr("ambientPlayer.volume.ariaLabel"))
        }
    }

    private func select(_ ordered: [GamesModel.Track], _ index: Int, _ step: Int) {
        let next = ordered[(index + step + ordered.count) % ordered.count]
        s.currentId = next.id
        if sound.playing { sound.play(next.id) }
        var n = state; n.lastTrack = next.id; update(n)
    }

    private func round(_ icon: String, _ label: String, _ size: CGFloat, filled: Bool = false, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            DIcon(name: icon, size: 22).foregroundStyle(filled ? .white : c.text).frame(width: size, height: size).background(filled ? c.signal : c.surface2, in: Circle())
        }
        .buttonStyle(.plain).accessibilityLabel(label)
    }
}

// MARK: - رقابت: dots-and-boxes and tic-tac-toe against Dashtan

@MainActor final class VersusState: ObservableObject {
    @Published var mode = "dots"
    // Dots
    @Published var dots = BreastCheckTwinAndImporters.DotsGameState()
    @Published var dotsReported = false
    // Tic-tac-toe
    @Published var board: [String?] = Array(repeating: nil, count: 9)
    @Published var turn = "X"
    @Published var locked = false
}

private struct VersusView: View {
    let state: GamesModel.State
    let update: (GamesModel.State) -> Void
    @StateObject private var s = VersusState()
    @Environment(\.boardFit) private var fit
    @Environment(\.dashtanColors) private var c
    @Environment(\.profileName) private var profileName

    var body: some View {
        VStack(spacing: 14) {
            RestSeg(ids: ["dots", "ttt"], selected: s.mode, label: { $0 == "dots" ? tr("versus.mode.dots") : tr("versus.mode.ttt") }) { s.mode = $0 }
            if s.mode == "dots" { dotsGame } else { tttGame }
        }
    }

    // Dots
    private var boxes: Int { (BreastCheckTwinAndImporters.DOTS_ROWS - 1) * (BreastCheckTwinAndImporters.DOTS_COLS - 1) }

    private func dotsPlay(_ edge: String) {
        let boxesBefore = s.dots.owners.count
        s.dots = BreastCheckTwinAndImporters.applyDotsMove(s.dots, edge, "you")
        Haptics.pulse(s.dots.owners.count > boxesBefore ? HapticRule.Game.box : HapticRule.Game.move)
        afterDotsMove()
    }

    private func afterDotsMove() {
        let you = s.dots.owners.values.filter { $0 == "you" }.count, dashtan = s.dots.owners.count - you
        if s.dots.owners.count == boxes {
            if !s.dotsReported {
                s.dotsReported = true
                var n = state; n.dots = n.dots.counted(you > dashtan ? "win" : you < dashtan ? "loss" : "draw"); update(n)
            }
            return
        }
        guard s.dots.turn == "dashtan" else { return }
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 420_000_000)
            if let e = BreastCheckTwinAndImporters.chooseDotsAiEdge(Set(s.dots.drawn.keys)) {
                s.dots = BreastCheckTwinAndImporters.applyDotsMove(s.dots, e, "dashtan")
                afterDotsMove()
            }
        }
    }

    @ViewBuilder private var dotsGame: some View {
        let you = s.dots.owners.values.filter { $0 == "you" }.count, dashtan = s.dots.owners.count - you
        let over = s.dots.owners.count == boxes
        let youLabel = NameCopy.shortName(profileName).isEmpty ? tr("dotsGame.score.you") : NameCopy.shortName(profileName)
        let status = over ? (you > dashtan ? NameCopy.tName("dotsGame.status.win.named", "dotsGame.status.win", profileName) : you < dashtan ? tr("dotsGame.status.loss") : tr("dotsGame.status.draw"))
            : (s.dots.turn == "you" ? NameCopy.tName("dotsGame.status.yourTurn.named", "dotsGame.status.yourTurn", profileName) : tr("dotsGame.status.dashtanTurn"))
        HStack {
            VStack(alignment: .leading) {
                Text("\(youLabel)  \(digits(you))").font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text)
                Text("\(tr("dotsGame.score.dashtan"))  \(digits(dashtan))").font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.signalText)
            }
            Spacer()
            Text(status).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
        }
        // As wide as the column, narrower when the screen is short (never under 200; 4e52c26).
        DotsBoardView(game: s.dots, enabled: !over && s.dots.turn == "you", onEdge: dotsPlay)
            .frame(maxWidth: fit.maxH.isFinite ? BoardFit.dotsWidth(fit.maxH, columnWidth: .infinity, cols: BreastCheckTwinAndImporters.DOTS_COLS,
                                                                    rows: BreastCheckTwinAndImporters.DOTS_ROWS) : nil)
            .gameBoard()
        if over { RestPill(label: tr("dotsGame.actions.playAgain")) { s.dotsReported = false; s.dots = BreastCheckTwinAndImporters.DotsGameState() } }
        Text(tr("dotsGame.stats.summary", ["wins": state.dots.wins, "losses": state.dots.losses, "draws": state.dots.draws])).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
    }

    // Tic-tac-toe
    private func tttTap(_ i: Int) {
        Haptics.pulse(HapticRule.Game.tap)
        s.board[i] = "X"
        if let w = GamesModel.winnerOf(s.board) { s.locked = true; record(w); return }
        s.locked = true; s.turn = "O"
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 350_000_000) // so Dashtan's move doesn't feel instant
            let move = GamesModel.bestMove(s.board, difficulty: state.tttDifficulty)
            if move >= 0 { s.board[move] = "O" }
            if let w = GamesModel.winnerOf(s.board) { record(w) } else { s.turn = "X"; s.locked = false }
        }
    }

    private func record(_ w: String) { Haptics.pulse(w == "draw" ? HapticRule.Game.draw : HapticRule.Game.win); var n = state; n.ttt = n.ttt.counted(GamesModel.tttResult(w)); update(n) }

    @ViewBuilder private var tttGame: some View {
        let winner = GamesModel.winnerOf(s.board)
        RestSeg(ids: ["normal", "hard"], selected: state.tttDifficulty, maxWidth: 200, label: { $0 == "normal" ? tr("ticTacToe.difficulty.normal") : tr("ticTacToe.difficulty.hard") }) {
            var n = state; n.tttDifficulty = $0; update(n)
        }
        // .ttt-board: 64pt cells, 6pt apart, smaller on a short screen (4e52c26), never under three 44pt cells.
        let board = BoardFit.ticTacToe(fit.maxH), cell = (board - 12) / 3
        LazyVGrid(columns: Array(repeating: GridItem(.fixed(cell), spacing: 6), count: 3), spacing: 6) {
            ForEach(0..<9, id: \.self) { i in
                let v = s.board[i]
                Button { tttTap(i) } label: {
                    Text(v ?? " ").font(.dashtan(DashtanDimens.fsXl, .bold)).foregroundStyle(v == "X" ? c.text : c.signalText)
                        .frame(width: cell, height: cell)
                        .background(v == nil ? c.surface2 : c.surface, in: RoundedRectangle(cornerRadius: DashtanDimens.rSm))
                        .overlay(RoundedRectangle(cornerRadius: DashtanDimens.rSm).stroke(c.line, lineWidth: 1))
                }
                .buttonStyle(.plain).disabled(v != nil || winner != nil || s.locked || s.turn != "X")
                .accessibilityLabel(tr(v == "X" ? "ticTacToe.cell.mine" : v == "O" ? "ticTacToe.cell.opponent" : "ticTacToe.cell.empty"))
            }
        }
        .frame(width: board)
        .gameBoard()
        .accessibilityLabel(tr("ticTacToe.board.ariaLabel"))
        Text(winner == "X" ? NameCopy.tName("ticTacToe.status.win.named", "ticTacToe.status.win", profileName) : winner == "O" ? tr("ticTacToe.status.loss") : winner == "draw" ? tr("ticTacToe.status.draw")
             : s.turn == "X" ? NameCopy.tName("ticTacToe.status.yourTurn.named", "ticTacToe.status.yourTurn", profileName) : tr("ticTacToe.status.opponentTurn"))
            .font(.dashtan(DashtanDimens.fsBase)).foregroundStyle(c.textDim).padding(.top, 8)
        Text(tr("ticTacToe.stats.summary", ["wins": state.ttt.wins, "losses": state.ttt.losses, "draws": state.ttt.draws])).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
        if winner != nil { RestPill(label: tr("ticTacToe.actions.playAgain"), primary: false) { Haptics.pulse(HapticRule.Game.reset); s.board = Array(repeating: nil, count: 9); s.turn = "X"; s.locked = false } }
    }
}

/// dotsLogic.js geometry: 8 × 10 dots; a tap picks the nearest free edge. Drawn left-to-right in both
/// directions, as the PWA's SVG is.
private struct DotsBoardView: View {
    let game: BreastCheckTwinAndImporters.DotsGameState
    let enabled: Bool
    let onEdge: (String) -> Void
    @Environment(\.dashtanColors) private var c
    private let cols = BreastCheckTwinAndImporters.DOTS_COLS, rows = BreastCheckTwinAndImporters.DOTS_ROWS

    /// Every line not drawn yet, horizontal then vertical (the order DotsGame.jsx renders its buttons in).
    private var freeEdges: [String] {
        var out: [String] = []
        for r in 0..<rows { for col in 0..<(cols - 1) where game.drawn["h-\(r)-\(col)"] == nil { out.append("h-\(r)-\(col)") } }
        for r in 0..<(rows - 1) { for col in 0..<cols where game.drawn["v-\(r)-\(col)"] == nil { out.append("v-\(r)-\(col)") } }
        return out
    }

    var body: some View {
        GeometryReader { geo in
            let pad: CGFloat = 10, gap = (geo.size.width - 2 * pad) / CGFloat(cols - 1)
            Canvas { ctx, _ in
                func pt(_ r: Int, _ col: Int) -> CGPoint { CGPoint(x: pad + CGFloat(col) * gap, y: pad + CGFloat(r) * gap) }
                for (k, owner) in game.owners {
                    let rc = k.split(separator: "-").compactMap { Int($0) }
                    ctx.fill(Path(CGRect(origin: pt(rc[0], rc[1]), size: CGSize(width: gap, height: gap))), with: .color(owner == "you" ? c.surface2 : c.signalSoft))
                }
                for (e, owner) in game.drawn {
                    let parts = e.split(separator: "-"); let r = Int(parts[1])!, col = Int(parts[2])!
                    var path = Path(); path.move(to: pt(r, col)); path.addLine(to: parts[0] == "h" ? pt(r, col + 1) : pt(r + 1, col))
                    ctx.stroke(path, with: .color(owner == "you" ? c.text : c.signal), lineWidth: 3)
                }
                for r in 0..<rows { for col in 0..<cols {
                    let p = pt(r, col); ctx.fill(Path(ellipseIn: CGRect(x: p.x - 5, y: p.y - 5, width: 10, height: 10)), with: .color(c.text))
                } }
            }
            .contentShape(Rectangle())
            .gesture(SpatialTapGesture().onEnded { tap in
                guard enabled else { return }
                let x = (tap.location.x - pad) / gap, y = (tap.location.y - pad) / gap
                var best: String? = nil, bestD = CGFloat.greatestFiniteMagnitude
                for r in 0..<rows { for col in 0..<(cols - 1) {
                    let d = abs(y - CGFloat(r)) + abs(x - (CGFloat(col) + 0.5)), e = "h-\(r)-\(col)"
                    if d < bestD && game.drawn[e] == nil { bestD = d; best = e }
                } }
                for r in 0..<(rows - 1) { for col in 0..<cols {
                    let d = abs(x - CGFloat(col)) + abs(y - (CGFloat(r) + 0.5)), e = "v-\(r)-\(col)"
                    if d < bestD && game.drawn[e] == nil { bestD = d; best = e }
                } }
                if let e = best, bestD < 0.6 { onEdge(e) }
            })
            // DotsGame.jsx: every free line is a button named «کشیدن خط», so a screen-reader user can pick one.
            // Accessibility only and not hit-testable, so taps still reach the board. Only on her turn, so a
            // screen reader is never offered a line it cannot draw. Twin of Android's DotsLineNode.
            if enabled {
                let lineLabel = tr("dotsGame.line.ariaLabel")
                ForEach(freeEdges, id: \.self) { e in
                    let parts = e.split(separator: "-"); let r = CGFloat(Int(parts[1])!), col = CGFloat(Int(parts[2])!)
                    let horizontal = parts[0] == "h"
                    Color.clear
                        .frame(width: horizontal ? gap * 0.5 : gap * 0.4, height: horizontal ? gap * 0.4 : gap * 0.5)
                        .position(x: pad + gap * (horizontal ? col + 0.5 : col), y: pad + gap * (horizontal ? r : r + 0.5))
                        .allowsHitTesting(false)
                        .accessibilityElement()
                        .accessibilityLabel(lineLabel)
                        .accessibilityAddTraits(.isButton)
                        .accessibilityAction { onEdge(e) }
                }
            }
        }
        .aspectRatio(CGFloat(cols - 1) / CGFloat(rows - 1), contentMode: .fit)
        .environment(\.layoutDirection, .leftToRight)
        .accessibilityElement(children: .contain)
        .accessibilityLabel(tr("dotsGame.board.ariaLabel"))
    }
}

// MARK: - به خاطر بسپار (SimonGame.jsx)

@MainActor final class SimonState: ObservableObject {
    @Published var seq: [Int] = []
    @Published var step = 0
    @Published var phase = "idle" // idle | show | pause | input | over
    @Published var lit: Int? = nil
    private var task: Task<Void, Never>?

    func start() { seq = [Int.random(in: 0...3)]; step = 0; show() }

    private func show() {
        phase = "show"
        task?.cancel()
        task = Task { [weak self] in
            guard let self else { return }
            for p in self.seq {
                try? await Task.sleep(nanoseconds: 560_000_000)
                self.lit = p; PadTone.shared.play(p)
                try? await Task.sleep(nanoseconds: 340_000_000)
                self.lit = nil
            }
            try? await Task.sleep(nanoseconds: 220_000_000)
            self.step = 0; self.phase = "input"
        }
    }

    /// Returns the new length when she has just repeated the whole sequence.
    func press(_ p: Int) -> Int? {
        guard phase == "input" else { return nil }
        PadTone.shared.play(p); lit = p
        Haptics.pulse(HapticRule.Game.tap)
        Task { [weak self] in try? await Task.sleep(nanoseconds: 220_000_000); self?.lit = nil }
        if p != seq[step] { phase = "over"; return nil }
        if step + 1 < seq.count { step += 1; return nil }
        let done = seq.count
        phase = "pause"
        Task { [weak self] in
            try? await Task.sleep(nanoseconds: 650_000_000)
            guard let self, self.phase == "pause" else { return }
            self.seq.append(Int.random(in: 0...3)); self.show()
        }
        return done
    }

    func stop() { task?.cancel(); phase = "idle" }
}

private struct SimonView: View {
    let best: Int
    let onBest: (Int) -> Void
    @StateObject private var s = SimonState()
    @Environment(\.boardFit) private var fit
    @Environment(\.dashtanColors) private var c
    @Environment(\.profileName) private var profileName

    var body: some View {
        let score = s.phase == "idle" ? 0 : s.phase == "pause" ? s.seq.count : max(s.seq.count - 1, 0)
        let colors = [c.signal, simonBlue, almond, simonGrey]
        VStack(spacing: 18) {
            Text(statusText(score)).font(.dashtan(DashtanDimens.fsSm, .medium)).foregroundStyle(c.textDim).multilineTextAlignment(.center)
            // Two pads and the gap fill the height left, 131 at most, 72 at least (4e52c26).
            let pad = BoardFit.simonPad(fit.maxH)
            LazyVGrid(columns: [GridItem(.fixed(pad), spacing: 12), GridItem(.fixed(pad), spacing: 12)], spacing: 12) {
                ForEach(0..<4, id: \.self) { p in
                    // .simon-btn: full colour at rest; a lit pad shrinks and brightens. Not `.disabled`, which
                    // greyed the pads out whenever it was not her turn.
                    Button { if let n = s.press(p), n > best { onBest(n) } } label: {
                        RoundedRectangle(cornerRadius: 10).fill(colors[p]).frame(width: pad, height: pad)
                            .brightness(s.lit == p ? 0.12 : 0).scaleEffect(s.lit == p ? 0.94 : 1)
                    }
                    .buttonStyle(.plain).allowsHitTesting(s.phase == "input")
                    .accessibilityLabel(tr("simonGame.pad.ariaLabel", ["value": digits(p + 1)]))
                }
            }
            .gameBoard()
            .padding(.top, 28)
            .accessibilityLabel(tr("simonGame.pads.ariaLabel"))
            VStack(spacing: 0) {
                Text(digits(score)).font(.dashtan(34, .bold)).foregroundStyle(c.text)
                Text(tr("simonGame.score.label")).font(.dashtan(DashtanDimens.fsXs)).foregroundStyle(c.textDim)
            }
            .padding(.top, 10)
            if s.phase == "idle" || s.phase == "over" {
                RestPill(label: tr(s.phase == "over" ? "games.common.restartButton" : "games.common.startButton")) { s.start() }
            }
            if best > 0 { Text("★ " + tr("games.common.recordLabel", ["value": digits(best)])).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim) }
        }
        .frame(maxWidth: .infinity)
        .onDisappear { s.stop() }
    }

    private func statusText(_ score: Int) -> String {
        switch s.phase {
        case "idle": return tr("simonGame.status.idle")
        case "show": return tr("simonGame.status.show")
        case "pause": return tr("simonGame.status.pause")
        case "input": return tr("simonGame.status.inputTurn", ["value": digits(s.seq.count)])
        default: return NameCopy.tName("simonGame.status.overResult.named", "simonGame.status.overResult", profileName, ["value": digits(score)])
        }
    }
}

// MARK: - کارت‌ها (MemoryMatch.jsx): 12 pairs

@MainActor final class MemoryState: ObservableObject {
    @Published var deck = GamesModel.memoryDeck()
    @Published var up: [Int] = []
    @Published var matched: Set<String> = []
    @Published var moves = 0
    @Published var reported = false

    func tap(_ i: Int) {
        guard up.count < 2, !up.contains(i), !matched.contains(deck[i]) else { return }
        up.append(i)
        Haptics.pulse(HapticRule.Game.move)
        guard up.count == 2 else { return }
        moves += 1
        let a = up[0], b = up[1]
        Task { [weak self] in
            guard let self else { return }
            if self.deck[a] == self.deck[b] {
                Haptics.pulse(HapticRule.Game.match)
                try? await Task.sleep(nanoseconds: 350_000_000); self.matched.insert(self.deck[a])
            }
            else { try? await Task.sleep(nanoseconds: 800_000_000) }
            self.up = []
        }
    }

    func reset() { deck = GamesModel.memoryDeck(); up = []; matched = []; moves = 0; reported = false }
}

private struct MemoryView: View {
    let best: Int?
    let onBest: (Int) -> Void
    @StateObject private var s = MemoryState()
    @Environment(\.boardFit) private var fit
    @Environment(\.dashtanColors) private var c
    @Environment(\.profileName) private var profileName

    var body: some View {
        let won = s.matched.count == GamesModel.memoryPairs
        VStack(spacing: 14) {
            HStack(spacing: 8) {
                pill(tr("memoryMatch.status.moves", ["value": digits(s.moves)]))
                if let b = best { pill("★ " + tr("memoryMatch.status.record", ["value": digits(b)]).trimmingCharacters(in: .whitespaces)) }
            }
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 11), count: 4), spacing: 12) {
                ForEach(s.deck.indices, id: \.self) { i in
                    let id = s.deck[i]
                    let isMatched = s.matched.contains(id)
                    let isUp = s.up.contains(i) || isMatched
                    Button { s.tap(i) } label: {
                        // The card's size comes from Color.clear: an empty ZStack sized itself to zero height,
                        // so face-down cards did not show at all (2026-10-25).
                        Color.clear.aspectRatio(68.0 / 82.0, contentMode: .fit)
                            .overlay { if isUp { DIcon(name: id, size: 24).foregroundStyle(isMatched ? c.bg : c.text) } }
                            // .memory-face: surface with an ink-coloured outline; a matched pair turns solid.
                            .background(isMatched ? (c.isDark ? c.text : ink) : c.surface, in: RoundedRectangle(cornerRadius: 10))
                            .overlay(RoundedRectangle(cornerRadius: 10).stroke(isMatched && c.isDark ? c.line : c.text, lineWidth: 1))
                    }
                    .buttonStyle(.plain).accessibilityLabel(tr(isUp ? "memoryMatch.card.faceUp" : "memoryMatch.card.faceDown"))
                }
            }
            // Four cards a row: the grid narrows on a short screen so every row fits (4e52c26), 320 at most, 200 at least.
            .frame(maxWidth: BoardFit.memoryWidth(fit.maxH, columns: 4, rows: (s.deck.count + 3) / 4))
            .gameBoard()
            .accessibilityLabel(tr("memoryMatch.grid.ariaLabel"))
            if won {
                Text("🎉 " + NameCopy.tName("memoryMatch.win.message.named", "memoryMatch.win.message", profileName, ["value": digits(s.moves)])).font(.dashtan(DashtanDimens.fsBase, .semibold)).foregroundStyle(c.text)
                RestPill(label: tr("games.common.restartButton")) { s.reset() }
            }
        }
        .onChange(of: won) { _, isWon in
            if isWon && !s.reported { s.reported = true; if GamesModel.isNewMemoryBest(best, moves: s.moves) { onBest(s.moves) } }
        }
    }

    private func pill(_ text: String) -> some View {
        Text(text).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text).padding(.horizontal, 12).padding(.vertical, 6).background(c.surface2, in: Capsule())
    }
}

// MARK: - مراقبت (CarePage.jsx)

private struct CareView: View {
    let orgs: [GamesModel.Org]
    @Environment(\.dashtanColors) private var c
    @Environment(\.openURL) private var openURL

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(tr("careOrgs.intro.text")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
            ForEach(orgs) { org in
                HStack(alignment: .top, spacing: 14) {
                    DIcon(name: GamesModel.careIcons[org.group] ?? "heart", size: 24).foregroundStyle(c.text)
                        .frame(width: 52, height: 52).overlay(Circle().stroke(c.text, lineWidth: 1))
                    VStack(alignment: .leading, spacing: 10) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(org.name).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text)
                            Text(org.about).font(.dashtan(DashtanDimens.fs2xs)).foregroundStyle(c.textDim)
                        }
                        HStack {
                            Button { if let u = URL(string: org.donate) { openURL(u) } } label: {
                                Text(tr("careOrgs.actions.donate")).font(.dashtan(DashtanDimens.fsSm, .semibold)).foregroundStyle(c.isDark ? ink : .white)
                                    .padding(.horizontal, 18).frame(minHeight: 44).background(c.isDark ? Color.white : ink, in: Capsule())
                            }
                            .buttonStyle(.plain)
                            Spacer()
                            if let ig = org.instagram, let handle = org.handle, let u = URL(string: ig) {
                                Button { openURL(u) } label: {
                                    HStack(spacing: 4) { DIcon(name: "arrow_out", size: 14); Text("@\(handle)").font(.dashtan(DashtanDimens.fsXs)) }
                                        .foregroundStyle(c.text).frame(minHeight: 44)
                                }
                                .buttonStyle(.plain)
                            }
                        }
                    }
                }
                .padding(.horizontal, 14).padding(.vertical, 12)
                .overlay(RoundedRectangle(cornerRadius: 10).stroke(c.text, lineWidth: 1))
            }
        }
    }
}
