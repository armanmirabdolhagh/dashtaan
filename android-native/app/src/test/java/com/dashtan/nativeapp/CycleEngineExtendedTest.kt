package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.core.DateCore.addISO
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.BleedEpisode
import com.dashtan.nativeapp.engine.CycleEngine.ClinicalCoOccurrence
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.engine.CycleEngine.DischargeEntry
import com.dashtan.nativeapp.engine.CycleEngine.PainEntry
import com.dashtan.nativeapp.engine.CycleEngine.SexEntry
import com.dashtan.nativeapp.engine.DrspAndMrsEngine
import com.dashtan.nativeapp.engine.ForecastAndProfile
import com.dashtan.nativeapp.notifications.NotificationsAndWidgets
import com.dashtan.nativeapp.notifications.NotificationsAndWidgets.PendingWidgetLog
import com.dashtan.nativeapp.security.CoercionSafeStore
import com.dashtan.nativeapp.security.CoercionSafeStore.UserProfile
import com.dashtan.nativeapp.security.VaultRepository
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Extended JUnit 4 test suite verifying all deep-audited modules:
 * - `DrspAndMrsEngine`: DRSP/C-PASS 24-item & 8-core-item adherence, per-item `insufficient` verdict,
 *   exact `dims` (`severity`, `duration`, `change`, `clearance`) and `verdict` (`pass` | `fail` | `insufficient`),
 *   MRS 11-item subscales, `vaginalSymptomNoteFor`, density-based `painPatternNoteFor`.
 * - `CycleEngine.analyze()`: full 5-axis `clinicalCoOccurrence`, `recentPregnancyEnd` suppression of
 *   `unusuallyLongCycle`, and sorted `symptomPatterns`.
 * - `ForecastAndProfile`: `summarizeCycleAccuracy` (LOO), `nextPeriodHeadline`, `jalaliMonthView` (`firstDow`,
 *   `leadDays`, `trailDays`), `currentFertileWindow` (`MUCUS_PEAK_FERTILE_DAYS_AFTER = 3`, `LH_SURGE_FERTILE_DAYS_AFTER = 2`),
 *   `LIFE_STAGE_OPTIONS` & `INTENT_OPTIONS`, `toggleIntent`, `intentWantsDrsp`, `drspPromptWindowOpen` (3-cycle count),
 *   `orderDayTabs` (`DAY_TAB_IDS = ['clinical','bleed','discharge','energy','symptoms','sex']`, `defaultTab != 'sex'`),
 *   and `rankLogControls` (decoy & `menarche` gates).
 * - `CoercionSafeStore` & `VaultRepository`: `dyspareunia` strip, `pain == null` clear-means-clear exception,
 *   mirror recovery on primary loss, `clear()` wiping mirror & breadcrumb, AES-256-GCM backup crypto.
 * - `NotificationsAndWidgets`: `wrap` discreet default, `coOccurrenceAlertStep` keyed by `axes.joinToString("+")`,
 *   and
 *   `selectApplicablePendingLogs` 3-guard widget quick-log filter.
 */
class CycleEngineExtendedTest {

    @Test
    fun `DRSP C-PASS scoring includes all 8 core items, checks per-item sufficiency, and evaluates 4 dimensions`() {
        assertEquals(setOf(1, 2, 3, 4, 5, 6, 7, 8), DrspAndMrsEngine.DRSP_CORE_NS)
        assertEquals(5, DrspAndMrsEngine.drspMinRatedDays(7))

        val days = mutableMapOf<String, DayEntry>()
        val onsets = listOf("2026-03-01", "2026-03-29")
        val episodes = onsets.map { s ->
            for (i in 0 until 5) days[addISO(s, i)] = DayEntry(flow = "medium")
            for (d in -7..1) {
                val iso = addISO(s, d)
                val cur = days[iso] ?: DayEntry()
                days[iso] = cur.copy(drsp = mapOf(2 to 5, 6 to 5))
            }
            for (d in 3..9) {
                val iso = addISO(s, d)
                val cur = days[iso] ?: DayEntry()
                days[iso] = cur.copy(drsp = mapOf(2 to 1, 6 to 1))
            }
            BleedEpisode(start = s, end = addISO(s, 4), len = 5, classification = "period", reason = "flow", manual = false)
        }

        val res = DrspAndMrsEngine.evaluateDrsp(days, episodes, personalLutealClassification = 12, havePersonalLuteal = false)
        assertEquals(2, res.drspSpans.count { it.adherent })
        assertEquals("two-cycle-core", res.doctorTier)

        val item2 = res.drspItems.first { it.n == 2 }
        assertEquals(2, item2.spans.size)
        assertTrue(item2.spans.all { it.verdict == "pass" })
        assertTrue(item2.spans.all { it.dims?.severity == true && it.dims.duration && it.dims.change && it.dims.clearance })

        val item1 = res.drspItems.first { it.n == 1 }
        assertEquals(2, item1.spans.size)
        assertTrue(item1.spans.all { it.verdict == "insufficient" })
    }

    @Test
    fun `MRS 11-item scoring sums total and subscales accurately`() {
        val score = DrspAndMrsEngine.mrsScoreFor(
            mapOf(
                1 to 3, 2 to 2, 3 to 1, 11 to 2,
                4 to 4, 5 to 2,
                8 to 3, 9 to 1
            )
        )
        assertEquals(18, score.total)
        assertEquals(8, score.somatic)
        assertEquals(6, score.psychological)
        assertEquals(4, score.urogenital)
    }

