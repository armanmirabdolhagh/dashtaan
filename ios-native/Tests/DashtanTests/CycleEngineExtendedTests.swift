import Testing
import Foundation
import CryptoKit
@testable import Dashtan

/**
 * Extended Swift Testing suite verifying all deep-audited modules:
 * - `DrspAndMrsEngine`: DRSP/C-PASS 24-item & 8-core-item adherence, per-item `insufficient` verdict,
 *   exact `dims` (`severity`, `duration`, `change`, `clearance`) and `verdict` (`pass` | `fail` | `insufficient`),
 *   MRS 11-item subscales, `vaginalSymptomNoteFor`, density-based `painPatternNoteFor`.
 * - `CycleEngine.analyze()`: full 5-axis `clinicalCoOccurrence`, `recentPregnancyEnd` suppression of
 *   `unusuallyLongCycle`, and sorted `symptomPatterns`.
 * - `ForecastAndProfile`: `summarizeCycleAccuracy` (LOO), `nextPeriodHeadline`, `jalaliMonthView` (`firstDow`,
 *   `leadDays`, `trailDays`), `currentFertileWindow`, `LIFE_STAGE_OPTIONS` & `INTENT_OPTIONS`, `toggleIntent`,
 *   `intentWantsDrsp`, `drspPromptWindowOpen`, `orderDayTabs`, and `rankLogControls`.
 * - `NotificationsAndWidgets` & `NativeiOSCapabilities`: 12 notification triggers, `nativeIdFor` hash,
 *   `personalizedPhaseSymptom`, 10-state Narengi, widget log guards, and four-substrate `wipeAll()`.
 * - `BreastCheckTwinAndImporters`: schedule, safety classes, `parseMyCalendar`, `mapHealthConnectRecordsToDays`,
 *   `DotsAndBoxes`, `generateSoftNoiseChannel`, `deriveScreeningClinicalCode`, `filterExportableAttachments`.
 */
extension DashtanTests {
@Suite("CycleEngine Extended & Native iOS Parity Tests", .serialized)
struct CycleEngineExtendedTests {

    init() {
        DateCore.setToday(nil)
        LocaleDigits.setLocale("fa")
    }

    @Test("DRSP C-PASS scoring includes all 8 core items, checks per-item sufficiency, and evaluates 4 dimensions")
    func drspCpassScoring() {
        #expect(DrspAndMrsEngine.DRSP_CORE_NS == [1, 2, 3, 4, 5, 6, 7, 8])
        #expect(DrspAndMrsEngine.drspMinRatedDays(7) == 5)

        var days: [String: DayEntry] = [:]
        let onsets = ["2026-03-01", "2026-03-29"]
        let episodes = onsets.map { s -> BleedEpisode in
            for i in 0..<5 { days[DateCore.addISO(s, i)] = DayEntry(flow: "medium") }
            for d in -7...1 {
                let iso = DateCore.addISO(s, d)
                var cur = days[iso] ?? DayEntry()
                cur.drsp = [2: 5, 6: 5]
                days[iso] = cur
            }
            for d in 3...9 {
                let iso = DateCore.addISO(s, d)
                var cur = days[iso] ?? DayEntry()
                cur.drsp = [2: 1, 6: 1]
                days[iso] = cur
            }
            return BleedEpisode(start: s, end: DateCore.addISO(s, 4), len: 5, classification: "period", reason: "flow", manual: false)
        }

        let res = DrspAndMrsEngine.evaluateDrsp(
            days: days,
            periodEps: episodes,
            personalLutealClassification: 12,
            havePersonalLuteal: false
        )
        #expect(res.drspSpans.filter { $0.adherent }.count == 2)
        #expect(res.doctorTier == "two-cycle-core")

        let item2 = res.drspItems.first { $0.n == 2 }
        #expect(item2?.spans.count == 2)
        #expect(item2?.spans.allSatisfy { $0.verdict == "pass" } == true)
        #expect(item2?.spans.allSatisfy {
            $0.dims?.severity == true && $0.dims?.duration == true && $0.dims?.change == true && $0.dims?.clearance == true
        } == true)

