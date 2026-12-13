package com.dashtan.nativeapp

import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.material3.Text
import com.dashtan.nativeapp.ui.DaySheetChrome
import com.dashtan.nativeapp.ui.HelpGuideSheet
import com.dashtan.nativeapp.ui.LocalQuickLock
import com.dashtan.nativeapp.ui.NotifPageHead
import com.dashtan.nativeapp.ui.PwaDrawer
import com.dashtan.nativeapp.ui.QUICK_LOCK_TAG
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File

/**
 * the Android parity audit Q1–Q5: EVERY surface that covers the header carries its own quick-lock,
 * because the header's is out of reach under it. As iOS's QuickLockCoverageTests, the list comes from the code, so a
 * new presenter cannot be forgotten:
 *
 *  - [everyPresenterInTheCodeCarriesTheLockOrAStatedExemption] reads every main source, finds each call of a presenter
 *    (`ModalBottomSheet(`, `Dialog(`, `Popup(`, and every function that is itself a surface over the header: one that
 *    sets a `paneTitle` (PwaDrawer, HelpGuideSheet, TourOverlay) or calls `notifPageTop()` (the report, «پروفایل من»,
 *    MRS, the wiki page)), and fails on one that reaches none of QuickLock.kt's pieces and is not in [EXEMPT].
 *    "Reaches" is: the presenter's own definition draws the lock, or the content passed at the call does, through
 *    any chain of calls (DaySheetChrome → DaySheetHeader → QuickLockButton).
 *  - The Robolectric tests render the shared chrome with the root's action and check the button is there, says the
 *    header's words and locks; and that without a PIN (no action) none is drawn.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class QuickLockCoverageTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()

    // ── The presenters in the code ──

    /** [body] is what follows the signature, so a function never counts as calling itself by its own name. */
    private class Fn(val name: String, val file: String, val start: Int, val end: Int, val body: String)
    private class Site(val key: String, val file: String, val line: Int, val covered: Boolean)

    private val locks = setOf("QuickLockButton", "QuickLockOverHeader", "QuickLockBar")

    /** Strings and comments out, newlines kept (so offsets still give line numbers and braces in strings don't count). */
    private fun strip(src: String): String {
        val out = StringBuilder(src.length)
        var i = 0
        while (i < src.length) {
            val c = src[i]
            when {
                src.startsWith("//", i) -> { while (i < src.length && src[i] != '\n') i++ }
                src.startsWith("/*", i) -> {
                    val e = src.indexOf("*/", i + 2).let { if (it < 0) src.length else it + 2 }
                    for (k in i until e) if (src[k] == '\n') out.append('\n')
                    i = e
                }
                src.startsWith("\"\"\"", i) -> {
                    val e = src.indexOf("\"\"\"", i + 3).let { if (it < 0) src.length else it + 3 }
                    out.append("\"\""); for (k in i until e) if (src[k] == '\n') out.append('\n'); i = e
                }
                c == '"' -> {
                    i++; while (i < src.length && src[i] != '"' && src[i] != '\n') { if (src[i] == '\\') i++; i++ }
                    i++; out.append("\"\"")
                }
                c == '\'' && i + 2 < src.length && (src[i + 2] == '\'' || (src[i + 1] == '\\' && i + 3 < src.length && src[i + 3] == '\'')) -> {
                    i += if (src[i + 1] == '\\') 4 else 3; out.append("' '")
                }
                else -> { out.append(c); i++ }
            }
        }
        return out.toString()
    }

    /** The index just past the bracket matching the one at [open]. */
    private fun close(s: String, open: Int): Int {
        val o = s[open]; val c = if (o == '(') ')' else '}'
        var depth = 0; var i = open
        while (i < s.length) {
            if (s[i] == o) depth++ else if (s[i] == c) { depth--; if (depth == 0) return i + 1 }
            i++
        }
        return s.length
    }

    /** A call's whole text: its argument list and a trailing lambda, if any. */
    private fun callEnd(s: String, at: Int): Int {
        var i = at
        while (i < s.length && s[i] != '(' && s[i] != '{') i++
        if (i >= s.length) return s.length
        var end = close(s, i)
        if (s[i] == '(') {
            var j = end; while (j < s.length && s[j].isWhitespace() && s[j] != '\n') j++
            if (j < s.length && s[j] == '{') end = close(s, j)
        }
        return end
    }

    private val sources: Map<String, String> by lazy {
        val root = File("src/main/java")
        assertTrue("no sources at ${root.absolutePath}", root.isDirectory)
        root.walk().filter { it.extension == "kt" }.associate { it.path to strip(it.readText()) }
    }

    private val functions: List<Fn> by lazy {
        val def = Regex("""\bfun\s+(?:<[^>]*>\s*)?(?:[A-Za-z_][A-Za-z0-9_]*\.)?([A-Za-z_][A-Za-z0-9_]*)\s*\(""")
        sources.flatMap { (path, s) ->
            def.findAll(s).map { m ->
                val params = close(s, m.range.last)
                var i = params; while (i < s.length && s[i] != '{' && s[i] != '=' && s[i] != '\n') i++
                // A body in braces, or an expression body up to the next blank line / definition.
                val end = when {
                    i < s.length && s[i] == '{' -> close(s, i)
                    i < s.length && s[i] == '=' -> Regex("""\n\s*\n|\n\s*(?:@|fun |private |internal |val |class |object )""").find(s, i)?.range?.first ?: s.length
                    else -> {
                        var j = params; while (j < s.length && s[j] != '{' && s[j] != '=') j++
                        if (j < s.length && s[j] == '{') close(s, j) else s.length
                    }
                }
                Fn(m.groupValues[1], File(path).name, m.range.first, end, s.substring(minOf(params, end), end))
            }.toList()
        }
    }

    private fun mentions(text: String, name: String) = Regex("""(?<![A-Za-z0-9_])$name\s*[({]""").containsMatchIn(text)

    /**
     * Every function that draws the lock on its own surface, directly or through calls (a fixpoint over the call
     * graph). A presenter's lock does NOT propagate to its caller: the drawer a day-sheet row opens carries its own
     * lock, which says nothing about the sheet around it (the first version counted it, and missed the day sheet's
     * head losing its lock).
     */
    private val drawsLock: Set<String> by lazy {
        val known = locks.toMutableSet()
        do {
            val before = known.size
            val spreads = known - presenterKinds
            functions.forEach { f -> if (f.name !in known && spreads.any { mentions(f.body, it) }) known += f.name }
        } while (known.size != before)
        known
    }

    /** The surfaces over the header: the platform's own, and every function that is one (it sets a paneTitle or a .notif-page top). */
    private val presenterKinds: Set<String> by lazy {
        setOf("ModalBottomSheet", "Dialog", "Popup") +
            functions.filter { it.body.contains(Regex("""paneTitle\s*=""")) || mentions(it.body, "notifPageTop") }.map { it.name }
    }

    private fun presenters(): List<Site> {
        val call = Regex("""(?<![A-Za-z0-9_])(${presenterKinds.joinToString("|")})\s*[({]""")
        val counts = mutableMapOf<String, Int>()
        return sources.flatMap { (path, s) ->
            val file = File(path).name
            call.findAll(s).filterNot { m -> s.substring(maxOf(0, m.range.first - 4), m.range.first) == "fun " }.map { m ->
                val kind = m.groupValues[1]
                val enclosing = functions.filter { it.file == file && it.start < m.range.first && m.range.first < it.end && it.name != kind }
                    .minByOrNull { it.end - it.start }?.name ?: "?"
                val base = "$file: $kind in $enclosing"
                val n = counts.merge(base, 1, Int::plus)!!
                val block = s.substring(m.range.first, callEnd(s, m.range.first))
                val covered = kind in drawsLock || (drawsLock - presenterKinds).any { mentions(block, it) }
                Site(if (n == 1) base else "$base #$n", file, s.substring(0, m.range.first).count { it == '\n' } + 1, covered)
            }.toList()
        }
    }

    /** Presenters that need no lock of their own, each with the reason. */
    private val EXEMPT = mapOf(
        "SelectMenu.kt: Popup in SelectMenu" to
            "an anchored list under its field: no scrim, the header stays on screen and its lock reachable (a tap outside closes the list first)",
        "DataControls.kt: Popup in SelectField" to
            "an anchored list under its field: no scrim, the header stays on screen and its lock reachable (a tap outside closes the list first)",
    )

    @Test fun everyPresenterInTheCodeCarriesTheLockOrAStatedExemption() {
        val found = presenters()
        // The anchors: if a rename blinds the scan, these known surfaces vanish from it and the test says so.
        for (k in listOf("PwaDrawer", "HelpGuideSheet", "TourOverlay", "NotifPage", "WikiPageScreen", "ProfileScreen", "MrsScreen"))
            assertTrue("the scan no longer sees $k as a surface over the header", k in presenterKinds)
        for (k in listOf("MainActivity.kt: ModalBottomSheet", "InsightsYearReports.kt: ModalBottomSheet", "DrawerControls.kt: Dialog in PwaDrawer"))
            assertTrue("the scan no longer finds $k", found.any { it.key.startsWith(k) })
        val missing = found.filter { !it.covered && it.key !in EXEMPT }
        if (missing.isNotEmpty()) fail(missing.joinToString("\n", "surfaces over the header with no quick-lock:\n") {
            "  ${it.file}:${it.line} \"${it.key}\": draw it through PwaDrawer / a QuickLock.kt piece, or add it to EXEMPT with the reason"
        })
        val keys = found.map { it.key }.toSet()
        for (k in EXEMPT.keys) assertTrue("EXEMPT lists \"$k\", which is no longer in the code: remove it", k in keys)
        for (k in EXEMPT.keys) assertTrue("\"$k\" is exempt but draws the lock: remove the exemption", found.first { it.key == k }.covered.not())
    }

    @Test fun theRootGivesTheHeaderAndEverySurfaceTheSameAction() {
        val main = File("src/main/java/com/dashtan/nativeapp/ui/MainActivity.kt").readText()
        assertTrue("MainActivity must provide LocalQuickLock", main.contains("LocalQuickLock provides quickLock"))
        assertTrue("the header must get the same quickLock", main.contains("onQuickLock = quickLock,"))
        assertTrue("the gate must stay the header's (a PIN set)", main.contains("val quickLock: (() -> Unit)? = if (vaultState.pinHash != null) ({ isLocked = true }) else null"))
        assertEquals("one LocalQuickLock provider only", 1, Regex("LocalQuickLock provides").findAll(main).count())
    }

    // ── The shared chrome, on screen ──

    private fun lockCount() = compose.onAllNodesWithTag(QUICK_LOCK_TAG, useUnmergedTree = true).fetchSemanticsNodes().size

    private fun checkChrome(name: String, chrome: @androidx.compose.runtime.Composable () -> Unit) {
        var locked = 0
        var pin by mutableStateOf(true)
        compose.setContent {
            CompositionLocalProvider(LocalQuickLock provides (if (pin) ({ locked++ }) else null)) { chrome() }
        }
        assertEquals("$name: one quick-lock with a PIN", 1, lockCount())
        compose.onAllNodesWithTag(QUICK_LOCK_TAG, useUnmergedTree = true)[0].performSemanticsAction(SemanticsActions.OnClick)
        assertEquals("$name: the button locks", 1, locked)
        pin = false
        compose.waitForIdle()
        assertEquals("$name: no quick-lock without a PIN", 0, lockCount())
    }

    @Test fun theDrawerCarriesTheLock() = checkChrome("PwaDrawer") { PwaDrawer("drawer", onDismiss = {}) { Text("body") } }

    @Test fun theHelpGuideCarriesTheLock() = checkChrome("HelpGuideSheet") { HelpGuideSheet("guide", onDismiss = {}) { Text("body") } }

    @Test fun theDaySheetCarriesTheLock() = checkChrome("DaySheetChrome") { DaySheetChrome("2026-12-04", "jalali", onClose = {}) { Text("body") } }

    @Test fun aFullScreenPageCarriesTheLock() = checkChrome("NotifPageHead") { NotifPageHead("title", "close", "reportPreview.header.closeGlyph") {} }
}