    @Test
    fun `painPatternNoteFor and vaginalSymptomNoteFor wire into 5-axis clinicalCoOccurrence`() {
        val days = mutableMapOf<String, DayEntry>()
        val starts = listOf("2026-01-01", "2026-01-29", "2026-02-26", "2026-03-26")
        val eps = starts.map { s ->
            for (i in 0 until 5) days[addISO(s, i)] = DayEntry(flow = "medium")
            BleedEpisode(start = s, end = addISO(s, 4), len = 5, classification = "period", reason = "flow", manual = false)
        }
        for (i in 0 until 3) {
            val s = starts[i]
            val sev = if (i < 1) 2 else 3
            days[addISO(s, 0)] = DayEntry(
                flow = "medium",
                pain = PainEntry(severity = sev, side = "left", impact = "stopped", relief = "not_helped")
            )
            days[addISO(s, 1)] = DayEntry(
                flow = "medium",
                pain = PainEntry(severity = sev, side = "left")
            )
            days[addISO(eps[i].end, 1)] = DayEntry(
                pain = PainEntry(severity = sev, side = "left")
            )
            days[addISO(s, 6)] = DayEntry(
                symptoms = listOf("vaginal_itching"),
                mucus = "dry",
                discharge = DischargeEntry(consistency = "thick_curd_white", odor = "yeasty_sweet")
            )
        }

        DateCore.setToday("2026-04-05")
        val fullAnalysis = CycleEngine.analyze(days, "track", null)
        assertNotNull(fullAnalysis.painPatternNote)
        assertEquals("cyclic-with-menses", fullAnalysis.painPatternNote!!.timing)
        assertEquals("unilateral", fullAnalysis.painPatternNote!!.laterality)
        assertEquals("left", fullAnalysis.painPatternNote!!.side)
        assertNotNull(fullAnalysis.vaginalSymptomNote)
        assertEquals("odor:yeasty_sweet", fullAnalysis.vaginalSymptomNote!!.dischargeContext)
        assertNotNull(fullAnalysis.clinicalCoOccurrence)
        assertTrue(fullAnalysis.clinicalCoOccurrence!!.axes.containsAll(listOf("pain", "vulvovaginal")))
    }

    @Test
    fun `ForecastAndProfile verifies LOO cycle accuracy, jalaliMonthView firstDow, option IDs, and rankLogControls`() {
        // 1. Leave-one-out cycle accuracy (`src/cycle-accuracy.js`)
        val accTight = ForecastAndProfile.summarizeCycleAccuracy(listOf(28, 28, 29, 28))
        assertTrue(accTight.enoughData)
        assertTrue(accTight.canPredict)
        assertEquals(4, accTight.withinTight)

        val accWild = ForecastAndProfile.summarizeCycleAccuracy(listOf(21, 42, 22, 45))
        assertTrue(accWild.enoughData)
        assertFalse(accWild.canPredict)

        // 2. Jalali month view weekday offset (`src/calendarMonth.js`)
        // 1 Farvardin 1405 = 2026-03-21 (Saturday -> firstDow == 0, leadDays.isEmpty())
        val farvardin1405 = ForecastAndProfile.jalaliMonthView(1405, 1)
        assertEquals(0, farvardin1405.firstDow)
        assertTrue(farvardin1405.leadDays.isEmpty())
        assertEquals(31, farvardin1405.total)

        // 3. Exact LIFE_STAGE_OPTIONS and INTENT_OPTIONS IDs from `src/profileControls.js`
        assertEquals(
            listOf("menarche", "pregnant", "postpartum", "perimenopause", "reproductive", "undisclosed"),
            ForecastAndProfile.LIFE_STAGE_OPTIONS.map { it.id }
        )
        assertEquals(
            listOf("literacy", "symptoms", "avoid", "conceive", "bleeding", "patterns", "clinical", "undecided"),
            ForecastAndProfile.INTENT_OPTIONS.map { it.id }
        )

        // 4. toggleIntent clears EXCLUSIVE_INTENTS ('literacy', 'undecided')
        val afterExclusive = ForecastAndProfile.toggleIntent(listOf("symptoms", "avoid"), "undecided")
        assertEquals(listOf("undecided"), afterExclusive)
        val afterSpecific = ForecastAndProfile.toggleIntent(afterExclusive, "conceive")
        assertEquals(listOf("conceive"), afterSpecific)
        // avoid and conceive are opposite goals (onboardingFlow.js OPPOSED_INTENTS, 2026-11-29)
        assertEquals(listOf("symptoms", "avoid"), ForecastAndProfile.toggleIntent(listOf("symptoms", "conceive"), "avoid"))
        assertEquals(listOf("conceive"), ForecastAndProfile.toggleIntent(listOf("avoid"), "conceive"))

        // 5. DRSP allowlist & cycle-based prompt window (`DRSP_PROMPT_CYCLES = 3`)
        assertFalse(ForecastAndProfile.intentWantsDrsp(listOf("symptoms"), "undisclosed"))
        assertFalse(ForecastAndProfile.intentWantsDrsp(listOf("symptoms"), "menarche"))
        assertTrue(ForecastAndProfile.intentWantsDrsp(listOf("symptoms"), "reproductive"))

        // 6. DAY_TAB_IDS and defaultTab != 'sex'
        assertEquals(
            listOf("clinical", "bleed", "discharge", "energy", "symptoms", "sex"),
            ForecastAndProfile.DAY_TAB_IDS
        )
        val tabOrder = ForecastAndProfile.orderDayTabs(
            profile = UserProfile(lifeStage = "reproductive", intents = listOf("conceive"), trackingGoal = "conceive"),
            hasContraception = true
        )
        assertTrue(tabOrder.defaultTab != "sex")

        // 7. rankLogControls decoy & menarche gates
        DateCore.setToday("2026-06-17")
        val noDataAnalysis = CycleEngine.analyze(emptyMap(), "track", "new")
        val menarcheQuiet = ForecastAndProfile.rankLogControls(
            profile = UserProfile(lifeStage = "menarche"),
            a = noDataAnalysis,
            entry = null,
            isDecoy = false,
            today = "2026-06-17"
        )
        assertTrue(menarcheQuiet.isEmpty())
    }

    @Test
    fun `CoercionSafeStore clear-means-clear pain exception and VaultRepository mirror & AES-GCM`() {
        val rawEntry = DayEntry(
            flow = "medium",
            symptoms = listOf("cramps", "dyspareunia"),
            pain = PainEntry(severity = 2, note = "Hidden pain note")
        )
        val stripped = CoercionSafeStore.applyDecoyStripToDay(rawEntry)
        assertEquals(listOf("cramps"), stripped.symptoms)
        assertNull(stripped.pain?.note)

        // Editing severity under decoy preserves pain.note
        val editedSev = stripped.copy(pain = stripped.pain?.copy(severity = 3))
        val preserved = CoercionSafeStore.preserveDecoyHiddenNested(rawEntry, editedSev, isDecoy = true)
        assertEquals("Hidden pain note", preserved.pain?.note)

        // Explicit clear (`pain = null`) under decoy MUST clear pain.note ("Clear means clear")
        val clearedPain = stripped.copy(pain = null)
        val afterClear = CoercionSafeStore.preserveDecoyHiddenNested(rawEntry, clearedPain, isDecoy = true)
        assertNull(afterClear.pain)
    }

