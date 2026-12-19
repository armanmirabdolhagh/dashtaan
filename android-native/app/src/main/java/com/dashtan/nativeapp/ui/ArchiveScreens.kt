package com.dashtan.nativeapp.ui

import com.dashtan.nativeapp.ui.model.SaveGate
import kotlinx.coroutines.launch
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import com.dashtan.nativeapp.ui.model.ArchiveModel
import com.dashtan.nativeapp.ui.model.AttachmentModel
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/** What the doctor and lab pages read, and how they write back. Writes always build on the RAW vault. */
data class ArchiveRequest(
    val vault: VaultState,
    val isDecoy: Boolean,
    val analysis: CycleEngine.AnalyzeResult,
    val onReplaceVault: (VaultState) -> Unit,
    val onPing: (String) -> Unit,
)

private fun ArchiveRequest.write(passthrough: String?) = onReplaceVault(vault.copy(backupPassthroughJson = passthrough))

/**
 * «پزشک» (tabs/DoctorPage.jsx): two sub-pages — her doctors (add, search, call, remove; the suggested
 * list marked «پیشنهادی» and shown only in Persian) and her visits (date, doctor, notes, an optional
 * photo or PDF). Under decoy both lists are empty ([ArchiveModel.visible]); adding still writes to the
 * real lists, never over them.
 */
@Composable
fun DoctorScreen(req: ArchiveRequest) {
    var sub by remember { mutableStateOf("doctors") }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = DashtanDimens.gutter), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        PageTitle(tr("doctorPage.page.title"), "briefcase")
        // .archive-toolbar: the two sub-tabs, and the «+» that submits whichever form is showing.
        val tabs: @Composable androidx.compose.foundation.layout.RowScope.() -> Unit = {
            Box(Modifier.weight(1f)) {
                ArchiveSubtabs {
                    ArchiveSubtab(tr("doctorPage.subtab.doctors"), sub == "doctors") { sub = "doctors" }
                    ArchiveSubtab(tr("doctorPage.subtab.visits"), sub == "visits") { sub = "visits" }
                }
            }
        }
        if (sub == "doctors") DoctorsPart(req, tabs) else VisitsPart(req, tabs)
        Spacer(Modifier.height(NavClearance))
    }
}

