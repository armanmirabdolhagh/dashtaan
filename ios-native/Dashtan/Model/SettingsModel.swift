import Foundation

/// Settings' lists and status lines (src/tabs/Settings.jsx). Keys are written out in full so a key scan
/// sees every one. Twin of `SettingsModel.kt`.
public enum SettingsModel {
    /// No «قمری»: the native date text has no Hijri yet and would show Gregorian under that name.
    /// «قمری» only when the Hijri table is here (Settings.jsx gates it on hijri.isAvailable()).
    public static var calSystems: [String] { CalendarMonth.offeredCalSystems() }

    /// A stored choice this build cannot show is drawn as what the app really shows.
    public static func shownCalSystem(_ stored: String) -> String {
        if stored == "jalali" { return "jalali" }
        return stored == "hijri" && calSystems.contains("hijri") ? "hijri" : "gregorian"
    }

    /// src/calendarDefault.js (2026-12-26): the calendar a START language brings with it. European languages and
    /// Urdu read Gregorian, Arabic its Hijri (Gregorian where this phone has no Hijri table), Persian and Pashto
    /// Jalali; an unknown language keeps Jalali. Only the onboarding language switch applies it: the Settings
    /// language row must never change a calendar she chose herself.
    public static let localeCalendars: [String: String] = [
        "fa": "jalali", "ps": "jalali", "ar": "hijri",
        "ur": "gregorian", "en": "gregorian", "es": "gregorian", "fr": "gregorian", "hy": "gregorian",
    ]

    public static func defaultCalSystem(for locale: String, hasHijri: Bool? = nil) -> String {
        let cal = localeCalendars[I18n.baseLanguage(locale.trimmingCharacters(in: .whitespaces))] ?? "jalali"
        let hijriHere = hasHijri ?? calSystems.contains("hijri")
        return cal == "hijri" && !hijriHere ? "gregorian" : cal
    }

    /// How she TYPES a date in onboarding: its toggle offers only شمسی/میلادی, so Hijri types in Gregorian.
    public static func typingCal(for locale: String, hasHijri: Bool? = nil) -> String {
        defaultCalSystem(for: locale, hasHijri: hasHijri) == "jalali" ? "jalali" : "gregorian"
    }

    public static func calSystemLabel(_ id: String) -> String {
        switch id {
        case "gregorian": return I18n.t("settings.calendar.gregorian")
        case "hijri": return I18n.t("settings.calendar.hijri")
        default: return I18n.t("settings.calendar.jalali")
        }
    }

    public static func goalLabel(_ id: String) -> String {
        switch id {
        case "prevent": return I18n.t("profileSettings.goal.prevent")
        case "conceive": return I18n.t("profileSettings.goal.conceive")
        default: return I18n.t("profileSettings.goal.track")
        }
    }

    public static let tabIcons = ["games": "game", "screening": "checklist"]

    public static func tabLabel(_ id: String) -> String {
        switch id { case "games": return I18n.t("app.tabs.games"); default: return I18n.t("app.tabs.screening") }
    }

    public static func tabDesc(_ id: String) -> String {
        switch id { case "games": return I18n.t("settings.tabs.gamesDesc"); default: return I18n.t("settings.tabs.screeningDesc") }
    }

    /// Settings.jsx LANGUAGE_LABELS: the language named in itself, whatever the interface locale, so a reader
    /// who cannot read the current interface still finds hers. Twin of SettingsModel.nativeName (Android).
    public static func nativeName(_ catalog: Catalog?, _ l: String) -> String {
        catalog?.languageLabels?[I18n.baseLanguage(l)] ?? l
    }

    /// The interface's own name for `l`, or nil when it only repeats `nativeName` (always true of the current one).
    public static func localName(_ catalog: Catalog?, _ l: String) -> String? {
        guard let key = catalog?.languageNameKeys?[I18n.baseLanguage(l)] else { return nil }
        let name = I18n.t(key)
        return name == nativeName(catalog, l) ? nil : name
    }

    public static func regularityLabel(_ v: String) -> String {
        switch v {
        case "regular": return I18n.t("regularity.label.regular")
        case "fairlyRegular": return I18n.t("regularity.label.fairlyRegular")
        case "irregular": return I18n.t("regularity.label.irregular")
        default: return I18n.t("regularity.label.unknown")
        }
    }

    /// Settings.jsx profileRowDesc: something true about HER, not a generic description.
    public static func profileRowDesc(_ profile: UserProfile?) -> String {
        guard let p = profile else { return I18n.t("settings.profileRowDesc.noProfile") }
        let stage: String
        switch p.lifeStage {
        case "menarche": stage = I18n.t("settings.profileRowDesc.stage.menarche")
        case "reproductive": stage = I18n.t("settings.profileRowDesc.stage.reproductive")
        case "perimenopause": stage = I18n.t("settings.profileRowDesc.stage.perimenopause")
        case "pregnant": stage = I18n.t("settings.profileRowDesc.stage.pregnant")
        case "postpartum": stage = I18n.t("settings.profileRowDesc.stage.postpartum")
        default: stage = I18n.t("settings.profileRowDesc.stage.undisclosed")
        }
        return p.intents.isEmpty ? stage : I18n.t("settings.profileRowDesc.withCount", ["stage": stage, "count": p.intents.count])
    }
}
