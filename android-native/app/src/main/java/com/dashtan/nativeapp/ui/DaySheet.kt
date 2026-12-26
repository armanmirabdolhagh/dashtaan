package com.dashtan.nativeapp.ui

import kotlinx.coroutines.launch
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.text.style.TextAlign
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.graphics.Color
import androidx.compose.foundation.layout.offset
import androidx.compose.ui.draw.rotate
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.background
import androidx.compose.foundation.focusable
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.engine.CycleEngine.PainEntry
import com.dashtan.nativeapp.engine.CycleEngine.PbacEntry
import com.dashtan.nativeapp.engine.ForecastAndProfile
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.CoercionSafeStore.UserProfile
import com.dashtan.nativeapp.ui.model.BbtEntry
import com.dashtan.nativeapp.ui.model.BleedClassification
import com.dashtan.nativeapp.ui.model.Catalog
import com.dashtan.nativeapp.ui.model.DayGuides
import com.dashtan.nativeapp.ui.model.DayLog


/** Row icons, as components.jsx DAY_TAB_META draws them. */
private val ROW_ICON = mapOf(
    "clinical" to "sec_temp", "bleed" to "sec_period", "discharge" to "sec_fluid",
    "energy" to "sec_energy", "symptoms" to "sec_symptoms", "sex" to "sec_sex",
)

/**
 * The day sheet, ported from components.jsx `DayEditor` (the design 2026-10-11..16 frames): a list
 * of rows in `orderDayTabs` order (every row shown; no «بیشتر» since 2026-11-18), every row starting CLOSED, a
 * logged-mark per row, the open row's panel under it, and the always-open note box.
 *
 * Every control saves on tap through [onLog] — nothing is held until a "save" button, so swiping
 * the sheet away can never lose a tap. Only the two free-text fields (BBT, note) buffer while she
 * types; they flush on Done, on focus loss and when the sheet leaves the screen.
 */
/**
 * DaySheet.jsx `.day-sheet-handle` (2026-11-24): a full-width 22dp strip that draws nothing (the frames have
 * no grab bar). Tapping it opens a half-open sheet and lowers an open one, as the PWA's button does, and it
 * is what Material hangs TalkBack's expand / collapse / dismiss on (ModalBottomSheet 1.3.1 adds them to the
 * drag handle's box and nowhere else). Spoken: «باز کردن کامل» / «کوچک کردن».
 */
@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
fun DaySheetHandle(state: androidx.compose.material3.SheetState) {
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    val full = state.currentValue == androidx.compose.material3.SheetValue.Expanded
    val canLower = full && state.hasPartiallyExpandedState
    val label = tr(if (full) "calendar.daySheet.collapseAriaLabel" else "calendar.daySheet.expandAriaLabel")
    Box(Modifier.fillMaxWidth().heightIn(min = 22.dp)
        .clickable(enabled = !full || canLower) {
            scope.launch { if (full) state.partialExpand() else state.expand() }
        }
        .semantics { contentDescription = label })
}