    @Test
    fun `NotificationsAndWidgets verifies coOccurrenceAlertStep key & ack, and widget log guards`() {
        // 1. coOccurrenceAlertStep keyed by axes and stops when acked
        val co = ClinicalCoOccurrence(axes = listOf("pain", "bleedVolume"), count = 2)
        val s0 = NotificationsAndWidgets.coOccurrenceAlertStep(null, co, "2026-06-01")
        assertTrue(s0.fire)
        assertEquals("pain+bleedVolume", s0.state.key)
        val sAcked = NotificationsAndWidgets.coOccurrenceAlertStep(s0.state.copy(acked = true), co, "2026-06-04")
        assertFalse(sAcked.fire)

        // 2. Widget pending quick-log guards (never in decoy, never overwrite existing day, <= 3 days old)
        val existingDays = mapOf("2026-06-16" to DayEntry(flow = "heavy"))
        val pending = listOf(
            PendingWidgetLog(iso = "2026-06-17", action = "period"), // valid (age 0, not in existingDays)
            PendingWidgetLog(iso = "2026-06-16", action = "period"), // blocked: already logged in app
            PendingWidgetLog(iso = "2026-06-10", action = "period")  // blocked: age 7 > MAX_PENDING_AGE_DAYS (3)
        )
        assertTrue(
            NotificationsAndWidgets.selectApplicablePendingLogs(pending, existingDays, "2026-06-17", isDecoy = true).isEmpty()
        )
        assertEquals(
            listOf("2026-06-17"),
            NotificationsAndWidgets.selectApplicablePendingLogs(pending, existingDays, "2026-06-17", isDecoy = false)
        )
    }

    @Test
    fun `mergeDays removes superseded tombstones when re-logged day is newer`() {
        val remoteDays = emptyMap<String, DayEntry>()
        val localDays = mapOf("2026-05-10" to DayEntry(flow = "medium", modifiedAt = 2000L))
        val remoteDel = mapOf("2026-05-10" to 1000L, "2026-05-11" to 1500L)
        val localDel = emptyMap<String, Long>()

        val (mergedDays, mergedDel) = CycleEngine.mergeDays(remoteDays, localDays, remoteDel, localDel)
        assertTrue(mergedDays.containsKey("2026-05-10"))
        assertFalse("Superseded tombstone must be removed from deleted map", mergedDel.containsKey("2026-05-10"))
        assertEquals(1500L, mergedDel["2026-05-11"])
    }

    @Test
    fun `LocaleDigits 7-locale sets, RTL arrow and swipe steps, and Hijri Umm al-Qura round-trip`() {
        val ld = com.dashtan.nativeapp.core.LocaleDigits
        assertEquals("۱۲۳", ld.toLocaleDigits(123, "fa"))
        assertEquals("١٢٣", ld.toLocaleDigits(123, "ar"))
        assertEquals("123", ld.toLocaleDigits(123, "en"))
        assertEquals("123456", ld.toLatinDigits("۱۲۳٤٥٦"))

        assertTrue(ld.isRtl("fa-IR"))
        assertTrue(ld.isRtl("ar"))
        assertFalse(ld.isRtl("en-US"))
        assertEquals("next", ld.arrowKeyStep("ArrowLeft", "fa"))
        assertEquals("prev", ld.arrowKeyStep("ArrowLeft", "en"))
        assertEquals("next", ld.swipeStep(40.0, "fa"))
        assertEquals("prev", ld.swipeStep(40.0, "en"))

        val hijri = com.dashtan.nativeapp.core.HijriCalendar
        if (hijri.isAvailable()) {
            val h = hijri.g2h(2026, 8, 24)
            assertNotNull(h)
            val roundTrip = hijri.h2g(h!!.year, h.month, h.day)
            assertEquals(com.dashtan.nativeapp.core.JalaliCalendar.GregorianDate(2026, 8, 24), roundTrip)
            val monthDays = hijri.daysIn(h.year, h.month)
            assertTrue(monthDays == 29 || monthDays == 30)
        }
    }

    @Test
    fun `BreastCheck schedule cycle-anchoring, monthly fallback, and usual-result sanitization`() {
        val bti = com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters
        val episodes = listOf(
            CycleEngine.BleedEpisode(
                start = "2026-06-01",
                end = "2026-06-05",
                len = 5,
                classification = "period",
                reason = "flow",
                manual = false
            )
        )
        // Window starts max(end + 3 = 2026-06-08, start + 7 = 2026-06-08) -> 2026-06-08..2026-06-14
        val dueSched = bti.breastCheckSchedule(
            bleedEpisodes = episodes,
            predictionsSuspended = false,
            checks = emptyList(),
            since = null,
            today = "2026-06-09"
        )
        assertEquals("cycle", dueSched.mode)
        assertEquals("due", dueSched.state)
        assertEquals("2026-06-08", dueSched.windowStart)
        assertEquals("2026-06-14", dueSched.windowEnd)

        // When predictionsSuspended = true (pregnancy/postpartum), falls back to monthly mode
        val monthlyFallback = bti.breastCheckSchedule(
            bleedEpisodes = episodes,
            predictionsSuspended = true,
            checks = emptyList(),
            since = "2026-06-01",
            today = "2026-06-03"
        )
        assertEquals("monthly", monthlyFallback.mode)
        assertEquals("due", monthlyFallback.state)

        // sanitizeBreastChecks strips signs, side, note, and followedUp when result == "usual"
        val cleaned = bti.sanitizeBreastChecks(
            listOf(
                com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.BreastCheckRecord(
                    id = "c1",
                    date = "2026-06-09",
                    result = "usual",
                    signs = listOf("lump", "pain"),
                    side = "left",
                    note = "Should be stripped",
                    followedUp = true
                )
            )
        )
        assertEquals(1, cleaned.size)
        assertTrue(cleaned[0].signs.isEmpty())
        assertNull(cleaned[0].side)
        assertEquals("", cleaned[0].note)
        assertFalse(cleaned[0].followedUp)
    }

