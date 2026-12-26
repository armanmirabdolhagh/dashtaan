import Foundation
import Testing
@testable import Dashtan

/// The growing wait after wrong PINs (src/pinDelay.js, 2026-12-23), and the other decoy fixes of that day's fix list.
extension DashtanTests {
@Suite("Wrong-PIN wait and decoy fixes")
struct PinDelayTests {
    @Test("four tries are free, then 30 s, 1, 5 and 15 minutes")
    func growth() {
        #expect([1, 4, 5, 6, 7, 8, 50].map { PinDelay.waitAfter($0) / 1000 } == [0, 0, 30, 60, 300, 900, 900])
    }

    @Test("the wait survives a restart, ends on time, and a clock set back cannot stretch it")
    func stored() throws {
        let name = "dashtan.pinDelayTests"
        let defaults = try #require(UserDefaults(suiteName: name))
        defer { defaults.removePersistentDomain(forName: name) }
        PinTriesStore.clear(defaults)
        let now: Int64 = 1_000_000_000
        for _ in 0..<5 { PinTriesStore.recordWrong(nowMillis: now, defaults) }
        let tries = PinTriesStore.read(defaults)
        #expect(PinDelay.waitLeft(tries, nowMillis: now + 10_000) == 20_000)
        #expect(PinDelay.waitLeft(tries, nowMillis: now + 30_000) == 0)
        #expect(PinDelay.waitLeft(tries, nowMillis: now - 86_400_000) == 30_000)
        PinTriesStore.clear(defaults)
        #expect(PinTriesStore.read(defaults) == PinDelay.Tries())
        #expect(PinDelay.format(299_100) == "5:00")
        #expect(PinDelay.format(4_000) == "0:04")
    }

    @Test("under decoy the read list holds only today's decoy cards, in their own words")
    func decoyHistory() {
        let today = "2026-12-23"
        let card = FeedModel.Card(id: "preventWarning", tone: "signal", icon: "insight", title: "decoy", text: "decoy text")
        let read: FeedModel.ReadMap = [
            "2026-12-22:possiblePregnancy": .init(title: "pregnancy", readAt: "2026-12-22", text: "test"),
            card.key(today): .init(title: "real", readAt: today, text: "real text"),
        ]
        #expect(FeedModel.decoyReadHistory([card], read, today: today).map(\.entry.title) == ["decoy"])
        #expect(FeedModel.readHistory(read, today: today).count == 2)
    }

    @Test("VoiceOver hears the legend's words for a day")
    func dayStates() {
        var cell = CalendarGrid.Cell(iso: "2026-12-23", dayNumber: 2)
        #expect(cell.stateKeys.isEmpty)
        cell.period = true; cell.isToday = true
        #expect(cell.stateKeys == ["insights.legend.today", "calendar.legend.period"])
        var fertile = CalendarGrid.Cell(iso: "2026-12-24", dayNumber: 3)
        fertile.fertile = true; fertile.fertileOpen = true
        #expect(fertile.stateKeys == ["calendar.legend.fertileOpen"])
    }
}
}