/** The sheet's head row (DaySheet.jsx `.day-sheet-head`): calendar glyph + heading, close button. */
@Composable
fun DaySheetHeader(iso: String, calSystem: String, onClose: () -> Unit) {
    // index.css `.day-sheet-head`: the frame's ~57px start inset, ~22px end inset, 26px/800 title.
    Row(
        // 4dp on top: the 22dp above it is [DaySheetHandle], as on the PWA (.day-sheet-handle + .day-sheet-head's 4px).
        Modifier.fillMaxWidth().padding(start = sheetInsets().headStart, end = sheetInsets().headEnd, top = 4.dp, bottom = 18.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        DIcon("cal", 24.dp)
        Text(DateText.dayHeading(iso, com.dashtan.nativeapp.core.DateCore.todayISO(), calSystem),
            fontSize = 26.sp, fontWeight = FontWeight.ExtraBold, lineHeight = 31.sp, modifier = Modifier.weight(1f))
        // The sheet covers the header and its lock, so its head carries one (QuickLock.kt), beside the ×.
        QuickLockButton()
        val closeLabel = tr("calendar.daySheet.closeAriaLabel")
        Box(Modifier.size(44.dp).clip(CircleShape).clickable(onClick = onClose).semantics { contentDescription = closeLabel },
            contentAlignment = Alignment.Center) { DIcon("close", 28.dp) }
    }
}


/**
 * The sheet around the rows (DaySheet.jsx + index.css `.day-sheet`): the black dark-token palette in
 * both themes, the head row, then the scrolling body with its 22dp side padding.
 */
@Composable
fun DaySheetChrome(iso: String, calSystem: String, onClose: () -> Unit, modifier: Modifier = Modifier, body: @Composable () -> Unit) {
    com.dashtan.nativeapp.ui.theme.DashtanDaySheetTheme {
        // The app theme's text colour (Ink in light) must not leak in: everything here is on black.
        androidx.compose.runtime.CompositionLocalProvider(
            androidx.compose.material3.LocalContentColor provides com.dashtan.nativeapp.ui.theme.DashtanTheme.colors.text) {
            // The sheet's window hands its first focus to the first focusable node. In touch mode the
            // rows are not focusable but the note's text field is, so the note opened focused (red edge,
            // and the keyboard on a phone). The PWA focuses nothing on open: the chrome takes it instead.
            Column(modifier.background(Color.Black).focusable()) {
                DaySheetHeader(iso, calSystem, onClose)
                Column(Modifier.verticalScroll(rememberScrollState()).padding(horizontal = SHEET_BODY_PADDING_DP.dp).padding(bottom = 18.dp)) {
                    body()
                }
            }
        }
    }
}

/** Everything the day sheet reads and writes. */
data class DaySheetRequest(
    val iso: String,
    val entry: DayEntry,
    val analysis: CycleEngine.AnalyzeResult,
    val profile: UserProfile?,
    val trackingGoal: String,
    val drspEnabled: Boolean,
    val enabledSymptoms: Set<String>?,
    val calSystem: String,
    val isDecoy: Boolean,
    val onLog: (DayEntry) -> Unit,
    val onEmergencyContraception: (String?) -> Unit,
    val onMissedDoseToggle: () -> Unit,
    /** BleedClassificationCard's answer (`notPeriod` or `isPeriod`) on the episode's first day, not this one. */
    val onBleedAnswer: (BleedAnswer) -> Unit = {},
    /** The fast log's setup footer: closes the sheet and opens «پروفایل من». */
    val onOpenProfile: () -> Unit = {},
    /** App.jsx seenTours: retires the fast log's setup footer once she has logged through the fast log. */
    val seenTours: Set<String> = emptySet(),
    /** Called after a log made through the fast log while its setup footer shows (FastLog.jsx `onUsed`). */
    val onFastLogUsed: () -> Unit = {},
)

@Composable
fun DaySheet(r: DaySheetRequest) {
    val entry = r.entry
    val analysis = r.analysis
    val catalog = AppContent.catalog(LocalContext.current)
    val guides = rememberDayGuides()
    val forecast = remember(analysis, r.iso, entry) { ForecastAndProfile.dayForecast(analysis, r.iso, entry) }
    val order = remember(r.profile, analysis.contraceptionActive, forecast) {
        ForecastAndProfile.orderDayTabs(profile = r.profile, hasContraception = analysis.contraceptionActive, forecast = forecast)
    }
    var active by rememberSaveable(r.iso) { mutableStateOf<String?>(null) }
    // DRSP item to land on when a DRSP-lit symptom chip's sheet sends her to the rating (PWA 072111db).
    // Cleared by every other way of opening a row, so opening the energy row by hand starts the form at
    // its first screen as it always has.
    var drspFocusN by rememberSaveable(r.iso) { mutableStateOf<Int?>(null) }
    val openDrspFor: (String) -> Unit = { sid -> drspFocusN = catalog.symptoms.drspIdToN[sid]; active = "energy" }
    // Every row is shown (2026-11-18, as the PWA): the profile orders the rows and no longer hides any behind «بیشتر».
    val shown = order.order
    val pool = remember(entry, catalog) { DayLog.poolSymptoms(entry, catalog) }
    val episode = remember(analysis, r.iso) { BleedClassification.episodeOn(r.iso, analysis.bleedEpisodes) }

    // The PWA's rows (index.css `.day-row`): chevron, glyph, label, then the logged dot right after
    // the label. The open row keeps its chevron pointing down, drops its glyph and turns signal-
    // coloured.
    // `.day-rows` stacks its rows with no gap: each `.day-row` is 54dp on its own (2dp a row here added up).
    Column {
        // FastLog.jsx, on TODAY only: the controls ranked for her, above the rows; absent when none rank.
        if (r.iso == DateCore.todayISO()) FastLogPanel(FastLogPanelRequest(r, pool, catalog, onOpenRow = { drspFocusN = null; active = it }))
        // `.day-rows`: one named group of rows (role="group", not a tablist: a panel opens between them).
        val rowsLabel = tr("dayEditor.tablist.ariaLabel")
        Column(Modifier.semantics { contentDescription = rowsLabel }) {
        shown.forEach { id ->
            val open = active == id
            val labelKey = catalog.dayRows.first { it.id == id }.labelKey
            val logged = DayLog.sectionLogged(id, entry)
            val loggedAria = tr("dayEditor.rows.loggedAriaLabel")
            Column(Modifier.fillMaxWidth()) {
                DayRow(onClick = { drspFocusN = null; active = if (open) null else id },
                    stateText = if (open) "expanded" else "collapsed", open = open) {
                    if (!open) DIcon(ROW_ICON[id] ?: "dots", 24.dp)
                    Text(tr(labelKey), fontSize = 14.sp, fontWeight = FontWeight.Bold)
                    if (logged) Box(Modifier.offset(x = (-4).dp).size(8.dp).clip(CircleShape)
                        .background(com.dashtan.nativeapp.ui.theme.DashtanTheme.colors.signal).semantics { contentDescription = loggedAria })
                }
                // index.css `.day-row-panel`: no side inset of its own, 22px under it.
                // Closed guide cards in a panel are drawn as hint lines (LocalGuideAsHint).
                if (open) Column(Modifier.padding(bottom = 22.dp)) {
                    androidx.compose.runtime.CompositionLocalProvider(LocalGuideAsHint provides true) {
                        when (id) {
                            "bleed" -> BleedPanel(r, episode, guides)
                            "clinical" -> ClinicalPanel(r, guides)
                            "discharge" -> DischargePanel(r, pool, guides)
                            "energy" -> EnergyPanel(r, drspFocusN)
                            "symptoms" -> SymptomsPanel(r, pool, guides, openDrspFor)
                            "sex" -> SexPanel(r, pool, guides)
                        }
                    }
                }
            }
        }
        }
        NoteBox(r.iso, entry, r.onLog)
    }
}

/**
 * One `.day-row`: 54dp tall, the chevron (always pointing down) at the frame's start inset, ~31dp to
 * the glyph and 14dp between glyph and label. [open] turns label and chevron signal-coloured
 * (`.day-row.is-open`).
 */
@Composable
private fun DayRow(
    onClick: () -> Unit, stateText: String?, open: Boolean,
    content: @Composable androidx.compose.foundation.layout.RowScope.() -> Unit,
) {
    val c = com.dashtan.nativeapp.ui.theme.DashtanTheme.colors
    val tint = if (open) c.signalText else c.text
    // The row is a <button> on the PWA, so its label sits on `line-height:normal` (cssButtonLine).
    androidx.compose.runtime.CompositionLocalProvider(androidx.compose.material3.LocalContentColor provides tint,
        androidx.compose.material3.LocalTextStyle provides cssButtonLine(androidx.compose.material3.LocalTextStyle.current.fontSize)) {
        Row(
            modifier = Modifier.fillMaxWidth().heightIn(min = 54.dp)
                .clickable(onClick = onClick)
                .padding(start = sheetInsets().rowStart, top = 4.dp, bottom = 4.dp)
                .semantics {
                    if (stateText != null) stateDescription = stateText
                },
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Box(Modifier.padding(end = 17.dp)) { DIcon("chevron_down", 22.dp) }
            content()
        }
    }
}

/** FlowPicker: the levels, and its hint under them (the hint is part of the picker, so the fast log has it too); a second tap on the active one clears it. */
@Composable
internal fun FlowControl(e: DayEntry, onLog: (DayEntry) -> Unit) {
    val catalog = AppContent.catalog(LocalContext.current)
    GlyphBand(catalog.flowLevels.map { f ->
        BandItem(f.v, tr(f.labelKey), e.flow == f.v, { onLog(DayLog.toggleFlow(e, f.v)) }, iconPicture("flow_drop_${f.level}", 24.dp))
    }, groupLabel = tr("flowPicker.group.ariaLabel"))
    SheetHintLine(tr("flowPicker.hint.text"))
}

@Composable
private fun BleedPanel(r: DaySheetRequest, episode: CycleEngine.BleedEpisode?, guides: DayGuides.Content?) {
    val e = r.entry
    FlowControl(e, r.onLog)
    // When SHE said spotting and the engine agrees, neither card explains her own call back to her. PBAC
    // still shows while counts already exist for the day (they must stay reachable).
    val selfDeclaredSpotting = e.flow == "spotting" && episode?.classification != "period"
    val hasPbac = CycleEngine.pbacDayScore(e.pbac) > 0
    if (episode != null && BleedClassification.shows(e.flow, episode)) BleedClassificationCard(r.iso, episode, r.onBleedAnswer)
    if (e.flow != null && (!selfDeclaredSpotting || hasPbac)) PbacCard(e, episode, r.onLog)
    guides?.let { SelfCheckCard(SelfCheck.BLEED, it.bleedSelfCheck) }
}

@Composable
private fun ClinicalPanel(r: DaySheetRequest, guides: DayGuides.Content?) {
    val e = r.entry
    val catalog = AppContent.catalog(LocalContext.current)
    // `.clin-bbt`: thermometer, its two lines, the input pill at the far end.
    val insets = sheetInsets()
    val c = com.dashtan.nativeapp.ui.theme.DashtanTheme.colors
    Row(Modifier.fillMaxWidth().padding(top = 22.dp, start = insets.pillStart, end = insets.pillEnd),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        DIcon("sec_temp", 26.dp)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(tr("dayEditor.clinical.bbtLabel"), fontWeight = FontWeight.Bold, fontSize = 11.sp, lineHeight = 16.5.sp)
            Text(tr("dayEditor.clinical.bbtHint"), fontSize = 11.sp, lineHeight = 16.5.sp, color = c.textDim)
        }
        BbtField(e, r.onLog)
    }
    ClinDivider()
    SheetPillGrid(catalog.disturbances.map { Glyph(it.id, tr(it.labelKey), "disturbance_${it.id}") },
        isOn = { it in e.disturbances }, onTap = { r.onLog(DayLog.toggleDisturbance(e, it)) },
        groupLabel = tr("dayEditor.clinical.disturbancesTitle"))
    SheetHintLine(tr("dayEditor.clinical.disturbancesHint"))
    guides?.let { BbtGuideCard(it.bbtGuide) }
    // LhPicker: title and subtitle on one line, then the strip.
    Row(Modifier.fillMaxWidth().padding(top = 18.dp, bottom = 8.dp), verticalAlignment = Alignment.Bottom) {
        Text(tr("lhPicker.card.title"), fontSize = 12.sp, fontWeight = FontWeight.Medium, modifier = Modifier.weight(1f))
        Text(tr("lhPicker.card.subtitle"), fontSize = 12.sp, color = c.textDim)
    }
    LhControl(e, r.onLog)
    guides?.let { FeverGuideCard(it.feverTssGuide) }
}

