import Testing
@testable import Dashtan

/// Batch B of the iOS parity audit (2026-12-04): the swipe rule of SwipeArea.jsx / locale-core.js swipeStep, and
/// when the app pulses (App.jsx toggleDay and the PWA's other `haptic(ms)` calls).
extension DashtanTests {
@Suite("Swipe and haptics follow the PWA")
struct HapticAndSwipeTests {
    @Test("in RTL a rightward drag is next, in LTR a leftward one")
    func direction() {
        #expect(SwipeStep.decide(dx: 80, dy: 0, rtl: true) == .next)
        #expect(SwipeStep.decide(dx: -80, dy: 0, rtl: true) == .prev)
        #expect(SwipeStep.decide(dx: -80, dy: 0, rtl: false) == .next)
        #expect(SwipeStep.decide(dx: 80, dy: 0, rtl: false) == .prev)
    }

    @Test("a short drag, or one more down than across, is no step")
    func threshold() {
        #expect(SwipeStep.decide(dx: 47, dy: 0, rtl: true) == nil)
        #expect(SwipeStep.decide(dx: 48, dy: 0, rtl: true) == .next)
        #expect(SwipeStep.decide(dx: 90, dy: 90, rtl: true) == nil)
        #expect(SwipeStep.decide(dx: 90, dy: -120, rtl: false) == nil)
    }

    @Test("the content follows only an across drag, and at most 0.45 of its width")
    func follow() {
        #expect(SwipeStep.follow(dx: 30, dy: 40, width: 300) == 0)
        #expect(SwipeStep.follow(dx: 60, dy: 10, width: 300) == 60)
        #expect(SwipeStep.follow(dx: 400, dy: 0, width: 300) == 135)
        #expect(SwipeStep.follow(dx: -400, dy: 0, width: 300) == -135)
    }

    @Test("a day write pulses as App.jsx toggleDay does")
    func dayWrite() {
        let blank = DayEntry()
        #expect(HapticRule.forDayWrite(old: nil, new: DayEntry(flow: "light")) == 18)
        #expect(HapticRule.forDayWrite(old: DayEntry(flow: "light"), new: DayEntry(flow: "heavy")) == 18)
        #expect(HapticRule.forDayWrite(old: DayEntry(flow: "light"), new: nil) == 8)
        #expect(HapticRule.forDayWrite(old: nil, new: DayEntry(energy: 3)) == 8)
        #expect(HapticRule.forDayWrite(old: nil, new: DayEntry(symptoms: ["cramps"])) == 8)
        #expect(HapticRule.forDayWrite(old: nil, new: DayEntry(sympLevels: ["cramps": 2])) == 8)
        #expect(HapticRule.forDayWrite(old: nil, new: DayEntry(pbac: PbacEntry(flooding: 1))) == 6)
        // Nothing for what the PWA does not pulse: a BBT typed digit by digit, a note, and no change at all.
        #expect(HapticRule.forDayWrite(old: nil, new: DayEntry(bbt: 36.5)) == nil)
        #expect(HapticRule.forDayWrite(old: DayEntry(bbt: 36.5), new: DayEntry(bbt: 36.6)) == nil)
        #expect(HapticRule.forDayWrite(old: blank, new: DayEntry(notes: "x")) == nil)
        #expect(HapticRule.forDayWrite(old: nil, new: nil) == nil)
    }

    @Test("a duration maps to a lighter or firmer impact, in order")
    func feel() {
        #expect(Haptics.feel(6).style == .light && Haptics.feel(8).style == .light)
        #expect(Haptics.feel(10).style == .medium && Haptics.feel(12).style == .medium)
        #expect(Haptics.feel(18).style == .heavy && Haptics.feel(24).style == .heavy)
        #expect(Haptics.feel(6).intensity < Haptics.feel(8).intensity)
        #expect(Haptics.feel(18).intensity < Haptics.feel(24).intensity)
    }
}
}
