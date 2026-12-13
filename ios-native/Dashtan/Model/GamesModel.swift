import Foundation

/// The Rest tab's rules (src/games/ pages, engine.js DEFAULT_GAMES / sanitizeGames), free of SwiftUI so
/// they are unit-tested (GamesModelTests). Twin of `GamesModel.kt`. Words come from the PWA bundle
/// (t()) and from content/games.<locale>.json (scripts/native-games.mjs).
public enum GamesModel {
    /// Hub order = grid order (GamesHub.jsx HUB_TILES). No tile is tangerine by default: the pressed
    /// tile and the one chosen last are (RestScreen.swift HubTileView).
    public static let hub = ["breathing", "yoga", "grounding", "listen", "versus", "simon", "memory", "care"]
    public static let memoryPairs = 12
    public static let breathRounds = 5
    public static let ambientTrackIds = ["rain", "waves", "noise", "piano"]
    private static let countMax = 100_000.0

    // MARK: Persisted state (DEFAULT_GAMES; sanitizeGames is TOTAL: garbage falls back to defaults)

    public struct Record: Equatable, Sendable {
        public var wins = 0, losses = 0, draws = 0
        public init(wins: Int = 0, losses: Int = 0, draws: Int = 0) { self.wins = wins; self.losses = losses; self.draws = draws }
        public func counted(_ result: String) -> Record {
            var r = self
            switch result { case "win": r.wins += 1; case "loss": r.losses += 1; default: r.draws += 1 }
            return r
        }
    }

    public struct State: Equatable, Sendable {
        public var tttDifficulty = "hard"
        public var ttt = Record()
        public var memoryBest: Int? = nil
        public var simonBest = 0
        public var lastTrack: String? = nil
        public var volume = 0.6
        public var favorites: [String] = []
        public var breathingPattern = "box"
        public var dots = Record()
        public init() {}
    }

    private static func count(_ o: [String: JSONValue]?, _ k: String) -> Int? {
        guard let d = o?[k]?.number, d >= 0, d < countMax else { return nil }
        return Int(d)
    }
    private static func record(_ o: [String: JSONValue]?) -> Record { Record(wins: count(o, "wins") ?? 0, losses: count(o, "losses") ?? 0, draws: count(o, "draws") ?? 0) }

    public static func read(_ raw: String?) -> State {
        var s = State()
        guard let o = raw.flatMap({ JSONValue.parse($0)?.object }) else { return s }
        let t = o["ticTacToe"]?.object, m = o["memory"]?.object, a = o["ambient"]?.object, b = o["breathing"]?.object
        if let d = t?["difficulty"]?.string, d == "hard" || d == "normal" { s.tttDifficulty = d }
        s.ttt = record(t)
        // A record counts only when it was set on today's 12-pair board.
        if m?["pairs"]?.number == Double(memoryPairs), let best = count(m, "best"), best >= memoryPairs { s.memoryBest = best }
        s.simonBest = count(o["simon"]?.object, "best") ?? 0
        if let lt = a?["lastTrack"]?.string, ambientTrackIds.contains(lt) { s.lastTrack = lt }
        if let v = a?["volume"]?.number, (0...1).contains(v) { s.volume = v }
        let favs = a?["favorites"]?.array?.compactMap { $0.string } ?? []
        s.favorites = ambientTrackIds.filter { favs.contains($0) }
        if let p = b?["pattern"]?.string, p == "box" || p == "478" { s.breathingPattern = p }
        s.dots = record(o["dots"]?.object)
        return s
    }