/**
 * BBTField: buffers while she types; saves on Done, on focus loss and when it leaves the screen.
 * What is stored and which warning shows is [BbtEntry] (the PWA's src/bbtEntry.js); the warning
 * follows the text live, as the PWA's does.
 */
@Composable
internal fun BbtField(e: DayEntry, onLog: (DayEntry) -> Unit) {
    val latest by rememberUpdatedState(e)
    var bbtText by remember(e.bbt) { mutableStateOf(e.bbt?.let { BbtEntry.display(it.toString()) } ?: "") }
    // A text the field does not save commits nothing, so the stored value is the one from before the edit.
    fun commitBbt() {
        val f = BbtEntry.fieldState(bbtText)
        if (f.saves && f.value != latest.bbt) onLog(latest.copy(bbt = f.value))
    }
    DisposableEffect(Unit) { onDispose { commitBbt() } }
    val warnKey = BbtEntry.fieldState(bbtText).warnKey
    // BBTField's column: the input, then its warning (12px, --warning, at most 150px; the PWA's
    // text-align is the PHYSICAL right, so TextAlign.Right, not End, which is left in RTL).
    val c = com.dashtan.nativeapp.ui.theme.DashtanTheme.colors
    Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        // `.clin-bbt .bbt-input`: an 82×33 outlined pill.
        androidx.compose.foundation.text.BasicTextField(
            value = bbtText, onValueChange = { bbtText = it }, singleLine = true,
            textStyle = androidx.compose.ui.text.TextStyle(color = c.text, fontSize = 14.sp, textAlign = androidx.compose.ui.text.style.TextAlign.Center),
            cursorBrush = androidx.compose.ui.graphics.SolidColor(c.signal),
            decorationBox = { inner -> Box(contentAlignment = Alignment.Center) {
                if (bbtText.isEmpty()) Text(BbtEntry.display("36.45"), fontSize = 14.sp, color = c.textDim)
                inner()
            } },
            modifier = Modifier.width(82.dp).heightIn(min = 33.dp)
                .border(1.dp, c.text, RoundedCornerShape(12.dp)).padding(horizontal = 8.dp, vertical = 7.dp)
                .onFocusChanged { if (!it.isFocused) commitBbt() },
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal, imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = { commitBbt() })
        )
        if (warnKey != null) Text(tr(warnKey), fontSize = 12.sp, lineHeight = 19.2.sp, color = c.signalText,
            textAlign = androidx.compose.ui.text.style.TextAlign.Right, modifier = Modifier.widthIn(max = 150.dp))
    }
}

/** LhPicker's strip; a second tap clears. */
@Composable
internal fun LhControl(e: DayEntry, onLog: (DayEntry) -> Unit) {
    val catalog = AppContent.catalog(LocalContext.current)
    SegToggle(catalog.lhResults.map { Glyph(it.v, tr(it.labelKey), null) }, isOn = { e.lh == it }, onTap = { onLog(DayLog.toggleLh(e, it)) },
        groupLabel = tr("lhPicker.card.groupAriaLabel"))
    // LhPicker's status line under the strip.
    val c = com.dashtan.nativeapp.ui.theme.DashtanTheme.colors
    Text(tr(when (e.lh) { "negative" -> "lhPicker.status.negative"; "positive" -> "lhPicker.status.positive"; "peak" -> "lhPicker.status.peak"; else -> "lhPicker.status.empty" }),
        fontSize = 12.sp, color = if (e.lh == "positive" || e.lh == "peak") c.signal else c.textDim,
        textAlign = androidx.compose.ui.text.style.TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(top = 8.dp))
}

