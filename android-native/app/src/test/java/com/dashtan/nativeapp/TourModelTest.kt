package com.dashtan.nativeapp

import com.dashtan.nativeapp.ui.model.Catalog
import com.dashtan.nativeapp.ui.model.OnboardingFlow
import com.dashtan.nativeapp.ui.model.TourModel
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The tour card's placement (SpotlightTour.jsx), the guides drawer's opening screen, and onboarding's unanswered contraception step. */
class TourModelTest {
    private fun place(top: Float, bottom: Float, card: Float, vh: Float = 800f) =
        TourModel.placeCard(TourModel.CardInput(top, bottom, vh, card, density = 1f))

    @Test fun cardGoesUnderTheCutoutWhenItFits() {
        // 800 - 300 = 500 below, >= 220 + 16: under the cutout, 10px down.
        assertEquals(TourModel.CardPlacement(310f, null), place(100f, 300f, 220f))
        // Exactly card + 16 below still fits (the PWA's >=).
        assertEquals(TourModel.CardPlacement(574f, null), place(100f, 564f, 220f))
    }

    @Test fun cardGoesAboveWhenOnlyAboveFits_neverCloserThan12px() {
        assertEquals(TourModel.CardPlacement(500f - 220f - 10f, null), place(500f, 700f, 220f))
        // Room above exactly card + 16: placed at 236 - 220 - 10 = 6, clamped to 12.
        assertEquals(TourModel.CardPlacement(12f, null), place(236f, 700f, 220f))
    }

    @Test fun cardIsPinnedToTheBottomWhenNeitherFits() {
        val p = place(200f, 650f, 220f)
        assertNull(p.top)
        assertEquals(16f, p.pinnedBottom)
    }

    @Test fun drawerOpensOnTheTourScreen_elseTheCalendar() {
        val cat = Catalog.parse(java.io.File("src/main/assets/catalogs.json").readText())
        assertEquals("insights", TourModel.drawerScreen("insights", cat).id)
        assertEquals("calendar", TourModel.drawerScreen("nope", cat).id)
        assertEquals("calendar", TourModel.drawerScreen(null, cat).id)
        // Every guide names an icon the generators drew (native-catalogs.mjs → dicon_<icon>).
        cat.helpScreens.forEach { s ->
            assertTrue("${s.id}: icon ${s.icon}", s.icon != null && java.io.File("src/main/res/drawable/dicon_${s.icon}.xml").exists())
        }
    }

    @Test fun contraceptionShowsNothingTickedUntilAnswered() {
        val fresh = OnboardingFlow.Draft()
        // «نه / ترجیح می‌دم نگم» is id null, the same as the unanswered default: it must not show as chosen.
        assertFalse(OnboardingFlow.contraceptionPicked(fresh, null))
        val saidNo = fresh.copy(contraceptionMethod = null, contraceptionAnswered = true)
        assertTrue(OnboardingFlow.contraceptionPicked(saidNo, null))
        assertFalse(OnboardingFlow.contraceptionPicked(saidNo, "larc"))
        val larc = fresh.copy(contraceptionMethod = "larc", contraceptionAnswered = true)
        assertTrue(OnboardingFlow.contraceptionPicked(larc, "larc"))
    }
}