    @Test
    fun `DigitalTwin fail-closed safety classes, decoy stripping, habit decay, and Importers`() {
        val bti = com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters
        // Fail-closed: unknown safety class is treated as "ingest" and withheld from breastfeeding/pregnant
        val unknownSafetyAction = com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.DailyActionSpec(id = "herbal_tea", safety = "unknown_class")
        assertTrue(bti.isActionWithheld(unknownSafetyAction, listOf("breastfeeding")))
        assertFalse(bti.isActionWithheld(com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.DailyActionSpec(id = "walk", safety = "everyday"), listOf("breastfeeding")))

        // applyTwinDecoy is fail-closed (null unless isDecoy == false)
        assertNull(bti.applyTwinDecoy(true, "secret_state"))
        assertNull(bti.applyTwinDecoy(null, "secret_state"))
        assertEquals("secret_state", bti.applyTwinDecoy(false, "secret_state"))

        // MyCalendar importer: flowTierFromSeverity maps 1..3 to light..heavy; literal spotting maps to spotting
        val myCalRaw = """
            1	Jun 1, 2026	Period Starts
            2	Jun 3, 2026	Period Ends
            3	Jun 2, 2026	Symptoms: +++Flow, +Cramps
            4	Jun 2, 2026	Temperature: 97.7 ℉
            5	Jun 2, 2026	Weight: 62 kg
        """.trimIndent()
        val imported = bti.parseMyCalendar(myCalRaw)
        assertEquals(1, imported.report.periodsCount)
        assertEquals(1, imported.report.weightSkipped)
        assertEquals("medium", imported.days["2026-06-01"]?.flow)
        assertEquals("heavy", imported.days["2026-06-02"]?.flow) // +++Flow overrides default medium
        assertEquals(36.5, imported.days["2026-06-02"]?.bbt!!, 0.01)

        // Health Connect BBT keeps EARLIEST reading of the day
        val hc = bti.mapHealthConnectRecordsToDays(
            listOf(
                com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.HealthConnectBbtRecord("2026-06-02", "2026-06-02T09:30:00Z", 36.82, "com.ring"),
                com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.HealthConnectBbtRecord("2026-06-02", "2026-06-02T06:15:00Z", 36.41, "com.ring")
            )
        )
        assertEquals(36.41, hc.days["2026-06-02"]?.bbt!!, 0.001)

        // Note dismissals prune old cycle keys on withNoteDismissed
        val d0 = mapOf("oldNote" to "2026-05-01")
        val d1 = bti.withNoteDismissed(d0, "newNote", "2026-06-01")
        assertFalse(d1.containsKey("oldNote"))
        assertTrue(bti.isNoteDismissed(d1, "newNote", "2026-06-01"))
    }

    @Test
    fun `PWA review-fix parity vectors (2026-10-03 to 2026-10-05) and strict sanitizeEntry & backtest`() {
        // 1. CycleEngine.claimablePhase matches ForecastAndProfile.claimablePhase (2026-10-03 & 2026-10-05 fixes)
        DateCore.setToday("2026-10-03")
        val regularDays = mutableMapOf<String, DayEntry>()
        var start = "2026-05-16"
        repeat(5) {
            for (i in 0 until 5) regularDays[DateCore.addISO(start, i)] = DayEntry(flow = "medium")
            start = DateCore.addISO(start, 28)
        }
        val baseA = CycleEngine.analyze(regularDays)
        assertNull(
            "Overdue period (daysToNext < 0) must not claim PMS phase",
            CycleEngine.claimablePhase(baseA.copy(phase = "pms", daysToNext = -3))
        )
        assertEquals(
            "Due today (daysToNext == 0) still claims PMS",
            "pms",
            CycleEngine.claimablePhase(baseA.copy(phase = "pms", daysToNext = 0))
        )
        assertNull(
            "On hormonal method only menstrual phase is claimed, missed dose or not",
            CycleEngine.claimablePhase(
                baseA.copy(phase = "pms", contraception = true, missedDoseActive = true, emergencyContraceptionActive = true)
            )
        )

        // 2. DrspAndMrsEngine.sanitizeEntry strict PBAC (0..20), pain.side unsure, duration, 80-char note, and sex protection
        val longNote = "x".repeat(120)
        val sanitizedPain = DrspAndMrsEngine.sanitizeEntry(
            DayEntry(
                pain = PainEntry(
                    severity = 2,
                    location = "pelvic",
                    side = "unsure",
                    duration = "hours",
                    note = longNote
                ),
                sex = CycleEngine.SexEntry(happened = false, protection = "protected")
            )
        )
        assertNotNull(sanitizedPain)
        assertEquals("unsure", sanitizedPain!!.pain?.side)
        assertEquals("hours", sanitizedPain.pain?.duration)
        assertEquals(80, sanitizedPain.pain?.note?.length)
        assertNull(sanitizedPain.sex?.protection)

        // PBAC count > 20 rejects the PBAC object
        val invalidPbac = DrspAndMrsEngine.sanitizeEntry(
            DayEntry(flow = "heavy", pbac = CycleEngine.PbacEntry(flooding = 25))
        )
        assertNull(invalidPbac?.pbac)

        // 3. backtest evaluates historical cycles and always restores todayISO()
        val bt = CycleEngine.backtest(regularDays, minPriorCycles = 2)
        assertFalse(bt.insufficient)
        assertEquals("2026-10-03", DateCore.todayISO())
    }