/** MucusPicker: the glyphs, and the chosen one's description. [dayKey] re-folds the confounders hint per day. */
@Composable
internal fun MucusControl(e: DayEntry, dayKey: String, onLog: (DayEntry) -> Unit) {
    val catalog = AppContent.catalog(LocalContext.current)
    GlyphBand(catalog.mucusTypes.map { m ->
        BandItem(m.id, tr(m.labelKey), e.mucus == m.id, { onLog(DayLog.toggleMucus(e, m.id)) }, iconPicture("mucus_${m.id}", 29.dp))
    }, groupLabel = tr("mucusPicker.card.title"))
    // The chosen type's own description once one is picked, the general prompt before that.
    SheetHintLine(tr(catalog.mucusTypes.firstOrNull { it.id == e.mucus }?.descKey ?: "mucusPicker.card.subtitle"))
    // The charting-error note, folded behind a neutral line (worklist 2026-12-05 item 8, components.jsx): «منی» and
    // «رابطه» are not in plain view every day. Folded again on every day, as the PWA's effect on `iso` does.
    var confoundersOpen by rememberSaveable(dayKey) { mutableStateOf(false) }
    if (confoundersOpen) SheetHintLine(tr("mucusPicker.card.confounders"))
    else CollapsedCardRow(tr("mucusPicker.card.confoundersToggle"), top = 22.dp) { confoundersOpen = true }
}

@Composable
private fun DischargePanel(r: DaySheetRequest, pool: DayLog.Pool, guides: DayGuides.Content?) {
    val e = r.entry
    val catalog = AppContent.catalog(LocalContext.current)
    MucusControl(e, r.iso, r.onLog)
    // «ظاهر» over colour swatches, «بو» over the smell faces, each with its hint line.
    GlyphGroupTitle(tr("discharge.label.consistency"))
    GlyphBand(catalog.discharge.consistency.map { o ->
        val on = e.discharge?.consistency == o.id
        BandItem(o.id, tr(o.labelKey), on, { r.onLog(DayLog.toggleDischarge(e, "consistency", o.id)) }) { DischargeSwatch(o.id, on) }
    }, groupLabel = tr("discharge.aria.consistency"), top = 16.dp)
    SheetHintLine(tr("discharge.card.subtitle"))
    GlyphGroupTitle(tr("discharge.label.odor"))
    GlyphBand(catalog.discharge.odor.map { o ->
        BandItem(o.id, tr(o.labelKey), e.discharge?.odor == o.id, { r.onLog(DayLog.toggleDischarge(e, "odor", o.id)) }, iconPicture("smell_${o.id}", 24.dp))
    }, groupLabel = tr("discharge.aria.odor"), top = 16.dp)
    SheetHintLine(tr("discharge.card.footnote"))
    val mirror = DayLog.vaginalMirror(catalog, r.trackingGoal, e, r.enabledSymptoms, pool.selected)
    if (mirror.isNotEmpty()) {
        GlyphGroupTitle(tr("dayEditor.discharge.mirrorTitle"))
        SymptomPills(listOf(mirror), e, catalog, pool, r.onLog)
    }
    guides?.let { SelfCheckCard(SelfCheck.DISCHARGE, it.dischargeSelfCheck) }
}

@Composable
internal fun EnergyControl(e: DayEntry, onLog: (DayEntry) -> Unit) {
    val catalog = AppContent.catalog(LocalContext.current)
    GlyphBand(catalog.energyLevels.map { l ->
        BandItem(l.v.toString(), tr(l.labelKey), e.energy == l.v, { onLog(DayLog.toggleEnergy(e, l.v)) }, iconPicture("energy_face_${l.v}", 24.dp))
    }, groupLabel = tr("dayTab.label.energy"))
}

@Composable
private fun EnergyPanel(r: DaySheetRequest, drspFocusN: Int?) {
    EnergyControl(r.entry, r.onLog)
    if (r.drspEnabled) DrspCard(r.entry, AppContent.catalog(LocalContext.current), r.onLog, drspFocusN)
}


/**
 * DrspCard, as components.jsx draws it (ported in full 2026-11-24; before, Android showed each item's short
 * label over six bare digits). The placement notice first (clinician-reviewed 2026-07-27: words unchanged).
 * Screen 1: the core items, «+ ثبت جزئیات بیشتر» to show screen 2's items in place, «ادامه» to screen 2.
 * Screens 2..last: «قبلی» / «بعدی». Each item asks its full DRSP question and labels every point of the
 * scale; a second tap on the same point clears it. Saves on every tap.
 * [focusN] (PWA 072111db): opened from a DRSP-lit symptom chip, so start on that item's screen and scroll
 * to it. The card is composed fresh whenever the energy row opens, so the initial value is enough.
 */
@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class) // BringIntoViewRequester, as ContentScreens' WikiRows
@Composable
private fun DrspCard(e: DayEntry, catalog: Catalog, onLog: (DayEntry) -> Unit, focusN: Int? = null) {
    var screen by rememberSaveable { androidx.compose.runtime.mutableIntStateOf(DayLog.drspFocusScreen(catalog, focusN)) }
    val focusRequester = remember { androidx.compose.foundation.relocation.BringIntoViewRequester() }
    // One frame first: until the row is laid out there is nothing to bring into view.
    if (focusN != null) androidx.compose.runtime.LaunchedEffect(focusN) {
        androidx.compose.runtime.withFrameNanos { }
        runCatching { focusRequester.bringIntoView() }
    }
    var showAll by rememberSaveable { mutableStateOf(false) }
    val last = catalog.drspItems.maxOfOrNull { it.screen } ?: 1
    val c = com.dashtan.nativeapp.ui.theme.DashtanTheme.colors
    fun rate(n: Int, v: Int) {
        val next = e.drsp.toMutableMap()
        if (next[n] == v) next.remove(n) else next[n] = v
        onLog(e.copy(drsp = next))
    }
    @Composable fun section(titleKey: String, s: Int, first: Boolean) {
        Text(tr(titleKey), fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.SemiBold, color = c.text,
            modifier = Modifier.padding(top = if (first) 0.dp else 16.dp, bottom = 4.dp))
        catalog.drspItems.filter { it.screen == s }.forEach { item ->
            val focus = if (item.n == focusN) Modifier.bringIntoViewRequester(focusRequester) else Modifier
            Box(focus) { DrspItemRow(item, catalog.drspScale, e.drsp[item.n]) { rate(item.n, it) } }
        }
    }
    Column(Modifier.fillMaxWidth().padding(top = 14.dp)) {
        DrspPlacementNotice()
        if (screen == 1) {
            section("drsp.card.screenTitle.core", 1, first = true)
            if (!showAll) {
                val shape = RoundedCornerShape(DashtanDimens.rSm)
                Text(tr("drsp.card.moreDetailsButton"), fontSize = DashtanDimens.fsSm, color = c.textDim, textAlign = TextAlign.Center,
                    modifier = Modifier.padding(top = 8.dp).fillMaxWidth().clip(shape)
                        .drawBehind {
                            drawRoundRect(c.line, cornerRadius = androidx.compose.ui.geometry.CornerRadius(DashtanDimens.rSm.toPx()),
                                style = androidx.compose.ui.graphics.drawscope.Stroke(1.dp.toPx(),
                                    pathEffect = androidx.compose.ui.graphics.PathEffect.dashPathEffect(floatArrayOf(6f, 4f))))
                        }
                        .clickable { showAll = true }.padding(10.dp))
            } else {
                section("drsp.card.screenTitle.screen2", 2, first = false)
            }
            DrspFooter { PwaButton(tr("drsp.card.continueButton"), null, BtnKind.Signal, modifier = Modifier.weight(1f)) { screen = 2; showAll = false } }
        } else {
            section("drsp.card.screenTitle.screen$screen", screen, first = true)
            DrspFooter {
                PwaButton(tr("drsp.card.prevButton"), null, BtnKind.Ghost, modifier = Modifier.weight(1f)) { screen-- }
                if (screen < last) PwaButton(tr("drsp.card.nextButton"), null, BtnKind.Signal, modifier = Modifier.weight(1f)) { screen++ }
            }
        }
    }
}