    public static func write(_ s: State) -> String {
        func rec(_ r: Record) -> JSONValue { .object(["wins": .number(Double(r.wins)), "losses": .number(Double(r.losses)), "draws": .number(Double(r.draws))]) }
        return JSONValue.object([
            "ticTacToe": .object(["difficulty": .string(s.tttDifficulty), "wins": .number(Double(s.ttt.wins)), "losses": .number(Double(s.ttt.losses)), "draws": .number(Double(s.ttt.draws))]),
            "memory": .object(["best": s.memoryBest.map { .number(Double($0)) } ?? .null, "pairs": .number(Double(memoryPairs))]),
            "simon": .object(["best": .number(Double(s.simonBest))]),
            "ambient": .object(["lastTrack": s.lastTrack.map(JSONValue.string) ?? .null, "volume": .number(s.volume), "favorites": .array(s.favorites.map(JSONValue.string))]),
            "breathing": .object(["pattern": .string(s.breathingPattern)]),
            "dots": rec(s.dots),
        ]).encoded()
    }

    /// The reset control shows only when a score exists (dots, tic-tac-toe, memory, simon).
    public static func hasScores(_ s: State) -> Bool { s.ttt != Record() || s.dots != Record() || s.memoryBest != nil || s.simonBest > 0 }

    /// Clears scores only; difficulty, sound and breathing choices stay (GamesHub.jsx resetScores).
    public static func resetScores(_ s: State) -> State {
        var r = s; r.ttt = Record(); r.dots = Record(); r.memoryBest = nil; r.simonBest = 0; return r
    }

    public static func toggleFavorite(_ s: State, _ id: String) -> State {
        var r = s
        r.favorites = ambientTrackIds.filter { $0 == id ? !s.favorites.contains($0) : s.favorites.contains($0) }
        return r
    }

    /// ListenPlayer orderTracks: her favourites first, each group in catalogue order.
    public static func orderTracks(_ ids: [String], favorites: [String]) -> [String] {
        ids.filter { favorites.contains($0) } + ids.filter { !favorites.contains($0) }
    }

    // MARK: Tic-tac-toe (TicTacToe.jsx): she is X and goes first; Dashtan is O

