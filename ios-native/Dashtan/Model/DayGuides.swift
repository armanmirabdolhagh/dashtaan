import Foundation

/// The day sheet's guides and self-checks: the ones content.<l>.js carries, copied verbatim by
/// scripts/native-content.mjs into Resources/content/dayGuides.<l>.json. Clinical prose under review
/// (the clinical-copy review list): rendered as written, never re-worded here. Twin of `DayGuides.kt`.
public enum DayGuides {
    /// A self-check row: a label, its text, and the CSS colour token its side rule takes.
    public struct Tier: Decodable, Sendable { public let key: String; public let label: String; public let color: String; public let text: String }
    public struct Bbt: Decodable, Sendable { public let title: String; public let why: String; public let howTo: [String]; public let whatShiftMeans: String; public let caveat: String }
    public struct Fever: Decodable, Sendable { public let title: String; public let reassurance: String; public let redFlags: [String]; public let action: String; public let prevention: String }
    public struct Dose: Decodable, Sendable { public let name: String; public let dose: String; public let note: String }
    /// PAIN_RELIEF_GUIDE carries `contraindications`; EMERGENCY_CONTRACEPTION_GUIDE carries `dos` and `donts`.
    public struct Medicine: Decodable, Sendable {
        public let title: String; public let disclaimer: String; public let options: [Dose]; public let timingTip: String
        public let contraindications: String?; public let dos: [String]?; public let donts: [String]?
    }
    public struct Method: Decodable, Sendable { public let name: String; public let typical: String; public let perfect: String }
    public struct MethodTier: Decodable, Sendable { public let label: String; public let methods: [Method] }
    public struct BirthControl: Decodable, Sendable { public let title: String; public let intro: String; public let dashtanDisclaimer: String; public let tiers: [MethodTier]; public let sourceNote: String }

    public struct Content: Decodable, Sendable {
        public let dischargeSelfCheck: [Tier]; public let painSelfCheck: [Tier]; public let bleedSelfCheck: [Tier]
        public let bbtGuide: Bbt; public let feverTssGuide: Fever; public let painReliefGuide: Medicine
        public let emergencyContraceptionGuide: Medicine; public let birthControlComparisonGuide: BirthControl
    }

    /// Which ink a tier's rule takes: the PWA's `var(--text-dim)` is the quiet one, everything else the signal.
    public static func isQuiet(_ t: Tier) -> Bool { t.color == "var(--text-dim)" }

    public static func parse(_ data: Data) throws -> Content { try JSONDecoder().decode(Content.self, from: data) }

    /// The locale's shipped file, Persian when the locale has none (the PWA's loader does the same).
    public static func shipped(_ locale: String) -> Content? {
        // The copy drawn: Latin runs isolated in RTL (Bidi.swift, the twin of src/bidi.js).
        (WikiModel.shippedData("dayGuides.\(I18n.baseLanguage(locale))") ?? WikiModel.shippedData("dayGuides.fa"))
            .flatMap { try? parse(Bidi.isolateJSON($0, rtl: isRtlLocale(locale))) }
    }
}

/// components.jsx `BleedClassificationCard`'s words, as keys: the line it always shows, the reason and
/// colour note it opens to, and which of its two links applies. Twin of `BleedClassification.kt`.
public enum BleedClassification {
    /// `confirm` is «this was my period» and `unconfirm` its undo (PWA 2026-12-23, E3).
    public enum Action: Sendable {
        case exclude, restore, confirm, unconfirm, none

        public var labelKey: String? {
            switch self {
            case .exclude: "bleed.classification.excludeButton"
            case .restore: "bleed.classification.restoreButton"
            case .confirm: "bleed.classification.confirmButton"
            case .unconfirm: "bleed.classification.unconfirmButton"
            case .none: nil
            }
        }

        /// What the answer writes on the episode's first day: the two flags exclude each other.
        public func applied(to entry: DayEntry) -> DayEntry {
            var e = entry
            switch self {
            case .exclude: e.notPeriod = true; e.isPeriod = false
            case .restore: e.notPeriod = false
            case .confirm: e.isPeriod = true; e.notPeriod = false
            case .unconfirm: e.isPeriod = false
            case .none: break
            }
            return e
        }
    }
    public struct Card: Equatable, Sendable {
        public let isPeriod: Bool; public let headerKey: String; public let reasonKey: String; public let colorNoteKey: String; public let action: Action
    }

    private static let reasonKeys = [
        "spotting-only": "bleed.classification.reason.spotting_only",
        "ovulation-anchored": "bleed.classification.reason.ovulation_anchored",
        "fertile-signal": "bleed.classification.reason.fertile_signal",
        "personal-baseline": "bleed.classification.reason.personal_baseline",
        "personal-baseline-coldstart": "bleed.classification.reason.personal_baseline_coldstart",
        "luteal-anchored": "bleed.classification.reason.luteal_anchored",
        "premenstrual-precursor": "bleed.classification.reason.premenstrual_precursor",
        "postpartum-lochia": "bleed.classification.reason.postpartum_lochia",
        "confirmed": "bleed.classification.reason.confirmed",
    ]

    /// The card for the day `iso` inside `e`.
    public static func card(_ iso: String, _ e: BleedEpisode) -> Card {
        let isPeriod = e.classification == "period"
        let manual = e.reason == "manual" || e.manual
        let reasonKey = manual ? "bleed.classification.reason.manual" : (reasonKeys[e.reason] ?? "bleed.classification.reason.default")
        let headerKey: String
        if isPeriod { headerKey = iso == e.start ? "bleed.classification.header.period_start" : "bleed.classification.header.period_continuation" }
        else if e.reason == "postpartum-lochia" { headerKey = "bleed.classification.header.lochia" }
        else if manual { headerKey = "bleed.classification.header.manual" }
        else if e.reason == "premenstrual-precursor" { headerKey = "bleed.classification.header.premenstrual_precursor" }
        else if e.reason == "ovulation-anchored" || e.reason == "fertile-signal" { headerKey = "bleed.classification.header.mid_cycle" }
        else if e.reason == "personal-baseline" || e.reason == "personal-baseline-coldstart" { headerKey = "bleed.classification.header.shorter_than_pattern" }
        else { headerKey = "bleed.classification.header.default" }
        let action: Action
        if manual { action = .restore }
        else if e.reason == "confirmed" { action = .unconfirm }
        else if isPeriod { action = .exclude }
        else { action = e.reason == "postpartum-lochia" ? .none : .confirm }
        let colorNoteKey = isPeriod ? "bleed.classification.colorNote.period" : "bleed.classification.colorNote.spotting"
        return Card(isPeriod: isPeriod, headerKey: headerKey, reasonKey: reasonKey, colorNoteKey: colorNoteKey, action: action)
    }

    /// DayEditor's gate: shown once a flow is logged, except when SHE said spotting and the engine agrees.
    public static func shows(_ flow: String?, _ e: BleedEpisode?) -> Bool {
        guard flow != nil, let e else { return false }
        return !(flow == "spotting" && e.classification != "period")
    }

    /// Calendar.jsx `selEpisode`: the episode containing `iso`.
    public static func episodeOn(_ iso: String, _ episodes: [BleedEpisode]) -> BleedEpisode? {
        episodes.first { iso >= $0.start && iso <= $0.end }
    }
}
