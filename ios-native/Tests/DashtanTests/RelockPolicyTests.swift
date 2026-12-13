import Testing
@testable import Dashtan

/// App.jsx: `lock?.enabled && hiddenAt.current && Date.now() - hiddenAt.current > 60000`.
extension DashtanTests {
@Suite("Re-lock policy")
struct RelockPolicyTests {
    @Test("locks only with a PIN, after more than a minute hidden")
    func rule() {
        let hidden: Int64 = 1_000_000
        #expect(RelockPolicy.shouldRelock(hasPin: true, hiddenAtMillis: hidden, nowMillis: hidden + 60_001))
        #expect(!RelockPolicy.shouldRelock(hasPin: true, hiddenAtMillis: hidden, nowMillis: hidden + 60_000))
        #expect(!RelockPolicy.shouldRelock(hasPin: false, hiddenAtMillis: hidden, nowMillis: hidden + 600_000))
        #expect(!RelockPolicy.shouldRelock(hasPin: true, hiddenAtMillis: 0, nowMillis: hidden + 600_000))
    }

    @Test("the test-only limit moves only the threshold; without one the shipped minute applies")
    func testLimit() {
        let hidden: Int64 = 1_000_000
        #expect(RelockPolicy.shouldRelock(hasPin: true, hiddenAtMillis: hidden, nowMillis: hidden + 2_001, limitMs: 2_000))
        #expect(!RelockPolicy.shouldRelock(hasPin: true, hiddenAtMillis: hidden, nowMillis: hidden + 2_000, limitMs: 2_000))
        #expect(!RelockPolicy.shouldRelock(hasPin: false, hiddenAtMillis: hidden, nowMillis: hidden + 600_000, limitMs: 2_000))
        #expect(!RelockPolicy.shouldRelock(hasPin: true, hiddenAtMillis: 0, nowMillis: hidden + 600_000, limitMs: 2_000))
        #expect(!RelockPolicy.shouldRelock(hasPin: true, hiddenAtMillis: hidden, nowMillis: hidden + 59_000), "the default is still 60 s")
    }

    @Test("a PIN locks at once only when it is newly set (twin of locksAtOnceOnlyWhenAPinIsNewlySet)")
    func locksOnPinSet() {
        #expect(RelockPolicy.locksOnPinSet(hadPin: false, hasPin: true))
        #expect(!RelockPolicy.locksOnPinSet(hadPin: true, hasPin: true), "already locked or unlocked: no change")
        #expect(!RelockPolicy.locksOnPinSet(hadPin: true, hasPin: false), "turning the lock off")
        #expect(!RelockPolicy.locksOnPinSet(hadPin: false, hasPin: false))
    }
}
}