    private static let lines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]]

    /// "X" | "O" | "draw" | nil
    public static func winnerOf(_ b: [String?]) -> String? {
        for l in lines where b[l[0]] != nil && b[l[0]] == b[l[1]] && b[l[0]] == b[l[2]] { return b[l[0]] }
        return b.allSatisfy { $0 != nil } ? "draw" : nil
    }

    private static func minimax(_ b: [String?], _ player: String) -> Int {
        switch winnerOf(b) { case "O": return 1; case "X": return -1; case "draw": return 0; default: break }
        let scores = b.indices.filter { b[$0] == nil }.map { i -> Int in
            var next = b; next[i] = player
            return minimax(next, player == "O" ? "X" : "O")
        }
        return player == "O" ? scores.max()! : scores.min()!
    }

    /// Hard never loses; normal plays a random square one move in five, as the PWA does.
    public static func bestMove<G: RandomNumberGenerator>(_ b: [String?], difficulty: String, using rng: inout G) -> Int {
        let empty = b.indices.filter { b[$0] == nil }
        guard !empty.isEmpty else { return -1 }
        if difficulty == "normal" && Double.random(in: 0..<1, using: &rng) < 0.2 { return empty.randomElement(using: &rng)! }
        var best = -1, bestScore = Int.min
        for i in empty {
            var next = b; next[i] = "O"
            let score = minimax(next, "X")
            if score > bestScore { best = i; bestScore = score }
        }
        return best
    }

    public static func bestMove(_ b: [String?], difficulty: String) -> Int {
        var rng = SystemRandomNumberGenerator()
        return bestMove(b, difficulty: difficulty, using: &rng)
    }

    public static func tttResult(_ winner: String) -> String { winner == "X" ? "win" : winner == "O" ? "loss" : "draw" }

    // MARK: Memory (MemoryMatch.jsx)

    public static let facePool = ["moon", "sun", "bell", "cloud", "lock", "phone", "heart", "leaf", "drop", "ring", "bolt", "check", "stop", "play", "cards", "wave", "note", "chat"]

    /// 12 distinct faces from the pool, each twice, shuffled.
    public static func memoryDeck<G: RandomNumberGenerator>(using rng: inout G) -> [String] {
        Array(facePool.shuffled(using: &rng).prefix(memoryPairs)).flatMap { [$0, $0] }.shuffled(using: &rng)
    }
    public static func memoryDeck() -> [String] { var rng = SystemRandomNumberGenerator(); return memoryDeck(using: &rng) }

    /// A lower move count is a better record; nil means never finished.
    public static func isNewMemoryBest(_ best: Int?, moves: Int) -> Bool { best.map { moves < $0 } ?? true }

    // MARK: Content (content/games.<locale>.json)

    public struct Phase: Equatable, Sendable { public let key: String; public let label: String; public let ms: Int }
    public struct BreathPattern: Equatable, Sendable, Identifiable { public let id: String; public let label: String; public let phases: [Phase] }
    public struct Pose: Equatable, Sendable, Identifiable { public let id: String; public let label: String; public let cue: String; public let holdSec: Int; public let note: String? }
    public struct Step: Equatable, Sendable { public let n: Int; public let prompt: String; public let sense: String }
    public struct Track: Equatable, Sendable, Identifiable { public let id: String; public let label: String; public let tagline: String }
    public struct Org: Equatable, Sendable, Identifiable {
        public let id: String; public let group: String; public let name: String; public let about: String
        public let donate: String; public let handle: String?; public let instagram: String?
    }
    public struct Content: Equatable, Sendable {
        public let breath: [BreathPattern]; public let poses: [Pose]; public let grounding: [Step]; public let tracks: [Track]; public let orgs: [Org]
    }

    public enum ContentError: Error { case malformed }

    public static func parseContent(_ text: String) throws -> Content {
        guard let o = JSONValue.parse(text)?.object, let patterns = o["breathPatterns"]?.object else { throw ContentError.malformed }
        func s(_ e: [String: JSONValue], _ k: String) throws -> String { guard let v = e[k]?.string else { throw ContentError.malformed }; return v }
        let breath = try (o["breathOrder"]?.array ?? []).map { idv -> BreathPattern in
            guard let id = idv.string, let p = patterns[id]?.object else { throw ContentError.malformed }
            let phases = try (p["phases"]?.array ?? []).map { ph -> Phase in
                guard let x = ph.object else { throw ContentError.malformed }
                return Phase(key: try s(x, "key"), label: try s(x, "label"), ms: Int(x["ms"]?.number ?? 0))
            }
            return BreathPattern(id: id, label: try s(p, "label"), phases: phases)
        }
        let poses = try (o["yogaPoses"]?.array ?? []).compactMap { $0.object }.map { x in
            Pose(id: try s(x, "id"), label: try s(x, "label"), cue: try s(x, "cue"), holdSec: Int(x["holdSec"]?.number ?? 0), note: x["note"]?.string)
        }
        let grounding = try (o["groundingSteps"]?.array ?? []).compactMap { $0.object }.map { x in
            Step(n: Int(x["n"]?.number ?? 0), prompt: try s(x, "prompt"), sense: try s(x, "sense"))
        }
        let tracks = try (o["ambientTracks"]?.array ?? []).compactMap { $0.object }.map { x in
            Track(id: try s(x, "id"), label: try s(x, "label"), tagline: try s(x, "tagline"))
        }
        let orgs = try (o["careOrgs"]?.array ?? []).compactMap { $0.object }.map { x in
            Org(id: try s(x, "id"), group: try s(x, "group"), name: try s(x, "name"), about: try s(x, "about"),
                donate: try s(x, "donate"), handle: x["handle"]?.string, instagram: x["instagram"]?.string)
        }
        return Content(breath: breath, poses: poses, grounding: grounding, tracks: tracks, orgs: orgs)
    }

    public static let careIcons = ["animals": "paw", "women": "woman", "nature": "tree", "children": "kid"]
}
