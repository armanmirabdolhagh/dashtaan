import Foundation

/// The first-run profile builder: a port of src/profileControls.js's ONBOARDING_QUESTIONS,
/// questionsFor, nextQuestionId, derivedTrackingGoal, buildProfileWrites and seedDaysFromOnboarding.
/// Pure, and tested against the PWA's own output (test/fixtures/native-parity/onboarding-golden.json)
/// by OnboardingFlowGoldenTests. Swift twin of android-native's `ui/model/OnboardingFlow.kt`. Applying
/// the result to the vault is `OnboardingFlow+Vault.swift`; the screens hold no branching of their own.
public enum OnboardingFlow {
    /// What the screens have collected so far (Onboarding.jsx's `draft`).
    public struct Draft: Equatable, Sendable {
        public var lifeStage: String? = nil
        public var menarcheApprox: String? = nil
        public var intents: [String] = []
        public var effort: String? = nil
        public var contraceptionMethod: String? = nil
        /// False until she taps a contraception option: nil above is also the answer «نه / ترجیح می‌دم نگم».
        public var contraceptionAnswered: Bool = false
        /// "" until she answers; ISO date otherwise.
        public var lastDate: String = ""
        /// «یادم نیست — بعداً ثبت می‌کنم» (2026-11-29): no date, nothing seeded, no period-length question.
        public var lastPeriodSkipped: Bool = false
        public var periodLen: Int = 5
        public var cycleLen: Int = 28
        /// "regular" | "irregular" | nil ("I don't know").
        public var cycleStage: String? = nil
        /// Screen state (2026-11-29): «نمی‌دونم» shows ticked only once she has tapped an answer.
        public var cycleLengthAnswered: Bool = false
        public var postpartumSince: String? = nil
        public var postpartumBreastfeeding: Bool = false
        public var preventConfirmed: Bool = false
        /// The safety gate must be answered by a tap (2026-11-29): false until she picks a card.
        public var preventAnswered: Bool = false
        public init() {}
    }

    private struct Question { let id: String; let shouldAsk: @Sendable (Draft) -> Bool }

    // Order and predicates exactly as profileControls.js ONBOARDING_QUESTIONS; the reasoning for each
    // predicate is written there and is not repeated here.
    private static let questions: [Question] = [
        Question(id: "lifeStage") { _ in true },
        Question(id: "menarcheMonth") { $0.lifeStage == "menarche" },
        Question(id: "postpartumDetails") { $0.lifeStage == "postpartum" },
        Question(id: "contraception") { $0.lifeStage != "pregnant" },
        Question(id: "lastPeriod") { $0.lifeStage != "pregnant" && $0.lifeStage != "postpartum" },
        Question(id: "periodLength") { $0.lifeStage != "pregnant" && $0.lifeStage != "postpartum" && !$0.lastPeriodSkipped },
        Question(id: "cycleLength") { $0.lifeStage != "pregnant" && $0.lifeStage != "postpartum" && $0.lifeStage != "menarche" },
        Question(id: "intent") { $0.lifeStage != "pregnant" },
        // MANDATORY when she ticks «نگرانم باردار بشم» (§11.5): must not be optimised away.
        Question(id: "preventGate") { $0.intents.contains("avoid") },
        Question(id: "effort") { let g = derivedTrackingGoal($0); return g == "prevent" || g == "conceive" },
        Question(id: "mrsOffer") { $0.lifeStage == "perimenopause" },
    ]

    /// The goal implied so far. The safety gate's "yes" wins over a conceive tick (the stricter one).
    public static func derivedTrackingGoal(_ d: Draft) -> String {
        if d.preventConfirmed { return "prevent" }
        return d.intents.contains("conceive") ? "conceive" : "track"
    }

    /// The predicates on the draft exactly as it stands, stale answers included (onboardingFlow.js rawQuestionsFor).
    private static func rawQuestionsFor(_ d: Draft) -> [String] { questions.filter { $0.shouldAsk(d) }.map(\.id) }

    /// What each question's answer resets to when it is not on her path (onboardingFlow.js
    /// UNASKED_ANSWER). lifeStage is always asked; mrsOffer writes nothing.
    private static let unaskedAnswer: [(String, @Sendable (inout Draft) -> Void)] = [
        ("menarcheMonth", { $0.menarcheApprox = nil }),
        ("postpartumDetails", { $0.postpartumSince = nil; $0.postpartumBreastfeeding = false }),
        ("contraception", { $0.contraceptionMethod = nil }),
        ("lastPeriod", { $0.lastDate = ""; $0.lastPeriodSkipped = false }),
        ("periodLength", { $0.periodLen = 5 }),
        ("cycleLength", { $0.cycleStage = nil; $0.cycleLen = 28; $0.cycleLengthAnswered = false }),
        ("intent", { $0.intents = [] }),
        ("preventGate", { $0.preventConfirmed = false; $0.preventAnswered = false }),
        ("effort", { $0.effort = nil }),
    ]

