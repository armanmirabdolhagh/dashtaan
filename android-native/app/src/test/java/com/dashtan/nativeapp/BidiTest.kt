package com.dashtan.nativeapp

import com.dashtan.nativeapp.ui.model.Bidi
import com.dashtan.nativeapp.ui.model.Bidi.FSI
import com.dashtan.nativeapp.ui.model.Bidi.PDI
import com.dashtan.nativeapp.ui.model.DayGuides
import com.dashtan.nativeapp.ui.model.WikiModel
import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Bidi.kt, the twin of src/bidi.js: the same vectors as test/bidi-isolate.test.js.
 * Negative controls (run 2026-12-21, each restored): `isolateLatin` returning its input fails 1, 2, 4, 5;
 * dropping the bracket step fails 1, 2, 4, 5; dropping "color" from NOT_TEXT fails 4.
 */
class BidiTest {
    private val ec = "(Levonorgestrel / Plan B / NorLevo)"

    @Test fun `1 the EC run, brackets included, is one isolate`() {
        val s = "لیوونورجیسٹریل $ec — ۱.۵ ملی گرام"
        assertEquals("لیوونورجیسٹریل $FSI$ec$PDI — ۱.۵ ملی گرام", Bidi.isolateLatin(s, true))
        assertEquals("دمای پایه بدن $FSI(BBT)$PDI", Bidi.isolateLatin("دمای پایه بدن (BBT)", true))
        // Outer parens with RTL inside them stay outside the isolate.
        assertEquals("($FSI" + "PCOS$PDI یا تخمدان)", Bidi.isolateLatin("(PCOS یا تخمدان)", true))
    }

    @Test fun `2 neutrals between Latin tokens join the run, trailing punctuation does not`() {
        val src = "Teede et al. 2023 — International evidence-based guideline (JCEM)"
        assertEquals("منبع: $FSI$src$PDI.", Bidi.isolateLatin("منبع: $src.", true))
        assertEquals("$FSI" + "STRAW+10$PDI و ${FSI}DSM-5$PDI را", Bidi.isolateLatin("STRAW+10 و DSM-5 را", true))
    }

    @Test fun `3 RTL-only and LTR-locale text are unchanged, and it is idempotent`() {
        val fa = "این متن فقط فارسی است (۱۲ روز)."
        assertSame(fa, Bidi.isolateLatin(fa, true))
        val en = "Take $ec within 72 hours."
        assertSame(en, Bidi.isolateLatin(en, false))
        val once = Bidi.isolateLatin("قرص $ec", true)
        assertEquals(once, Bidi.isolateLatin(once, true))
    }

    @Test fun `4 data keys keep their bytes, drawn text is isolated`() {
        val tier = DayGuides.Tier(key = "seeDoctor", label = "به پزشک (GP)", color = "var(--warning)", text = "متن")
        val shown = Bidi.isolate(tier, DayGuides.Tier.serializer(), true)
        assertEquals(DayGuides.Tier("seeDoctor", "به پزشک $FSI(GP)$PDI", "var(--warning)", "متن"), shown)
        val art = WikiModel.Article(id = "pcos", title = "سندرم (PCOS)",
            sources = listOf(WikiModel.Source(t = "WHO — fact sheet", href = "https://www.who.int/x")))
        val a = Bidi.isolate(art, WikiModel.Article.serializer(), true)
        assertEquals("pcos", a.id)
        assertEquals("سندرم $FSI(PCOS)$PDI", a.title)
        assertEquals("$FSI" + "WHO — fact sheet$PDI", a.sources[0].t)
        assertEquals("https://www.who.int/x", a.sources[0].href)
        assertSame(art, Bidi.isolate(art, WikiModel.Article.serializer(), false))
    }

    @Test fun `5 the shipped Urdu EC guide's levonorgestrel option is one isolate`() {
        val f = listOf("src/main/assets/content/dayGuides.ur.json", "app/src/main/assets/content/dayGuides.ur.json").map(::File).first { it.exists() }
        val g = Bidi.isolate(DayGuides.parse(f.readText())!!, DayGuides.Content.serializer(), true)
        assertTrue(g.emergencyContraceptionGuide.options.any { "$FSI$ec$PDI" in it.name })
    }
}
