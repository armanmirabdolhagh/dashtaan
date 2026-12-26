import Foundation

/// The notification centre's cards: a port of src/feed.js notifItemsForToday (generateAlertItems, then
/// generateDailyFeed), every sentence through t() with feed.js's own keys and conditions. Pure, and
/// checked card-for-card against the PWA (test/fixtures/native-parity/feed-golden.json,
/// FeedModelGoldenTests). Twin of `FeedModel.kt`. Nearly all of this copy is clinician-reviewed; the
/// conditions for each card are the reviewed part. The daily quote card is gated on notifSettings.dailyQuote,
/// with the push's own seeded pick and hour.
public enum FeedModel {
    public struct Card: Equatable, Sendable, Identifiable {
        public let id: String
        /// "warn" | "signal" | "info" | "plain"
        public var tone: String
        public let icon: String
        public let title: String
        public let text: String
        /// "openPregnancySettings" | "openReport" | "openBackup" | nil
        public var action: String? = nil
        public var actionLabel: String? = nil
        /// feed.js lateArticle: the screen adds the pregnancy-test (or first-years) article link.
        public var lateArticle = false
        public func key(_ today: String) -> String { "\(today):\(id)" }
    }

    /// The clock is passed in, not read: feed.js reads the local hour, day of month and Date.now().
    public struct Request: Sendable {
        public let a: AnalyzeResult
        public let days: [String: DayEntry]
        public let today: String
        public let visitDue: Bool
        public let calSystem: String
        public let lastExportMillis: Int64?
        public let nowMillis: Int64
        public let localHour: Int
        public let localDayOfMonth: Int
        /// notifSettings.dailyQuote, and her language's quote pool (Resources/content/quotes.<l>.json).
        public var dailyQuote = false
        public var quotes: [String] = []
        /// Her hours, so the daily-log, backup and quote cards appear when her pushes would.
        public var hours = NotificationsAndWidgets.reminderHours(.init())
        /// notifItemsForToday's extraItems (FeedExtras): placed between the alerts and the daily feed.
        public var extras: [Card] = []

        public init(a: AnalyzeResult, days: [String: DayEntry], today: String, visitDue: Bool, calSystem: String,
                    lastExportMillis: Int64?, nowMillis: Int64, localHour: Int, localDayOfMonth: Int,
                    dailyQuote: Bool = false, quotes: [String] = [],
                    hours: NotificationsAndWidgets.ReminderHours = NotificationsAndWidgets.reminderHours(.init()),
                    extras: [Card] = []) {
            self.a = a; self.days = days; self.today = today; self.visitDue = visitDue; self.calSystem = calSystem
            self.lastExportMillis = lastExportMillis; self.nowMillis = nowMillis; self.localHour = localHour
            self.localDayOfMonth = localDayOfMonth; self.dailyQuote = dailyQuote; self.quotes = quotes; self.hours = hours
            self.extras = extras
        }
    }

    /// Today's cards for the notification centre AND the header bell's unread dot (App.jsx computes
    /// notifItems once for both): the decoy masking lives here, so the two can never disagree.
    public static func centreCards(a: AnalyzeResult, days: [String: DayEntry], vault: CoercionSafeStore.VaultState, isDecoy: Bool,
                                   now: Date = Date(), quotes: [String] = []) -> [Card] {
        var a = a
        if isDecoy { a.pregnancyDangerSign = nil; a.pregnancySignalWithIud = false; a.injectableLate = nil }
        let today = DateCore.todayISO()
        let comps = Calendar.current.dateComponents([.hour, .day], from: now)
        return cardsForToday(Request(
            a: a, days: days, today: today, visitDue: DrspAndMrsEngine.doctorVisitDue(doctorVisits: vault.doctorVisits, today: today),
            calSystem: vault.displayPrefs.calSystem, lastExportMillis: vault.lastExportMillis,
            nowMillis: Int64(now.timeIntervalSince1970 * 1000), localHour: comps.hour ?? 0, localDayOfMonth: comps.day ?? 1,
            dailyQuote: vault.notifSettings.dailyQuote, quotes: quotes,
            hours: NotificationsAndWidgets.reminderHours(vault.notifSettings),
            extras: extras(a: a, vault: vault, isDecoy: isDecoy, today: today)))
    }

