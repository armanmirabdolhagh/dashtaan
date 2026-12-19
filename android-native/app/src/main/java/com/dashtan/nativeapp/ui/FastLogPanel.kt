package com.dashtan.nativeapp.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Text
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import androidx.compose.runtime.Composable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.getValue
import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.ForecastAndProfile
import com.dashtan.nativeapp.security.CoercionSafeStore
import com.dashtan.nativeapp.ui.model.Catalog
import com.dashtan.nativeapp.ui.model.DayLog
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/** The labels FastLog.jsx CONTROL_LABEL_KEYS puts over each control. */
private val CONTROL_LABEL_KEYS = mapOf(
    "missedDose" to "fastLog.controlLabel.missedDose", "flow" to "fastLog.controlLabel.flow", "pbac" to "fastLog.controlLabel.pbac",
    "bbt" to "fastLog.controlLabel.bbt", "mucus" to "fastLog.controlLabel.mucus", "lh" to "fastLog.controlLabel.lh",
    "sex" to "fastLog.controlLabel.sex", "symptoms" to "fastLog.controlLabel.symptoms", "drsp" to "fastLog.controlLabel.drsp",
    "pain" to "fastLog.controlLabel.pain", "energy" to "dayTab.label.energy",
)

/** What the fast log reads beyond the sheet's own request: today's pool, and how to open a row below. */
/**
 * The fast log's sex control, as FastLog.jsx renders components.jsx SexControl (ported 2026-11-24; Android
 * used the day sheet's «چطور بود؟» hearts here): one «رابطه‌ی جنسی داشتم» chip, then protected / unprotected
 * once on, then the emergency-contraception link, which opens the day sheet's sex tab.
 */