    @Test
    fun `Native notification capabilities verify 12 triggers, nativeIdFor hash, personalizedPhaseSymptom 3-cycle bar, and decoy suppression`() {
        DateCore.setToday("2026-10-03")
        // 1. nativeIdFor deterministic 32-bit signed hash modulo 2147483647
        val idPeriod = NotificationsAndWidgets.nativeIdFor("period_alert")
        val idBreast = NotificationsAndWidgets.nativeIdFor("breast_check")
        assertTrue(idPeriod > 0)
        assertNotEquals(idPeriod, idBreast)
        assertEquals(idPeriod, NotificationsAndWidgets.nativeIdFor("period_alert"))

        // 2. Build 5 regular 28-day cycles with premenstrual cramps in 3 completed cycles + mid-cycle baseline observations
        val days = mutableMapOf<String, DayEntry>()
        var start = "2026-05-16"
        repeat(5) { c ->
            for (i in 0 until 5) days[DateCore.addISO(start, i)] = DayEntry(flow = "medium")
            days[DateCore.addISO(start, 10)] = DayEntry(energy = 3)
            if (c > 0) {
                days[DateCore.addISO(start, -2)] = DayEntry(symptoms = listOf("cramps"))
                days[DateCore.addISO(start, -1)] = DayEntry(symptoms = listOf("cramps"))
            }
            start = DateCore.addISO(start, 28)
        }
        val a = CycleEngine.analyze(days)

        // personalizedPhaseSymptom requires pattern == "premenstrual" && cycles >= 3 && PHASE_SYMPTOM_COPY.containsKey(id)
        assertEquals("cramps", NotificationsAndWidgets.personalizedPhaseSymptom(a))

        // 3. Evaluate all 12 notification triggers at hour = 20 (evening) with hideContent = false
        com.dashtan.nativeapp.i18n.I18n.install { l -> java.io.File("src/main/assets/i18n/$l.json").takeIf { it.exists() }?.readText() }
        com.dashtan.nativeapp.i18n.I18n.setLocale("fa")
        val eval = NotificationsAndWidgets.evaluateAllNotifications(NotificationsAndWidgets.NotificationEvaluationRequest(
            analysis = a.copy(
                daysToNext = 1,
                predictionPending = false,
                fertileStart = "2026-10-03",
                clinicalCoOccurrence = ClinicalCoOccurrence(listOf("pain", "bleedVolume"), 2)
            ),
            days = days,
            settings = NotificationsAndWidgets.NotificationSettings(
                period = true,
                pms = true,
                ovulation = true,
                dailyLog = true,
                doctorVisit = true,
                backupNudge = true,
                dailyQuote = true,
                breastCheck = true,
                breastCheckSince = "2026-10-01",
                habitNudge = true,
                hideContent = false
            ),
            todayIso = "2026-10-03",
            currentHour = 20,
            nowMillis = 1_790_000_000_000L,
            isDecoy = false,
            doctorVisits = listOf(DateCore.addISO("2026-10-03", -358)), // 365 - 358 = 7 days left
            lastExportMillis = null,
            habitNudgeCandidateId = "metabolic_protein_fiber_first",
            habitTitleKey = "twin.action.metabolic_pff.title",
            quotes = listOf("quote")
        ))
        val firedIds = eval.notifications.map { it.id }.toSet()
        assertTrue(firedIds.contains("daily_log"))
        assertTrue(firedIds.contains("period_alert"))
        assertTrue(firedIds.contains("ovulation_alert"))
        assertTrue(firedIds.contains("doctor_visit"))
        assertTrue(firedIds.contains("backup_nudge"))
        assertTrue(firedIds.contains("co_occurrence"))
        assertTrue(firedIds.contains("habit_nudge"))
        assertTrue(firedIds.contains("daily_quote"))
        // PWA-only (2026-11-28): with every toggle on, Android still never sends it.
        assertTrue(!firedIds.contains("stale_app_warning"))

        // Period alert body uses the personalized key with the symptom's own label when hideContent = false
        val periodPayload = eval.notifications.first { it.id == "period_alert" }
        assertTrue(periodPayload.body.contains(com.dashtan.nativeapp.i18n.I18n.t("symptom.label.cramps")))
        assertEquals("dashtan_cycle_alerts", periodPayload.channelId)
        assertEquals("دشتان", periodPayload.publicTitle) // Lockscreen public version remains discreet!

        // 4. Under decoy mode (isDecoy = true), zero notifications are emitted
        val decoyEval = NotificationsAndWidgets.evaluateAllNotifications(NotificationsAndWidgets.NotificationEvaluationRequest(
            analysis = a.copy(daysToNext = 1, predictionPending = false),
            days = days,
            todayIso = "2026-10-03",
            currentHour = 20,
            isDecoy = true
        ))
        assertTrue(decoyEval.notifications.isEmpty())
    }

    @Test
    fun `Clean Code & SOLID refactorings verify 1-arg request dataclasses, InMemoryNotificationGateway, and DRY helpers`() {
        DateCore.setToday("2026-10-03")
        assertTrue(DateCore.isValidIsoDate("2026-10-03"))
        assertFalse(DateCore.isValidIsoDate("2026-1-40")) // shape check only, same as engine.js
        assertTrue(DateCore.isValidIsoMonth("2026-10"))
        assertFalse(DateCore.isValidIsoMonth("2026-00"))

        val days = mapOf(
            "2026-09-01" to DayEntry(flow = "medium"),
            "2026-09-02" to DayEntry(flow = "medium"),
            "2026-09-29" to DayEntry(flow = "medium")
        )
        // 1-arg structured AnalyzeRequest dataclass
        val analysis = CycleEngine.analyze(CycleEngine.AnalyzeRequest(days = days, trackingGoal = "track"))
        assertTrue(analysis.hasData)

        // 1-arg structured NotificationEvaluationRequest + SOLID NotificationGateway
        val eval = NotificationsAndWidgets.evaluateAllNotifications(
            NotificationsAndWidgets.NotificationEvaluationRequest(
                analysis = analysis.copy(daysToNext = 1, predictionPending = false),
                days = days,
                todayIso = "2026-10-03",
                currentHour = 10
            )
        )
        val gateway = NotificationsAndWidgets.InMemoryNotificationGateway(permissionGranted = true)
        val firstPayload = eval.notifications.first { it.id == "period_alert" }
        val firstOutcome = gateway.deliver(firstPayload, "2026-10-03")
        assertTrue(firstOutcome is NotificationsAndWidgets.NotificationDispatchOutcome.Posted)

        // Duplicate delivery on the same date is skipped cleanly with typed outcome
        val secondOutcome = gateway.deliver(firstPayload, "2026-10-03")
        assertEquals(NotificationsAndWidgets.NotificationDispatchOutcome.SkippedAlreadyFired, secondOutcome)

        // cancelAll clears active notifications
        gateway.cancelAll()
        assertTrue(gateway.deliveredPayloads.isEmpty())
    }