    /// App.jsx's extraNotifItems: the breast self-check card, then the profile proposals. Both read the
    /// DISPLAY profile and archive, as App.jsx does, so under decoy no past check shows through. Native
    /// difference (as Android): no proposal under decoy, since «پروفایل من» is left out there and the card
    /// would lead nowhere.
    private static func extras(a: AnalyzeResult, vault: CoercionSafeStore.VaultState, isDecoy: Bool, today: String) -> [Card] {
        let shown = CoercionSafeStore.displayVaultState(rawState: vault, isDecoy: isDecoy)
        let schedule = BreastCheckTwinAndImporters.breastCheckSchedule(BreastCheckTwinAndImporters.BreastCheckScheduleRequest(
            bleedEpisodes: a.bleedEpisodes, predictionsSuspended: a.predictionsSuspended,
            checks: BreastCheckTwinAndImporters.sanitizeBreastChecks(shown.breastChecks),
            since: vault.notifSettings.breastCheckSince, today: today))
        let breast = FeedExtras.breastCheckCard(.init(schedule: schedule, enabled: vault.notifSettings.breastCheck,
                                                     adolescent: a.developmentallyNormal, isDecoy: isDecoy))
        let proposals = isDecoy ? [] : FeedExtras.profileProposals(.init(profile: shown.profile, signals: .of(a), today: today))
        return (breast.map { [$0] } ?? []) + proposals
    }

    public static func unreadCount(_ cards: [Card], today: String, _ read: ReadMap) -> Int {
        cards.filter { !isRead($0, today: today, read) }.count
    }

    private static let dayMs: Double = 86_400_000
    private static let backupStaleDays = 60
    private static func t(_ k: String, _ v: [String: Any?] = [:]) -> String { I18n.t(k, v) }

    public static func cardsForToday(_ req: Request) -> [Card] {
        guard req.a.hasData else { return [] }
        return alerts(req) + req.extras + dailyFeed(req).map { var c = $0; c.tone = "plain"; return c }
    }

    // MARK: Read state (feed.js isNotifRead, App.jsx markNotifRead)

    public typealias ReadMap = [String: NotificationsAndWidgets.NotifReadEntry]
    /// Informational alerts that stay read for a week once read with the same title; safety cards re-arm daily.
    /// Where a card's button leads (App.jsx NotifCenter onAction): a tab or page id. The pregnancy and
    /// profile actions open «پروفایل من» in Settings; an action this build does not know lands on Data.
    public static func actionTab(_ action: String) -> String {
        switch action {
        case "openPregnancySettings", "openProfileSettings": return "settings"
        case "openBreastCheck": return "breastcheck"
        case "openReport": return "report"
        default: return "data"
        }
    }

    /// feed.js longCycleReason (2026-12-23): ONE card for a cycle that has run long, the most specific reason first.
    private static func longCycleReason(_ a: AnalyzeResult) -> (id: String, title: String, text: String)? {
        if let note = a.noPeriodNote {
            return ("noPeriodLong", t("feed.alert.noPeriodLong.title"), t("feed.alert.noPeriodLong.text", ["days": note.daysSince, "count": note.daysSince]))
        }
        if a.noPeriodAskNote != nil { return ("noPeriodAsk", t("feed.alert.noPeriodAsk.title"), t("feed.alert.noPeriodAsk.text")) }
        if a.emergencyPillLateNote != nil { return ("emergencyPillLate", t("feed.alert.emergencyPillLate.title"), t("feed.alert.emergencyPillLate.text")) }
        if a.perimenopausePregnancyNote != nil { return ("periPregnancyTest", t("feed.alert.periPregnancyTest.title"), t("feed.alert.periPregnancyTest.text")) }
        if a.unusuallyLongCycle { return ("unusuallyLongCycle", t("feed.alert.unusuallyLongCycle.title"), t("feed.alert.unusuallyLongCycle.text")) }
        return nil
    }

    public static let standingIds: Set<String> = ["contraception", "highlyIrregular", "lowAdherence", "backupNudgeAlert",
                                                  "fertileUnconfirmed", "missedDoseNoBleed"]
    public static let standingRearmDays = 7
    public static let readKeepDays = 7

    public static func isRead(_ card: Card, today: String, _ read: ReadMap) -> Bool {
        if read[card.key(today)] != nil { return true }
        guard standingIds.contains(card.id) else { return false }
        return read.contains { k, e in
            let day = String(k.prefix(10))
            return k.hasSuffix(":\(card.id)") && e.title == card.title && DateCore.isValidIsoDate(day) && (0..<standingRearmDays).contains(DateCore.diff(day, today))
        }
    }

