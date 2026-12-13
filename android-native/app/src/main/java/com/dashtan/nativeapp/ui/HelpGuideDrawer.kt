package com.dashtan.nativeapp.ui

import androidx.activity.compose.BackHandler
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.model.Catalog
import com.dashtan.nativeapp.ui.model.TourModel

/**
 * The guides drawer (HelpGuideModal.jsx), reached from the tour card's «فهرست همهٔ راهنماها»: every
 * screen's guide behind a row of chips, one step at a time, with dots, «قبلی» and «بعدی»/«متوجه شدم».
 * Laid out by HelpGuideControls.kt's pieces. Opens on [initialScreen] when it has a guide, else the
 * Calendar's; switching screen goes back to its first step; the last step's button closes it. Back and a
 * tap outside close it. Readable under decoy too: no guide names that mode (HELP_SCREENS' own rule).
 */
@Composable
fun HelpGuideDrawer(catalog: Catalog, initialScreen: String?, onClose: () -> Unit) {
    var screenId by remember { mutableStateOf(TourModel.drawerScreen(initialScreen, catalog).id) }
    var step by remember { mutableIntStateOf(0) }
    val screen = TourModel.drawerScreen(screenId, catalog)
    val total = screen.steps.size.coerceAtLeast(1)
    val data = screen.steps.getOrNull(step) ?: screen.steps.firstOrNull() ?: return onClose()
    BackHandler(onBack = onClose)
    fun digits(n: Int) = LocaleDigits.toLocaleDigits(n, I18n.locale)

    HelpGuideSheet(tr("helpGuide.modal.ariaLabel"), onClose) {
        HelpGuideHeader(screen.icon, tr(screen.labelKey), screen.subKey?.let { tr(it) },
            tr("helpGuide.modal.closeGlyph"), tr("helpGuide.modal.closeAriaLabel"), onClose)
        HelpChips(tr("helpGuide.modal.screenSwitcherAriaLabel")) {
            catalog.helpScreens.forEach { s ->
                HelpChip(s.icon, tr(s.labelKey), s.id == screen.id) { if (s.id != screenId) { screenId = s.id; step = 0 } }
            }
        }
        HelpStepCard(
            badge = tr("helpGuide.modal.stepBadge", "step" to digits(step + 1), "total" to digits(total)),
            replay = if (step > 0) HelpReplay(tr("helpGuide.modal.replayWalkthrough"), tr("helpGuide.modal.replayAriaLabel")) { step = 0 } else null,
            title = tr(data.titleKey), desc = tr(data.descKey),
            tip = data.tipKey?.let { key -> { HelpProTip(tr("helpGuide.tip.bulbGlyph"), tr("helpGuide.modal.tipLabel"), tr(key)) } },
        )
        HelpGuideFooter(
            dots = {
                HelpDots(total, step, tr("helpGuide.modal.stepIndicatorAriaLabel"),
                    { i -> I18n.t("helpGuide.modal.stepDotAriaLabel", mapOf("step" to digits(i + 1), "total" to digits(total))) }) { step = it }
            },
            actions = {
                if (step > 0) HelpActionButton(tr("helpGuide.modal.prevButton"), "arrow_circle_right", signal = false, iconFirst = true) { step -= 1 }
                val last = step + 1 >= total
                HelpActionButton(tr(if (last) "helpGuide.modal.finishButton" else "helpGuide.modal.nextButton"),
                    if (last) null else "arrow_circle_left", signal = true, iconFirst = false) {
                    TourModel.next(step, total)?.let { step = it } ?: onClose()
                }
            },
        )
    }
}