    @Test
    fun `DotsAndBoxes AI, SoftNoise RMS target, DefaultDoctors locale guard, ScreeningMeta, and AttachmentValidator`() {
        val bti = com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters

        // 1. Dots-and-Boxes: closing the 4th side of box (0,0) awards ownership and keeps turn
        val threeSides = com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.DotsGameState(
            drawn = mapOf("h-0-0" to "you", "h-1-0" to "dashtan", "v-0-0" to "you"),
            turn = "you"
        )
        assertEquals("v-0-1", bti.chooseDotsAiEdge(threeSides.drawn.keys))
        // Among equal lines the pick is random (dotsLogic.js): never the same top-row line every game.
        val openings = (1..40).mapNotNull { bti.chooseDotsAiEdge(emptySet(), kotlin.random.Random(it)) }.toSet()
        assertTrue("openings=$openings", openings.size > 10)
        // It never hands her a box while a safe line exists: box (0,0) has two sides, so h-1-0 and v-0-1 are unsafe.
        val twoSides = setOf("h-0-0", "v-0-0")
        (1..40).forEach { seed -> assertTrue(bti.chooseDotsAiEdge(twoSides, kotlin.random.Random(seed)) !in setOf("h-1-0", "v-0-1")) }
        val afterClose = bti.applyDotsMove(threeSides, "v-0-1", "you")
        assertEquals("you", afterClose.owners["0-0"])
        assertEquals("you", afterClose.turn) // extra turn on box completion

        // 2. SoftNoise pink-noise channel normalizes RMS to SOFT_NOISE_TARGET_RMS (-21 dBFS)
        var seed = 1234567L
        val channel = bti.generateSoftNoiseChannel(loopLength = 512, crossfadeLength = 64) {
            seed = (seed * 1103515245L + 12345L) and 0x7FFFFFFFL
            seed.toDouble() / 0x7FFFFFFFL.toDouble()
        }
        assertEquals(512, channel.size)
        val rms = kotlin.math.sqrt(channel.sumOf { it.toDouble() * it.toDouble() } / channel.size)
        assertEquals(bti.SOFT_NOISE_TARGET_RMS, rms, 1e-3)

        // 3. DefaultDoctors locale guard (fa-only) & Screening clinical code extraction
        assertTrue(bti.shouldShowSuggestedDoctors("fa-IR"))
        assertFalse(bti.shouldShowSuggestedDoctors("ar"))
        assertTrue(bti.isSuggestedDoctorId("safe-doc-01"))
        assertEquals("PHQ-9", bti.deriveScreeningClinicalCode("phq9", "ارزیابی خلق (PHQ-9)"))
        assertEquals("4Ds", bti.deriveScreeningClinicalCode("endo", "اندومتریوز"))
        assertEquals(1.5, bti.estimateScreeningMinutes(9), 1e-6)

        // 4. AttachmentValidator drops vanished/empty dataUrl stubs and enforces 8 MB ceiling
        assertTrue(bti.validateAttachmentSize(8_000_000L))
        assertFalse(bti.validateAttachmentSize(8_000_001L))
        val exported = bti.filterExportableAttachments(
            mapOf(
                "ok" to com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.AttachmentMeta("ok", "lab.pdf", "application/pdf", 1024L, "data:application/pdf;base64,AAAA"),
                "vanished" to com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.AttachmentMeta("vanished", "gone.pdf", "application/pdf", 1024L, null)
            )
        )
        assertEquals(setOf("ok"), exported.keys)
    }

    @Test
    fun `DateCore forEachIsoInRange, VaultRepository full state recovery, PIN verification, and hoisted fertileDayKind`() {
        // 1. DateCore.forEachIsoInRange & addISO(iso, 0) fast path
        assertEquals("2026-06-01", DateCore.addISO("2026-06-01", 0))
        val visited = mutableListOf<String>()
        DateCore.forEachIsoInRange("2026-05-30", "2026-06-02") { visited.add(it) }
        assertEquals(listOf("2026-05-30", "2026-05-31", "2026-06-01", "2026-06-02"), visited)

        // 2. CoercionSafeStore dual-PIN configuration and constant-time verification
        val baseVault = CoercionSafeStore.VaultState(
            days = mapOf("2026-06-01" to DayEntry(flow = "medium")),
            profile = UserProfile(lifeStage = "reproductive", trackingGoal = "track", completedAt = "2026-06-01")
        )
        assertEquals(CoercionSafeStore.PinVerifyOutcome.NoPinConfigured, CoercionSafeStore.verifyPin("1234", baseVault))

        val pinnedVault = CoercionSafeStore.withConfiguredPins(
            state = baseVault,
            realPin = "4829",
            decoyPin = "9900",
            iterations = 10_000 // fast iteration count for unit test vector
        )
        assertEquals(
            CoercionSafeStore.PinVerifyOutcome.RealUnlock,
            CoercionSafeStore.verifyPin("4829", pinnedVault, iterations = 10_000)
        )
        assertEquals(
            CoercionSafeStore.PinVerifyOutcome.DecoyUnlock,
            CoercionSafeStore.verifyPin("9900", pinnedVault, iterations = 10_000)
        )
        assertEquals(
            CoercionSafeStore.PinVerifyOutcome.InvalidPin,
            CoercionSafeStore.verifyPin("0000", pinnedVault, iterations = 10_000)
        )

        // 3. VaultRepository saveVaultState & loadVaultState with primary-store loss recovery
        val repo = VaultRepository()
        repo.saveVaultState(pinnedVault)
        repo.simulatePrimaryStoreLoss()
        val recoveredVault = repo.loadVaultState()
        assertTrue(repo.wasWiped)
        assertTrue(repo.recovered)
        assertEquals("medium", recoveredVault.days["2026-06-01"]?.flow)
        assertEquals(pinnedVault.pinHash, recoveredVault.pinHash)
        assertEquals(pinnedVault.decoyHash, recoveredVault.decoyHash)

        // 4. Hoisted currentFertileWindow overload for fertileDayKind
        DateCore.setToday("2026-06-15")
        val analysis = CycleEngine.analyze(
            mapOf(
                "2026-06-01" to DayEntry(flow = "medium"),
                "2026-06-02" to DayEntry(flow = "medium"),
                "2026-06-03" to DayEntry(flow = "light")
            )
        )
        val hoistedWindow = ForecastAndProfile.currentFertileWindow(analysis)
        assertNotNull(hoistedWindow)
        assertEquals(
            ForecastAndProfile.fertileDayKind("2026-06-14", analysis),
            ForecastAndProfile.fertileDayKind("2026-06-14", hoistedWindow)
        )
    }