@Composable
private fun FastSexControl(e: DayEntry, onLog: (DayEntry) -> Unit, onOpenSexTab: () -> Unit) {
    val happened = e.sex?.happened == true
    val prot = if (happened) e.sex?.protection else null
    Column(Modifier.fillMaxWidth().padding(top = 14.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        PageChip(tr("sexControl.toggle.happened"), happened) { onLog(DayLog.toggleHappened(e)) }
        if (happened) Box(Modifier.padding(top = 12.dp).widthIn(max = 260.dp)) {
            SegToggle(listOf(Glyph("protected", tr("sexControl.protection.protected"), null), Glyph("unprotected", tr("sexControl.protection.unprotected"), null)),
                isOn = { prot == it }, onTap = { onLog(DayLog.setProtection(e, it)) })
        }
        if (prot == "unprotected") Text(tr("sexControl.ecNudge.label"), fontSize = 12.5.sp, lineHeight = 22.5.sp,
            color = com.dashtan.nativeapp.ui.theme.DashtanTheme.colors.textDim, textDecoration = androidx.compose.ui.text.style.TextDecoration.Underline,
            modifier = Modifier.padding(top = 12.dp).clickable(role = androidx.compose.ui.semantics.Role.Button, onClick = onOpenSexTab))
    }
}

data class FastLogPanelRequest(val sheet: DaySheetRequest, val pool: DayLog.Pool, val catalog: Catalog, val onOpenRow: (String) -> Unit)

/**
 * FastLog.jsx FastLogPanel, at the top of TODAY's sheet: the controls profileControls.js ranks for her,
 * cut to her cap, each saving on tap like the rows below. With nothing ranked it renders NOTHING (the
 * empty state is absence, AGENTS.md); under decoy the ranking itself offers flow at most. The setup
 * footer shows only to a user with no profile at all, which is never the decoy view, and only until her
 * first log through this panel (FastLog.jsx `markUsed`, seenTours.fastLogSetup).
 */
@Composable
fun FastLogPanel(request: FastLogPanelRequest) {
    val setupNeeded = CoercionSafeStore.fastLogSetupFooterShows(request.sheet.profile, request.sheet.seenTours)
    // Every save from the panel's own controls retires the footer. The log goes first: the screen's
    // write starts from the vault this composition captured, and the seen-mark reads the live one.
    val r = if (!setupNeeded) request else request.copy(sheet = request.sheet.copy(
        onLog = { e -> request.sheet.onLog(e); request.sheet.onFastLogUsed() },
        onMissedDoseToggle = { request.sheet.onMissedDoseToggle(); request.sheet.onFastLogUsed() },
    ))
    val s = r.sheet
    val c = DashtanTheme.colors
    val today = DateCore.todayISO()
    val controls = ForecastAndProfile.fastLogControls(ForecastAndProfile.FastLogRequest(
        profile = s.profile, a = s.analysis, entry = s.entry, drspEnabled = s.drspEnabled, isDecoy = s.isDecoy, today = today))
    if (controls.isEmpty()) return
    FastLogPanelBox(tr("fastLog.pill.title"), tr("fastLog.sheet.saveOnTapNote")) {
        controls.forEachIndexed { i, id ->
            FastLogRow(tr(CONTROL_LABEL_KEYS.getValue(id)), last = i == controls.lastIndex) { FastLogControl(id, r) }
        }
        if (setupNeeded) SetupFooter(controls, s)
    }
}

@Composable
private fun FastLogControl(id: String, r: FastLogPanelRequest) {
    val s = r.sheet
    val e = s.entry
    when (id) {
        "missedDose" -> MissedDoseControl(s.analysis, "fastLog.missedDose.forgotButton" to "fastLog.missedDose.cancelButton", s.onMissedDoseToggle)
        "flow" -> FlowControl(e, s.onLog)
        "pbac" -> PbacCard(e, null, s.onLog)
        "bbt" -> FastLogBbt({ BbtField(e, s.onLog) }, tr("fastLog.bbt.unitHint"))
        // FastLog.jsx's MucusPicker collapsedDefault: one «ثبت ترشحات (اختیاری)» row until she opens it, open at once
        // when today already has a value; re-derived when the day changes, as its effect does.
        "mucus" -> {
            var open by androidx.compose.runtime.saveable.rememberSaveable(DateCore.todayISO()) { androidx.compose.runtime.mutableStateOf(e.mucus != null) }
            if (open) MucusControl(e, DateCore.todayISO(), s.onLog) else CollapsedCardRow(tr("mucusPicker.card.collapsedLabel"), top = 24.dp) { open = true }
        }
        "lh" -> LhControl(e, s.onLog)
        "sex" -> FastSexControl(e, s.onLog) { r.onOpenRow(ForecastAndProfile.dayTabForControl("sex")!!) }
        "symptoms" -> QuickSymptoms(r)
        "drsp" -> {
            PwaButton(tr("fastLog.drsp.goToFormButton"), null, BtnKind.Ghost) { r.onOpenRow(ForecastAndProfile.dayTabForControl("drsp")!!) }
            if (s.profile?.drspPromptSince != null) FastLogNote(tr("fastLog.drsp.autoStartNote"))
        }
        "pain" -> PainCard(e, s.onLog)
        // The day sheet's own energy faces, as the PWA's fast log now uses too (EnergyPicker).
        "energy" -> EnergyControl(e, s.onLog)
    }
}

/** FastLog.jsx QuickSymptoms: her top three as chips; a tap logs at the moderate level or clears. */
@Composable
private fun QuickSymptoms(r: FastLogPanelRequest) {
    val s = r.sheet
    val fallback = s.enabledSymptoms?.toList() ?: r.catalog.symptoms.defaultEnabled
    val ids = ForecastAndProfile.topSymptomIds(s.analysis, fallback)
    val items = ids.mapNotNull { id -> r.catalog.symptoms.all.firstOrNull { it.id == id } }
    if (items.isEmpty()) return
    PillRow(items.map { Glyph(it.id, tr(it.labelKey), null) }, isOn = { (r.pool.levels[it] ?: 0) > 0 },
        onTap = { id -> s.onLog(DayLog.setSymptomLevel(s.entry, id, if ((r.pool.levels[id] ?: 0) > 0) 0 else 2, r.catalog)) })
}

/** The legacy-user footer: names the goal that put BBT and mucus here, and opens «پروفایل من». */
@Composable
private fun SetupFooter(controls: List<String>, s: DaySheetRequest) {
    val goal = ForecastAndProfile.symptothermalGoalKey(controls, s.analysis.trackingGoal)
    val text = tr("fastLog.setup.text") + (goal?.let { tr("fastLog.setup.goalSuffix", "goal" to tr(it)) } ?: "")
    FastLogSetup(tr("fastLog.setup.title"), text) { PwaButton(tr("fastLog.setup.button"), null, BtnKind.Ghost, onClick = s.onOpenProfile) }
}