    /// Port of onboardingFlow.js answeredDraft (2026-11-29): every answer to a question she is no
    /// longer asked, put back to its default. The screens keep stale answers so «برگرد» and forward
    /// again restores them; nothing may save one. Repeated until nothing changes: clearing intents
    /// takes the safety gate off her path, which takes the effort question off.
    public static func answeredDraft(_ draft: Draft) -> Draft {
        var d = draft
        for _ in 0...questions.count {
            let asked = rawQuestionsFor(d)
            var next = d
            for (id, reset) in unaskedAnswer where !asked.contains(id) { reset(&next) }
            // An answer her screens never offered is stale too (onboardingFlow.js, 2026-11-29): a
            // menarche girl keeps neither a conceive/avoid tick nor a copper IUD from an adult answer.
            let offered = Set(intentOptionsFor(next.lifeStage).map(\.id))
            next.intents = next.intents.filter { offered.contains($0) }
            if let m = next.contraceptionMethod, !contraceptionOptionsFor(next.lifeStage).contains(where: { $0.id == m }) {
                next.contraceptionMethod = nil
            }
            if rawQuestionsFor(next) == asked { return next }
            d = next
        }
        return d
    }

    /// onboardingFlow.js intentOptionsFor (2026-11-29): a menarche girl is not offered conceive or avoid
    /// (no fertility emphasis for this cohort, no contraception surface unprompted). «پروفایل من» is unfiltered.
    private static let menarcheHiddenIntents: Set<String> = ["conceive", "avoid"]
    public static func intentOptionsFor(_ lifeStage: String?) -> [ForecastAndProfile.OptionItem] {
        lifeStage == "menarche" ? ForecastAndProfile.INTENT_OPTIONS.filter { !menarcheHiddenIntents.contains($0.id) } : ForecastAndProfile.INTENT_OPTIONS
    }

    /// onboardingFlow.js contraceptionOptionsFor: nil id = «نه / ترجیح می‌دم نگم». A menarche girl is
    /// asked about hormonal MEDICATION and is not offered the copper IUD; the ids are the same.
    public struct ContraceptionOption: Equatable, Sendable { public let id: String?; public let titleKey: String }
    private static let contraceptionOptions: [ContraceptionOption] = [
        ContraceptionOption(id: "shortActing", titleKey: "onboarding.contraceptionOption.shortActing"),
        ContraceptionOption(id: "larc", titleKey: "onboarding.contraceptionOption.larc"),
        ContraceptionOption(id: "injectable", titleKey: "onboarding.contraceptionOption.injectable"),
        ContraceptionOption(id: "copperIud", titleKey: "onboarding.contraceptionOption.copperIud"),
        ContraceptionOption(id: nil, titleKey: "onboarding.contraceptionOption.none"),
    ]
    private static let menarcheContraceptionOptions: [ContraceptionOption] = [
        ContraceptionOption(id: "shortActing", titleKey: "onboarding.contraceptionOption.shortActingMenarche"),
        ContraceptionOption(id: "larc", titleKey: "onboarding.contraceptionOption.larc"),
        ContraceptionOption(id: "injectable", titleKey: "onboarding.contraceptionOption.injectable"),
        ContraceptionOption(id: nil, titleKey: "onboarding.contraceptionOption.none"),
    ]
    public static func contraceptionOptionsFor(_ lifeStage: String?) -> [ContraceptionOption] {
        lifeStage == "menarche" ? menarcheContraceptionOptions : contraceptionOptions
    }
    /// (titleKey, subKey) of the contraception question.
    /// Whether the contraception option `id` shows as ticked: only once she has answered (Onboarding.jsx starts at
    /// `undefined`, so «نه / ترجیح می‌دم نگم», id nil, is not shown chosen before she picks it). What is saved is unchanged.
    public static func contraceptionPicked(_ d: Draft, _ id: String?) -> Bool { d.contraceptionAnswered && d.contraceptionMethod == id }

    public static func contraceptionCopyFor(_ lifeStage: String?) -> (title: String, sub: String) {
        lifeStage == "menarche"
            ? ("onboarding.contraception.titleMenarche", "onboarding.contraception.subMenarche")
            : ("onboarding.contraception.title", "onboarding.contraception.sub")
    }

    /// onboardingFlow.js intentSubKeyFor (2026-11-29): the DRSP-naming sub only where onboarding will
    /// switch DRSP on; elsewhere the symptoms section moving up is the one true effect.
    public static func intentSubKeyFor(_ id: String, _ lifeStage: String?) -> String {
        if (id == "symptoms" || id == "patterns") && !ForecastAndProfile.intentWantsDrsp([id], lifeStage) { return "intentOption.symptoms.subNoDrsp" }
        return "intentOption.\(id).sub"
    }