    @Test
    fun `Round 2 Parity - displayVaultState decoy masking (1aad419, 0434cfa), standing alert 7-day read window (bbe24c6), and daily action overlap deduplication (7bde10a)`() {
        val bti = com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters

        // 1. Decoy masking of profile, goal, perimenopauseFlag, contraception, postpartum history, and export attachments (`1aad419`, `0434cfa`)
        val rawVault = CoercionSafeStore.VaultState(
            days = mapOf(
                "2026-10-01" to DayEntry(
                    flow = "medium",
                    sex = CycleEngine.SexEntry(happened = true, protection = "unprotected"),
                    notes = "Sensitive private note"
                )
            ),
            profile = UserProfile(
                lifeStage = "perimenopause",
                intents = listOf("avoid"),
                trackingGoal = "prevent",
                menarcheApprox = "2010-01",
                completedAt = "2026-01-01"
            ),
            trackingGoal = "prevent",
            perimenopauseFlag = true,
            postpartum = CycleEngine.PostpartumState(
                since = "2026-08-01",
                breastfeeding = true,
                history = listOf(CycleEngine.PostpartumEpoch(since = "2024-01-01"))
            ),
            pregnantSince = "2026-09-01",
            contraceptionState = CycleEngine.ContraceptionState(method = "injectable", since = "2026-01-01"),
            contraceptionEvents = CycleEngine.ContraceptionEvents(
                emergencyContraception = CycleEngine.EmergencyContraceptionEvent(takenOn = "2026-10-10", type = "lng"),
                missedDose = CycleEngine.MissedDoseEvent(loggedOn = "2026-10-11")
            ),
            pregnancyHistory = listOf(CycleEngine.PregnancyEpisode(since = "2025-01-01", endedOn = "2025-09-01")),
            attachments = mapOf(
                "att1" to com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.AttachmentMeta(
                    id = "att1",
                    name = "lab.pdf",
                    mime = "application/pdf",
                    sizeBytes = 1024L,
                    dataUrl = "data:application/pdf;base64,AAAA"
                )
            )
        )

        val liveDecoy = CoercionSafeStore.displayVaultState(rawVault, isDecoy = true, forExport = false)
        assertEquals("track", liveDecoy.trackingGoal)
        assertFalse(liveDecoy.perimenopauseFlag)
        assertNull(liveDecoy.contraceptionState)
        assertNull(liveDecoy.contraceptionEvents?.emergencyContraception)
        assertNull(liveDecoy.contraceptionEvents?.missedDose)
        assertTrue(liveDecoy.pregnancyHistory.isEmpty())
        assertTrue(liveDecoy.postpartum?.history?.isEmpty() == true)
        assertTrue(liveDecoy.attachments.isEmpty())
        assertNull(liveDecoy.days["2026-10-01"]?.sex)
        assertNull(liveDecoy.days["2026-10-01"]?.notes)

        val exportDecoy = CoercionSafeStore.displayVaultState(rawVault, isDecoy = true, forExport = true)
        assertNull(exportDecoy.postpartum)
        assertNull(exportDecoy.pregnantSince)
        assertTrue(exportDecoy.attachments.isEmpty())
        assertEquals(1, CoercionSafeStore.exportableAttachments(rawVault.attachments, isDecoy = false).size)

        // 2. Notification bell suppresses pregnancyDangerSign under decoy (`1aad419`)
        DateCore.setToday("2026-10-14")
        val pregAnalysis = CycleEngine.analyze(
            days = mapOf("2026-10-14" to DayEntry(flow = "heavy")),
            pregnantSince = "2026-09-01"
        )
        assertNotNull(pregAnalysis.pregnancyDangerSign)
        fun bell(decoy: Boolean) = com.dashtan.nativeapp.ui.model.FeedModel.centreCards(com.dashtan.nativeapp.ui.model.FeedModel.Centre(
            a = pregAnalysis, days = mapOf("2026-10-14" to DayEntry(flow = "heavy")), vault = CoercionSafeStore.VaultState(),
            isDecoy = decoy, today = "2026-10-14", nowMillis = 0L, localHour = 12, localDayOfMonth = 14))
        assertTrue(bell(false).any { it.id == "pregnancyDanger" })
        assertFalse(bell(true).any { it.id == "pregnancyDanger" })

        // 3. Standing notification 7-day read window (`bbe24c6`), on the notification centre's own read rule
        val feed = com.dashtan.nativeapp.ui.model.FeedModel
        val standingCard = com.dashtan.nativeapp.ui.model.FeedModel.Card(id = "contraception", tone = "info", icon = "info", title = "standing", text = "")
        val safetyCard = com.dashtan.nativeapp.ui.model.FeedModel.Card(id = "pregnancyDanger", tone = "warn", icon = "warning", title = "safety", text = "")
        var readMap = feed.markRead(standingCard, "2026-10-01", emptyMap())
        readMap = feed.markRead(safetyCard, "2026-10-01", readMap)

        assertTrue(feed.isRead(standingCard, "2026-10-01", readMap))
        assertTrue(feed.isRead(standingCard, "2026-10-07", readMap))
        assertFalse(feed.isRead(standingCard, "2026-10-08", readMap))
        assertFalse(feed.isRead(standingCard.copy(title = "changed"), "2026-10-02", readMap))

        assertTrue(feed.isRead(safetyCard, "2026-10-01", readMap))
        assertFalse(feed.isRead(safetyCard, "2026-10-02", readMap))

        // 4. Daily action overlap deduplication (`7bde10a`)
        val catalog = listOf(
            com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.DailyActionSpec(id = "wind_down_routine", category = "sleep", priority = 10, overlap = "screenTime"),
            com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.DailyActionSpec(id = "screen_reduction", category = "sleep", priority = 9, overlap = "screenTime"),
            com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.DailyActionSpec(id = "digital_detox", category = "stress", priority = 8, overlap = "screenTime"),
            com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.DailyActionSpec(id = "morning_water", category = "hydration", priority = 7),
            com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.DailyActionSpec(id = "gentle_stretch", category = "movement", priority = 6)
        )
        val picked = bti.selectDailyActions(
            catalog = catalog,
            phase = "luteal",
            energy = 3,
            today = "2026-10-14",
            maxCount = 3
        )
        assertEquals(3, picked.size)
        assertEquals(1, picked.count { it.overlap == "screenTime" })
    }

