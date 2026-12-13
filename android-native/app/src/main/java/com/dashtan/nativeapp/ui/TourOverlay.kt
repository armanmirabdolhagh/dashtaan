package com.dashtan.nativeapp.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.model.Catalog
import com.dashtan.nativeapp.ui.model.TourModel
import kotlin.math.roundToInt

/** What the tour shows and where its card's «فهرست همهٔ راهنماها» leads. */
class TourRequest(
    val screen: Catalog.HelpScreen,
    /** Each step's target, in root px (CalendarScreen's onTourTarget); a step without one is a centred card. */
    val targets: Map<Int, androidx.compose.ui.geometry.Rect>,
    val onClose: () -> Unit,
    /** Closes the tour and opens the guides drawer on this screen (SpotlightTour's onOpenCatalog). */
    val onOpenCatalog: () -> Unit,
)

/**
 * The guided tour (SpotlightTour.jsx), laid out by SpotlightControls.kt's pieces: the scrim with the
 * step's target cut out and ringed, and the coach-mark card under the target when there is room, else
 * above it, else pinned to the bottom (TourModel.placeCard). A step whose
 * target is not on this screen is a centred card on the fallback backdrop. Back closes it.
 */
@Composable
fun TourOverlay(req: TourRequest) {
    val screen = req.screen
    var index by remember(screen.id) { mutableIntStateOf(0) }
    val total = screen.steps.size
    if (total == 0) { req.onClose(); return }
    val step = screen.steps[index.coerceIn(0, total - 1)]
    val density = LocalDensity.current
    val cutout = req.targets[index]?.takeIf { it.width > 0f && it.height > 0f }
        ?.let { spotlightCutout(it, with(density) { SpotlightCutoutPad.toPx() }) }
    BackHandler(onBack = req.onClose)

    Box(Modifier.fillMaxSize().semantics { paneTitle = I18n.t("helpGuide.tour.ariaLabel") }
        // A tap on the scrim closes the tour, as a click on the PWA's overlay does.
        .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null, onClick = req.onClose)) {
        SpotlightScrim(cutout)
        // The card is measured first, then placed by SpotlightTour's rule.
        Layout(content = {
            SpotlightCard(
                Modifier.clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) {}
                    .semantics { contentDescription = I18n.t("helpGuide.tour.targetAria", mapOf("title" to I18n.t(step.titleKey))) },
            ) { TourCardBody(step, index, total, { index = it }, req) }
        }) { measurables, constraints ->
            val viewportW = constraints.maxWidth.toFloat()
            val viewportH = constraints.maxHeight.toFloat()
            val cardW = with(density) { spotlightCardWidth(viewportW.toDp()).roundToPx() }
            val card = measurables.single().measure(Constraints.fixedWidth(cardW).copy(maxHeight = (viewportH - with(density) { 40.dp.toPx() }).roundToInt()))
            val left = ((viewportW - cardW) / 2).roundToInt()
            val top = if (cutout == null) ((viewportH - card.height) / 2).roundToInt() else {
                val p = TourModel.placeCard(TourModel.CardInput(cutout.top, cutout.bottom, viewportH, card.height.toFloat(), density.density))
                (p.top ?: (viewportH - p.pinnedBottom!! - card.height)).roundToInt()
            }
            layout(constraints.maxWidth, constraints.maxHeight) { card.place(left, top) }
        }
        // The scrim covers the header and its lock: the tour carries one (QuickLock.kt).
        QuickLockOverHeader()
    }
}

/** The card's content: the top bar (segments, «رد شدن», «بعدی»), the title, text, tip and the guides link. */
@Composable
private fun TourCardBody(step: Catalog.HelpStep, index: Int, total: Int, goTo: (Int) -> Unit, req: TourRequest) {
    SpotlightTopbar(
        progress = {
            SpotlightProgress {
                for (i in 0 until total) {
                    val label = I18n.t("helpGuide.modal.stepDotAriaLabel", mapOf("step" to LocaleDigits.toLocaleDigits(i + 1, I18n.locale),
                        "total" to LocaleDigits.toLocaleDigits(total, I18n.locale)))
                    SpotlightSeg(i == index, label) { goTo(i) }
                }
            }
        },
        actions = {
            SpotlightSkip(tr("helpGuide.tour.skipButton"), I18n.t("helpGuide.modal.closeAriaLabel"), req.onClose)
            SpotlightNext(tr(if (index == total - 1) "helpGuide.modal.finishButton" else "helpGuide.modal.nextButton")) {
                TourModel.next(index, total)?.let(goTo) ?: req.onClose()
            }
        },
    )
    SpotlightTitle(tr(step.titleKey))
    SpotlightDesc(tr(step.descKey))
    step.tipKey?.let { SpotlightProTip(tr("helpGuide.tip.bulbGlyph"), tr(it)) }
    SpotlightCatalogLink(tr("helpGuide.tour.openCatalog"), req.onOpenCatalog)
}