    /// Marks a card read today, keeping only the last week of history (sanitizeNotifRead's pruning).
    public static func markRead(_ card: Card, today: String, _ read: ReadMap) -> ReadMap {
        var next = prune(read, today)
        next[card.key(today)] = NotificationsAndWidgets.NotifReadEntry(title: card.title, readAt: today, text: card.text)
        return next
    }

    /// The «older» list: what she has read in the last week, newest first.
    public static func readHistory(_ read: ReadMap, today: String) -> [(key: String, entry: NotificationsAndWidgets.NotifReadEntry)] {
        prune(read, today).sorted { $0.key > $1.key }.map { ($0.key, $0.value) }
    }

    /// The same list under decoy (NotifCenter.jsx, 2026-12-23, P5): the stored titles and texts can name her pregnancy or
    /// her method, so it holds only today's decoy cards she has read, in their own words.
    public static func decoyReadHistory(_ cards: [Card], _ read: ReadMap, today: String) -> [(key: String, entry: NotificationsAndWidgets.NotifReadEntry)] {
        cards.filter { read[$0.key(today)] != nil }
            .map { ($0.key(today), NotificationsAndWidgets.NotifReadEntry(title: $0.title, readAt: today, text: $0.text)) }
    }

    private static func prune(_ read: ReadMap, _ today: String) -> ReadMap {
        read.filter { k, _ in
            let day = String(k.prefix(10))
            return DateCore.isValidIsoDate(day) && (0..<readKeepDays).contains(DateCore.diff(day, today))
        }
    }

    // MARK: generateDailyFeed

    private static let phaseTipKeys: [String: [String]] = [
        "menstrual": ["feed.phaseTip.menstrual.0", "feed.phaseTip.menstrual.1", "feed.phaseTip.menstrual.2"],
        "follicular": ["feed.phaseTip.follicular.0", "feed.phaseTip.follicular.1", "feed.phaseTip.follicular.2"],
        "luteal": ["feed.phaseTip.luteal.0", "feed.phaseTip.luteal.1", "feed.phaseTip.luteal.2"],
        "pms": ["feed.phaseTip.pms.0", "feed.phaseTip.pms.1", "feed.phaseTip.pms.2"],
    ]
    private static let phaseTitleKeys = [
        "menstrual": "feed.phaseTitle.menstrual", "follicular": "feed.phaseTitle.follicular",
        "luteal": "feed.phaseTitle.luteal", "pms": "feed.phaseTitle.pms",
    ]

    private static func dailyFeed(_ req: Request) -> [Card] {
        let a = req.a
        var out: [Card] = []
        let y = req.days[DateCore.addISO(req.today, -1)]
        let ySymptoms = (y?.symptoms ?? []) + (y?.pmsSymptoms ?? []) + (y?.postSymptoms ?? [])
        // Only for a phase she can be told she is in (claimablePhase).
        if let phase = ForecastAndProfile.claimablePhase(a), let tips = phaseTipKeys[phase], !tips.isEmpty, let title = phaseTitleKeys[phase] {
            out.append(Card(id: "phase", tone: "plain", icon: "insight", title: t(title), text: t(tips[req.localDayOfMonth % tips.count])))
        }
        if ySymptoms.contains("insomnia") { out.append(Card(id: "insomnia_nudge", tone: "plain", icon: "moon", title: t("feed.nudge.insomnia.title"), text: t("feed.nudge.insomnia.text"))) }
        if ySymptoms.contains("anxiety") || ySymptoms.contains("mood_swings") {
            out.append(Card(id: "cognitive_load", tone: "plain", icon: "note", title: t("feed.nudge.cognitiveLoad.title"), text: t("feed.nudge.cognitiveLoad.text")))
        }
        if ySymptoms.contains("cramps") {
            out.append(Card(id: "physical_friction", tone: "plain", icon: "sun", title: t("feed.nudge.physicalFriction.title"), text: t("feed.nudge.physicalFriction.text")))
        }
        // Not while pregnant or postpartum: her goal can still read 'conceive'.
        // Not on a hormonal method either (feed.js, 2026-11-29).
        if a.trackingGoal != "track" && !a.predictionsSuspended && !a.contraception && req.days[req.today]?.bbt == nil && (a.cycleDay ?? 0) > a.periodLength {
            out.append(Card(id: "bbt_action", tone: "plain", icon: "bell", title: t("feed.nudge.bbtAction.title"), text: t("feed.nudge.bbtAction.text")))
        }
        // Blood-colour education: on the first day of the episode only (clinically reviewed 2026-07-04).
        if let ep = a.bleedEpisodes.first(where: { req.today >= $0.start && req.today <= $0.end }), req.today == ep.start {
            out.append(ep.classification == "period"
                ? Card(id: "blood_color_period", tone: "plain", icon: "insight", title: t("feed.bloodColor.period.title"), text: t("feed.bloodColor.period.text"))
                : Card(id: "blood_color_spotting", tone: "plain", icon: "insight", title: t("feed.bloodColor.spotting.title"), text: t("feed.bloodColor.spotting.text")))
        }
        // The daily quote: the same seeded pick and 09:00–20:00 hour as the push, so the two agree.
        if req.dailyQuote && !req.quotes.isEmpty {
            let seed = NotificationsAndWidgets.seededDailyHash(req.today)
            if req.localHour >= NotificationsAndWidgets.dailyQuoteHour(seed, req.hours) {
                out.append(Card(id: "daily_quote", tone: "plain", icon: "note", title: t("feed.dailyQuote.title"), text: req.quotes[Int(seed % Int64(req.quotes.count))]))
            }
        }
        return out
    }

