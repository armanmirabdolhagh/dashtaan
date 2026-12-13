import Testing
import Foundation
@testable import Dashtan

/// ProfileSettings.jsx / App.jsx onSetGoal as ProfileEditModel ports them. Swift twin of `ProfileEditModelTest.kt`.
extension DashtanTests {
@Suite("Profile edit model")
struct ProfileEditModelTests {
    static let today = "2026-10-23"
    static let her = UserProfile(lifeStage: "reproductive", intents: ["bleeding"], completedAt: "2026-01-01")

    static func vault(_ p: UserProfile = her, goal: String = "track") -> CoercionSafeStore.VaultState {
        var v = CoercionSafeStore.VaultState(); v.profile = p; v.trackingGoal = goal; return v
    }

    @Test("changing to prevent needs the FAM confirm, nothing else does")
    func preventConfirm() {
        #expect(ProfileEditModel.needsPreventConfirm(current: "track", next: "prevent"))
        #expect(ProfileEditModel.needsPreventConfirm(current: "conceive", next: "prevent"))
        #expect(!ProfileEditModel.needsPreventConfirm(current: "prevent", next: "prevent"))
        #expect(!ProfileEditModel.needsPreventConfirm(current: "track", next: "conceive"))
    }

    @Test("an edit keeps the rest of her profile")
    func keepsProfile() {
        var p = Self.her; p.conceiveSince = "2026-05-01"
        let out = ProfileEditModel.setLifeStage(Self.vault(p, goal: "conceive"), "perimenopause", today: Self.today).state.profile!
        #expect(out.completedAt == "2026-01-01")
        #expect(out.conceiveSince == "2026-05-01")
        #expect(out.lastReviewedAt == Self.today)
        #expect(out.intents == ["bleeding"])
    }

    @Test("conceiveSince is stamped entering conceive, kept on re-save, cleared leaving")
    func conceiveSince() {
        let c = ProfileEditModel.setGoal(Self.vault(), "conceive", today: Self.today).state
        #expect(c.profile?.conceiveSince == Self.today)
        #expect(ProfileEditModel.setGoal(c, "conceive", today: "2026-12-01").state.profile?.conceiveSince == Self.today)
        #expect(ProfileEditModel.setGoal(c, "track", today: Self.today).state.profile?.conceiveSince == nil)
    }

    @Test("DRSP auto-starts only on, and only for adult stages")
    func drsp() {
        let on = ProfileEditModel.setIntents(Self.vault(), ["symptoms"], today: Self.today)
        #expect(on.state.drspEnabled == true)
        #expect(on.state.profile?.drspPromptSince == Self.today)
        #expect(on.pingKey == "profileSettings.intents.drspAutoStartPing")
        #expect(ProfileEditModel.setIntents(on.state, [], today: Self.today).state.drspEnabled == true)
        var teen = Self.her; teen.lifeStage = "menarche"
        #expect(ProfileEditModel.setIntents(Self.vault(teen), ["symptoms"], today: Self.today).state.drspEnabled == nil)
    }

    @Test("literacy changes no tabs for anyone, a teen included (wiki tab removed 2026-11-03)")
    func literacyNoTabs() {
        var teen = Self.her; teen.lifeStage = "menarche"
        for v in [Self.vault(teen), Self.vault()] {
            #expect(ProfileEditModel.setIntents(v, ["literacy"], today: Self.today).state.backupPassthroughJson == v.backupPassthroughJson)
        }
    }

    @Test("leaving a pregnancy archives it unless it was under a week")
    func pregnancyEnd() {
        var preg = Self.her; preg.lifeStage = "pregnant"
        var long = Self.vault(preg); long.pregnantSince = "2026-08-01"
        let ended = ProfileEditModel.setLifeStage(long, "reproductive", today: Self.today).state
        #expect(ended.pregnantSince == nil)
        #expect(ended.pregnancyHistory == [PregnancyEpisode(since: "2026-08-01", endedOn: Self.today)])
        var short = Self.vault(preg); short.pregnantSince = "2026-10-20"
        #expect(ProfileEditModel.setLifeStage(short, "reproductive", today: Self.today).state.pregnancyHistory.isEmpty)
        let delivered = ProfileEditModel.setLifeStage(long, "postpartum", today: Self.today).state
        #expect(delivered.pregnantSince == nil && delivered.pregnancyHistory.isEmpty)
    }

    @Test("the avoid hint shows only while the gap is real")
    func avoidHint() {
        #expect(ProfileEditModel.showAvoidHint(["avoid"], trackingGoal: "track"))
        #expect(!ProfileEditModel.showAvoidHint(["avoid"], trackingGoal: "prevent"))
        #expect(!ProfileEditModel.showAvoidHint(["bleeding"], trackingGoal: "track"))
    }

