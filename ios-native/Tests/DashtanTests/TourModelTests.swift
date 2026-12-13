import Testing
import Foundation
@testable import Dashtan

/// The tour card's placement (SpotlightTour.jsx) and onboarding's unanswered contraception step. Twin of
/// android-native's TourModelTest.kt, with the same numbers (Android's px at density 1 are these points).
extension DashtanTests {
@Suite("Tour card placement, unanswered contraception")
struct TourModelTests {
    private func place(_ top: Double, _ bottom: Double, _ card: Double, vh: Double = 800) -> TourModel.CardPlacement {
        TourModel.placeCard(.init(cutoutTop: top, cutoutBottom: bottom, viewportH: vh, cardHeight: card))
    }

    @Test("the card goes under the cutout when it fits")
    func under() {
        // 800 - 300 = 500 below, >= 220 + 16: under the cutout, 10 down.
        #expect(place(100, 300, 220) == .init(top: 310, pinnedBottom: nil))
        // Exactly card + 16 below still fits (the PWA's >=).
        #expect(place(100, 564, 220) == .init(top: 574, pinnedBottom: nil))
    }

    @Test("the card goes above when only above fits, never closer than 12 to the top")
    func above() {
        #expect(place(500, 700, 220) == .init(top: 270, pinnedBottom: nil), "500 - 220 - 10")
        // Room above exactly card + 16: placed at 236 - 220 - 10 = 6, clamped to 12.
        #expect(place(236, 700, 220) == .init(top: 12, pinnedBottom: nil))
    }

    @Test("the card is pinned to the bottom when neither fits")
    func pinned() {
        #expect(place(200, 650, 220) == .init(top: nil, pinnedBottom: 16))
    }

    @Test("nothing shows ticked on the contraception step until she answers")
    func contraceptionUnanswered() {
        let fresh = OnboardingFlow.Draft()
        // «نه / ترجیح می‌دم نگم» is id nil, the same as the unanswered default: it must not show as chosen.
        #expect(!OnboardingFlow.contraceptionPicked(fresh, nil))
        var saidNo = fresh; saidNo.contraceptionMethod = nil; saidNo.contraceptionAnswered = true
        #expect(OnboardingFlow.contraceptionPicked(saidNo, nil))
        #expect(!OnboardingFlow.contraceptionPicked(saidNo, "larc"))
        var larc = fresh; larc.contraceptionMethod = "larc"; larc.contraceptionAnswered = true
        #expect(OnboardingFlow.contraceptionPicked(larc, "larc"))
    }
}
}
