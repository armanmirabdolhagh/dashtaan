import Testing
import Foundation
@testable import Dashtan

/// The Rest tab's rules. Expected sanitizer values were taken from running src/engine.js sanitizeGames.
/// Swift twin of `GamesModelTest.kt`.
extension DashtanTests {
@Suite("Games model")
struct GamesModelTests {
    static let content = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
        .deletingLastPathComponent().appendingPathComponent("Dashtan/Resources/content")

    @Test("sanitizer matches the PWA")
    func sanitizer() {
        let raw = #"{"ticTacToe":{"difficulty":"insane","wins":3.7,"losses":-1,"draws":"x"},"memory":{"best":20,"pairs":12},"simon":{"best":9},"ambient":{"lastTrack":"disco","volume":2,"favorites":["piano","x","rain"]},"breathing":{"pattern":"478"},"dots":{"wins":2}}"#
        let s = GamesModel.read(raw)
        #expect(s.tttDifficulty == "hard")
        #expect(s.ttt == GamesModel.Record(wins: 3))
        #expect(s.memoryBest == 20)
        #expect(s.simonBest == 9)
        #expect(s.lastTrack == nil)
        #expect(s.volume == 0.6)
        #expect(s.favorites == ["rain", "piano"])
        #expect(s.breathingPattern == "478")
        #expect(s.dots == GamesModel.Record(wins: 2))
        #expect(GamesModel.read(#"{"memory":{"best":7,"pairs":6}}"#).memoryBest == nil)
        #expect(GamesModel.read(#"{"memory":{"best":11,"pairs":12}}"#).memoryBest == nil)
        #expect(GamesModel.read(nil) == GamesModel.State())
        #expect(GamesModel.read("not json") == GamesModel.State())
    }

    @Test("write then read round-trips")
    func roundTrip() {
        var s = GamesModel.State()
        s.tttDifficulty = "normal"; s.ttt = .init(wins: 1, losses: 2, draws: 3); s.memoryBest = 30; s.simonBest = 4
        s.lastTrack = "waves"; s.volume = 0.3; s.favorites = ["noise"]; s.breathingPattern = "478"; s.dots = .init(wins: 5, draws: 1)
        #expect(GamesModel.read(GamesModel.write(s)) == s)
    }

    @Test("reset clears scores only")
    func reset() {
        var s = GamesModel.State(); s.tttDifficulty = "normal"; s.ttt = .init(wins: 1); s.simonBest = 3; s.volume = 0.2
        #expect(GamesModel.hasScores(s))
        let r = GamesModel.resetScores(s)
        #expect(!GamesModel.hasScores(r))
        #expect(r.tttDifficulty == "normal" && r.volume == 0.2)
    }

    @Test("hard tic-tac-toe never loses, along every line of play")
    func hardNeverLoses() {
        var games = 0
        var lost = false
        func play(_ b: [String?]) {
            if let w = GamesModel.winnerOf(b) { games += 1; if w == "X" { lost = true }; return }
            for i in 0..<9 where b[i] == nil {
                var next = b; next[i] = "X"
                if GamesModel.winnerOf(next) == nil { next[GamesModel.bestMove(next, difficulty: "hard")] = "O" }
                play(next)
            }
        }
        play(Array(repeating: nil, count: 9))
        #expect(!lost)
        #expect(games > 100)
    }

    @Test("memory deck is twelve distinct pairs")
    func memoryDeck() {
        let deck = GamesModel.memoryDeck()
        #expect(deck.count == 24)
        #expect(Set(deck).count == 12)
        #expect(Dictionary(grouping: deck, by: { $0 }).values.allSatisfy { $0.count == 2 })
        #expect(GamesModel.isNewMemoryBest(nil, moves: 40) && GamesModel.isNewMemoryBest(30, moves: 29) && !GamesModel.isNewMemoryBest(30, moves: 30))
    }

    @Test("favourites list first")
    func favourites() {
        #expect(GamesModel.orderTracks(["rain", "waves", "noise", "piano"], favorites: ["piano"]) == ["piano", "rain", "waves", "noise"])
        let s = GamesModel.toggleFavorite(GamesModel.State(), "waves")
        #expect(s.favorites == ["waves"])
        #expect(GamesModel.toggleFavorite(s, "waves").favorites.isEmpty)
    }

    @Test("every locale's content parses, in the PWA's order")
    func content() throws {
        for l in ["fa", "ar", "ur", "ps", "en", "es", "fr", "hy"] {
            let c = try GamesModel.parseContent(String(contentsOf: Self.content.appendingPathComponent("games.\(l).json"), encoding: .utf8))
            #expect(c.breath.map(\.id) == ["478", "box"])
            #expect(c.poses.count == 5 && c.grounding.count == 5 && c.tracks.count == 4)
            #expect(!c.orgs.isEmpty && c.orgs.allSatisfy { $0.donate.hasPrefix("https://") })
        }
    }
}
}