/** `.drsp-placement-notice`: dim 12px on surface-2, the title and the emphasised phrase bold in the text colour. */
@Composable
private fun DrspPlacementNotice() {
    val c = com.dashtan.nativeapp.ui.theme.DashtanTheme.colors
    val title = tr("drsp.card.placementTitle")
    val body = tr("drsp.card.placementBody").split("{emphasis}")
    val emphasis = tr("drsp.card.placementEmphasis")
    val strong = androidx.compose.ui.text.SpanStyle(fontWeight = FontWeight.Bold, color = c.text)
    val shape = RoundedCornerShape(DashtanDimens.rSm)
    Text(androidx.compose.ui.text.buildAnnotatedString {
        pushStyle(strong); append(title); pop()
        append("\n"); append(body[0])
        if (body.size > 1) { pushStyle(strong); append(emphasis); pop(); append(body[1]) }
    }, fontSize = DashtanDimens.fsSm, lineHeight = 20.4.sp, color = c.textDim,
        modifier = Modifier.padding(bottom = 16.dp).fillMaxWidth().clip(shape).background(c.surface2).border(1.dp, c.line, shape)
            .padding(horizontal = 12.dp, vertical = 10.dp))
}

/** `.drsp-footer`: a rule, then the buttons sharing the width 8dp apart. */
@Composable
private fun DrspFooter(content: @Composable androidx.compose.foundation.layout.RowScope.() -> Unit) {
    val line = com.dashtan.nativeapp.ui.theme.DashtanTheme.colors.line
    Row(Modifier.fillMaxWidth().padding(top = 18.dp).drawBehind { drawLine(line, Offset(0f, 0f), Offset(size.width, 0f), 1.dp.toPx()) }
        .padding(top = 14.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), content = content)
}

/**
 * DrspItemRow: the item's DRSP question, then one segment per scale point (its number and word; spoken
 * «word — gloss»). `.drsp-seg` is `direction:rtl` in every locale, so 1 sits at the right.
 */
@Composable
private fun DrspItemRow(item: Catalog.DrspItem, scale: List<Catalog.DrspScale>, current: Int?, onPick: (Int) -> Unit) {
    val c = com.dashtan.nativeapp.ui.theme.DashtanTheme.colors
    val group = tr(item.labelKey)
    Column(Modifier.padding(bottom = 18.dp)) {
        // promptKey / glossKey are optional in the catalog: fall back to the label / the bare word.
        Text(tr(item.promptKey ?: item.labelKey), fontSize = DashtanDimens.fsSm, lineHeight = 19.8.sp, color = c.text, modifier = Modifier.padding(bottom = 8.dp))
        CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
            Row(Modifier.fillMaxWidth().semantics { contentDescription = group }, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                scale.forEach { s ->
                    val on = current == s.v
                    val label = tr(s.labelKey)
                    val spoken = s.glossKey?.let { "$label — ${tr(it)}" } ?: label
                    val ink = if (on) c.signalOnSoft else c.textDim
                    val shape = RoundedCornerShape(6.dp)
                    Column(Modifier.weight(1f).heightIn(min = 52.dp).clip(shape).background(if (on) c.signalSoft else c.surface2)
                        .border(1.dp, if (on) c.signal else c.line, shape)
                        .semantics { contentDescription = spoken; selected = on }
                        .clickable { onPick(s.v) }.padding(horizontal = 2.dp, vertical = 6.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(2.dp, Alignment.CenterVertically)) {
                        Text(LocaleDigits.toLocaleDigits(s.v), fontSize = DashtanDimens.fsXs, fontWeight = if (on) FontWeight.Bold else FontWeight.SemiBold, color = ink)
                        Text(label, fontSize = 9.sp, lineHeight = 10.8.sp, textAlign = TextAlign.Center,
                            fontWeight = if (on) FontWeight.Bold else FontWeight.Normal, color = ink)
                    }
                }
            }
        }
    }
}

/**
 * The symptoms row's DRSP awareness (GranularSymptomGrid's `fromDrsp`/`tapped`/`onOpenDrsp`, PWA 072111db).
 * [onOpen] is null while the DRSP form is switched off: the sheet then says how to turn it on, with no button.
 */
internal class DrspChips(val onOpen: ((String) -> Unit)?)