@Composable
private fun DoctorsPart(req: ArchiveRequest, tabs: @Composable androidx.compose.foundation.layout.RowScope.() -> Unit) {
    val c = DashtanTheme.colors
    val ctx = LocalContext.current
    var name by remember { mutableStateOf("") }
    var phone by remember { mutableStateOf(ArchiveModel.DEFAULT_PHONE_PREFIX) }
    var address by remember { mutableStateOf("") }
    var query by remember { mutableStateOf("") }
    val all = ArchiveModel.doctors(req.vault.backupPassthroughJson)
    val visible = ArchiveModel.visibleDoctors(all, ArchiveModel.View(req.isDecoy, I18n.locale))

    fun add() {
        val now = System.currentTimeMillis()
        val next = ArchiveModel.addedDoctor(all, ArchiveModel.NewDoctor(name, phone, address, AttachmentModel.newId(now), now))
        if (next == null) { req.onPing("doctorPage.doctors.validation.nameRequired"); return }
        req.write(ArchiveModel.withDoctors(req.vault.backupPassthroughJson, next))
        name = ""; phone = ArchiveModel.DEFAULT_PHONE_PREFIX; address = ""
        req.onPing("doctorPage.doctors.added")
    }
    ArchiveToolbar(tr("doctorPage.fab.addDoctor"), ::add, tabs)
    PageHeading(tr("doctorPage.doctors.form.title"))
    FieldText(name, { name = it }, tr("doctorPage.doctors.form.namePlaceholder"))
    FieldText(phone, { phone = it }, tr("doctorPage.doctors.form.phonePlaceholder"), FieldTextOptions(keyboard = KeyboardType.Phone, ltrWhenFilled = true))
    FieldText(address, { address = it }, tr("doctorPage.doctors.form.addressPlaceholder"))
    // The list keeps its own CSS margins (head 22/12, search 14, card 12): no page-column gap inside it.
    Column {
        ArchiveListHead("user_circle", tr("doctorPage.doctors.listHead"),
            if (visible.isEmpty()) null else tr("doctorPage.doctors.listCount", "count" to visible.size))
        if (visible.isNotEmpty()) ArchiveSearch(query, { query = it }, tr("doctorPage.doctors.searchPlaceholder"), tr("doctorPage.doctors.searchClearAriaLabel"))
        val shown = ArchiveModel.search(visible, query)
        when {
            visible.isEmpty() -> ArchiveEmpty(tr("doctorPage.doctors.empty"))
            shown.isEmpty() -> ArchiveEmpty(tr("doctorPage.doctors.searchEmpty"))
        }
        shown.forEach { d ->
            // SUGGESTED, never "safe": someone else's recommendation passed on, not a vetting.
            ArchiveDoctorCard(DoctorCard(
                name = d.name,
                badge = if (ArchiveModel.isSuggested(d)) tr("doctorPage.doctors.suggestedBadge") else null,
                phones = if (d.phone.isEmpty()) emptyList() else ArchiveModel.dialable(d.phone),
                phoneSeparator = tr("doctorPage.doctors.phoneSeparator"),
                address = d.address,
                removeAria = I18n.t("doctorPage.doctors.removeAriaLabel", mapOf("name" to d.name)),
            ), onDial = { dial -> runCatching { ctx.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$dial"))) } }) {
                req.write(ArchiveModel.withDoctors(req.vault.backupPassthroughJson, all.filter { it.id != d.id }))
            }
        }
    }
}

@Composable
private fun VisitsPart(req: ArchiveRequest, tabs: @Composable androidx.compose.foundation.layout.RowScope.() -> Unit) {
    val c = DashtanTheme.colors
    val ctx = LocalContext.current
    val cal = req.vault.displayPrefs.calSystem
    val today = DateCore.todayISO()
    var date by remember { mutableStateOf<String?>(today) }
    var doctorId by remember { mutableStateOf<String?>(null) }
    var notes by remember { mutableStateOf("") }
    var expanded by remember { mutableStateOf(setOf<String>()) }
    val picker = rememberAttachmentPicker { req.onPing("doctorPage.visits.attachmentTooLarge") }
    val save = rememberAttachmentSaver()
    val p = req.vault.backupPassthroughJson
    val all = ArchiveModel.visits(p)
    val doctors = ArchiveModel.visibleDoctors(ArchiveModel.doctors(p), ArchiveModel.View(req.isDecoy, I18n.locale))

    // DoctorPage.jsx addVisit: one save at a time, the file written off the main thread, «در حال ذخیره…» meanwhile,
    // and a failed write reported as the PWA's catch does instead of crashing.
    val latest by rememberUpdatedState(req)
    val scope = rememberCoroutineScope()
    var saving by remember { mutableStateOf(false) }
    val gate = remember { SaveGate { saving = it } }
    fun add() {
        if (gate.busy) return
        val d = date
        if (d == null || !DateCore.isValidIsoDate(d)) { req.onPing("doctorPage.visits.validation.invalidDate"); return }
        val file = picker.picked; val doctor = doctorId; val text = notes; val clearFile = picker.clear
        scope.launch {
            gate.run({ latest.onPing("doctorPage.visits.attachmentTooLarge") }) {
                val att = file?.let { writeAttachment(ctx, it) }
                // The archive as it is NOW: a visit removed while the file was being written stays removed.
                val pass = latest.vault.backupPassthroughJson
                val now = System.currentTimeMillis()
                val next = ArchiveModel.addedVisit(ArchiveModel.visits(pass), ArchiveModel.NewVisit(d, doctor, text, att?.id, AttachmentModel.newId(now), now))
                if (next == null) { att?.let { discardAttachment(ctx, it.id) }; return@run }
                latest.write(ArchiveModel.withVisits(att?.let { AttachmentModel.withAdded(pass, it) } ?: pass, next))
                date = today; notes = ""; doctorId = null; clearFile()
                latest.onPing("doctorPage.visits.added")
            }
        }
    }
    ArchiveToolbar(tr("doctorPage.fab.addVisit"), ::add, tabs)
    VisitPrepCard()
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        PageHeading(tr("doctorPage.visits.form.title"))
        DatePicker(date, cal, today, bordered = true) { date = it }
        if (doctors.isNotEmpty()) Row(horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.fillMaxWidth()) {
            // DoctorPage.jsx's <select aria-label>: the chips are one named choice.
            val doctorLabel = tr("doctorPage.visits.form.doctorAriaLabel")
            Column(Modifier.semantics { contentDescription = doctorLabel }, verticalArrangement = Arrangement.spacedBy(6.dp)) {
                PageChip(tr("doctorPage.visits.form.noDoctorOption"), doctorId == null) { doctorId = null }
                doctors.forEach { d -> PageChip(d.name, doctorId == d.id) { doctorId = d.id } }
            }
        }
        Text(tr("doctorPage.visits.form.notesLabel"), fontSize = DashtanDimens.fsSm, color = c.textDim, modifier = Modifier.padding(start = 2.dp, top = 4.dp))
        FieldText(notes, { notes = it }, tr("doctorPage.visits.form.notesPlaceholder"), FieldTextOptions(FieldTone.Notes, minLines = 4))
        PageButton(picker.picked?.name ?: tr("doctorPage.visits.form.attachButton"), primary = true, icon = "paperclip", line = CssBodyLine, onClick = picker.open)
        if (saving) Text(tr("doctorPage.visits.form.saving"), fontSize = DashtanDimens.fsSm, color = c.textDim, modifier = Modifier.padding(start = 2.dp, top = 4.dp))
    }
    PageHeading(tr("doctorPage.visits.listHead"))
    val shown = ArchiveModel.visitsNewestFirst(ArchiveModel.visible(all, req.isDecoy))
    if (shown.isEmpty()) PageText(tr("doctorPage.visits.empty"), dim = true)
    shown.forEach { v ->
        val att = v.attachmentId?.let { AttachmentModel.meta(p, it) }
        val doctorName = doctors.firstOrNull { it.id == v.doctorId }?.name
        PageCard {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(DateText.format(v.date, cal, withYear = true) + (doctorName?.let { " · $it" } ?: ""), Modifier.weight(1f),
                    fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text)
                att?.let { a ->
                    PageIconButton("paperclip", I18n.t("doctorPage.visits.record.downloadAriaLabel",
                        mapOf("name" to a.name.ifEmpty { I18n.t("doctorPage.visits.record.attachmentFallbackName") }))) { save(a) }
                }
                PageIconButton("trash", I18n.t("doctorPage.visits.record.removeAriaLabel")) {
                    req.write(ArchiveModel.withVisits(removeAttachment(ctx, p, v.attachmentId), all.filter { it.id != v.id }))
                }
            }
            if (v.notes.isNotEmpty()) {
                val long = v.notes.length > ArchiveModel.NOTE_PREVIEW_CHARS
                val open = v.id in expanded
                PageText(if (long && !open) v.notes.take(ArchiveModel.NOTE_PREVIEW_CHARS) + "…" else v.notes)
                if (long) Text(tr(if (open) "doctorPage.visits.record.less" else "doctorPage.visits.record.more"), fontSize = DashtanDimens.fsSm,
                    color = c.signalText, modifier = Modifier.clickable(role = Role.Button) { expanded = if (open) expanded - v.id else expanded + v.id })
            }
        }
    }
}

