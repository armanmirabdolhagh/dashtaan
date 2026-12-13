import Testing
@testable import Dashtan

/// index.css's shell expressions as ShellInsets computes them. Twin of android-native's ShellControlsTest.kt.
extension DashtanTests {
@Suite("Shell insets")
struct ShellInsetsTests {
    private func near(_ a: Double, _ b: Double) -> Bool { abs(a - b) < 0.01 }

    @Test("a phone as wide as the PWA's frame takes the full insets")
    func fullInsets() {
        let i = ShellInsets.forScreen(width: 411, height: 891)
        #expect(i.gutter == 16)
        #expect(near(i.headInline, 22.74), "6% of the 379pt column")
        #expect(i.blockInline == 28)
        #expect(i.insightsInline == 24, "10vw - 16 = 25.1, capped at 24")
        #expect(near(i.headMinHeight, 89.1))
        #expect(near(i.headlineMinHeight, 151.47))
        #expect(near(i.monthMinHeight, 374.22))
    }

    @Test("up to 380 wide the headline and the month give their inset back")
    func narrow() {
        #expect(ShellInsets.forScreen(width: 380, height: 800).blockInline == 12, "@media(max-width:380px)")
        #expect(ShellInsets.forScreen(width: 381, height: 800).blockInline == 28)
    }

    @Test("Narengi is 96pt up to 380 wide and 112pt past it, as on the PWA and Android")
    func narengiHeight() {
        #expect(ShellInsets.forScreen(width: 375, height: 667).narengiHeight == 96, "an iPhone SE")
        #expect(ShellInsets.forScreen(width: 380, height: 800).narengiHeight == 96, "@media(max-width:380px)")
        #expect(ShellInsets.forScreen(width: 381, height: 800).narengiHeight == 112)
        #expect(ShellInsets.forScreen(width: 402, height: 874).narengiHeight == 112)
    }

    @Test("the Insights inset is clamped at both ends")
    func clamped() {
        #expect(ShellInsets.forScreen(width: 160, height: 600).insightsInline == 4, "10vw - 16 = 0, floored at 4")
        #expect(near(ShellInsets.forScreen(width: 360, height: 800).insightsInline, 20))
    }

    @Test("upper case follows the language: English is cased, Persian has no case")
    func uppercase() {
        #expect(ShellInsets.uppercase("October 2026", locale: "en") == "OCTOBER 2026")
        #expect(ShellInsets.uppercase("آذر ۱۴۰۵", locale: "fa") == "آذر ۱۴۰۵")
    }
}
}