@Composable
internal fun SymptomPills(blocks: List<List<Catalog.Item>>, e: DayEntry, catalog: Catalog, pool: DayLog.Pool, onLog: (DayEntry) -> Unit,
                          light: Boolean = false, drsp: DrspChips? = null) {
    var editing by remember { mutableStateOf<Catalog.Item?>(null) }
    var lastTapped by remember { mutableStateOf<String?>(null) }
    val items = blocks.flatten()
    // `.symptom-group`: blocks 23dp apart.
    blocks.forEachIndexed { idx, block ->
        // GranularSymptomGrid's pills speak a selected symptom's level («(متوسط)»), unseen; 2 when unrecorded, as there.
        SheetPillGrid(block.map {
            // A chip lit only by her DRSP rating (PWA 072111db): dashed, and spoken as coming from the form.
            val drspOnly = drsp != null && it.id in pool.selected && DayLog.drspOnly(pool, it.id)
            Glyph(it.id, tr(it.labelKey), "symptom_${it.id}",
                state = if (it.id in pool.selected) tr("symptom.severity.${pool.levels[it.id] ?: 2}") else null,
                dashed = drspOnly, aria = if (drspOnly) tr("granularSymptomGrid.chip.drspAria", "name" to tr(it.labelKey)) else null)
        },
            light = light, top = if (idx == 0) 20.dp else 23.dp,
            isOn = { it in pool.selected },
            onTap = { id ->
                lastTapped = id
                // GranularSymptomGrid: first tap logs at the moderate level, a second opens the level picker.
                if (id !in pool.selected) onLog(DayLog.setSymptomLevel(e, id, 2, catalog)) else editing = items.first { it.id == id }
            })
    }
    // One card under the whole grid, never between rows (a card there would move the next chip).
    DayLog.contextSymptomId(lastTapped, pool.selected, catalog)?.let { sid ->
        key(sid) { SymptomContextCard(sid, catalog.symptomContext.getValue(sid), items.firstOrNull { it.id == sid }?.labelKey?.let { tr(it) }) }
    }
    // GranularSymptomGrid's level drawer (2026-11-15: was a Material AlertDialog): the title, the hint, the
    // three levels as a .seg-toggle 24dp above the two actions, «حذف» (.btn-danger) and «بستن» (.btn-quiet).
    // Only the symptoms row knows the DRSP source (as the PWA, where only that grid gets `fromDrsp`).
    val sheet = editing?.let { if (drsp == null) DayLog.SymptomSheet.LEVELS else DayLog.symptomSheet(pool, it.id, drsp.onOpen != null) }
    editing?.takeIf { sheet == DayLog.SymptomSheet.DRSP_LINK || sheet == DayLog.SymptomSheet.DRSP_OFF }?.let { item ->
        // A chip lit only by the DRSP rating: no levels and no delete (it removed nothing, the reported bug).
        // The sheet names the form and, while the form is on, opens it on this item. Never edits `drsp`.
        val title = tr("granularSymptomGrid.drawer.drspTitle", "name" to tr(item.labelKey))
        PwaDrawer(title, onDismiss = { editing = null }) {
            DrawerTitle(title)
            DrawerSub(tr(if (sheet == DayLog.SymptomSheet.DRSP_LINK) "granularSymptomGrid.drawer.drspBody" else "granularSymptomGrid.drawer.drspBodyOff"), bottom = 20.dp)
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                drsp?.onOpen?.let { open ->
                    PwaButton(tr("granularSymptomGrid.drawer.openDrspButton"), null, BtnKind.Signal, modifier = Modifier.weight(1f)) {
                        editing = null; open(item.id)
                    }
                }
                PwaButton(tr("granularSymptomGrid.drawer.closeButton"), null, BtnKind.Quiet, modifier = Modifier.weight(1f)) { editing = null }
            }
        }
    }
    editing?.takeIf { sheet == DayLog.SymptomSheet.LEVELS || sheet == DayLog.SymptomSheet.LEVELS_DRSP_NOTE }?.let { item ->
        PwaDrawer(tr("granularSymptomGrid.drawer.title", "name" to tr(item.labelKey)), onDismiss = { editing = null }) {
            DrawerTitle(tr("granularSymptomGrid.drawer.title", "name" to tr(item.labelKey)))
            DrawerSub(tr("granularSymptomGrid.drawer.subtitle"), bottom = 20.dp)
            // Tapped AND DRSP-rated: deleting here clears her tap and the rating keeps the chip lit. Say so first.
            if (sheet == DayLog.SymptomSheet.LEVELS_DRSP_NOTE) DrawerSub(tr("granularSymptomGrid.drawer.drspAlsoNote"), bottom = 20.dp)
            val levels = listOf(1 to "granularSymptomGrid.level.mild", 2 to "granularSymptomGrid.level.moderate", 3 to "granularSymptomGrid.level.severe")
            SegToggle(levels.map { (lvl, key) -> Glyph(lvl.toString(), tr(key), null) }, isOn = { it == (pool.levels[item.id] ?: 2).toString() },
                onTap = { onLog(DayLog.setSymptomLevel(e, item.id, it.toInt(), catalog)); editing = null })
            Spacer(Modifier.height(24.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                PwaButton(tr("granularSymptomGrid.drawer.deleteButton"), null, BtnKind.Danger, modifier = Modifier.weight(1f)) {
                    onLog(DayLog.setSymptomLevel(e, item.id, 0, catalog)); editing = null
                }
                PwaButton(tr("granularSymptomGrid.drawer.closeButton"), null, BtnKind.Quiet, modifier = Modifier.weight(1f)) { editing = null }
            }
        }
    }
}


/**
 * components.jsx SymptomContextCard: "is this normal?" for the symptom she logged, with the
 * "when to see a doctor" line behind «بیشتر». The words are the PWA's reviewed keys, unchanged.
 */
@Composable
private fun SymptomContextCard(sid: String, ctx: Catalog.SymptomContext, name: String?) {
    val c = com.dashtan.nativeapp.ui.theme.DashtanTheme.colors
    var expanded by remember { mutableStateOf(false) }
    val shape = RoundedCornerShape(8.dp)
    Column(Modifier.padding(top = 10.dp).fillMaxWidth().clip(shape).background(c.surface2).border(1.dp, c.line, shape)
        .padding(horizontal = 13.dp, vertical = 11.dp)) { // 12/10 + the 1px border
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            DIcon("context_question", 14.dp, tint = c.textDim)
            Text(if (name != null) tr("symptomContextCard.header.namedQuestion", "name" to name) else tr("symptomContextCard.header.question"),
                fontSize = 12.sp, lineHeight = 20.4.sp, fontWeight = FontWeight.Medium, color = c.text, modifier = Modifier.weight(1f))
            Text(tr(if (expanded) "symptomContextCard.toggle.less" else "symptomContextCard.toggle.more"), fontSize = 11.sp, color = c.signal,
                modifier = Modifier.clip(RoundedCornerShape(6.dp)).clickable { expanded = !expanded }.padding(horizontal = 4.dp, vertical = 4.dp))
        }
        Text(tr(ctx.normalKey), fontSize = 12.sp, lineHeight = 20.4.sp, color = c.textDim, modifier = Modifier.padding(top = 6.dp))
        if (expanded) {
            HorizontalDivider(Modifier.padding(top = 8.dp), thickness = 1.dp, color = c.line)
            Text(androidx.compose.ui.text.buildAnnotatedString {
                pushStyle(androidx.compose.ui.text.SpanStyle(fontWeight = FontWeight.Bold)); append(tr("symptomContextCard.seeDoctor.label")); pop()
                append(" "); append(tr(ctx.seeDoctorKey))
            }, fontSize = 12.sp, lineHeight = 20.4.sp, color = c.signal, modifier = Modifier.padding(top = 8.dp))
            if (sid in CrisisLineData.SYMPTOMS) CrisisLines(Modifier.padding(top = 10.dp))
        }
    }
}