/** components.jsx VisitPrepCard: a GuideCard that opens to six tips for a visit (VISIT_PREP_KEYS). */
@Composable
private fun VisitPrepCard() {
    GuideShell(tr("visitPrep.card.header"), tr("visitPrep.card.title")) {
        GuideBullets(VISIT_PREP_KEYS.map { I18n.t(it) })
    }
}

private val VISIT_PREP_KEYS = listOf(
    "visitPrep.card.tips.report", "visitPrep.card.tips.impact", "visitPrep.card.tips.goal",
    "visitPrep.card.tips.examine", "visitPrep.card.tips.next", "visitPrep.card.tips.second",
)

/**
 * «آزمایش» (tabs/TestsPage.jsx): a test with a date, an optional name and an optional photo or PDF; her
 * history; and the lab values (AMH, FSH) with the hormonal-horizon card, which counts corroborating
 * signals and never reads one number as a diagnosis. Empty under decoy, the lab panel absent.
 */
@Composable
fun TestsScreen(req: ArchiveRequest) {
    val c = DashtanTheme.colors
    val ctx = LocalContext.current
    val cal = req.vault.displayPrefs.calSystem
    val today = DateCore.todayISO()
    var date by remember { mutableStateOf<String?>(today) }
    var label by remember { mutableStateOf("") }
    val picker = rememberAttachmentPicker { req.onPing("testsPage.alert.fileTooLarge") }
    val save = rememberAttachmentSaver()
    val p = req.vault.backupPassthroughJson
    val all = ArchiveModel.tests(p)
    val latest by rememberUpdatedState(req)
    val scope = rememberCoroutineScope()
    var saving by remember { mutableStateOf(false) }
    val gate = remember { SaveGate { saving = it } }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = DashtanDimens.gutter), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        PageTitle(tr("testsPage.header.title"), "microscope")
        // TestsPage.jsx addTest: as VisitsPart's add() — one save at a time, the file off the main thread.
        fun add() {
            if (gate.busy) return
            val d = date
            if (d == null || !DateCore.isValidIsoDate(d)) { req.onPing("testsPage.alert.invalidDate"); return }
            val file = picker.picked; val text = label; val clearFile = picker.clear
            scope.launch {
                gate.run({ latest.onPing("testsPage.alert.fileTooLarge") }) {
                    val att = file?.let { writeAttachment(ctx, it) }
                    val pass = latest.vault.backupPassthroughJson
                    val now = System.currentTimeMillis()
                    val next = ArchiveModel.addedTest(ArchiveModel.tests(pass), ArchiveModel.NewTest(d, text, att?.id, AttachmentModel.newId(now), now))
                    if (next == null) { att?.let { discardAttachment(ctx, it.id) }; return@run }
                    latest.write(ArchiveModel.withTests(att?.let { AttachmentModel.withAdded(pass, it) } ?: pass, next))
                    date = today; label = ""; clearFile()
                    latest.onPing("testsPage.alert.saved")
                }
            }
        }
        ArchiveToolbar(tr("testsPage.fab.addAriaLabel"), ::add) {
            Text(tr("testsPage.header.intro"), Modifier.weight(1f), fontSize = DashtanDimens.fsSm, color = c.textDim, lineHeight = 20.sp)
        }
        PageHeading(tr("testsPage.form.title"))
        DatePicker(date, cal, today, bordered = true) { date = it }
        FieldText(label, { label = it }, tr("testsPage.form.labelPlaceholder"))
        PageButton(picker.picked?.name ?: tr("testsPage.form.attachButton"), primary = true, icon = "paperclip", line = CssBodyLine, onClick = picker.open)
        if (saving) Text(tr("testsPage.form.saving"), fontSize = DashtanDimens.fsSm, color = c.textDim, modifier = Modifier.padding(start = 2.dp, top = 4.dp))
        // .archive-list-head: a folder glyph and the heading.
        Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            DIcon("folder", 16.dp, c.textDim)
            PageHeading(tr("testsPage.history.title"))
        }
        val shown = ArchiveModel.testsNewestFirst(ArchiveModel.visible(all, req.isDecoy))
        if (shown.isEmpty()) Text(tr("testsPage.history.empty"), Modifier.fillMaxWidth().padding(vertical = 24.dp, horizontal = 8.dp),
            fontSize = DashtanDimens.fsSm, color = c.textDim, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
        shown.forEach { t ->
            val att = t.attachmentId?.let { AttachmentModel.meta(p, it) }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(t.label.ifEmpty { I18n.t(ArchiveModel.categoryLabelKey(t.category)) }, fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text)
                    PageText(DateText.format(t.date, cal, withYear = true), dim = true)
                }
                att?.let { a ->
                    PageIconButton("down", I18n.t("testsPage.record.downloadAriaLabel",
                        mapOf("name" to a.name.ifEmpty { I18n.t("testsPage.record.defaultFileName") }))) { save(a) }
                }
                PageIconButton("trash", I18n.t("testsPage.record.deleteAriaLabel")) {
                    req.write(ArchiveModel.withTests(removeAttachment(ctx, p, t.attachmentId), all.filter { it.id != t.id }))
                }
            }
        }
        if (!req.isDecoy) LabsPanel(req)
        Spacer(Modifier.height(NavClearance))
    }
}