        let item1 = res.drspItems.first { $0.n == 1 }
        #expect(item1?.spans.count == 2)
        #expect(item1?.spans.allSatisfy { $0.verdict == "insufficient" } == true)
    }

    @Test("MRS 11-item scoring sums total and subscales accurately")
    func mrsScoring() {
        let score = DrspAndMrsEngine.mrsScoreFor([
            1: 3, 2: 2, 3: 1, 11: 2,
            4: 4, 5: 2,
            8: 3, 9: 1
        ])
        #expect(score.total == 18)
        #expect(score.somatic == 8)
        #expect(score.psychological == 6)
        #expect(score.urogenital == 4)
    }

    @Test("painPatternNoteFor and vaginalSymptomNoteFor wire into 5-axis clinicalCoOccurrence")
    func painAndVaginalCoOccurrence() {
        DateCore.setToday("2026-04-05")
        defer { DateCore.setToday(nil) }

        var days: [String: DayEntry] = [:]
        let starts = ["2026-01-01", "2026-01-29", "2026-02-26", "2026-03-26"]
        let eps = starts.map { s -> BleedEpisode in
            for i in 0..<5 { days[DateCore.addISO(s, i)] = DayEntry(flow: "medium") }
            return BleedEpisode(start: s, end: DateCore.addISO(s, 4), len: 5, classification: "period", reason: "flow", manual: false)
        }
        for i in 0..<3 {
            let s = starts[i]
            let sev = i < 1 ? 2 : 3
            days[DateCore.addISO(s, 0)] = DayEntry(
                flow: "medium",
                pain: PainEntry(severity: sev, side: "left", impact: "stopped", relief: "not_helped")
            )
            days[DateCore.addISO(s, 1)] = DayEntry(
                flow: "medium",
                pain: PainEntry(severity: sev, side: "left")
            )
            days[DateCore.addISO(eps[i].end, 1)] = DayEntry(
                pain: PainEntry(severity: sev, side: "left")
            )
            days[DateCore.addISO(s, 6)] = DayEntry(
                mucus: "dry",
                symptoms: ["vaginal_itching"],
                discharge: DischargeEntry(consistency: "thick_curd_white", odor: "yeasty_sweet")
            )
        }

        let fullAnalysis = CycleEngine.analyze(days: days, trackingGoal: "track", cycleStage: nil)
        #expect(fullAnalysis.painPatternNote != nil)
        #expect(fullAnalysis.painPatternNote?.timing == "cyclic-with-menses")
        #expect(fullAnalysis.painPatternNote?.laterality == "unilateral")
        #expect(fullAnalysis.painPatternNote?.side == "left")
        #expect(fullAnalysis.vaginalSymptomNote != nil)
        #expect(fullAnalysis.vaginalSymptomNote?.dischargeContext == "odor:yeasty_sweet")
        #expect(fullAnalysis.clinicalCoOccurrence != nil)
        #expect(fullAnalysis.clinicalCoOccurrence?.axes.contains("pain") == true)
        #expect(fullAnalysis.clinicalCoOccurrence?.axes.contains("vulvovaginal") == true)
    }

    @Test("ForecastAndProfile verifies LOO cycle accuracy, jalaliMonthView firstDow, option IDs, and rankLogControls")
    func forecastAndProfileParity() {
        DateCore.setToday("2026-06-17")
        defer { DateCore.setToday(nil) }

        let accTight = ForecastAndProfile.summarizeCycleAccuracy([28, 28, 29, 28])
        #expect(accTight.enoughData)
        #expect(accTight.canPredict)
        #expect(accTight.withinTight == 4)

        let accWild = ForecastAndProfile.summarizeCycleAccuracy([21, 42, 22, 45])
        #expect(accWild.enoughData)
        #expect(!accWild.canPredict)

        // 1 Farvardin 1405 = 2026-03-21 (Saturday -> firstDow == 0, leadDays.isEmpty)
        let farvardin1405 = ForecastAndProfile.jalaliMonthView(1405, 1)
        #expect(farvardin1405.firstDow == 0)
        #expect(farvardin1405.leadDays.isEmpty)
        #expect(farvardin1405.total == 31)

        #expect(
            ForecastAndProfile.LIFE_STAGE_OPTIONS.map { $0.id } ==
                ["menarche", "pregnant", "postpartum", "perimenopause", "reproductive", "undisclosed"]
        )
        #expect(
            ForecastAndProfile.INTENT_OPTIONS.map { $0.id } ==
                ["literacy", "symptoms", "avoid", "conceive", "bleeding", "patterns", "clinical", "undecided"]
        )

        let afterExclusive = ForecastAndProfile.toggleIntent(["symptoms", "avoid"], "undecided")
        #expect(afterExclusive == ["undecided"])
        let afterSpecific = ForecastAndProfile.toggleIntent(afterExclusive, "conceive")
        #expect(afterSpecific == ["conceive"])
        // avoid and conceive are opposite goals (onboardingFlow.js OPPOSED_INTENTS, 2026-11-29)
        #expect(ForecastAndProfile.toggleIntent(["symptoms", "conceive"], "avoid") == ["symptoms", "avoid"])
        #expect(ForecastAndProfile.toggleIntent(["avoid"], "conceive") == ["conceive"])

        #expect(!ForecastAndProfile.intentWantsDrsp(["symptoms"], "undisclosed"))
        #expect(!ForecastAndProfile.intentWantsDrsp(["symptoms"], "menarche"))
        #expect(ForecastAndProfile.intentWantsDrsp(["symptoms"], "reproductive"))

        #expect(ForecastAndProfile.DAY_TAB_IDS == ["clinical", "bleed", "discharge", "energy", "symptoms", "sex"])
        let tabOrder = ForecastAndProfile.orderDayTabs(
            profile: UserProfile(lifeStage: "reproductive", intents: ["conceive"], trackingGoal: "conceive"),
            hasContraception: true
        )
        #expect(tabOrder.defaultTab != "sex")

        let noDataAnalysis = CycleEngine.analyze(days: [:], trackingGoal: "track", cycleStage: "new")
        let menarcheQuiet = ForecastAndProfile.rankLogControls(
            profile: UserProfile(lifeStage: "menarche"),
            a: noDataAnalysis,
            entry: nil,
            isDecoy: false,
            today: "2026-06-17"
        )
        #expect(menarcheQuiet.isEmpty)
    }

    @Test("NotificationsAndWidgets verifies 10-state Narengi, coOccurrenceAlertStep key & ack, and widget log guards")
    func notificationsNarengiAndWidgetGuards() {
        #expect(NotificationsAndWidgets.computeNarengiState([:], "2026-06-17", 23) == "night")
        #expect(NotificationsAndWidgets.computeNarengiState([:], "2026-06-17", 8) == "morning")
        let restDays = ["2026-06-17": DayEntry(flow: "medium")]
        #expect(NotificationsAndWidgets.computeNarengiState(restDays, "2026-06-17", 14) == "rest")
        let decoyVar = NotificationsAndWidgets.computeNarengiVariant("rest", "2026-06-17", decoy: true)
        #expect((0..<4).contains(decoyVar))

        let co = ClinicalCoOccurrence(axes: ["pain", "bleedVolume"], count: 2)
        let s0 = NotificationsAndWidgets.coOccurrenceAlertStep(nil, co, "2026-06-01")
        #expect(s0.fire)
        #expect(s0.state.key == "pain+bleedVolume")
        var ackedState = s0.state
        ackedState.acked = true
        let sAcked = NotificationsAndWidgets.coOccurrenceAlertStep(ackedState, co, "2026-06-04")
        #expect(!sAcked.fire)

        let existingDays = ["2026-06-16": DayEntry(flow: "heavy")]
        let pending = [
            NotificationsAndWidgets.PendingWidgetLog(iso: "2026-06-17", action: "period"),
            NotificationsAndWidgets.PendingWidgetLog(iso: "2026-06-16", action: "period"),
            NotificationsAndWidgets.PendingWidgetLog(iso: "2026-06-10", action: "period")
        ]
        #expect(NotificationsAndWidgets.selectApplicablePendingLogs(pending, existingDays, "2026-06-17", isDecoy: true).isEmpty)
        #expect(NotificationsAndWidgets.selectApplicablePendingLogs(pending, existingDays, "2026-06-17", isDecoy: false) == ["2026-06-17"])
    }

    @Test("BreastCheck schedule cycle-anchoring, monthly fallback, and usual-result sanitization")
    func breastCheckScheduleAndSanitizer() {
        let episodes = [
            BleedEpisode(
                start: "2026-06-01",
                end: "2026-06-05",
                len: 5,
                classification: "period",
                reason: "flow",
                manual: false
            )
        ]
        let dueSched = BreastCheckTwinAndImporters.breastCheckSchedule(
            bleedEpisodes: episodes,
            predictionsSuspended: false,
            checks: [],
            since: nil,
            today: "2026-06-09"
        )
        #expect(dueSched.mode == "cycle")
        #expect(dueSched.state == "due")
        #expect(dueSched.windowStart == "2026-06-08")
        #expect(dueSched.windowEnd == "2026-06-14")

        let monthlyFallback = BreastCheckTwinAndImporters.breastCheckSchedule(
            bleedEpisodes: episodes,
            predictionsSuspended: true,
            checks: [],
            since: "2026-06-01",
            today: "2026-06-03"
        )
        #expect(monthlyFallback.mode == "monthly")
        #expect(monthlyFallback.state == "due")

        let cleaned = BreastCheckTwinAndImporters.sanitizeBreastChecks([
            BreastCheckTwinAndImporters.BreastCheckRecord(
                id: "c1",
                date: "2026-06-09",
                result: "usual",
                signs: ["lump", "pain"],
                side: "left",
                note: "Should be stripped",
                followedUp: true
            )
        ])
        #expect(cleaned.count == 1)
        #expect(cleaned[0].signs.isEmpty)
        #expect(cleaned[0].side == nil)
        #expect(cleaned[0].note == "")
        #expect(!cleaned[0].followedUp)
    }

    @Test("DigitalTwin fail-closed safety classes, decoy stripping, habit decay, and Importers")
    func digitalTwinAndImporters() {
        let unknownSafetyAction = BreastCheckTwinAndImporters.DailyActionSpec(id: "herbal_tea", safety: "unknown_class")
        #expect(BreastCheckTwinAndImporters.isActionWithheld(unknownSafetyAction, ["breastfeeding"]))
        #expect(!BreastCheckTwinAndImporters.isActionWithheld(
            BreastCheckTwinAndImporters.DailyActionSpec(id: "walk", safety: "everyday"),
            ["breastfeeding"]
        ))

        #expect(BreastCheckTwinAndImporters.applyTwinDecoy(true, "secret_state") == nil)
        #expect(BreastCheckTwinAndImporters.applyTwinDecoy(nil, "secret_state") == nil)
        #expect(BreastCheckTwinAndImporters.applyTwinDecoy(false, "secret_state") == "secret_state")

        let myCalRaw = [
            "1\tJun 1, 2026\tPeriod Starts",
            "2\tJun 3, 2026\tPeriod Ends",
            "3\tJun 2, 2026\tSymptoms: +++Flow, +Cramps",
            "4\tJun 2, 2026\tTemperature: 97.7 ℉",
            "5\tJun 2, 2026\tWeight: 62 kg"
        ].joined(separator: "\n")
        let imported = BreastCheckTwinAndImporters.parseMyCalendar(myCalRaw)
        #expect(imported.report.periodsCount == 1)
        #expect(imported.report.weightSkipped == 1)
        #expect(imported.days["2026-06-01"]?.flow == "medium")
        #expect(imported.days["2026-06-02"]?.flow == "heavy")
        #expect(abs((imported.days["2026-06-02"]?.bbt ?? 0.0) - 36.5) < 0.01)

        let hc = BreastCheckTwinAndImporters.mapHealthConnectRecordsToDays([
            BreastCheckTwinAndImporters.HealthConnectBbtRecord(isoDate: "2026-06-02", timeIso: "2026-06-02T09:30:00Z", celsius: 36.82, dataOrigin: "com.ring"),
            BreastCheckTwinAndImporters.HealthConnectBbtRecord(isoDate: "2026-06-02", timeIso: "2026-06-02T06:15:00Z", celsius: 36.41, dataOrigin: "com.ring")
        ])
        #expect(abs((hc.days["2026-06-02"]?.bbt ?? 0.0) - 36.41) < 0.001)

        let d0 = ["oldNote": "2026-05-01"]
        let d1 = BreastCheckTwinAndImporters.withNoteDismissed(d0, "newNote", "2026-06-01")
        #expect(d1["oldNote"] == nil)
        #expect(BreastCheckTwinAndImporters.isNoteDismissed(d1, "newNote", "2026-06-01"))
    }

    @Test("PWA review-fix parity vectors (2026-10-03 to 2026-10-05) and strict sanitizeEntry & backtest")
    func pwaReviewFixParitySanitizeAndBacktest() {
        DateCore.setToday("2026-10-03")
        defer { DateCore.setToday(nil) }

        var regularDays: [String: DayEntry] = [:]
        var start = "2026-05-16"
        for _ in 0..<5 {
            for i in 0..<5 { regularDays[DateCore.addISO(start, i)] = DayEntry(flow: "medium") }
            start = DateCore.addISO(start, 28)
        }
        let baseA = CycleEngine.analyze(days: regularDays)

        var overduePms = baseA
        overduePms.phase = "pms"
        overduePms.daysToNext = -3
        #expect(CycleEngine.claimablePhase(overduePms) == nil)

        var dueTodayPms = baseA
        dueTodayPms.phase = "pms"
        dueTodayPms.daysToNext = 0
        #expect(CycleEngine.claimablePhase(dueTodayPms) == "pms")

        var hormonalPms = baseA
        hormonalPms.phase = "pms"
        hormonalPms.contraception = true
        hormonalPms.missedDoseActive = true
        hormonalPms.emergencyContraceptionActive = true
        #expect(CycleEngine.claimablePhase(hormonalPms) == nil)

        let longNote = String(repeating: "x", count: 120)
        let sanitizedPain = DrspAndMrsEngine.sanitizeEntry(
            DayEntry(
                pain: PainEntry(
                    severity: 2,
                    location: "pelvic",
                    side: "unsure",
                    duration: "hours",
                    note: longNote
                ),
                sex: SexEntry(happened: false, protection: "protected")
            )
        )
        #expect(sanitizedPain != nil)
        #expect(sanitizedPain?.pain?.side == "unsure")
        #expect(sanitizedPain?.pain?.duration == "hours")
        #expect(sanitizedPain?.pain?.note?.count == 80)
        #expect(sanitizedPain?.sex?.protection == nil)

        let invalidPbac = DrspAndMrsEngine.sanitizeEntry(
            DayEntry(flow: "heavy", pbac: PbacEntry(flooding: 25))
        )
        #expect(invalidPbac?.pbac == nil)

        let bt = CycleEngine.backtest(days: regularDays, minPriorCycles: 2)
        #expect(!bt.insufficient)
        #expect(DateCore.todayISO() == "2026-10-03")
    }

    @Test("Native notification capabilities verify 12 triggers, nativeIdFor hash, personalizedPhaseSymptom 3-cycle bar, and decoy suppression")
    func nativeNotificationCapabilities() {
        DateCore.setToday("2026-10-03")
        defer { DateCore.setToday(nil) }

        let idPeriod = NotificationsAndWidgets.nativeIdFor("period_alert")
        let idBreast = NotificationsAndWidgets.nativeIdFor("breast_check")
        #expect(idPeriod > 0)
        #expect(idPeriod != idBreast)
        #expect(idPeriod == NotificationsAndWidgets.nativeIdFor("period_alert"))

        // 2. Build 5 regular 28-day cycles with premenstrual cramps in 3 completed cycles + mid-cycle baseline observations
        var days: [String: DayEntry] = [:]
        var start = "2026-05-16"
        for c in 0..<5 {
            for i in 0..<5 { days[DateCore.addISO(start, i)] = DayEntry(flow: "medium") }
            days[DateCore.addISO(start, 10)] = DayEntry(energy: 3)
            if c > 0 {
                days[DateCore.addISO(start, -2)] = DayEntry(symptoms: ["cramps"])
                days[DateCore.addISO(start, -1)] = DayEntry(symptoms: ["cramps"])
            }
            start = DateCore.addISO(start, 28)
        }
        let a = CycleEngine.analyze(days: days)
        #expect(NotificationsAndWidgets.personalizedPhaseSymptom(a) == "cramps")

        var evalA = a
        evalA.daysToNext = 1
        evalA.predictionPending = false
        evalA.fertileStart = "2026-10-03"
        evalA.clinicalCoOccurrence = ClinicalCoOccurrence(axes: ["pain", "bleedVolume"], count: 2)

        let prevLocale = I18n.locale
        let bundles = InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/i18n")
        I18n.install { l in try? Data(contentsOf: bundles.appendingPathComponent("\(l).json")) }
        I18n.setLocale("fa")
        defer { I18n.install(I18n.defaultSource); I18n.setLocale(prevLocale) }
        let eval = NotificationsAndWidgets.evaluateAllNotifications(NotificationsAndWidgets.NotificationEvaluationRequest(
            analysis: evalA,
            days: days,
            settings: NotificationsAndWidgets.NotificationSettings(
                period: true,
                pms: true,
                ovulation: true,
                dailyLog: true,
                doctorVisit: true,
                dailyQuote: true,
                backupNudge: true,
                hideContent: false,
                habitNudge: true,
                breastCheck: true,
                breastCheckSince: "2026-10-01"
            ),
            todayIso: "2026-10-03",
            currentHour: 20,
            nowMillis: 1_790_000_000_000,
            isDecoy: false,
            doctorVisits: [DateCore.addISO("2026-10-03", -358)],
            lastExportMillis: nil,
            habitNudgeCandidateId: "metabolic_protein_fiber_first",
            habitTitleKey: "twin.action.metabolic_pff.title",
            quotes: ["quote"]
        ))
        let firedIds = Set(eval.notifications.map { $0.id })
        #expect(firedIds.contains("daily_log"))
        #expect(firedIds.contains("period_alert"))
        #expect(firedIds.contains("ovulation_alert"))
        #expect(firedIds.contains("doctor_visit"))
        #expect(firedIds.contains("backup_nudge"))
        #expect(firedIds.contains("co_occurrence"))
        #expect(firedIds.contains("habit_nudge"))
        #expect(firedIds.contains("daily_quote"))
        // PWA-only (2026-11-28): with every toggle on, iOS still never sends it.
        #expect(!firedIds.contains("stale_app_warning"))

        let periodPayload = eval.notifications.first { $0.id == "period_alert" }
        #expect(periodPayload?.body.contains(I18n.t("symptom.label.cramps")) == true)
        #expect(periodPayload?.channelId == "dashtan_cycle_alerts")
        #expect(periodPayload?.publicTitle == "دشتان")

        let decoyEval = NotificationsAndWidgets.evaluateAllNotifications(NotificationsAndWidgets.NotificationEvaluationRequest(
            analysis: evalA,
            days: days,
            todayIso: "2026-10-03",
            currentHour: 20,
            isDecoy: true
        ))
        #expect(decoyEval.notifications.isEmpty)
    }

    @Test("DotsAndBoxes AI, SoftNoise RMS target, DefaultDoctors locale guard, ScreeningMeta, AttachmentValidator, and Four-Substrate Wipe")
    func gamesNoiseMetaAttachmentsAndFourSubstrateWipe() {
        let threeSides = BreastCheckTwinAndImporters.DotsGameState(
            drawn: ["h-0-0": "you", "h-1-0": "dashtan", "v-0-0": "you"],
            turn: "you"
        )
        #expect(BreastCheckTwinAndImporters.chooseDotsAiEdge(Set(threeSides.drawn.keys)) == "v-0-1")
        // Among equal lines the pick is random (dotsLogic.js): never the same top-row line every game.
        var rng = SystemRandomNumberGenerator()
        let openings = Set((1...40).compactMap { _ in BreastCheckTwinAndImporters.chooseDotsAiEdge([], using: &rng) })
        #expect(openings.count > 10)
        // It never hands her a box while a safe line exists: box (0,0) has two sides, so h-1-0 and v-0-1 are unsafe.
        for _ in 1...40 { #expect(!["h-1-0", "v-0-1"].contains(BreastCheckTwinAndImporters.chooseDotsAiEdge(["h-0-0", "v-0-0"], using: &rng) ?? "")) }
        let afterClose = BreastCheckTwinAndImporters.applyDotsMove(threeSides, "v-0-1", "you")
        #expect(afterClose.owners["0-0"] == "you")
        #expect(afterClose.turn == "you")

        var seed: Int64 = 1234567
        let channel = BreastCheckTwinAndImporters.generateSoftNoiseChannel(loopLength: 512, crossfadeLength: 64) {
            seed = (seed &* 1103515245 &+ 12345) & 0x7FFFFFFF
            return Double(seed) / Double(0x7FFFFFFF)
        }
        #expect(channel.count == 512)
        let rms = sqrt(channel.reduce(0.0) { $0 + Double($1) * Double($1) } / Double(channel.count))
        #expect(abs(rms - BreastCheckTwinAndImporters.SOFT_NOISE_TARGET_RMS) < 0.005)

        #expect(BreastCheckTwinAndImporters.isSuggestedDoctorId("safe-doc-1"))
        #expect(BreastCheckTwinAndImporters.shouldShowSuggestedDoctors("fa-IR"))
        #expect(!BreastCheckTwinAndImporters.shouldShowSuggestedDoctors("en-US"))

        #expect(BreastCheckTwinAndImporters.deriveScreeningClinicalCode("endo", "آندومتریوز") == "4Ds")
        #expect(BreastCheckTwinAndImporters.deriveScreeningClinicalCode("gad7", "اضطراب (GAD-7)") == "GAD-7")

        let exported = BreastCheckTwinAndImporters.filterExportableAttachments([
            "ok": BreastCheckTwinAndImporters.AttachmentMeta(id: "ok", name: "lab.pdf", mime: "application/pdf", sizeBytes: 1024, dataUrl: "data:application/pdf;base64,AAAA"),
            "vanished": BreastCheckTwinAndImporters.AttachmentMeta(id: "vanished", name: "gone.pdf", mime: "application/pdf", sizeBytes: 1024, dataUrl: nil)
        ])
        #expect(Set(exported.keys) == ["ok"])

        // Four-substrate wipeAll verification
        let gateway = NotificationsAndWidgets.InMemoryNotificationGateway()
        let payload = NotificationsAndWidgets.wrap(id: "period_alert", title: "T", body: "B")
        _ = NativeNotificationDispatcher.dispatchNotification(payload: payload, todayIso: "2026-10-03", gateway: gateway)
        NativeWidgetStore.enqueue(iso: "2026-10-03", action: "period")
        NativeHealthKitBbtAdapter.cacheSamples([
            BreastCheckTwinAndImporters.HealthKitBbtRecord(isoDate: "2026-10-03", timeIso: nil, celsius: 36.5)
        ])

        let initialVault = VaultState(
            days: ["2026-10-03": DayEntry(flow: "heavy")],
            profile: UserProfile(lifeStage: "reproductive"),
            displayPrefs: DisplayPreferences(theme: "solarized", calSystem: "hijri", locale: "ar"),
            pinHash: "hash123"
        )
        NativeVaultPersistence.saveVaultState(initialVault)

        let wipedVault = NativeVaultPersistence.performFourSubstrateWipe(current: initialVault, gateway: gateway)
        #expect(wipedVault.days.isEmpty)
        #expect(wipedVault.profile == nil)
        #expect(wipedVault.displayPrefs.theme == "solarized")
        #expect(gateway.deliveredPayloads.isEmpty)
        #expect(!NativeWidgetStore.peekQueuedOn("2026-10-03"))
        #expect(NativeHealthKitBbtAdapter.cachedSamples().isEmpty)
    }

    @Test("Clean Code & SOLID 1-arg request structs, hasLoggedDay sympLevels/notPeriod tripwires, and hoisted fertileDayKind")
    func cleanCodeRequestStructsAndHasLoggedDayTripwires() {
        DateCore.setToday("2026-06-15")
        defer { DateCore.setToday(nil) }

        // 1. hasLoggedDay tripwires fixed in CycleEngine.swift: sympLevels, notPeriod, and sex.happened != nil
        #expect(CycleEngine.hasLoggedDay(DayEntry(sympLevels: ["cramps": 2])))
        #expect(CycleEngine.hasLoggedDay(DayEntry(notPeriod: true)))
        #expect(CycleEngine.hasLoggedDay(DayEntry(sex: SexEntry(happened: false))))
        #expect(!CycleEngine.hasLoggedDay(DayEntry(sex: SexEntry(happened: nil, protection: "condom"))))
        #expect(!CycleEngine.hasLoggedDay(DayEntry()))

        // 2. 1-arg AnalyzeRequest, MergeDaysRequest, BreastCheckScheduleRequest, NotificationEvaluationRequest
        let days: [String: DayEntry] = [
            "2026-06-01": DayEntry(flow: "medium"),
            "2026-06-02": DayEntry(flow: "medium"),
            "2026-06-03": DayEntry(flow: "light")
        ]
        let analysis = CycleEngine.analyze(CycleEngine.AnalyzeRequest(days: days, trackingGoal: "track"))
        #expect(analysis.hasData)

        let hoistedWindow = ForecastAndProfile.currentFertileWindow(analysis)
        #expect(hoistedWindow != nil)
        #expect(
            ForecastAndProfile.fertileDayKind("2026-06-14", analysis) ==
                ForecastAndProfile.fertileDayKind("2026-06-14", hoistedWindow)
        )

        let merged = CycleEngine.mergeDays(
            CycleEngine.MergeDaysRequest(
                remoteDays: [:],
                localDays: days,
                remoteDel: ["2026-06-01": 100],
                localDel: [:]
            )
        )
        #expect(merged.days["2026-06-01"] == nil)

        let bcSched = BreastCheckTwinAndImporters.breastCheckSchedule(
            BreastCheckTwinAndImporters.BreastCheckScheduleRequest(
                bleedEpisodes: analysis.bleedEpisodes,
                predictionsSuspended: false,
                today: "2026-06-10"
            )
        )
        #expect(bcSched.mode == "cycle")

        let notifEval = NotificationsAndWidgets.evaluateAllNotifications(
            NotificationsAndWidgets.NotificationEvaluationRequest(
                analysis: analysis,
                days: days,
                todayIso: "2026-06-15",
                currentHour: 10
            )
        )
        #expect(!notifEval.notifications.isEmpty)
    }

    @Test("Live JavaScriptCore runtime parity between src/date-core.js + src/engine.js and Swift CycleEngine.analyze")
    func liveJavaScriptCoreParityMatchesSwiftEngine() throws {
        let packageRoot = URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .deletingLastPathComponent()
            .deletingLastPathComponent()
        let dateCoreUrl = packageRoot.appendingPathComponent("src/date-core.js")
        let engineUrl = packageRoot.appendingPathComponent("src/engine.js")
        guard FileManager.default.fileExists(atPath: dateCoreUrl.path),
              FileManager.default.fileExists(atPath: engineUrl.path) else {
            return
        }
        let dateCoreJs = try String(contentsOf: dateCoreUrl, encoding: .utf8)
        let engineJs = try String(contentsOf: engineUrl, encoding: .utf8)

        // Scenario 1: 4 regular cycles + BBT shift + mucus + PBAC pads
        var days: [String: DayEntry] = [:]
        let starts = ["2026-01-01", "2026-01-29", "2026-02-26", "2026-03-26"]
        for s in starts {
            for k in 0..<4 {
                days[DateCore.addISO(s, k)] = DayEntry(
                    flow: k == 0 ? "heavy" : "medium",
                    pbac: PbacEntry(pads: PbacCounts(light: 0, moderate: 1, soaked: 2))
                )
            }
            for d in 5...13 {
                days[DateCore.addISO(s, d)] = DayEntry(bbt: 36.25, mucus: d >= 11 ? "eggwhite" : "creamy")
            }
            for d in 14...20 {
                days[DateCore.addISO(s, d)] = DayEntry(bbt: 36.68)
            }
        }

        let report1 = HeadlessJsEngineBridge.verifyLiveJavaScriptCoreParity(
            dateCoreJsSource: dateCoreJs,
            engineJsSource: engineJs,
            days: days,
            trackingGoal: "conceive",
            todayOverride: "2026-04-12"
        )
        #expect(report1.matches, "JSC vs Swift mismatches (conceive): \(report1.mismatches)")

        // Scenario 2: Prevention goal + missed dose + emergency contraception
        let report2 = HeadlessJsEngineBridge.verifyLiveJavaScriptCoreParity(
            dateCoreJsSource: dateCoreJs,
            engineJsSource: engineJs,
            days: days,
            trackingGoal: "prevent",
            contraceptionState: ContraceptionState(method: "shortActing", since: "2026-01-01"),
            contraceptionEvents: ContraceptionEvents(
                emergencyContraception: EmergencyContraceptionEvent(takenOn: "2026-04-10", type: "upa"),
                missedDose: MissedDoseEvent(loggedOn: "2026-04-09")
            ),
            todayOverride: "2026-04-12"
        )
        #expect(report2.matches, "JSC vs Swift mismatches (prevent+EC): \(report2.mismatches)")
    }

    @Test("Round 2 Parity: Decoy masking (1aad419 & 0434cfa), 7-day standing alert read window (bbe24c6), and daily action overlap deduplication (7bde10a)")
    func round2ParityDecoyMaskingStandingNotifsAndOverlapDeduplication() {
        DateCore.setToday("2026-10-14")
        defer { DateCore.setToday(nil) }

        // 1. Decoy masking (`1aad419` & `0434cfa`): trackingGoal, perimenopauseFlag, contraceptionState,
        // contraceptionEvents, pregnancyHistory, and export attachments are masked under decoy
        let rawVault = VaultState(
            days: [
                "2026-10-01": DayEntry(
                    flow: "medium",
                    symptoms: ["hot_flash", "dyspareunia"],
                    sex: SexEntry(happened: true, protection: "unprotected"),
                    notes: "Sensitive note"
                )
            ],
            profile: UserProfile(
                lifeStage: "perimenopause",
                intents: ["avoid"],
                trackingGoal: "prevent",
                menarcheApprox: "2010-01",
                completedAt: "2026-01-01"
            ),
            trackingGoal: "prevent",
            perimenopauseFlag: true,
            postpartum: PostpartumState(
                since: "2026-08-01",
                breastfeeding: true,
                history: [PostpartumEpoch(since: "2024-01-01")]
            ),
            pregnantSince: "2026-09-01",
            contraceptionState: ContraceptionState(method: "injectable", since: "2026-01-01"),
            contraceptionEvents: ContraceptionEvents(
                emergencyContraception: EmergencyContraceptionEvent(takenOn: "2026-10-10", type: "lng"),
                missedDose: MissedDoseEvent(loggedOn: "2026-10-11")
            ),
            pregnancyHistory: [PregnancyEpisode(since: "2025-01-01", endedOn: "2025-09-01")],
            attachments: [
                "att1": BreastCheckTwinAndImporters.AttachmentMeta(
                    id: "att1",
                    name: "lab.pdf",
                    mime: "application/pdf",
                    sizeBytes: 1024,
                    dataUrl: "data:application/pdf;base64,AAAA"
                )
            ]
        )

        let liveDecoy = CoercionSafeStore.displayVaultState(rawState: rawVault, isDecoy: true, forExport: false)
        #expect(liveDecoy.trackingGoal == "track")
        #expect(!liveDecoy.perimenopauseFlag)
        #expect(liveDecoy.contraceptionState == nil)
        #expect(liveDecoy.contraceptionEvents?.emergencyContraception == nil)
        #expect(liveDecoy.contraceptionEvents?.missedDose == nil)
        #expect(liveDecoy.pregnancyHistory.isEmpty)
        #expect(liveDecoy.postpartum?.history.isEmpty == true)
        #expect(liveDecoy.attachments.isEmpty)
        #expect(liveDecoy.days["2026-10-01"]?.sex == nil)
        #expect(liveDecoy.days["2026-10-01"]?.notes == nil)

        let exportDecoy = CoercionSafeStore.displayVaultState(rawState: rawVault, isDecoy: true, forExport: true)
        #expect(exportDecoy.postpartum == nil)
        #expect(exportDecoy.pregnantSince == nil)
        #expect(exportDecoy.attachments.isEmpty)
        #expect(CoercionSafeStore.exportableAttachments(attachments: rawVault.attachments, isDecoy: false).count == 1)

        // 2. Notification bell suppresses pregnancyDangerSign under decoy (`1aad419`)
        let pregAnalysis = CycleEngine.analyze(
            days: ["2026-10-14": DayEntry(flow: "heavy")],
            pregnantSince: "2026-09-01"
        )
        #expect(pregAnalysis.pregnancyDangerSign != nil)
        let prevToday = DateCore._getRawToday()
        DateCore.setToday("2026-10-14")
        func bell(_ decoy: Bool) -> [FeedModel.Card] {
            FeedModel.centreCards(a: pregAnalysis, days: ["2026-10-14": DayEntry(flow: "heavy")], vault: CoercionSafeStore.VaultState(), isDecoy: decoy)
        }
        #expect(bell(false).contains { $0.id == "pregnancyDanger" })
        #expect(!bell(true).contains { $0.id == "pregnancyDanger" })
        DateCore.setToday(prevToday)

        // 3. Standing notification 7-day read window (`bbe24c6`), on the notification centre's own read rule
        let standingCard = FeedModel.Card(id: "contraception", tone: "info", icon: "info", title: "standing", text: "")
        let safetyCard = FeedModel.Card(id: "pregnancyDanger", tone: "warn", icon: "warning", title: "safety", text: "")
        var readMap = FeedModel.markRead(standingCard, today: "2026-10-01", [:])
        readMap = FeedModel.markRead(safetyCard, today: "2026-10-01", readMap)

        // Standing card stays read on day +6, re-arms on day +7, and is unread if title changes
        #expect(FeedModel.isRead(standingCard, today: "2026-10-01", readMap))
        #expect(FeedModel.isRead(standingCard, today: "2026-10-07", readMap))
        #expect(!FeedModel.isRead(standingCard, today: "2026-10-08", readMap))
        #expect(!FeedModel.isRead(FeedModel.Card(id: "contraception", tone: "info", icon: "info", title: "changed", text: ""), today: "2026-10-02", readMap))

        // Safety card is read on the same day, but unread the very next morning
        #expect(FeedModel.isRead(safetyCard, today: "2026-10-01", readMap))
        #expect(!FeedModel.isRead(safetyCard, today: "2026-10-02", readMap))

        // 4. Daily action overlap deduplication (`7bde10a`)
        let catalog: [BreastCheckTwinAndImporters.DailyActionSpec] = [
            BreastCheckTwinAndImporters.DailyActionSpec(id: "wind_down_routine", category: "sleep", priority: 10, overlap: "screenTime"),
            BreastCheckTwinAndImporters.DailyActionSpec(id: "screen_reduction", category: "sleep", priority: 9, overlap: "screenTime"),
            BreastCheckTwinAndImporters.DailyActionSpec(id: "digital_detox", category: "stress", priority: 8, overlap: "screenTime"),
            BreastCheckTwinAndImporters.DailyActionSpec(id: "morning_water", category: "hydration", priority: 7),
            BreastCheckTwinAndImporters.DailyActionSpec(id: "gentle_stretch", category: "movement", priority: 6)
        ]
        let picked = BreastCheckTwinAndImporters.selectDailyActions(
            catalog: catalog,
            phase: "luteal",
            energy: 3,
            today: "2026-10-14",
            maxCount: 3
        )
        #expect(picked.count == 3)
        let screenTimeCount = picked.filter { $0.overlap == "screenTime" }.count
        #expect(screenTimeCount == 1)
    }

    @Test("iOS Ecosystem Capabilities: Foundation.Calendar parity, Biometric Coercion Guard, P-256 ECDH + HKDF-SHA256 seal/open, Privacy Shield, Offline BGAppRefreshTask, and Hardware-Protected File I/O")
    func iosEcosystemCapabilitiesAndFoundationCalendarParity() throws {
        // 1. Cross-verify zero-allocation DateCore/JalaliCalendar/HijriCalendar against Apple ICU Foundation.Calendar
        for sampleIso in ["2026-03-21", "2026-06-17", "2026-10-14", "2025-02-28"] {
            let parity = DateCore.verifyAgainstFoundationCalendars(sampleIso)
            #expect(parity.jalaliMatchesFoundation, "Jalali mismatch on \(sampleIso)")
            #expect(parity.hijriMatchesFoundation, "Hijri mismatch on \(sampleIso)")
        }

        // 2. Biometric Coercion Policy: forbidden whenever a Decoy PIN is configured
        let noPinVault = VaultState()
        #expect(NativeBiometricPolicy.evaluateEligibility(state: noPinVault, userOptedInToBiometrics: true) == .forbiddenNoPrimaryPin)

        let realOnlyVault = CoercionSafeStore.withConfiguredPins(state: noPinVault, realPin: "1357", decoyPin: nil, iterations: 1_000)
        #expect(NativeBiometricPolicy.evaluateEligibility(state: realOnlyVault, userOptedInToBiometrics: false) == .forbiddenUserDisabled)
        #expect(NativeBiometricPolicy.evaluateEligibility(state: realOnlyVault, userOptedInToBiometrics: true) == .allowedRealVaultOnly)

        let dualPinVault = CoercionSafeStore.withConfiguredPins(state: noPinVault, realPin: "1357", decoyPin: "2468", iterations: 1_000)
        #expect(NativeBiometricPolicy.evaluateEligibility(state: dualPinVault, userOptedInToBiometrics: true) == .forbiddenDecoyPinConfigured)

        // 3. P-256 ECDH + HKDF-SHA256 + AES-256-GCM key wrapping round-trip
        let recipientKey = P256.KeyAgreement.PrivateKey()
        let secretPayload = Data("dashtan-vault-master-key".utf8)
        let sealed = try NativeSecureEnclaveCrypto.sealWithEphemeralP256(
            plaintext: secretPayload,
            recipientPublicKey: recipientKey.publicKey
        )
        let opened = try NativeSecureEnclaveCrypto.openWithP256(
            ephemeralPublicKeyBytes: sealed.ephemeralPublicKeyBytes,
            combinedCiphertext: sealed.combinedCiphertext,
            recipientPrivateKey: recipientKey
        )
        #expect(opened == secretPayload)

        // 4. App-Switcher Privacy Shield & Auto-Lock on backgrounding
        #expect(!NativeAppPrivacyShield.shouldShowPrivacyCurtain(phase: .active))
        #expect(NativeAppPrivacyShield.shouldShowPrivacyCurtain(phase: .inactive))
        #expect(NativeAppPrivacyShield.shouldShowPrivacyCurtain(phase: .background))
        #expect(!NativeAppPrivacyShield.shouldAutoLockOnBackground(phase: .background, state: noPinVault))
        #expect(NativeAppPrivacyShield.shouldAutoLockOnBackground(phase: .background, state: dualPinVault))

        // 5. Offline Background Refresh Coordinator (real vs decoy)
        let gateway = NotificationsAndWidgets.InMemoryNotificationGateway()
        var refreshVault = dualPinVault
        refreshVault.days = ["2026-10-01": DayEntry(flow: "medium")]
        refreshVault.notifSettings = NotificationsAndWidgets.NotificationSettings(dailyLog: true, dailyQuote: true)
        var decoyReq = NativeBackgroundRefreshCoordinator.RefreshRequest(state: refreshVault)
        decoyReq.todayIso = "2026-10-14"; decoyReq.currentHour = 20; decoyReq.isDecoy = true; decoyReq.gateway = gateway
        let decoyRefresh = NativeBackgroundRefreshCoordinator.performOfflineDailyRefresh(decoyReq)
        #expect(decoyRefresh.dispatchedCount == 0)
        #expect(gateway.deliveredPayloads.isEmpty)

        var realReq = decoyReq
        realReq.isDecoy = false
        let realRefresh = NativeBackgroundRefreshCoordinator.performOfflineDailyRefresh(realReq)
        #expect(realRefresh.dispatchedCount >= 1)
        #expect(!gateway.deliveredPayloads.isEmpty)

        // 6. Hardware-protected atomic file write/read with backup exclusion
        let tempURL = FileManager.default.temporaryDirectory
            .appendingPathComponent("dashtan-test-\(UUID().uuidString)")
            .appendingPathComponent("vault.json")
        try NativeVaultPersistence.writeHardwareProtectedFile(refreshVault, to: tempURL)
        let loaded = NativeVaultPersistence.readHardwareProtectedFile(VaultState.self, from: tempURL)
        #expect(loaded == refreshVault)
        #expect(NativeVaultPersistence.isHardwareProtectedFileValid(at: tempURL))
        try? FileManager.default.removeItem(at: tempURL.deletingLastPathComponent())

        // 7. Stereo Pink Noise synthesis at -21 dBFS
        let stereo = NativeAudioAndHaptics.synthesizeStereoPinkNoiseBuffers(
            sampleRate: 8_000,
            durationSeconds: 0.5,
            crossfadeSeconds: 0.1
        )
        #expect(stereo.left.count == 4_000)
        #expect(stereo.right.count == 4_000)
        #expect(abs(stereo.rmsDb - (-21.0)) < 0.5)
    }

    // cycleHeadline.js rule 5 (2026-12-21, prereview K2 Finding A); the same vectors as
    // test/next-period-headline.test.js MSS-1..5. Pending, lastStart 2026-08-01, cycleLength 28.
    @Test("mayStartSoon has limits: hormonal method, safety notes, longest cycle + 5")
    func mayStartSoonLimits() {
        let may = "calendar.headline.mayStartSoon"
        let pend = AnalyzeResult(hasData: true, cycleLength: 28, periodLength: 5, lastStart: "2026-08-01",
                                 daysToNext: 0, predictionPending: true)
        func key(_ a: AnalyzeResult, _ dayIndex: Int) -> ForecastAndProfile.NextPeriodHeadline {
            ForecastAndProfile.nextPeriodHeadline(a, today: DateCore.addISO("2026-08-01", dayIndex))
        }
        func with(_ f: (inout AnalyzeResult) -> Void) -> AnalyzeResult { var a = pend; f(&a); return a }
        #expect(key(pend, 28).key == may)
        // MSS-1
        for m in ["larc", "shortActing"] {
            let h = key(with { $0.contraceptionActive = true; $0.contraceptionMethod = m; $0.contraception = true }, 28)
            #expect(h.key == nil, "\(m)"); #expect(h.soft, "\(m)")
        }
        #expect(key(with { $0.contraceptionActive = true; $0.contraceptionMethod = "copperIud" }, 28).key == may)
        #expect(key(with { $0.contraceptionActive = false; $0.contraceptionMethod = "larc" }, 28).key == may)
        // MSS-2
        #expect(key(with { $0.noPeriodNote = NoPeriodNote(daysSince: 70, threshold: 60) }, 28).key == nil)
        #expect(key(with { $0.perimenopausePregnancyNote = PerimenopausePregnancyNote(daysSince: 62) }, 28).key == nil)
        #expect(key(with { $0.possiblePregnancy = true }, 28).key == nil)
        // MSS-3
        let history = with { $0.cycleIntervals = [27, 28, 34] }
        #expect(key(history, 38).key == may)
        #expect(key(history, 39).key == nil)
        // MSS-4
        let fresh = with { $0.cycleLength = 30 }
        #expect(key(fresh, 34).key == may)
        #expect(key(fresh, 35).key == nil)
        // MSS-5
        var escalated = history; escalated.unusuallyLongCycle = true
        escalated.noPeriodNote = NoPeriodNote(daysSince: 70, threshold: 60)
        #expect(key(escalated, 80).key == "calendar.headline.cycleLongerThanUsual")
        #expect(ForecastAndProfile.MAY_START_SOON_BUFFER_DAYS == 5)
    }
}
}