/** PainCard's note input: `maxLength={80}`. */
private const val PAIN_NOTE_MAX = 80

@Composable
internal fun PainCard(e: DayEntry, onLog: (DayEntry) -> Unit) {
    val p = e.pain ?: PainEntry()
    fun set(n: PainEntry) = onLog(e.copy(pain = if (n == PainEntry()) null else n))
    val c = com.dashtan.nativeapp.ui.theme.DashtanTheme.colors
    val shape = RoundedCornerShape(10.dp)
    Box(Modifier.padding(top = 16.dp).fillMaxWidth().clip(shape).background(c.surface2).border(1.dp, c.line, shape)) {
        Column(Modifier.padding(14.dp)) {
            Row(Modifier.padding(bottom = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(tr("painCard.card.title"), fontSize = 12.sp, fontWeight = FontWeight.Medium, color = c.textDim, modifier = Modifier.weight(1f))
                // PainCard's «پاک کردن» clears the whole entry, the note too (now that the note is on screen).
                if (e.pain != null) Text(tr("painCard.actions.clear"), fontSize = 11.sp, color = c.textDim,
                    modifier = Modifier.clip(RoundedCornerShape(8.dp)).clickable { onLog(e.copy(pain = null)) }.padding(8.dp))
            }
            @Composable fun row(labelKey: String, ids: List<String>, keyPrefix: String, cur: String?, write: (String?) -> PainEntry) {
                Column(Modifier.padding(bottom = 10.dp)) {
                    Text(tr(labelKey), fontSize = 12.sp, color = c.textDim, modifier = Modifier.padding(bottom = 5.dp))
                    SegToggle(ids.map { Glyph(it, I18n.t("$keyPrefix.$it"), null) }, isOn = { cur == it }, onTap = { set(write(if (cur == it) null else it)) })
                }
            }
            row("painCard.side.label", listOf("right", "left", "center", "unsure"), "pain.side", p.side) { p.copy(side = it) }
            row("painCard.location.label", listOf("upper_abdomen", "lower_abdomen", "pelvic", "lower_back"), "pain.location", p.location) { p.copy(location = it) }
            // radiatesToLeg (PWA 2026-11-18, ported 2026-11-24): one on/off button rather than a fifth
            // location, so pelvic pain that also runs down the leg is one entry. Only `true` is stored.
            // The see-a-doctor note shows only once she has marked it (`.notif-desc`, 6px above, 1.8).
            Column(Modifier.padding(bottom = 10.dp)) {
                val leg = p.radiatesToLeg == true
                SegToggle(listOf(Glyph("radiatesToLeg", tr("painCard.radiatesToLeg.label"), null)), isOn = { leg },
                    onTap = { set(p.copy(radiatesToLeg = if (leg) null else true)) })
                if (leg) Text(tr("painCard.radiatesToLeg.note"), fontSize = 12.sp, lineHeight = 21.6.sp, color = c.textDim,
                    modifier = Modifier.padding(top = 6.dp))
            }
            row("painCard.severity.label", listOf("1", "2", "3"), "pain.severity", p.severity?.toString()) { p.copy(severity = it?.toInt()) }
            row("painCard.duration.label", listOf("brief", "hours", "all_day"), "pain.duration", p.duration) { p.copy(duration = it) }
            row("painCard.relief.label", listOf("not_taken", "helped", "not_helped"), "pain.relief", p.relief) { p.copy(relief = it) }
            row("painCard.impact.label", listOf("none", "limited", "stopped"), "pain.impact", p.impact) { p.copy(impact = it) }
            // PainCard's optional note: `.field-text` at 13px with 8/12 padding, at most 80 characters.
            Text(tr("painCard.note.label"), fontSize = 12.sp, color = c.textDim, modifier = Modifier.padding(bottom = 5.dp))
            FieldText(p.note ?: "", tr("painCard.note.placeholder"), PAIN_NOTE_MAX, FieldTextStyle.PainNote) { note ->
                set(p.copy(note = note.ifEmpty { null }))
            }
        }
    }
}


@Composable
private fun SymptomsPanel(r: DaySheetRequest, pool: DayLog.Pool, guides: DayGuides.Content?, openDrspFor: (String) -> Unit) {
    val catalog = AppContent.catalog(LocalContext.current)
    // `.symptom-group`: hairline pills. The link to the rating only while the DRSP form is on (PWA `onOpenDrsp`).
    SymptomPills(DayLog.symptomBlocks(catalog, r.enabledSymptoms, pool.selected), r.entry, catalog, pool, r.onLog, light = true,
        drsp = DrspChips(onOpen = if (r.drspEnabled) openDrspFor else null))
    SheetHintLine(tr("dayEditor.symptoms.subtitle"))
    PainCard(r.entry, r.onLog)
    guides?.let {
        SelfCheckCard(SelfCheck.PAIN, it.painSelfCheck)
        // PainReliefGuide (components.jsx): hidden while pregnant, and without the adult doses for the
        // «اولین پریودم» stage (wikiAudience.js ADOLESCENT_LIFE_STAGES), pre-review H1.1.
        if (!r.analysis.pregnantActive) MedicineGuideCard(it.painReliefGuide, tr("painReliefGuide.trigger.suffix"),
            doseLine = if (r.profile?.lifeStage == "menarche") tr("painReliefGuide.adolescent.doseLine") else null)
    }
}

/** «چطور بود؟» (the three hearts), then protected / unprotected once it happened, and the EC nudge. */
@Composable
internal fun SexControl(e: DayEntry, pool: DayLog.Pool, enabled: Set<String>?, onLog: (DayEntry) -> Unit) {
    val catalog = AppContent.catalog(LocalContext.current)
    val feel = DayLog.feelOptions(e, pool, enabled)
    // `.sex-grid`: a heart at each option's start, filled when chosen.
    SexGrid(feel.map { f ->
        BandItem(f.feel.name, tr(f.labelKey), f.on, { onLog(DayLog.tapFeel(e, f.feel, pool, catalog)) }) { tint ->
            DIcon(if (f.on) "sex_heart_filled" else "sex_heart", 21.dp, tint = tint)
        }
    }, groupLabel = tr("dayEditor.sex.feelTitle"))
    if (e.sex?.happened == true) {
        // `.sex-protection`: two centred pills.
        SheetPillGrid(listOf(Glyph("protected", tr("sexControl.protection.protected"), null), Glyph("unprotected", tr("sexControl.protection.unprotected"), null)),
            isOn = { e.sex.protection == it }, onTap = { onLog(DayLog.toggleProtection(e, it)) }, columns = 2, centred = true, top = 16.dp,
            groupLabel = tr("sexControl.toggle.happened"))
    }
    if (e.sex?.protection == "unprotected") Text(tr("sexControl.ecNudge.label"), fontSize = 12.sp, lineHeight = 21.6.sp,
        color = com.dashtan.nativeapp.ui.theme.DashtanTheme.colors.textDim, textAlign = androidx.compose.ui.text.style.TextAlign.Center,
        modifier = Modifier.fillMaxWidth().padding(top = 12.dp))
}

/** The missed-dose pill, for a method with a dose to miss and not stopped; `labels` = (off, on) keys. */
@Composable
internal fun MissedDoseControl(a: CycleEngine.AnalyzeResult, labels: Pair<String, String>, onToggle: () -> Unit) {
    SheetPillGrid(listOf(Glyph("missed", tr(if (a.missedDoseManuallyActive) labels.second else labels.first), null)),
        isOn = { a.missedDoseManuallyActive }, onTap = { onToggle() }, columns = 1, centred = true, top = 16.dp)
}

@Composable
private fun SexPanel(r: DaySheetRequest, pool: DayLog.Pool, guides: DayGuides.Content?) {
    val a = r.analysis
    val catalog = AppContent.catalog(LocalContext.current)
    GlyphGroupTitle(tr("dayEditor.sex.feelTitle"))
    SexControl(r.entry, pool, r.enabledSymptoms, r.onLog)
    // «قرص اورژانسی»: the capsule beside the title, then the two types as coloured discs.
    Row(Modifier.fillMaxWidth().padding(top = 40.dp, start = sheetInsets().glyphTitle), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        DIcon("ec_pill", 20.dp)
        Text(tr("dayEditor.ec.sectionTitle"), fontSize = 11.sp, fontWeight = FontWeight.Bold)
    }
    SexGrid(catalog.emergencyContraceptionTypes.map { t ->
        val on = a.emergencyContraceptionActive && a.emergencyContraceptionType == t.id
        // The dose on its own line under the drug name (subKey), as the PWA.
        val label = tr(t.labelKey) + (t.subKey?.let { "\n" + tr(it) } ?: "")
        BandItem(t.id, label, on, { r.onEmergencyContraception(if (on) null else t.id) }) { EcDisc(t.id, on) }
    }, groupLabel = tr("dayEditor.ec.groupAriaLabel"))
    val missable = a.contraceptionMethod != null && CycleEngine.hasMissableDose(a.contraceptionMethod) && a.contraceptionStoppedAt == null
    if (missable) {
        MissedDoseControl(a, "contraception.missedDose.toggleButton" to "contraception.missedDose.cancelButton", r.onMissedDoseToggle)
        if (a.missedDoseActive) SheetHintLine(tr("contraception.missedDose.activeNote"))
        if (a.missedDoseActive && !a.missedDoseManuallyActive) SheetHintLine(tr("contraception.missedDose.autoOnlyNote"))
    }
    SheetHintLine(tr(if (a.emergencyContraceptionActive) "dayEditor.ec.activeNote" else "dayEditor.ec.inactiveNote"))
    guides?.let {
        MedicineGuideCard(it.emergencyContraceptionGuide, tr("emergencyContraceptionGuide.trigger.suffix"))
        BirthControlGuideCard(it.birthControlComparisonGuide)
    }
}

/** The always-open note box; saves on Done, on focus loss and when the sheet leaves. */
@Composable
private fun NoteBox(iso: String, e: DayEntry, onLog: (DayEntry) -> Unit) {
    val latest by rememberUpdatedState(e)
    var text by remember(iso) { mutableStateOf(e.notes ?: "") }
    fun flush() { if ((latest.notes ?: "") != text) onLog(latest.copy(notes = text.ifEmpty { null })) }
    DisposableEffect(iso) { onDispose { flush() } }
    val saveAria = tr("dayEditor.notes.saveAriaLabel")
    // `.day-note`: bold title, then a 29dp-radius outlined box with the round save mark at its end.
    val c = com.dashtan.nativeapp.ui.theme.DashtanTheme.colors
    val placeholder = tr("dayEditor.notes.placeholder")
    val noteAria = tr("dayEditor.notes.ariaLabel")
    var focused by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth().padding(top = 22.dp, start = sheetInsets().note, end = sheetInsets().note)) {
        Text(tr("dayEditor.notes.title"), fontSize = 12.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(start = 25.dp, bottom = 14.dp))
        val shape = RoundedCornerShape(29.dp)
        Row(Modifier.fillMaxWidth().heightIn(min = 84.dp).border(1.dp, if (focused) c.signal else c.text, shape)
            .padding(start = 22.dp, end = 26.dp, top = 10.dp, bottom = 10.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            androidx.compose.foundation.text.BasicTextField(
                value = text, onValueChange = { text = it }, minLines = 3,
                textStyle = androidx.compose.ui.text.TextStyle(color = c.text, fontSize = 12.sp, lineHeight = 19.2.sp),
                cursorBrush = androidx.compose.ui.graphics.SolidColor(c.signal),
                modifier = Modifier.weight(1f).onFocusChanged { focused = it.isFocused; if (!it.isFocused) flush() }
                    .semantics { contentDescription = noteAria },
                decorationBox = { inner -> Box { if (text.isEmpty()) Text(placeholder, fontSize = 12.sp, color = c.textDim); inner() } }
            )
            Box(Modifier.size(36.dp).clip(CircleShape).background(c.cta).clickable { flush() }.semantics { contentDescription = saveAria },
                contentAlignment = Alignment.Center) { DIcon("check", 20.dp, tint = c.signal) }
        }
    }
}