/** TestsPage.jsx ClinicalLabsPanel and OvarianHorizonCard, with their inline styles. */
@Composable
private fun LabsPanel(req: ArchiveRequest) {
    val c = DashtanTheme.colors
    val labs = ArchiveModel.labs(req.vault.backupPassthroughJson)
    PageCard { Column {
        // .eyebrow's 16px below, then the disclaimer's 4px: fontSize 11, lineHeight 1.4, dim.
        IconEyebrow("twin", tr("twin.labs.title"))
        Text(tr("twin.labs.disclaimer"), Modifier.padding(top = 20.dp), style = cssLine(DashtanDimens.fsXs, 15.4.sp), color = c.textDim)
        Column(Modifier.padding(top = 12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            listOf(Triple("amh", "twin.labs.amh", "twin.labs.unit.ngml"), Triple("fsh", "twin.labs.fsh", "twin.labs.unit.iul")).forEach { (key, labelKey, unitKey) ->
                val current = if (key == "amh") labs.amh else labs.fsh
                var text by remember(current) { mutableStateOf(current?.let { if (it == Math.floor(it)) it.toLong().toString() else it.toString() } ?: "") }
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(tr(labelKey), Modifier.weight(1f), fontSize = 13.sp, color = c.text)
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        LabInput(text, { v ->
                            text = v
                            ArchiveModel.withLab(req.vault.backupPassthroughJson, key, v)?.let(req::write)
                        }, tr(labelKey))
                        Text(tr(unitKey), Modifier.width(32.dp), fontSize = DashtanDimens.fsXs, color = c.textDim)
                    }
                }
            }
        }
    } }
    val h = ArchiveModel.horizon(labs, req.analysis.regularity, req.analysis.cycleStage)
    // OvarianHorizonCard: --signal-soft in a transition, no fill otherwise.
    PageCard(fill = if (h.isTransition) c.signalSoft else null) { Column {
        // .eyebrow's 16px below and the status's 12px above; the description 4px under it (13px at 1.5, dim).
        IconEyebrow("heart", tr("twin.horizon.title"))
        Text(tr(h.statusKey), Modifier.padding(top = 28.dp), fontSize = 15.sp, fontWeight = FontWeight.Bold, color = c.text)
        Text(tr(h.descKey), Modifier.padding(top = 4.dp), style = cssLine(13.sp, 19.5.sp), color = c.textDim)
    } }
}
