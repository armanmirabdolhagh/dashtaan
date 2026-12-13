package com.dashtan.nativeapp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters
import com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.BreastCheckRecord
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.CoercionSafeStore
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import com.dashtan.nativeapp.ui.model.BreastCheckModel
import com.dashtan.nativeapp.ui.model.NotifSettingsModel
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/** Everything the breast self-check page reads, and the ways it writes back. */
data class BreastCheckRequest(
    /** RAW vault: writes build on it, never on the decoy view. */
    val vault: VaultState,
    val isDecoy: Boolean,
    val analysis: CycleEngine.AnalyzeResult,
    /** displayProfile: DECOY_PROFILE under decoy. */
    val profile: CoercionSafeStore.UserProfile?,
    val onReplaceVault: (VaultState) -> Unit,
    val onPing: (String) -> Unit,
    val onOpenTab: (String) -> Unit,
    val requestNotificationPermission: (onResult: (Boolean) -> Unit) -> Unit,
)

/**
 * The breast self-check page (tabs/BreastCheckPage.jsx): the status card with "as usual" / "something
 * changed", the monthly reminder, the "next step" card after a change, the guide, and her history.
 * The guide's three illustrations are the PWA's own drawings as images (assets/breastcheck, see
 * [BcIllustration]); like the PWA, none is shown under decoy. Under decoy the history shown is empty and nothing hidden can be replaced
 * or deleted ([BreastCheckModel]).
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun BreastCheckScreen(req: BreastCheckRequest) {
    val c = DashtanTheme.colors
    val ctx = LocalContext.current
    val today = DateCore.todayISO()
    val cal = req.vault.displayPrefs.calSystem
    val shown: List<BreastCheckRecord> = if (req.isDecoy) emptyList() else req.vault.breastChecks
    val lang = I18n.baseLanguage(I18n.locale)
    val guide = remember(lang) {
        (AppContent.readAsset(ctx, "content/breastGuide.$lang.json") ?: AppContent.readAsset(ctx, "content/breastGuide.fa.json"))
            ?.let(BreastCheckModel::parseGuide)
    }
    val adolescent = BreastCheckTwinAndImporters.breastCheckAdolescent(req.profile, req.analysis)
    val schedule = BreastCheckTwinAndImporters.breastCheckSchedule(BreastCheckTwinAndImporters.BreastCheckScheduleRequest(
        req.analysis.bleedEpisodes, req.analysis.predictionsSuspended, shown, req.vault.notifSettings.breastCheckSince, today))
    val status = if (adolescent) BreastCheckModel.adolescentStatus() else BreastCheckModel.statusCopy(schedule, cal)
    var formOpen by remember { mutableStateOf(false) }

    fun save(entry: BreastCheckModel.Entry) {
        val now = System.currentTimeMillis()
        req.onReplaceVault(req.vault.copy(breastChecks = BreastCheckModel.added(req.vault.breastChecks,
            BreastCheckModel.AddRequest(entry, today, replaceSameDay = !req.isDecoy, id = BreastCheckModel.newId(now), now = now))))
        formOpen = false
        req.onPing("breastCheck.record.saved")
    }

    // BreastCheckPage.jsx's .bc-page, margin for margin (BreastCheckControls.kt); no uniform gap between blocks.
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = DashtanDimens.gutter).padding(top = 4.dp)) {
        BcTitle(tr("breastCheck.page.title"))
        if (guide != null && !adolescent) BcText(guide.intro, Modifier.padding(start = 2.dp, end = 2.dp, bottom = 18.dp))
        if (adolescent && guide != null) BcCard(soft = true) { BcHeading(guide.adolescent.title); BcText(guide.adolescent.text) }

        BcCard(due = schedule.state == "due") {
            BcStatus(status.line, status.sub)
            if (formOpen) Column(Modifier.padding(top = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) { ChangeForm(onSave = ::save, onCancel = { formOpen = false }, onPing = req.onPing) }
            else Column(Modifier.padding(top = 16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                BcButton(tr("breastCheck.record.usual"), primary = true, icon = "check") { save(BreastCheckModel.Entry("usual")) }
                BcButton(tr("breastCheck.record.changed")) { formOpen = true }
            }
            if (!adolescent) Reminder(req, today)
        }

        BreastCheckModel.nextStepRecord(shown, today)?.let { r ->
            BcCard(soft = true) {
                BcHeading(tr("breastCheck.next.title"))
                BcText(tr("breastCheck.next.text"), Modifier.padding(bottom = 10.dp))
                guide?.doctor?.wait?.let { BcText(it, dim = true) }
                Spacer(Modifier.height(4.dp))
                BcButton(tr("breastCheck.next.doctorButton")) { req.onOpenTab("doctor") }
                Spacer(Modifier.height(8.dp))
                BcButton(tr("breastCheck.next.followedUp")) {
                    if (req.isDecoy) return@BcButton
                    req.onReplaceVault(req.vault.copy(breastChecks = BreastCheckTwinAndImporters.markBreastCheckFollowedUp(req.vault.breastChecks, r.id)))
                    req.onPing("breastCheck.next.followedUpDone")
                }
            }
        }

        if (guide != null) Guide(guide, req.isDecoy) else PageText(tr("breastCheck.page.loadError"), dim = true)

        val rows = BreastCheckModel.history(shown)
        if (rows.isNotEmpty()) BcSection {
            BcHeading(tr("breastCheck.history.title"))
            rows.forEach { r ->
                val date = DateText.format(r.date, cal)
                val changed = r.result == "changed"
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text("$date — ${tr(if (changed) "breastCheck.history.changed" else "breastCheck.history.usual")}",
                            fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = if (changed) c.signalText else c.text)
                        if (changed) {
                            val tags = listOfNotNull(r.side?.let { BreastCheckModel.SIDE_LABEL_KEYS[it] }) + r.signs.mapNotNull { BreastCheckModel.SIGN_LABEL_KEYS[it] }
                            PageText(tags.joinToString(" · ") { I18n.t(it) }, dim = true)
                            if (r.note.isNotEmpty()) PageText(r.note)
                        }
                    }
                    PageIconButton("trash", I18n.t("breastCheck.history.deleteAria", mapOf("date" to date))) {
                        if (req.isDecoy) return@PageIconButton
                        req.onReplaceVault(req.vault.copy(breastChecks = req.vault.breastChecks.filter { it.id != r.id }))
                        req.onPing("breastCheck.history.deleted")
                    }
                }
            }
        }
        Spacer(Modifier.height(NavClearance))
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ChangeForm(onSave: (BreastCheckModel.Entry) -> Unit, onCancel: () -> Unit, onPing: (String) -> Unit) {
    var side by remember { mutableStateOf<String?>(null) }
    var signs by remember { mutableStateOf(listOf<String>()) }
    var note by remember { mutableStateOf("") }
    PageHeading(tr("breastCheck.form.title"))
    PageText(tr("breastCheck.form.signsLabel"), dim = true)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        BreastCheckTwinAndImporters.BREAST_CHECK_SIGNS.forEach { id ->
            PageChip(tr(BreastCheckModel.SIGN_LABEL_KEYS.getValue(id)), id in signs) { signs = if (id in signs) signs - id else signs + id }
        }
    }
    PageText(tr("breastCheck.form.sideLabel"), dim = true)
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        BreastCheckTwinAndImporters.BREAST_CHECK_SIDES.forEach { id ->
            PageChip(tr(BreastCheckModel.SIDE_LABEL_KEYS.getValue(id)), side == id, Modifier.weight(1f)) { side = if (side == id) null else id }
        }
    }
    OutlinedTextField(note, { note = it.take(BreastCheckTwinAndImporters.BREAST_CHECK_NOTE_MAX) }, Modifier.fillMaxWidth(),
        label = { Text(tr("breastCheck.form.noteLabel")) }, placeholder = { Text(tr("breastCheck.form.notePlaceholder")) }, minLines = 2)
    PageButton(tr("breastCheck.form.save"), primary = true) {
        val entry = BreastCheckModel.Entry("changed", side, signs, note)
        if (BreastCheckModel.canSave(entry)) onSave(entry) else onPing("breastCheck.form.needSign")
    }
    PageButton(tr("breastCheck.form.cancel"), onClick = onCancel)
}

/** ReminderRow: needs a profile; offered only for the adult stages; turning it ON asks for permission first. */
@Composable
private fun Reminder(req: BreastCheckRequest, today: String) {
    if (req.profile == null) {
        PageText(tr("breastCheck.reminder.profileNeeded"), dim = true)
        PageButton(tr("breastCheck.reminder.openProfile")) { req.onOpenTab("settings") }
        return
    }
    if (!BreastCheckTwinAndImporters.breastCheckReminderOffered(req.profile, req.analysis)) return
    val s = req.vault.notifSettings
    BcReminderRow(tr("breastCheck.reminder.label"), tr("breastCheck.reminder.desc"), s.breastCheck) { on ->
        fun write() = req.onReplaceVault(req.vault.copy(notifSettings = NotifSettingsModel.withBreastCheckReminder(s, on, today)))
        if (!on) write()
        else req.requestNotificationPermission { granted -> if (granted) write() else req.onPing("notifSettings.pushRelay.permissionDenied") }
    }
    // BreastCheckPage.jsx `.bc-permission` (ported 2026-11-24): on, but notifications are off for the app
    // (revoked in system settings after she turned it on), so the reminder would never arrive. Say so, and
    // offer to ask again; [asked] re-reads the permission after the answer.
    val context = LocalContext.current
    var asked by remember { androidx.compose.runtime.mutableIntStateOf(0) }
    val blocked = remember(asked, s.breastCheck) {
        !com.dashtan.nativeapp.notifications.NativeNotificationDispatcher.hasNotificationPermission(context)
    }
    if (s.breastCheck && blocked) {
        val c = com.dashtan.nativeapp.ui.theme.DashtanTheme.colors
        Column(Modifier.fillMaxWidth().padding(top = 12.dp).clip(RoundedCornerShape(com.dashtan.nativeapp.ui.theme.DashtanDimens.rMd))
            .background(c.surface2).padding(horizontal = 14.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp), horizontalAlignment = Alignment.Start) {
            PageText(tr("breastCheck.reminder.permissionNeeded"), dim = true)
            PwaButton(tr("breastCheck.reminder.allow"), null, BtnKind.Quiet, small = true) {
                req.requestNotificationPermission { granted ->
                    if (!granted) req.onPing("notifSettings.pushRelay.permissionDenied")
                    asked++
                }
            }
        }
    }
}