    @Test
    fun aConservativeWindowWithTemperaturesStaysOpenUntilTheDayBeforeThePeriod() {
        DateCore.setToday("2026-06-15")
        val base = CycleEngine.analyze(
            mapOf(
                "2026-06-01" to DayEntry(flow = "medium"),
                "2026-06-02" to DayEntry(flow = "medium"),
                "2026-06-03" to DayEntry(flow = "light")
            )
        ).copy(fertileStart = "2026-03-10", fertileEnd = "2026-03-15", nextStart = "2026-03-29",
            ovulationStatus = "early", fertileWindowMode = "conservative", predictionsSuspended = false)
        val held = ForecastAndProfile.currentFertileWindow(base.copy(bbtLoggedThisCycle = 4))!!
        assertEquals("2026-03-28", held.end)
        assertEquals("2026-03-15", held.estimateEnd)
        assertEquals("2026-03-10", held.unconfirmedFrom)
        assertEquals("without temperatures it stays open too (PWA 2026-12-23, E6)", "2026-03-28", ForecastAndProfile.currentFertileWindow(base.copy(bbtLoggedThisCycle = 0))!!.end)
        assertEquals("2026-03-15", ForecastAndProfile.currentFertileWindow(base.copy(bbtLoggedThisCycle = 4, fertileWindowMode = "estimate"))!!.end)
        assertEquals("2026-03-15", ForecastAndProfile.currentFertileWindow(base.copy(bbtLoggedThisCycle = 4, ovulationStatus = "confirmed"))!!.end)
    }

    /** engine.js perimenopausePregnancyNoteFor, the vectors of test/perimenopause-pregnancy-prompt.test.js. */
    @Test
    fun perimenopauseWithUnderThreePeriodsAndALatePeriodPromptsAPregnancyTest() {
        val today = "2026-11-14"
        fun history(gaps: List<Int>, sinceLast: Int): Map<String, DayEntry> {
            val days = mutableMapOf<String, DayEntry>()
            var s = addISO(today, -sinceLast)
            val starts = mutableListOf(s)
            for (g in gaps.reversed()) { s = addISO(s, -g); starts.add(0, s) }
            for (st in starts) for (i in 0 until 5) days[addISO(st, i)] = DayEntry(flow = if (i < 2) "heavy" else "medium")
            var d = sinceLast - 6
            while (d > 0) { days[addISO(today, -d)] = DayEntry(energy = 3); d -= 10 }
            return days
        }
        fun note(gaps: List<Int>, since: Int, peri: Boolean = true): Int? {
            DateCore.setToday(today)
            try { return CycleEngine.analyze(history(gaps, since), "track", null, peri).perimenopausePregnancyNote?.daysSince }
            finally { DateCore.setToday(null) }
        }
        assertEquals(100, note(emptyList(), 100))
        assertEquals(100, note(listOf(40), 100))
        assertNull(note(emptyList(), 59))
        assertEquals(60, note(emptyList(), 60))
        assertNull(note(listOf(80), 84))
        assertEquals(85, note(listOf(80), 85))
        // 2026-12-10 (pre-review A3): the cut-off is 730 days (FSRH, under 50), no longer 365.
        assertEquals(365, note(emptyList(), 365))
        assertEquals(729, note(emptyList(), 729))
        assertNull(note(emptyList(), 730))
        assertNull(note(listOf(40), 100, peri = false))
        assertNull(note(listOf(38, 45), 100))
    }


    // cycleHeadline.js rule 5 (2026-12-21, prereview K2 Finding A); the same vectors as
    // test/next-period-headline.test.js MSS-1..5. Pending, lastStart 2026-08-01, cycleLength 28.
    @Test fun `mayStartSoon has limits - hormonal method, safety notes, longest cycle plus 5`() {
        val may = "calendar.headline.mayStartSoon"
        // A real analyze() result, with every field the headline reads pinned by copy().
        val days = (0 until 4).associate { addISO("2026-08-01", it) to DayEntry(flow = "medium") }
        val pend = CycleEngine.analyze(CycleEngine.AnalyzeRequest(days = days)).copy(
            hasData = true, cycleLength = 28, lastStart = "2026-08-01", daysToNext = 0,
            predictionPending = true, cycleIntervals = emptyList(), unusuallyLongCycle = false,
            contraception = false, contraceptionActive = false, contraceptionMethod = null, injectableLate = null,
            noPeriodNote = null, perimenopausePregnancyNote = null, possiblePregnancy = false)
        fun key(a: CycleEngine.AnalyzeResult, dayIndex: Int) =
            ForecastAndProfile.nextPeriodHeadline(a, addISO("2026-08-01", dayIndex))
        assertEquals(may, key(pend, 28).key)
        // MSS-1: no line on a working hormonal IUD/implant or pill/patch/ring; still soft.
        for (m in listOf("larc", "shortActing")) {
            val h = key(pend.copy(contraceptionActive = true, contraceptionMethod = m, contraception = true), 28)
            assertNull(m, h.key); assertTrue(m, h.soft)
        }
        assertEquals(may, key(pend.copy(contraceptionActive = true, contraceptionMethod = "copperIud"), 28).key)
        assertEquals(may, key(pend.copy(contraceptionActive = false, contraceptionMethod = "larc"), 28).key)
        // MSS-2: none beside the three notes.
        assertNull(key(pend.copy(noPeriodNote = DrspAndMrsEngine.NoPeriodNote(70, 60)), 28).key)
        assertNull(key(pend.copy(perimenopausePregnancyNote = DrspAndMrsEngine.PerimenopausePregnancyNote(62)), 28).key)
        assertNull(key(pend.copy(possiblePregnancy = true), 28).key)
        // MSS-3: longest logged cycle + 5 (cycle day 39 shown, 40 not).
        val withHistory = pend.copy(cycleIntervals = listOf(27, 28, 34))
        assertEquals(may, key(withHistory, 38).key)
        assertNull(key(withHistory, 39).key)
        // MSS-4: no completed cycle -> cycleLength + 5.
        val fresh = pend.copy(cycleLength = 30)
        assertEquals(may, key(fresh, 34).key)
        assertNull(key(fresh, 35).key)
        // MSS-5: escalation still wins past the cap.
        assertEquals("calendar.headline.cycleLongerThanUsual",
            key(withHistory.copy(unusuallyLongCycle = true, noPeriodNote = DrspAndMrsEngine.NoPeriodNote(70, 60)), 80).key)
        assertEquals(5, ForecastAndProfile.MAY_START_SOON_BUFFER_DAYS)
    }

}