    // MARK: generateAlertItems

    /// notifications.js PHASE_SYMPTOM_COPY: (labelKey, tipKey).
    private static let symptomCopy: [String: (String, String)] = [
        "cramps": ("symptom.label.cramps", "symptom.tip.cramps"), "bloating": ("symptom.label.bloating", "symptom.tip.bloating"),
        "fatigue": ("symptom.label.fatigue", "symptom.tip.fatigue"), "headache": ("symptom.label.headache", "symptom.tip.headache"),
        "backache": ("symptom.label.backache", "symptom.tip.backache"), "nausea": ("symptom.label.nausea", "symptom.tip.nausea"),
        "breast_tender": ("symptom.label.breast_tender", "symptom.tip.breast_tender"), "dyschezia": ("symptom.label.dyschezia", "symptom.tip.dyschezia"),
        "dysuria": ("symptom.label.dysuria", "symptom.tip.dysuria"), "mood_swings": ("symptom.label.mood_swings", "symptom.tip.mood_swings"),
        "irritability": ("symptom.label.irritability", "symptom.tip.irritability"), "anxiety": ("symptom.label.anxiety", "symptom.tip.anxiety"),
        "depression": ("symptom.label.depression", "symptom.tip.depression"), "food_craving": ("symptom.label.food_craving", "symptom.tip.food_craving"),
        "insomnia": ("symptom.label.insomnia", "symptom.tip.insomnia"), "acne": ("symptom.label.acne", "symptom.tip.acne"),
    ]

    private static func personalizedSuffix(_ key: String, _ a: AnalyzeResult) -> String {
        guard let m = NotificationsAndWidgets.personalizedPhaseSymptomMatch(a), let copy = symptomCopy[m.id] else { return "" }
        return t(key, ["symptom": t(copy.0), "tip": t(copy.1)])
    }

