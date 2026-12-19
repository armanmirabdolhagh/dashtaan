import Foundation

/// The in-app privacy page (components.jsx PrivacyPolicy), cut to what is TRUE of the native apps. A
/// privacy page that promises something the app does not do is worse than a shorter page, so these PWA
/// paragraphs are left out, not reworded (rewording reviewed copy would be new, unreviewed copy):
/// `privacyPolicy.item.deviceOnly` (about the browser's site storage), `privacyPolicy.pushRelay.*` (no
/// relay natively), and `privacyPolicy.item.lockScreenHiding` where the device does not hide the app in
/// the task switcher (iOS always does: the privacy curtain). Twin of PrivacyModel.kt.
public enum PrivacyModel {
    public struct Item: Sendable, Equatable { public let labelKey: String; public let textKey: String }

    public static func items(hidesAppInSwitcher: Bool) -> [Item] {
        var out = [
            Item(labelKey: "privacyPolicy.item.noAccount.label", textKey: "privacyPolicy.item.noAccount.text"),
            Item(labelKey: "privacyPolicy.item.offline.label", textKey: "privacyPolicy.item.offline.text"),
            Item(labelKey: "privacyPolicy.item.noTracking.label", textKey: "privacyPolicy.item.noTracking.text"),
            Item(labelKey: "privacyPolicy.item.localErrors.label", textKey: "privacyPolicy.item.localErrors.text"),
        ]
        if hidesAppInSwitcher { out.append(Item(labelKey: "privacyPolicy.item.lockScreenHiding.label", textKey: "privacyPolicy.item.lockScreenHiding.text")) }
        return out
    }

    /// The paragraphs after the list, in the PWA's order (the safety note follows them).
    // screeningParagraph (2026-12-16): screening results are kept only when she taps save.
    public static let paragraphs = ["privacyPolicy.dialog.backupParagraph", "privacyPolicy.dialog.autoBackupParagraph", "privacyPolicy.dialog.pinParagraph", "privacyPolicy.dialog.screeningParagraph"]

    /// The locale's SAFETY_NOTE (Resources/content/safety.<l>.json): title, text, appFeatures, closing.
    public static func safetyNote(_ locale: String) -> [String: String]? {
        guard let d = WikiModel.shippedData("safety.\(I18n.baseLanguage(locale))") else { return nil }
        return try? JSONDecoder().decode([String: String].self, from: d)
    }

    /// App.jsx `onboarded:false`, natively: the restart row is ABSENT under decoy, because finishing
    /// onboarding writes the real profile from a session that can only see DECOY_PROFILE.
    public static func canRestartOnboarding(isDecoy: Bool) -> Bool { !isDecoy }

    /// Onboarding shows on a first run (no DISPLAY profile) or after a restart, never under decoy.
    public static func showsOnboarding(needsProfileSetup: Bool, onboardingPending: Bool, isDecoy: Bool) -> Bool {
        needsProfileSetup || (onboardingPending && !isDecoy)
    }
}