    // MARK: Contraception: App.jsx onContraceptionSet / onContraceptionStop

    @Test("switching method archives the old episode, closed today when never stopped")
    func switchArchives() {
        var s = CoercionSafeStore.VaultState()
        s.contraceptionState = ContraceptionState(method: "shortActing", since: "2026-01-10")
        let c = ProfileEditModel.setContraception(s, "copperIud", today: Self.today).contraceptionState
        #expect(c == ContraceptionState(method: "copperIud", since: Self.today, stoppedAt: nil,
                                        history: [ContraceptionEpoch(method: "shortActing", since: "2026-01-10", stoppedAt: Self.today)]))
    }

    @Test("renewing the running method updates the same episode, a restart after a stop is a new one")
    func renewAndRestart() {
        var s = CoercionSafeStore.VaultState()
        s.contraceptionState = ContraceptionState(method: "injectable", since: "2026-07-01")
        let renewed = ProfileEditModel.setContraception(s, "injectable", today: Self.today).contraceptionState!
        #expect(renewed.since == Self.today && renewed.history.isEmpty)
        let stopped = ProfileEditModel.stopContraception(s, today: "2026-09-01")
        #expect(ProfileEditModel.activeMethod(stopped) == nil)
        #expect(ProfileEditModel.contraceptionStatusKey(stopped) == "contraception.status.inactive")
        let restarted = ProfileEditModel.setContraception(stopped, "injectable", today: Self.today).contraceptionState!
        #expect(restarted.history == [ContraceptionEpoch(method: "injectable", since: "2026-07-01", stoppedAt: "2026-09-01")])
        #expect(ProfileEditModel.stopContraception(CoercionSafeStore.VaultState(), today: Self.today) == CoercionSafeStore.VaultState())
        #expect(ProfileEditModel.contraceptionStatusKey(ProfileEditModel.setContraception(CoercionSafeStore.VaultState(), "copperIud", today: Self.today))
                == "contraception.status.copperIudActive")
    }

    @Test("a method set and stopped or replaced on the same day is an undo (2026-11-29)")
    func sameDayUndo() {
        let past = [ContraceptionEpoch(method: "larc", since: "2025-03-01", stoppedAt: "2026-06-01")]
        var s = CoercionSafeStore.VaultState()
        s.contraceptionState = ContraceptionState(method: "injectable", since: Self.today, stoppedAt: nil, history: past)
        #expect(ProfileEditModel.stopContraception(s, today: Self.today).contraceptionState == ContraceptionState(history: past))
        let replaced = ProfileEditModel.setContraception(s, "shortActing", today: Self.today).contraceptionState!
        #expect(replaced.history == past)
    }

    // MARK: Pregnancy and delivery: PostpartumSettings.jsx, onPostpartumClear, onPregnancyEnd

    @Test("pregnancy off archives only a long entry; the end button always archives")
    func pregnancySwitchAndEnd() {
        var p = Self.her; p.lifeStage = "pregnant"
        var short = Self.vault(p); short.pregnantSince = "2026-10-20"
        let off = ProfileEditModel.pregnancyOff(short, today: Self.today)
        #expect(off.pregnantSince == nil && off.pregnancyHistory.isEmpty)
        #expect(off.profile?.lifeStage == "reproductive")
        #expect(ProfileEditModel.pregnancyEnded(short, today: Self.today).pregnancyHistory == [PregnancyEpisode(since: "2026-10-20", endedOn: Self.today)])
        var long = short; long.pregnantSince = "2026-08-01"
        #expect(ProfileEditModel.pregnancyOff(long, today: Self.today).pregnancyHistory == [PregnancyEpisode(since: "2026-08-01", endedOn: Self.today)])
    }

    @Test("a delivery date ends pregnancy; clearing it archives the date; pregnancy on keeps history")
    func delivery() {
        var s = CoercionSafeStore.VaultState(); s.pregnantSince = "2026-01-01"
        let d = ProfileEditModel.setBreastfeeding(ProfileEditModel.setDelivery(s, date: "2026-10-01"), true)
        #expect(d.pregnantSince == nil && d.postpartum?.since == "2026-10-01" && d.postpartum?.breastfeeding == true)
        let cleared = ProfileEditModel.clearDelivery(d)
        #expect(cleared.postpartum == PostpartumState(since: nil, breastfeeding: false, history: [PostpartumEpoch(since: "2026-10-01")]))
        let preg = ProfileEditModel.startPregnancy(d, today: Self.today)
        #expect(preg.pregnantSince == Self.today && preg.postpartum?.since == nil && preg.postpartum?.breastfeeding == false)
    }
}
}