    private static func alerts(_ req: Request) -> [Card] {
        let a = req.a
        var out: [Card] = []
        let daysToNext = ForecastAndProfile.reminderDaysToNext(a, today: req.today) // the pushes' own rule (feed.js 2026-12-23)
        // Not off stale pre-pregnancy data, not after ~3 months without a period.
        let showPeriodAlert = !a.predictionsSuspended && a.noPeriodNote == nil
            && (daysToNext.map { (0...3).contains($0) } ?? false)
        let showPmsAlert = daysToNext != nil && !showPeriodAlert && ForecastAndProfile.claimablePhase(a) == "pms"

        if let sign = a.pregnancyDangerSign {
            let urgent = sign.level == "urgent"
            out.append(Card(id: "pregnancyDanger", tone: urgent ? "warn" : "info", icon: "insight", title: t("pregnancyWarning.card.title"),
                            text: urgent ? t("feed.alert.pregnancyDanger.text") : t("pregnancyWarning.card.note")))
        }
        if a.injectableLate != nil { out.append(Card(id: "injectableLate", tone: "warn", icon: "insight", title: t("feed.alert.injectableLate.title"), text: t("feed.alert.injectableLate.text"))) }
        if a.missingDataWarning && a.trackingGoal == "prevent" && !a.isOvulationConfirmed {
            out.append(Card(id: "missingData", tone: "signal", icon: "insight", title: t("feed.alert.missingData.title"), text: t("feed.alert.missingData.text")))
        }
        if showPeriodAlert, let d = daysToNext {
            let title = d == 0 ? t("feed.alert.periodAlert.title.today") : d == 1 ? t("feed.alert.periodAlert.title.tomorrow") : t("feed.alert.periodAlert.title.inDays", ["days": d, "count": d])
            out.append(Card(id: "periodAlert", tone: "signal", icon: "bell", title: title,
                            text: t("feed.alert.periodAlert.text") + personalizedSuffix("feed.alert.periodAlert.text.personalizedSuffix", a)))
        }
        if showPmsAlert {
            out.append(Card(id: "pmsAlert", tone: "info", icon: "bell", title: t("feed.alert.pmsAlert.title"),
                            text: t("feed.alert.pmsAlert.text", ["days": daysToNext, "count": daysToNext]) + personalizedSuffix("feed.alert.pmsAlert.text.personalizedSuffix", a)))
        }
        if a.trackingGoal == "prevent" {
            out.append(Card(id: "preventWarning", tone: "signal", icon: "insight", title: t("feed.alert.preventWarning.title"),
                            text: t("feed.alert.preventWarning.text") + (a.isHighlyIrregular ? t("feed.alert.preventWarning.text.irregularSuffix") : t("feed.alert.preventWarning.text.suffix"))))
        }
        let iudSuffix = a.pregnancySignalWithIud ? " " + t("feed.alert.iudPregnancy.suffix") : ""
        let pregnancyTone = a.pregnancySignalWithIud ? "warn" : "info"
        if a.possiblePregnancy {
            out.append(Card(id: "possiblePregnancy", tone: pregnancyTone, icon: "insight", title: t("feed.alert.possiblePregnancy.title"),
                            text: t("feed.alert.possiblePregnancy.text", ["days": a.daysSinceShift, "count": a.daysSinceShift]) + iudSuffix + " " + t("feed.alert.possiblePregnancy.warningSuffix"),
                            action: "openPregnancySettings", actionLabel: t("feed.alert.possiblePregnancy.actionLabel")))
        }
        if let reason = longCycleReason(a) {
            out.append(Card(id: reason.id, tone: reason.id == "noPeriodLong" ? "warn" : pregnancyTone, icon: "insight", title: reason.title,
                            text: reason.text + iudSuffix + " " + t("feed.alert.possiblePregnancy.warningSuffix"),
                            action: "openPregnancySettings", actionLabel: t("feed.alert.unusuallyLongCycle.actionLabel"), lateArticle: true))
        }
        if a.missedDoseNoBleedNote != nil {
            out.append(Card(id: "missedDoseNoBleed", tone: "info", icon: "insight", title: t("feed.alert.missedDoseNoBleed.title"),
                            text: t("feed.alert.missedDoseNoBleed.text") + " " + t("feed.alert.possiblePregnancy.warningSuffix"),
                            action: "openPregnancySettings", actionLabel: t("feed.alert.unusuallyLongCycle.actionLabel")))
        }
        // A bleed after a year or more without one (2026-12-22): asks first when she did not log through the gap.
        if let gap = a.bleedAfterLongGap {
            out.append(Card(id: "bleedAfterLongGap", tone: "info", icon: "insight", title: t("feed.alert.bleedAfterLongGap.title"),
                            text: gap.loggedThroughout ? t("feed.alert.bleedAfterLongGap.text") : t("feed.alert.bleedAfterLongGap.textAsk")))
        }
        if a.lowAdherence && a.trackingGoal != "track" {
            out.append(Card(id: "lowAdherence", tone: "info", icon: "insight", title: t("feed.alert.lowAdherence.title"), text: t("feed.alert.lowAdherence.text", ["days": a.bbtLoggedThisCycle, "count": a.bbtLoggedThisCycle])))
        }
        if a.contraception { out.append(Card(id: "contraception", tone: "signal", icon: "insight", title: t("feed.alert.contraception.title"), text: t("feed.alert.contraception.text"))) }
        // Only for the goals that use a morning temperature, and never after ~3 months without a period.
        if !a.contraception && !a.predictionsSuspended && a.noPeriodNote == nil && !ForecastAndProfile.longGapHoldsPrediction(a) && a.trackingGoal != "track" && a.predictionPending && (a.cycleDay ?? 0) > a.periodLength {
            out.append(Card(id: "predictionPending", tone: "signal", icon: "insight", title: t("feed.alert.predictionPending.title"),
                            text: t("feed.alert.predictionPending.text", ["date": a.predictionEarliest.map { DateText.format($0, calSystem: req.calSystem) } ?? ""])))
        }
        // Measured only (2026-12-16); the prevent warning above keeps the raw flag on purpose.
        if ForecastAndProfile.measuredIrregularity(a) {
            if a.developmentallyNormal {
                out.append(Card(id: "highlyIrregular", tone: "info", icon: "insight", title: t("feed.alert.highlyIrregular.developmental.title"), text: t("feed.alert.highlyIrregular.developmental.text")))
            } else {
                // Short or long but steady cycles are frequent / infrequent, not variable.
                switch a.cycleLengthBand {
                case "short": out.append(Card(id: "highlyIrregular", tone: "signal", icon: "insight", title: t("feed.alert.frequentCycles.title"), text: t("feed.alert.frequentCycles.text")))
                case "long": out.append(Card(id: "highlyIrregular", tone: "signal", icon: "insight", title: t("feed.alert.infrequentCycles.title"), text: t("feed.alert.infrequentCycles.text")))
                default: out.append(Card(id: "highlyIrregular", tone: "signal", icon: "insight", title: t("feed.alert.highlyIrregular.title"), text: t("feed.alert.highlyIrregular.text")))
                }
            }
        }
        if req.visitDue {
            // The report is offered only with data behind it: a page of dashes reads as the app being broken.
            out.append(Card(id: "doctorVisit", tone: "info", icon: "insight", title: t("feed.alert.doctorVisit.title"), text: t("feed.alert.doctorVisit.text"),
                            action: a.hasData ? "openReport" : nil, actionLabel: a.hasData ? t("feed.alert.doctorVisit.actionLabel") : nil))
        }
        // The fertile window the calendar paints; no fertility claim on a hormonal method (unless re-opened),
        // after a late injection, or unprompted to a developmentally-normal adolescent tracking only.
        let kind = (!a.predictionsSuspended && a.noPeriodNote == nil && ForecastAndProfile.fertilityPromptApplies(a)) ? ForecastAndProfile.fertileDayKind(req.today, a) : nil
        if kind == "likely" {
            let textKey = ForecastAndProfile.fertileAlertTextKey(a, req.today)
            out.append(Card(id: "fertileAlert", tone: "info", icon: "bell", title: t("feed.alert.fertileAlert.title"), text: t(textKey)))
        }
        else if kind == "unconfirmed" {
            // Only a signs-based window may say she logged signs (feed.js).
            let signsLogged = ForecastAndProfile.currentFertileWindow(a)?.basis == "signs"
            out.append(Card(id: "fertileUnconfirmed", tone: "info", icon: "bell", title: t("feed.alert.fertileUnconfirmed.title"),
                            text: t(signsLogged ? "feed.alert.fertileUnconfirmed.text" : "feed.alert.fertileUnconfirmed.textNoSigns")))
        }
        if !CycleEngine.hasLoggedDay(req.days[req.today]) && req.localHour >= req.hours.dailyLog {
            out.append(Card(id: "dailyLogAlert", tone: "info", icon: "note", title: t("feed.alert.dailyLogAlert.title"), text: t("feed.alert.dailyLogAlert.text")))
        }
        let hasAnyData = a.hasData || !req.days.isEmpty
        let staleDays = req.lastExportMillis.map { Int((Double(req.nowMillis - $0) / dayMs).rounded(.down)) }
        if hasAnyData && req.localHour >= req.hours.from && (staleDays.map { $0 >= backupStaleDays } ?? true) {
            out.append(Card(id: "backupNudgeAlert", tone: "info", icon: "bell", title: t("feed.alert.backupNudgeAlert.title"),
                            text: staleDays.map { t("feed.alert.backupNudgeAlert.text.stale", ["days": $0, "count": $0]) } ?? t("feed.alert.backupNudgeAlert.text.never"),
                            action: "openBackup", actionLabel: t("feed.alert.backupNudgeAlert.actionLabel")))
        }
        return out
    }
}