    /// Computed on `answeredDraft`, so a stale answer cannot put a question on her path either.
    public static func questionsFor(_ d: Draft) -> [String] { rawQuestionsFor(answeredDraft(d)) }

    /// The next question's id, or nil when there is nothing left to ask.
    public static func nextQuestionId(_ d: Draft, _ currentId: String) -> String? {
        let visible = questionsFor(d)
        guard let i = visible.firstIndex(of: currentId), i + 1 < visible.count else { return nil }
        return visible[i + 1]
    }

    /// buildProfileWrites' result, in the PWA's own shape (the golden compares it field by field).
    public struct Writes: Equatable, Sendable {
        public let profile: UserProfile
        public let trackingGoal: String
        /// true or nil — never false: re-answering onboarding must not revoke a DRSP form in use.
        public let drspEnabled: Bool?
        public let cycleStage: String?
        public let perimenopauseFlag: Bool
        public let pregnantSince: String?
        public let postpartumSince: String?
        public let postpartumBreastfeeding: Bool
        public let contraceptionMethod: String?
        public let contraceptionSince: String?
    }

    public static func buildWrites(_ draft: Draft, today: String) -> Writes {
        let d = answeredDraft(draft)
        let goal = derivedTrackingGoal(d)
        let wantsDrsp = ForecastAndProfile.intentWantsDrsp(d.intents, d.lifeStage)
        let isPostpartum = d.lifeStage == "postpartum"
        let profile = UserProfile(
            lifeStage: d.lifeStage ?? "undisclosed",
            intents: d.intents,
            trackingGoal: goal,
            menarcheApprox: d.menarcheApprox,
            effort: d.effort ?? "minimal",
            version: 1,
            completedAt: today,
            lastReviewedAt: today,
            drspPromptSince: wantsDrsp ? today : nil,
            conceiveSince: goal == "conceive" ? today : nil
        )
        return Writes(
            profile: profile,
            trackingGoal: goal,
            drspEnabled: wantsDrsp ? true : nil,
            cycleStage: d.lifeStage == "menarche" ? "new" : d.cycleStage,
            perimenopauseFlag: d.lifeStage == "perimenopause",
            pregnantSince: d.lifeStage == "pregnant" ? today : nil,
            postpartumSince: isPostpartum ? d.postpartumSince : nil,
            postpartumBreastfeeding: isPostpartum && d.postpartumBreastfeeding,
            contraceptionMethod: d.contraceptionMethod,
            contraceptionSince: d.contraceptionMethod == nil ? nil : today
        )
    }

    /// The seeded period: the start she dated and the length she gave, every day plain "medium" and
    /// nothing she did not say (onboardingFlow.js, 2026-11-29: the invented heavy days fed
    /// heavyFlowNote). The prior period, when she knows her cycle length, is whole. Never after today.
    public static func seedDays(_ draft: Draft, today: String) -> [String: DayEntry] {
        let d = answeredDraft(draft)
        guard !d.lastDate.isEmpty else { return [:] }
        let len = max(1, d.periodLen)
        var seed: [String: DayEntry] = [:]
        func addPeriod(_ start: String) {
            for i in 0..<len {
                let iso = DateCore.addISO(start, i)
                guard iso <= today, seed[iso] == nil else { continue }
                var e = DayEntry()
                e.flow = "medium"
                seed[iso] = e
            }
        }
        addPeriod(d.lastDate)
        // A known prior start gives the engine one real interval instead of a cold start.
        if d.cycleStage == "regular" { addPeriod(DateCore.addISO(d.lastDate, -d.cycleLen)) }
        return seed
    }

    /// onboardingFlow.js welcomePingKey: «first prediction ready» only when a period was seeded.
    public static func welcomePingKey(_ draft: Draft, today: String, hadDays: Bool) -> String {
        if hadDays { return "app.ping.profileUpdated" }
        if !seedDays(draft, today: today).isEmpty { return "app.ping.profileWelcome" }
        let stage = answeredDraft(draft).lifeStage
        return stage == "pregnant" || stage == "postpartum" ? "app.ping.profileWelcomePlain" : "app.ping.profileWelcomeNoPeriod"
    }

    /// onboardingFlow.js HORMONAL_ONBOARDING_METHODS (= the engine's hormonal list; copper IUD is not on it).
    public static let hormonalOnboardingMethods: Set<String> = ["shortActing", "larc", "injectable"]
    public static func usesHormonalMethod(_ draft: Draft) -> Bool {
        guard let m = answeredDraft(draft).contraceptionMethod else { return false }
        return hormonalOnboardingMethods.contains(m)
    }
}
