package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.PwaBackupCodec
import com.dashtan.nativeapp.ui.model.BleedClassification
import com.dashtan.nativeapp.ui.model.Catalog
import com.dashtan.nativeapp.ui.model.DayGuides
import com.dashtan.nativeapp.ui.model.CycleAnalysisModel
import com.dashtan.nativeapp.ui.model.DayLog
import com.dashtan.nativeapp.ui.model.ScreeningModel
import com.dashtan.nativeapp.ui.model.WikiModel
import com.dashtan.nativeapp.ui.model.WikiSearch
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.File

/** The generated catalogs/content and the models that read them, against the PWA's own goldens. */
class NativeContentModelsTest {
    private val assets = File("src/main/assets")
    private val catalog by lazy { Catalog.parse(File(assets, "catalogs.json").readText()) }
    private fun fixture(name: String) = listOf("../../test/fixtures/native-parity/$name", "../test/fixtures/native-parity/$name")
        .map(::File).first { it.exists() }

    @Before fun bundles() { I18n.install { l -> File(assets, "i18n/$l.json").takeIf { it.exists() }?.readText() } }
    @After fun reset() { I18n.setLocale("fa") }

    @Test fun `every catalog label key exists in every shipped bundle or falls back to Persian`() {
        I18n.setLocale("fa")
        val keys = mutableListOf<String>()
        val c = catalog
        (c.symptoms.all + c.symptoms.period + c.symptoms.pms + c.symptoms.postPeriod + c.mucusTypes + c.disturbances +
            c.discharge.consistency + c.discharge.odor + c.dayRows + c.contraceptionMethods + c.emergencyContraceptionTypes +
            c.lifeStages + c.intents).forEach { keys += it.labelKey }
        c.energyLevels.forEach { keys += it.labelKey }; c.flowLevels.forEach { keys += it.labelKey }; c.lhResults.forEach { keys += it.labelKey }
        val raw = keys.filter { I18n.t(it) == it }
        assertTrue("label keys with no Persian text: $raw", raw.isEmpty())
    }

    @Test fun `the pelvic-floor symptoms are on the day sheet`() {
        val ids = DayLog.symptomBlocks(catalog, null, emptyList()).flatten().map { it.id }
        for (id in listOf("exertion_leakage", "urge_leakage", "pelvic_bulge", "leg_weakness")) assertTrue(id, id in ids)
        // every catalog symptom is reachable: groups plus the trailing block cover the whole list
        assertEquals(catalog.symptoms.all.map { it.id }.toSet(), ids.toSet())
    }

    @Test fun `setSymptomLevel clears legacy aliases and level 0 removes`() {
        val e = DayEntry(symptoms = listOf("pp_cramps"), postSymptoms = listOf("pp_cramps"), sympLevels = mapOf("pp_cramps" to 3))
        val on = DayLog.setSymptomLevel(e, "cramps", 2, catalog)
        assertEquals(listOf("cramps"), on.symptoms); assertEquals(emptyList<String>(), on.postSymptoms); assertEquals(mapOf("cramps" to 2), on.sympLevels)
        val off = DayLog.setSymptomLevel(on, "cramps", 0, catalog)
        assertEquals(emptyList<String>(), off.symptoms); assertTrue(off.sympLevels.isEmpty())
    }

    @Test fun `sex panel - pain marks sex, good clears both, good again un-logs`() {
        var e = DayEntry()
        e = DayLog.tapFeel(e, DayLog.Feel.PAIN, DayLog.poolSymptoms(e, catalog), catalog)
        assertEquals(true, e.sex?.happened); assertTrue("dyspareunia" in e.symptoms)
        e = DayLog.tapFeel(e, DayLog.Feel.GOOD, DayLog.poolSymptoms(e, catalog), catalog)
        assertFalse("dyspareunia" in e.symptoms); assertEquals(true, e.sex?.happened)
        assertTrue(DayLog.feelOptions(e, DayLog.poolSymptoms(e, catalog), null).first { it.feel == DayLog.Feel.GOOD }.on)
        e = DayLog.tapFeel(e, DayLog.Feel.GOOD, DayLog.poolSymptoms(e, catalog), catalog)
        assertEquals(false, e.sex?.happened)
        assertFalse(DayLog.sectionLogged("sex", e))
    }

