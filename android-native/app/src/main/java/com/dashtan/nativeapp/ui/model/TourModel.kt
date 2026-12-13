package com.dashtan.nativeapp.ui.model

/**
 * The guided tour (SpotlightTour.jsx + HelpGuideModal.jsx HELP_SCREENS, keys in catalogs.json
 * `helpScreens`). The rules, as App.jsx has them:
 *  - the header `?` opens the tour of the screen on show (openHelpGuide's tab → screen mapping);
 *  - the Calendar tour opens BY ITSELF exactly once: right after onboarding finishes in this session,
 *    on the Calendar tab, never under decoy, never while locked, never once `seenTours.calendar`;
 *  - a step with no highlighted target shows as a centred card (SpotlightTour's isFallback).
 * Swift twin: TourModel.swift.
 */
object TourModel {
    fun screenFor(tab: String, catalog: Catalog): Catalog.HelpScreen =
        catalog.helpScreens.firstOrNull { it.id == tabToScreen(tab) } ?: catalog.helpScreens.first()

    /** App.jsx openHelpGuide: the tab ids that have a tour of their own; anything else is the Calendar's. */
    fun tabToScreen(tab: String): String = when (tab) {
        "insights", "games", "data", "notifications", "settings" -> tab
        else -> "calendar"
    }

    data class AutoOpen(val firstTourPending: Boolean, val isDecoy: Boolean, val isLocked: Boolean, val tab: String, val seenTours: Set<String>)

    /** App.jsx's first-run effect: ONE screen, ONE time. */
    fun shouldAutoOpenCalendar(s: AutoOpen): Boolean =
        s.firstTourPending && !s.isDecoy && !s.isLocked && s.tab == "calendar" && "calendar" !in s.seenTours

    /** Next index, or null when the last step was shown (the tour closes). */
    fun next(index: Int, total: Int): Int? = (index + 1).takeIf { it < total }

    /** HelpGuideModal's initialScreen: the asked-for screen when it has a guide, else the Calendar's. */
    fun drawerScreen(id: String?, catalog: Catalog): Catalog.HelpScreen =
        catalog.helpScreens.firstOrNull { it.id == id } ?: catalog.helpScreens.first { it.id == "calendar" }

    /** Where SpotlightTour puts its card, in px: [top] from the top edge, or pinned [pinnedBottom] from the bottom. */
    data class CardPlacement(val top: Float?, val pinnedBottom: Float?)

    /** The cutout (target plus SpotlightTour's 6px padding) and the screen height, in px; [cardHeight] is the measured card. */
    data class CardInput(val cutoutTop: Float, val cutoutBottom: Float, val viewportH: Float, val cardHeight: Float, val density: Float)

    /**
     * SpotlightTour.jsx's placement: under the cutout (10px below it) when there is room for the card
     * plus 16px, else above it (never closer than 12px to the top), else pinned 16px from the bottom.
     */
    fun placeCard(i: CardInput): CardPlacement {
        val d = i.density
        return when {
            i.viewportH - i.cutoutBottom >= i.cardHeight + 16 * d -> CardPlacement(i.cutoutBottom + 10 * d, null)
            i.cutoutTop >= i.cardHeight + 16 * d -> CardPlacement(maxOf(12 * d, i.cutoutTop - i.cardHeight - 10 * d), null)
            else -> CardPlacement(null, 16 * d)
        }
    }
}