@Composable
private fun Guide(g: BreastCheckModel.Guide, isDecoy: Boolean) {
    BcSection(afterCard = true) { BcHeading(g.`when`.title); BcText(g.`when`.cycle, Modifier.padding(bottom = 10.dp)); BcText(g.`when`.noCycle) }
    BcSteps {
        g.steps.forEachIndexed { i, step ->
            BcStep(i + 1, step.title, step.text) {
                // Never under decoy: a drawing of a body is the loudest tell on this screen (BreastCheckPage.jsx).
                if (!isDecoy) BreastCheckModel.figuresForStep(i).forEach { name -> BcIllustration(name, g.figures[name].orEmpty()) }
            }
        }
    }
    BcTip(g.shower)
    BcSection { BcHeading(g.normal.title); BcList(g.normal.points); g.normal.rule?.let { BcRule(it) } }
    // `.bc-section-doctor` is a section like the others on the PWA, not a card.
    BcSection {
        BcHeading(g.doctor.title); BcList(g.doctor.points, signs = true)
        g.doctor.note?.let { BcText(it, Modifier.padding(bottom = 10.dp)) }; g.doctor.wait?.let { BcText(it, dim = true) }
    }
    BcSection { BcHeading(g.screening.title); BcText(g.screening.text) }
    BcSection { BcHeading(g.pregnancy.title); BcText(g.pregnancy.text) }
}