    @Test fun `discharge rows toggle independently and an empty pair clears the field`() {
        var e = DayLog.toggleDischarge(DayEntry(), "odor", "fishy")
        e = DayLog.toggleDischarge(e, "consistency", "thin_gray")
        assertEquals("fishy", e.discharge?.odor); assertEquals("thin_gray", e.discharge?.consistency)
        e = DayLog.toggleDischarge(DayLog.toggleDischarge(e, "odor", "fishy"), "consistency", "thin_gray")
        assertEquals(null, e.discharge)
    }

    @Test fun `vaginal mirror is gated on a fertility goal or mucus logged`() {
        assertTrue(DayLog.vaginalMirror(catalog, "track", DayEntry(), null, emptyList()).isEmpty())
        assertEquals(3, DayLog.vaginalMirror(catalog, "track", DayEntry(mucus = "dry"), null, emptyList()).size)
        assertEquals(3, DayLog.vaginalMirror(catalog, "conceive", null, null, emptyList()).size)
    }

    @Test fun `cycle-analysis series match the PWA page on every rich golden case`() {
        val root = Json.parseToJsonElement(fixture("analyze-rich-golden.json").readText()).jsonObject
        val json = Json { ignoreUnknownKeys = true }
        val prev = DateCore._getRawToday()
        DateCore.setToday(root["today"]!!.jsonPrimitive.content)
        val bad = mutableListOf<String>()
        try {
            for (c in root["cases"]!!.jsonArray) {
                val case = c.jsonObject
                val derived = case["derived"] as? JsonObject ?: continue
                val input = case["input"]!!.jsonObject
                fun <T> dec(k: String, f: (kotlinx.serialization.json.JsonElement) -> T): T? = input[k]?.takeIf { it != JsonNull }?.let(f)
                val days = PwaBackupCodec.sanitizeDays(case["days"])
                val a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(
                    days = days, trackingGoal = input["trackingGoal"]!!.jsonPrimitive.content,
                    cycleStage = dec("cycleStage") { it.jsonPrimitive.content },
                    perimenopauseFlag = dec("perimenopauseFlag") { it.jsonPrimitive.content == "true" } ?: false,
                    postpartum = dec("postpartum") { json.decodeFromJsonElement<CycleEngine.PostpartumState>(it) },
                    pregnantSince = dec("pregnantSince") { it.jsonPrimitive.content },
                    contraceptionState = dec("contraceptionState") { json.decodeFromJsonElement<CycleEngine.ContraceptionState>(it) },
                    contraceptionEvents = dec("contraceptionEvents") { json.decodeFromJsonElement<CycleEngine.ContraceptionEvents>(it) } ?: CycleEngine.ContraceptionEvents(),
                    menarcheApprox = dec("menarcheApprox") { it.jsonPrimitive.content },
                    pregnancyHistory = dec("pregnancyHistory") { json.decodeFromJsonElement<List<CycleEngine.PregnancyEpisode>>(it) } ?: emptyList(),
                    intents = dec("intents") { json.decodeFromJsonElement<List<String>>(it) },
                ))
                fun nums(k: String) = derived[k]!!.jsonArray.map { (it as? JsonPrimitive)?.doubleOrNull }
                fun close(x: List<Double?>, y: List<Double?>) = x.size == y.size && x.zip(y).all { (p, q) -> p == q || (p != null && q != null && Math.abs(p - q) < 1e-9) }
                if (!close(nums("intensity"), CycleAnalysisModel.periodIntensityByDay(a, days))) bad += "seed ${case["seed"]} intensity"
                if (!close(nums("energy"), CycleAnalysisModel.energyByCycleDay(a, days))) bad += "seed ${case["seed"]} energy"
                if (derived["topSymptoms"]!!.jsonArray.map { it.jsonPrimitive.content } != CycleAnalysisModel.topSymptoms(days)) bad += "seed ${case["seed"]} topSymptoms"
            }
        } finally { DateCore.setToday(prev) }
        assertTrue(bad.take(20).joinToString("\n"), bad.isEmpty())
    }

    @Test fun `screening results match the PWA Result component in every locale`() {
        val root = Json.parseToJsonElement(fixture("screening-golden.json").readText()).jsonObject
        val models = HashMap<String, ScreeningModel>()
        val bad = mutableListOf<String>()
        for (c in root["cases"]!!.jsonArray) {
            val o = c.jsonObject
            val l = o["locale"]!!.jsonPrimitive.content
            I18n.setLocale(l)
            val m = models.getOrPut(l) { ScreeningModel.parse(File(assets, "content/screening.$l.json").readText()) }
            val tool = m.readyTools().firstOrNull { it.id == o["id"]!!.jsonPrimitive.content }
            if (tool == null) { bad += "$l ${o["id"]} not ready natively"; continue }
            val got = m.resultBlocks(tool, o["values"]!!.jsonArray.map { it.jsonPrimitive.intOrNull })
            val want = o["expected"]!!.jsonArray.map { it.jsonPrimitive.content }
            // JavaScript's `\s` also matches the non-breaking spaces of French punctuation; Java's does not.
            if (got.map { it.replace(Regex("[\\s\\u00A0\\u202F]+"), " ").trim() } != want) bad += "$l ${tool.id} ${o["values"]}:\n  js=$want\n  kotlin=$got"
            // What saving this result would store (Screening.jsx summarizeResult) and the band title shown with it.
            val values = o["values"]!!.jsonArray.map { it.jsonPrimitive.intOrNull }
            val sum = o["summary"]!!.jsonObject
            val mine = m.summarize(tool, values)
            val wantScore = sum["totalScore"]!!.jsonPrimitive.intOrNull
            val wantBand = sum["band"]!!.jsonPrimitive.contentOrNull
            val wantTitle = sum["bandTitle"]!!.jsonPrimitive.contentOrNull
            val gotTitle = mine.band?.let { m.bandTitle(tool, it) }
            if (mine.totalScore != wantScore || mine.band != wantBand || gotTitle != wantTitle)
                bad += "$l ${tool.id} $values summary: js=($wantScore, $wantBand, $wantTitle) kotlin=(${mine.totalScore}, ${mine.band}, $gotTitle)"
        }
        assertTrue(bad.take(6).joinToString("\n"), bad.isEmpty())
    }

    @Test fun `the picker lists the PWA's groups and cards and a positive self-harm answer pauses the quiz`() {
        val fa = ScreeningModel.parse(File(assets, "content/screening.fa.json").readText())
        val list = ScreeningModel.PickerList.parse(File(assets, "content/screeningList.fa.json").readText())!!
        val groups = fa.pickerGroups(list)
        assertTrue(groups.first().first.id == "mind" && groups.first().second.first().id == "phq9")
        assertTrue(groups.flatMap { g -> g.second.map { it.id } }.toSet() == fa.readyTools().map { it.id }.toSet())
        assertTrue(list.cards["phq9"]?.code == "PHQ-9" && list.cards["phq9"]?.timeframe != null)
        val phq9 = fa.readyTools().first { it.id == "phq9" }
        assertTrue(fa.pausesAfter(phq9, 8, 1))
        assertTrue(!fa.pausesAfter(phq9, 8, 0))
        assertTrue(!fa.pausesAfter(phq9, 7, 3))
        for (l in I18n.SHIPPED) assertTrue(l, ScreeningModel.PickerList.parse(File(assets, "content/screeningList.$l.json").readText()) != null)
    }

    @Test fun `a wiki illustration is found per question, falls back to Persian labels, and is absent under decoy`() {
        val m = WikiModel.parseIllustrations(File(assets, "content/wikiIllustrations.json").readText())!!
        val p = WikiModel.picture(m, "anatomy", 2, WikiModel.PictureView(false, "en", true))
        assertTrue(p?.file == "wiki/labia_variants-en-dark.webp" && p.caption.isNotEmpty())
        assertTrue(WikiModel.picture(m, "anatomy", 2, WikiModel.PictureView(false, "de", false))?.file == "wiki/labia_variants-fa-light.webp")
        assertTrue(WikiModel.picture(m, "anatomy", 2, WikiModel.PictureView(true, "fa", false)) == null)
        assertTrue(WikiModel.picture(m, "anatomy", 1, WikiModel.PictureView(false, "fa", false)) == null)
        for (name in m.questions.values.flatMap { it.values }) for (l in I18n.SHIPPED) for (t in listOf("light", "dark")) {
            assertTrue("$name $l $t", File(assets, "wiki/$name-$l-$t.webp").exists())
        }
    }

    @Test fun `every wiki locale parses`() {
        val groups = WikiModel.parseGroups(File(assets, "content/wiki.groups.json").readText())
        for (l in I18n.SHIPPED) {
            val articles = WikiModel.parseArticles(File(assets, "content/wiki.$l.json").readText())
            assertTrue(l, articles.isNotEmpty())
            assertTrue(l, articles.all { WikiModel.readMinutes(it) >= 1 })
        }
        val fa = WikiModel.parseArticles(File(assets, "content/wiki.fa.json").readText())
        assertTrue(groups.flatMap { it.ids }.any { id -> fa.any { it.id == id } })
    }

    /**
     * wikiSearch.js parity: every golden search (test/fixtures/native-parity/wiki-search-golden.json,
     * written by scripts/native-content.mjs from test/fixtures/wiki-search-queries.json) returns the
     * same ranked ids here. null = "no searchable word", the browse view stays.
     */
    @Test fun `wiki search returns what the PWA returns for every golden search`() {
        val golden = Json.parseToJsonElement(listOf("../../test", "../test").map { File(it, "fixtures/native-parity/wiki-search-golden.json") }.first { it.exists() }.readText()).jsonObject
        val drift = mutableListOf<String>()
        for ((lang, cases) in golden) {
            val index = WikiSearch.buildIndex(WikiModel.parseArticles(File(assets, "content/wiki.$lang.json").readText()))
            val synonymsFile = File(assets, "content/wiki.synonyms.$lang.json")
            val synonyms = WikiSearch.parseSynonyms(if (synonymsFile.exists()) synonymsFile.readText() else null)
            for (c in cases.jsonArray) {
                val q = c.jsonObject["q"]!!.jsonPrimitive.content
                val expected = (c.jsonObject["ranked"] as? JsonArray)?.map { it.jsonPrimitive.content }
                val actual = WikiSearch.search(index, q, synonyms)?.take(10)?.map { it.id }
                if (expected != actual) drift += "$lang «$q»: js=$expected kotlin=$actual"
            }
        }
        assertTrue(drift.joinToString("\n"), drift.isEmpty())
        assertTrue("the golden covers Persian synonyms", golden.containsKey("fa"))
    }

    @Test fun `an adolescent sees only the wiki allowlist, everyone else sees every article`() {
        val fa = WikiModel.parseArticles(File(assets, "content/wiki.fa.json").readText())
        val audience = WikiModel.parseAudience(File(assets, "content/wiki.audience.json").readText())
        val teen = WikiModel.forReader(fa, audience, "menarche").map { it.id }
        assertTrue("puberty-menarche" in teen && "pregnancy-tests" in teen)
        assertFalse("anal-safety" in teen || "first-time" in teen)
        assertEquals(fa.size, WikiModel.forReader(fa, audience, "reproductive").size)
        assertEquals(fa.size, WikiModel.forReader(fa, audience, null).size)
        assertTrue("fails closed", WikiModel.forReader(fa, WikiModel.parseAudience(null), "menarche").isEmpty())
    }

    // translationReview.js (2026-12-21): Urdu, Pashto and Armenian articles and guides carry «آزمایشی»; nothing else does.
    @Test fun `the badge shows for Urdu, Pashto and Armenian only, and an allowlisted article drops it`() {
        val review = WikiModel.parseTranslationReview(File(assets, "content/translationReview.json").readText())
        for (l in listOf("ur", "ps", "ur-PK", "hy")) assertTrue(l, WikiModel.showsTranslationBadge(review, l, "cycle-fundamentals"))
        for (l in listOf("fa", "en", "ar", "es", "fr")) assertFalse(l, WikiModel.showsTranslationBadge(review, l, "cycle-fundamentals"))
        assertTrue("a guide has no article id", WikiModel.showsTranslationBadge(review, "ps"))
        val reviewed = review.copy(reviewedArticles = listOf("cycle-fundamentals"))
        assertFalse(WikiModel.showsTranslationBadge(reviewed, "ur", "cycle-fundamentals"))
        assertTrue(WikiModel.showsTranslationBadge(reviewed, "ur", "pcos"))
        assertTrue("fails closed", WikiModel.showsTranslationBadge(WikiModel.parseTranslationReview(null), "ur", "cycle-fundamentals"))
    }

    @Test fun `wiki search folds ZWNJ, Arabic letters and diacritics the way the PWA does`() {
        assertEquals(WikiSearch.normalize("لکه بینی"), WikiSearch.normalize("لکه\u200cبینی"))
        assertEquals(WikiSearch.normalize("چرخه پریود"), WikiSearch.normalize("چرخهٔ پريود"))
        assertEquals(" pcos ", WikiSearch.normalize("  (PCOS)! "))
    }

    @Test fun `every locale's day-sheet guides parse with every field the cards show`() {
        for (l in I18n.SHIPPED) {
            val g = DayGuides.parse(File(assets, "content/dayGuides.$l.json").readText())
            assertTrue("$l parses", g != null)
            g!!
            assertTrue(l, listOf(g.dischargeSelfCheck, g.painSelfCheck, g.bleedSelfCheck).all { tiers -> tiers.isNotEmpty() && tiers.all { it.label.isNotBlank() && it.text.isNotBlank() } })
            assertTrue(l, g.bbtGuide.howTo.isNotEmpty() && g.feverTssGuide.redFlags.isNotEmpty())
            assertTrue(l, g.painReliefGuide.contraindications != null && g.emergencyContraceptionGuide.dos.isNotEmpty() && g.emergencyContraceptionGuide.donts.isNotEmpty())
            assertTrue(l, g.birthControlComparisonGuide.tiers.all { it.methods.isNotEmpty() })
            // A colour token the cards do not map would silently take the signal ink.
            val colours = (g.dischargeSelfCheck + g.painSelfCheck + g.bleedSelfCheck).map { it.color }.toSet()
            assertTrue("$l $colours", colours.all { it in setOf("var(--text-dim)", "var(--warning)", "var(--signal)") })
        }
    }

    @Test fun `the detailed widget speaks her language through the PWA's keys`() {
        val days = (0 until 4).associate { DateCore.addISO("2026-09-01", it) to DayEntry(flow = "medium") } +
            (0 until 4).associate { DateCore.addISO("2026-09-29", it) to DayEntry(flow = "medium") }
        val prev = DateCore._getRawToday()
        DateCore.setToday("2026-10-05")
        try {
            val a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(days = days))
            for (l in listOf("fa", "en")) {
                I18n.setLocale(l)
                val snap = com.dashtan.nativeapp.notifications.NotificationsAndWidgets.buildAndSaveWidgetSnapshot(a, days, "2026-10-05", widgetDetail = true)
                assertEquals(I18n.t("calendar.headline.cycleDay", mapOf("day" to a.cycleDay)), snap.line1)
                assertTrue(snap.line2, snap.line2.isNotBlank() && snap.line2.none { it in '\u0600'..'\u06FF' } == (l == "en"))
            }
        } finally { DateCore.setToday(prev) }
    }

    @Test fun `the bleed card says what components jsx says, and stays quiet when she called it spotting`() {
        fun ep(cls: String, reason: String, manual: Boolean = false) = CycleEngine.BleedEpisode("2026-10-01", "2026-10-04", 4, cls, reason, manual)
        val start = BleedClassification.card("2026-10-01", ep("period", "luteal-anchored"))
        assertEquals("bleed.classification.header.period_start", start.headerKey)
        assertEquals("bleed.classification.reason.luteal_anchored", start.reasonKey)
        assertEquals(BleedClassification.Action.EXCLUDE, start.action)
        assertEquals("bleed.classification.header.period_continuation", BleedClassification.card("2026-10-02", ep("period", "default")).headerKey)
        val manual = BleedClassification.card("2026-10-02", ep("spotting", "manual"))
        assertEquals("bleed.classification.header.manual" to BleedClassification.Action.RESTORE, manual.headerKey to manual.action)
        assertEquals("bleed.classification.header.mid_cycle", BleedClassification.card("2026-10-02", ep("spotting", "fertile-signal")).headerKey)
        assertEquals("bleed.classification.header.premenstrual_precursor", BleedClassification.card("2026-10-02", ep("spotting", "premenstrual-precursor")).headerKey)
        // «This was my period» on any spotting but lochia, and undoing it (PWA 2026-12-23, E3).
        assertEquals(BleedClassification.Action.CONFIRM, BleedClassification.card("2026-10-02", ep("spotting", "personal-baseline")).action)
        assertEquals(BleedClassification.Action.NONE, BleedClassification.card("2026-10-02", ep("spotting", "postpartum-lochia")).action)
        assertEquals(BleedClassification.Action.UNCONFIRM, BleedClassification.card("2026-10-02", ep("period", "confirmed")).action)
        val said = com.dashtan.nativeapp.ui.BleedAnswer("2026-10-01", BleedClassification.Action.CONFIRM).applyTo(CycleEngine.DayEntry(flow = "light", notPeriod = true))
        assertEquals(true to false, said.isPeriod to said.notPeriod)
        val undone = com.dashtan.nativeapp.ui.BleedAnswer("2026-10-01", BleedClassification.Action.UNCONFIRM).applyTo(said)
        assertFalse(undone.isPeriod)
        assertFalse(BleedClassification.shows("spotting", ep("spotting", "spotting-only")))
        assertTrue(BleedClassification.shows("spotting", ep("period", "default")))
        assertFalse(BleedClassification.shows(null, ep("period", "default")))
        // Every key the card can name exists.
        val keys = listOf("period", "spotting").flatMap { cls -> listOf("manual", "spotting-only", "ovulation-anchored", "fertile-signal", "personal-baseline",
            "personal-baseline-coldstart", "luteal-anchored", "premenstrual-precursor", "postpartum-lochia", "confirmed", "other").flatMap { r ->
                listOf("2026-10-01", "2026-10-02").map { BleedClassification.card(it, ep(cls, r)) } } }
            .flatMap { listOf(it.headerKey, it.reasonKey, it.colorNoteKey) }.toSet()
        keys.forEach { assertTrue(it, I18n.t(it) != it) }
    }
}

