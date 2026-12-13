package com.dashtan.nativeapp.engine

import com.dashtan.nativeapp.core.DateCore
import java.io.File

/**
 * Dual-mode Clinical Engine Bridge (`CycleEngineProvider`).
 *
 * Supports:
 * 1. `EngineExecutionMode.PURE_KOTLIN`: Runs the native Kotlin port (`CycleEngine.kt` + `DateCore.kt`)
 *    directly on the JVM/ART with zero JS/serialization overhead.
 * 2. `EngineExecutionMode.HEADLESS_QUICKJS`: Loads the verbatim `src/date-core.js` and `src/engine.js`
 *    sources into an embedded QuickJS runtime (`app.cash.zipline.quickjs.QuickJs`) so the verified
 *    JS clinical engine can run headless on Android or verify zero-drift parity against the Kotlin port.
 */
enum class EngineExecutionMode {
    PURE_KOTLIN,
    HEADLESS_QUICKJS
}

data class ParityReport(
    val matches: Boolean,
    val mismatches: List<String> = emptyList()
)

object HeadlessJsEngineBridge {

    /**
     * Transforms `src/date-core.js` and `src/engine.js` ES modules into a single self-contained
     * IIFE bundle suitable for evaluation inside QuickJS (`globalThis.__dashtanEngine`).
     */
    fun buildStandaloneJsBundle(dateCoreJsSource: String, engineJsSource: String): String {
        val strippedDateCore = dateCoreJsSource
            .replace(Regex("""^\s*export\s+const\s+""", RegexOption.MULTILINE), "const ")
            .replace(Regex("""^\s*export\s+function\s+""", RegexOption.MULTILINE), "function ")
            .replace(Regex("""^\s*export\s+\{[^}]*\};?\s*$""", RegexOption.MULTILINE), "")

        val strippedEngine = engineJsSource
            .replace(Regex("""^\s*import\s+\{[^}]*\}\s+from\s+['"]\./date-core\.js['"];?\s*$""", RegexOption.MULTILINE), "")
            .replace(Regex("""^\s*export\s+\{([\s\S]*?)\};?\s*$""", RegexOption.MULTILINE)) { matchResult ->
                val exportedNames = matchResult.groupValues[1]
                "globalThis.__dashtanEngine = { $exportedNames };"
            }

        return buildString {
            appendLine("(function() {")
            appendLine(strippedDateCore)
            appendLine(strippedEngine)
            appendLine("})();")
        }
    }

    /**
     * Loads `src/date-core.js` and `src/engine.js` from disk (for local JUnit parity tests or build-time
     * asset bundling) and returns the combined QuickJS-ready script.
     */
    fun loadBundleFromRepo(repoRoot: File): String {
        val dateCoreFile = File(repoRoot, "src/date-core.js")
        val engineFile = File(repoRoot, "src/engine.js")
        require(dateCoreFile.exists()) { "Missing src/date-core.js at ${dateCoreFile.absolutePath}" }
        require(engineFile.exists()) { "Missing src/engine.js at ${engineFile.absolutePath}" }
        return buildStandaloneJsBundle(
            dateCoreJsSource = dateCoreFile.readText(Charsets.UTF_8),
            engineJsSource = engineFile.readText(Charsets.UTF_8)
        )
    }

    /**
     * Compares key clinical outputs between a Kotlin `AnalyzeResult` and expected reference values
     * (from either the headless QuickJS runtime or canonical test vectors) to guard against clinical drift.
     */
    fun compareCoreClinicalOutputs(
        actual: CycleEngine.AnalyzeResult,
        expected: CycleEngine.AnalyzeResult
    ): ParityReport {
        val diffs = mutableListOf<String>()
        fun <T> check(field: String, a: T, e: T) {
            if (a != e) diffs.add("$field: kotlin=$a vs reference=$e")
        }

        check("hasData", actual.hasData, expected.hasData)
        check("cycleLength", actual.cycleLength, expected.cycleLength)
        check("periodLength", actual.periodLength, expected.periodLength)
        check("starts", actual.starts, expected.starts)
        check("nextStart", actual.nextStart, expected.nextStart)
        check("predictionPending", actual.predictionPending, expected.predictionPending)
        check("predictionEarliest", actual.predictionEarliest, expected.predictionEarliest)
        check("predictionLatest", actual.predictionLatest, expected.predictionLatest)
        check("pendingTightenedBy", actual.pendingTightenedBy, expected.pendingTightenedBy)
        check("isOvulationConfirmed", actual.isOvulationConfirmed, expected.isOvulationConfirmed)
        check("ovulationStatus", actual.ovulationStatus, expected.ovulationStatus)
        check("shiftStrength", actual.shiftStrength, expected.shiftStrength)
        check("personalLuteal", actual.personalLuteal, expected.personalLuteal)
        check("personalLutealRaw", actual.personalLutealRaw, expected.personalLutealRaw)
        check("lutealSamples", actual.lutealSamples, expected.lutealSamples)
        check("confidence", actual.confidence, expected.confidence)
        check("phase", actual.phase, expected.phase)
        check("regularity", actual.regularity, expected.regularity)
        check("isHighlyIrregular", actual.isHighlyIrregular, expected.isHighlyIrregular)
        check("irregularityReasons", actual.irregularityReasons, expected.irregularityReasons)
        check("contraception", actual.contraception, expected.contraception)
        check("contraceptionActive", actual.contraceptionActive, expected.contraceptionActive)
        check("predictionsSuspended", actual.predictionsSuspended, expected.predictionsSuspended)
        check("developmentallyNormal", actual.developmentallyNormal, expected.developmentallyNormal)
        check("hotFlashNote", actual.hotFlashNote, expected.hotFlashNote)
        check("ovulationPatternNote", actual.ovulationPatternNote, expected.ovulationPatternNote)
        check("pbacMenorrhagiaSignal", actual.pbacMenorrhagiaSignal, expected.pbacMenorrhagiaSignal)

        return ParityReport(matches = diffs.isEmpty(), mismatches = diffs)
    }

    /**
     * Unified entry point used by the Jetpack Compose ViewModel.
     */
    fun analyze(
        days: Map<String, CycleEngine.DayEntry>,
        trackingGoal: String = "track",
        cycleStage: String? = null,
        perimenopauseFlag: Boolean = false,
        postpartum: CycleEngine.PostpartumState? = null,
        pregnantSince: String? = null,
        contraceptionState: CycleEngine.ContraceptionState? = null,
        contraceptionEvents: CycleEngine.ContraceptionEvents? = null,
        menarcheApprox: String? = null,
        pregnancyHistory: List<CycleEngine.PregnancyEpisode>? = null,
        intents: List<String>? = null,
        todayOverride: String? = null
    ): CycleEngine.AnalyzeResult {
        val prevToday = DateCore._getRawToday()
        return try {
            if (todayOverride != null) DateCore.setToday(todayOverride)
            CycleEngine.analyze(
                days = days,
                trackingGoal = trackingGoal,
                cycleStage = cycleStage,
                perimenopauseFlag = perimenopauseFlag,
                postpartum = postpartum,
                pregnantSince = pregnantSince,
                contraceptionState = contraceptionState,
                contraceptionEvents = contraceptionEvents,
                menarcheApprox = menarcheApprox,
                pregnancyHistory = pregnancyHistory,
                intents = intents
            )
        } finally {
            if (todayOverride != null) DateCore.setToday(prevToday)
        }
    }
}
