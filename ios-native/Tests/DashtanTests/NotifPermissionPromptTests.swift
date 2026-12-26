import Testing
import Foundation
@testable import Dashtan

/// The notification ask (web NotifPermissionCard.jsx `notifPermissionAskDue`, test/tester-report-fixes.test.js),
/// ported 2026-12-26: explained first, on Calendar, once, and only while iOS has not decided.
/// Twin of NotifPermissionPromptTest.kt.
extension DashtanTests {
@Suite("Notification permission ask")
struct NotifPermissionPromptTests {
    static let due = NotifPermissionPrompt.State(isLocked: false, isDecoy: false, setupDone: true, seen: [],
                                                 settings: .init(), permissionUndecided: true, tab: "calendar")
    static func with(_ change: (inout NotifPermissionPrompt.State) -> Void) -> Bool {
        var s = due; change(&s); return NotifPermissionPrompt.isDue(s)
    }

    @Test("due on Calendar for an undecided phone")
    func dueOnCalendar() { #expect(NotifPermissionPrompt.isDue(Self.due)) }

    @Test("never under decoy, while locked or during onboarding")
    func gates() {
        #expect(!Self.with { $0.isDecoy = true })
        #expect(!Self.with { $0.isLocked = true })
        #expect(!Self.with { $0.setupDone = false })
    }

    @Test("once ever")
    func once() { #expect(!Self.with { $0.seen = [NotifPermissionPrompt.asked] }) }

    @Test("not when iOS has decided, or on another tab")
    func decidedOrOtherTab() {
        #expect(!Self.with { $0.permissionUndecided = false })
        for tab in ["insights", "data", "settings", "notifications", "games", "screening"] {
            #expect(!Self.with { $0.tab = tab }, "\(tab)")
        }
    }

    @Test("not when she wants no reminders")
    func noReminders() {
        let allOff = NotifSettingsModel.toggles.reduce(NotificationsAndWidgets.NotificationSettings()) { NotifSettingsModel.with($0, $1.key, false) }
        #expect(!Self.with { $0.settings = allOff })
    }

    @Test("«not now» leaves no reminder switch showing on without permission")
    func shownOn() {
        for t in NotifSettingsModel.toggles {
            #expect(!NotifPermissionPrompt.shownOn(true, key: t.key, permitted: false), "\(t.key)")
            #expect(NotifPermissionPrompt.shownOn(true, key: t.key, permitted: true), "\(t.key)")
            #expect(!NotifPermissionPrompt.shownOn(false, key: t.key, permitted: true), "\(t.key)")
        }
        #expect(NotifPermissionPrompt.shownOn(true, key: "hideContent", permitted: false))
    }
}
}