class BackupFlowTest {
    @Test fun `passphrase rule matches the PWA - length then all-digits in three scripts`() {
        assertEquals("dataTab.encrypted.pingShort", com.dashtan.nativeapp.ui.model.BackupFlow.passphraseProblem("short1"))
        assertEquals("dataTab.encrypted.pingAllDigits", com.dashtan.nativeapp.ui.model.BackupFlow.passphraseProblem("1234567890"))
        assertEquals("dataTab.encrypted.pingAllDigits", com.dashtan.nativeapp.ui.model.BackupFlow.passphraseProblem("۱۲۳۴۵۶۷۸۹۰"))
        assertEquals("dataTab.encrypted.pingAllDigits", com.dashtan.nativeapp.ui.model.BackupFlow.passphraseProblem("١٢٣٤٥٦٧٨٩٠"))
        assertEquals(null, com.dashtan.nativeapp.ui.model.BackupFlow.passphraseProblem("kaj-tavoos-1405!"))
    }

    @Test fun `the PWA-written encrypted fixture opens, and a wrong passphrase says so`() {
        val f = listOf("../../test/fixtures/native-parity/pwa-codec-golden.json", "../test/fixtures/native-parity/pwa-codec-golden.json").map(::File).first { it.exists() }
        val enc = Json.parseToJsonElement(f.readText()).jsonObject["encrypted"]!!.jsonObject
        val blob = enc["blob"]!!.jsonPrimitive.content
        val state = com.dashtan.nativeapp.security.CoercionSafeStore.VaultState()
        val picked = com.dashtan.nativeapp.ui.model.BackupFlow.classify(blob, state)
        assertTrue(picked is com.dashtan.nativeapp.ui.model.BackupFlow.Picked.Encrypted)
        val ok = com.dashtan.nativeapp.ui.model.BackupFlow.openEncrypted(blob, enc["passphrase"]!!.jsonPrimitive.content)
        assertTrue(ok is com.dashtan.nativeapp.ui.model.BackupFlow.Restore.Ready)
        val bad = com.dashtan.nativeapp.ui.model.BackupFlow.openEncrypted(blob, "not-the-passphrase")
        assertEquals(com.dashtan.nativeapp.ui.model.BackupFlow.Restore.Failed("dataTab.encrypted.pingWrongPassOrCorrupt"), bad)
        // DataTab.jsx importBackup's two refusals (2026-11-24): unreadable (not JSON, not base64) vs JSON with no days.
        // A file from a newer app version is flagged before import (PWA 2026-12-23, E12); this version's own is not.
        fun newer(version: Int) = (com.dashtan.nativeapp.ui.model.BackupFlow.classify(
            """{"schemaVersion":$version,"days":{"2026-10-01":{"flow":"light"}}}""", state) as com.dashtan.nativeapp.ui.model.BackupFlow.Picked.Plain).fromNewerVersion
        assertEquals(listOf(false, true), listOf(newer(CycleEngine.SCHEMA_VERSION), newer(CycleEngine.SCHEMA_VERSION + 1)))
        assertTrue(com.dashtan.nativeapp.ui.model.BackupFlow.classify("hello {", state) is com.dashtan.nativeapp.ui.model.BackupFlow.Picked.Unreadable)
        assertTrue(com.dashtan.nativeapp.ui.model.BackupFlow.classify("{not json", state) is com.dashtan.nativeapp.ui.model.BackupFlow.Picked.Unreadable)
        assertTrue(com.dashtan.nativeapp.ui.model.BackupFlow.classify("QUJD", state) is com.dashtan.nativeapp.ui.model.BackupFlow.Picked.Unreadable)
        assertTrue(com.dashtan.nativeapp.ui.model.BackupFlow.classify("""{"hello":1}""", state) is com.dashtan.nativeapp.ui.model.BackupFlow.Picked.NotDashtan)
    }
}

/** The native i18n guard: every literal key the app's code asks for exists in the Persian source bundle. */
class NativeKeysExistTest {
    @Test fun `every literal message key used in src main exists in fa`() {
        val fa = Json.parseToJsonElement(File("src/main/assets/i18n/fa.json").readText()).jsonObject.keys
        val pattern = Regex("""(?:\btr|I18n\.t)\(\s*"([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+){2,})"""")
        val missing = File("src/main/java").walkTopDown().filter { it.extension == "kt" }.flatMap { f ->
            pattern.findAll(f.readText()).map { it.groupValues[1] }.filter { it !in fa && "$it.other" !in fa }.map { "${f.name}: $it" }
        }.toList()
        assertTrue(missing.joinToString("\n"), missing.isEmpty())
    }
}
