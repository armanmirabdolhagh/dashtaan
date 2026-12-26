package com.dashtan.nativeapp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.BleedEpisode
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.engine.CycleEngine.PbacEntry
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.model.BleedClassification
import com.dashtan.nativeapp.ui.model.DayGuides
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/**
 * The day sheet's cards that are not log controls: the bleed-classification explainer, the PBAC chart,
 * and the guides and self-checks, ported from components.jsx. Every one starts collapsed (PBAC opens
 * itself once counts exist) and opens in place.
 */

/** The current locale's guides (assets/content/dayGuides.<l>.json), Persian when the locale has none. */
@Composable
fun rememberDayGuides(): DayGuides.Content? {
    val ctx = LocalContext.current
    val lang = I18n.baseLanguage(LocalLocale.current)
    return androidx.compose.runtime.remember(lang) {
        DayGuides.parse(AppContent.readAsset(ctx, "content/dayGuides.$lang.json") ?: AppContent.readAsset(ctx, "content/dayGuides.fa.json"))
            // The copy drawn: Latin runs isolated in RTL (Bidi.kt, the twin of src/bidi.js).
            ?.let { com.dashtan.nativeapp.ui.model.Bidi.isolate(it, DayGuides.Content.serializer(), isRtlLocale(lang)) }
    }
}

/**
 * True inside a day-sheet panel (DaySheet provides it): a closed [GuideShell] is then drawn as the
 * panel's hint line ([SheetHintLine]), with no box — index.css `.day-row-panel .collapsed-card-row`.
 */
internal val LocalGuideAsHint = staticCompositionLocalOf { false }

/**
 * components.jsx CollapsedCardRow: the closed state of every fold-away card (guides, self-checks, PBAC, the
 * fast log's mucus): the «i» mark, the label, a down chevron. Inside a day-sheet panel ([LocalGuideAsHint])
 * it is a hint line with no box; elsewhere a 44dp row in the card's box.
 */
@Composable
internal fun CollapsedCardRow(label: String, top: Dp = 12.dp, onOpen: () -> Unit) {
    val c = DashtanTheme.colors
    if (LocalGuideAsHint.current) {
        val i = sheetInsets()
        // SheetHintLine's look (11sp dim text, 16dp mark, 12dp gap) with the chevron at the end;
        // 44dp tall so the whole line is a full-size tap target.
        Row(Modifier.fillMaxWidth().padding(top = top).heightIn(min = 44.dp).clickable(onClick = onOpen)
            .padding(start = i.hintStart, end = i.hintEnd).semantics { stateDescription = "collapsed" },
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            DIcon("info_mark", 16.dp, tint = c.textDim)
            Text(label, fontSize = 11.sp, lineHeight = 18.7.sp, color = c.textDim, modifier = Modifier.weight(1f))
            DisclosureChevron(open = false, size = 16.dp, tint = c.textDim)
        }
        return
    }
    val shape = RoundedCornerShape(8.dp)
    Row(Modifier.fillMaxWidth().padding(top = top).clip(shape).background(c.surface2).border(1.dp, c.line, shape)
        .heightIn(min = 44.dp).clickable(onClick = onOpen).padding(horizontal = 12.dp)
        .semantics { stateDescription = "collapsed" }, verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        DIcon("info_mark", 16.dp, tint = c.text)
        Text(label, fontSize = 13.sp, color = c.textDim, modifier = Modifier.weight(1f))
        DisclosureChevron(open = false, size = 18.dp, tint = c.textDim)
    }
}

/** components.jsx GuideCard: [CollapsedCardRow], or the open card whose whole head row closes it (chevron turned up, ExplainCardHead). */
@Composable
internal fun GuideShell(header: String, title: String, closeLabel: String = tr("selfCheck.common.closeAriaLabel"), startOpen: Boolean = false, body: @Composable ColumnScope.() -> Unit) {
    val c = DashtanTheme.colors
    var open by rememberSaveable(title) { mutableStateOf(startOpen) }
    if (!open) { CollapsedCardRow(header) { open = true }; return }
    val shape = RoundedCornerShape(8.dp)
    Column(Modifier.fillMaxWidth().padding(top = 12.dp).clip(shape).background(c.surface2).border(1.dp, c.line, shape)) {
        // vertical 6dp: a title that wraps (ur/ps) keeps a gap above the body, as .explain-card-head does.
        Row(Modifier.fillMaxWidth().heightIn(min = 44.dp).clickable { open = false }.padding(horizontal = 14.dp, vertical = 6.dp)
            .semantics { contentDescription = closeLabel; stateDescription = "expanded" }, verticalAlignment = Alignment.CenterVertically) {
            Text(title, fontSize = 13.sp, fontWeight = FontWeight.Medium, color = c.text, modifier = Modifier.weight(1f))
            DisclosureChevron(open = true, size = 18.dp, tint = c.textDim)
        }
        Column(Modifier.padding(start = 14.dp, end = 14.dp, bottom = 14.dp), content = body)
    }
}

@Composable
internal fun GuideText(s: String, color: Color = DashtanTheme.colors.textDim, bottom: Int = 10, weight: FontWeight = FontWeight.Normal) {
    Text(s, fontSize = DashtanDimens.fsSm, color = color, lineHeight = 20.sp, fontWeight = weight, modifier = Modifier.padding(bottom = bottom.dp))
}

@Composable
private fun GuideHeading(s: String) {
    Text(s, fontSize = 13.sp, fontWeight = FontWeight.Medium, color = DashtanTheme.colors.text, modifier = Modifier.padding(bottom = 6.dp))
}

@Composable
internal fun GuideBullets(items: List<String>, color: Color = DashtanTheme.colors.textDim) {
    items.forEach { GuideText("• $it", color, bottom = 6) }
}

/** A boxed disclaimer (the guides' `disclaimer` fields): load-bearing, so always shown, never folded away. */
@Composable
private fun GuideDisclaimer(s: String) {
    val c = DashtanTheme.colors
    Text(s, fontSize = DashtanDimens.fsSm, color = c.text, lineHeight = 20.sp, modifier = Modifier.padding(bottom = 12.dp).fillMaxWidth()
        .background(c.surface, RoundedCornerShape(6.dp)).border(1.dp, c.line, RoundedCornerShape(6.dp)).padding(horizontal = 10.dp, vertical = 8.dp))
}

/** A row with a coloured rule on its inline-start side (the PWA's `borderRight` in RTL). */
@Composable
private fun RuledRow(rule: Color, body: @Composable ColumnScope.() -> Unit) {
    Row(Modifier.fillMaxWidth().padding(bottom = 10.dp).heightIn(min = 20.dp)) {
        Box(Modifier.width(2.dp).fillMaxHeight().background(rule))
        Column(Modifier.padding(start = 12.dp), content = body)
    }
}

/** DischargeSelfCheck / PainSelfCheck / BleedSelfCheck: the intro and the tiers. */
@Composable
fun SelfCheckCard(prefix: SelfCheck, tiers: List<DayGuides.Tier>) {
    val c = DashtanTheme.colors
    GuideShell(header = tr(prefix.triggerKey), title = tr(prefix.titleKey)) {
        GuideText(tr(prefix.introKey), bottom = 12)
        tiers.forEach { tier ->
            RuledRow(if (DayGuides.isQuiet(tier)) c.textDim else c.signal) {
                Text(tier.label, fontSize = 13.sp, fontWeight = FontWeight.Medium, color = c.text, modifier = Modifier.padding(bottom = 2.dp))
                GuideText(tier.text, bottom = 0)
            }
        }
    }
}

/** The three self-checks' keys, written out so the key scanner sees each one. */
enum class SelfCheck(val triggerKey: String, val titleKey: String, val introKey: String) {
    DISCHARGE("dischargeSelfCheck.trigger.label", "dischargeSelfCheck.panel.title", "dischargeSelfCheck.panel.intro"),
    PAIN("painSelfCheck.trigger.label", "painSelfCheck.panel.title", "painSelfCheck.panel.intro"),
    BLEED("bleedSelfCheck.trigger.label", "bleedSelfCheck.panel.title", "bleedSelfCheck.panel.intro"),
}

/** BBTGuideCard: why, the numbered how-to, what the shift means, and the caveat. */
@Composable
fun BbtGuideCard(g: DayGuides.Bbt) {
    GuideShell(header = "${g.title} ${tr("bbtGuideCard.trigger.suffix")}", title = g.title) {
        TranslationBadge()
        GuideText(g.why, bottom = 12)
        GuideHeading(tr("bbtGuideCard.panel.howToLabel"))
        g.howTo.forEachIndexed { i, step -> GuideText("${LocaleDigits.toLocaleDigits(i + 1)}. $step", bottom = 6) }
        GuideText(g.whatShiftMeans, bottom = 8)
        GuideText(g.caveat, DashtanTheme.colors.signalText, bottom = 0)
    }
}

/** FeverTSSGuide. */
@Composable
fun FeverGuideCard(g: DayGuides.Fever) {
    // No «آزمایشی» here, even in ur/ps: red flags plus "seek care" (translationReview.js).
    GuideShell(header = g.title, title = g.title) {
        GuideText(g.reassurance)
        GuideHeading(tr("feverTssGuide.panel.redFlagsLabel"))
        GuideBullets(g.redFlags)
        GuideText(g.action, DashtanTheme.colors.signalText, bottom = 8, weight = FontWeight.Medium)
        GuideText(g.prevention, bottom = 0)
    }
}

/** PainReliefGuide (contraindications) and EmergencyContraceptionGuide (dos and don'ts). */
@Composable
fun MedicineGuideCard(g: DayGuides.Medicine, triggerSuffix: String, doseLine: String? = null) {
    val c = DashtanTheme.colors
    GuideShell(header = "${g.title} $triggerSuffix", title = g.title) {
        TranslationBadge()
        GuideDisclaimer(g.disclaimer)
        // [doseLine]: an adolescent's pain guide shows this one line instead of the adult doses (pre-review H1.1).
        doseLine?.let { GuideText(it, c.signalText) }
        g.options.forEach { o ->
            RuledRow(c.lineStrong) {
                Text(if (doseLine != null) o.name else "${o.name} — ${o.dose}", fontSize = 13.sp, fontWeight = FontWeight.Medium, color = c.text)
                GuideText(o.note, bottom = 0)
            }
        }
        GuideText(g.timingTip)
        g.contraindications?.let { GuideText(it, c.signalText, bottom = 0) }
        if (g.dos.isNotEmpty()) {
            GuideHeading(tr("emergencyContraceptionGuide.panel.dosLabel"))
            GuideBullets(g.dos)
        }
        if (g.donts.isNotEmpty()) {
            GuideHeading(tr("emergencyContraceptionGuide.panel.dontsLabel"))
            GuideBullets(g.donts, c.signalText)
        }
    }
}

/** BirthControlComparisonGuide: the intro, the disclaimer before the numbers, then each tier's methods. */
@Composable
fun BirthControlGuideCard(g: DayGuides.BirthControl) {
    val c = DashtanTheme.colors
    GuideShell(header = "${g.title} ${tr("birthControlComparisonGuide.trigger.suffix")}", title = g.title) {
        TranslationBadge()
        GuideText(g.intro)
        GuideDisclaimer(g.dashtanDisclaimer)
        val typical = tr("birthControlComparisonGuide.method.typicalLabel")
        val perfect = tr("birthControlComparisonGuide.method.perfectLabel")
        g.tiers.forEach { tier ->
            Text(tier.label, fontSize = 12.5.sp, fontWeight = FontWeight.Medium, color = c.text, modifier = Modifier.padding(bottom = 6.dp))
            tier.methods.forEachIndexed { i, m ->
                if (i > 0) Box(Modifier.fillMaxWidth().height(1.dp).background(c.line))
                Row(Modifier.fillMaxWidth().padding(vertical = 7.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(m.name, fontSize = 12.5.sp, color = c.text, modifier = Modifier.weight(1f))
                    Text("$typical ${m.typical}   $perfect ${m.perfect}", fontSize = DashtanDimens.fsXs, color = c.textDim)
                }
            }
            Box(Modifier.height(14.dp))
        }
        Text(g.sourceNote, fontSize = DashtanDimens.fsXs, color = c.textDim, lineHeight = 18.sp)
    }
}

/** What the bleed-classification card writes on the episode's first day: its two flags exclude each other. */
data class BleedAnswer(val start: String, val action: BleedClassification.Action) {
    fun applyTo(entry: CycleEngine.DayEntry): CycleEngine.DayEntry = when (action) {
        BleedClassification.Action.EXCLUDE -> entry.copy(notPeriod = true, isPeriod = false)
        BleedClassification.Action.CONFIRM -> entry.copy(isPeriod = true, notPeriod = false)
        BleedClassification.Action.RESTORE -> entry.copy(notPeriod = false)
        BleedClassification.Action.UNCONFIRM -> entry.copy(isPeriod = false)
        BleedClassification.Action.NONE -> entry
    }
}

/** BleedClassificationCard: the one-line verdict; opened, the reason, the colour note and the exclude/restore link. */
@Composable
fun BleedClassificationCard(iso: String, episode: BleedEpisode, onAnswer: (BleedAnswer) -> Unit) {
    val c = DashtanTheme.colors
    val card = BleedClassification.card(iso, episode)
    var open by rememberSaveable(iso) { mutableStateOf(false) }
    val shape = RoundedCornerShape(8.dp)
    Column(Modifier.fillMaxWidth().padding(top = 16.dp).clip(shape).background(c.surface2).border(1.dp, c.line, shape)
        .clickable { open = !open }.semantics { stateDescription = if (open) "expanded" else "collapsed" }
        .padding(horizontal = 13.dp, vertical = 11.dp)) { // 12/10 + the 1px border
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Box(Modifier.size(8.dp).clip(RoundedCornerShape(2.dp)).background(if (card.isPeriod) c.signal else c.lineStrong))
            Text(tr(card.headerKey), fontSize = 13.sp, fontWeight = FontWeight.Medium, color = c.text, modifier = Modifier.weight(1f))
            Box(Modifier.rotate(if (open) 180f else 0f)) { DIcon("chevron_down", 14.dp, c.textDim) }
        }
        if (!open) return@Column
        val suffix = if (card.action == BleedClassification.Action.UNCONFIRM) "" else " ${tr("bleed.classification.reason_suffix")}"
        GuideText(tr(card.reasonKey) + suffix, bottom = 6)
        GuideText(tr(card.colorNoteKey), bottom = 0)
        card.action.labelKey?.let { key ->
            val excludes = card.action == BleedClassification.Action.EXCLUDE
            Box(Modifier.padding(top = 10.dp).fillMaxWidth().height(1.dp).background(c.line))
            Text(tr(key), fontSize = DashtanDimens.fsSm, color = if (excludes) c.textDim else c.signalText, textDecoration = TextDecoration.Underline,
                modifier = Modifier.padding(top = 10.dp).heightIn(min = 32.dp).clickable { onAnswer(BleedAnswer(episode.start, card.action)) })
            if (excludes) GuideText(tr("bleed.classification.excludeNote"), bottom = 0)
        }
    }
}

private const val PBAC_COUNTER_MAX = 20

@Composable
private fun PbacCounter(label: String, hint: String?, value: Int, onChange: (Int) -> Unit) {
    val c = DashtanTheme.colors
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.weight(1f)) {
            Text(label, fontSize = 13.sp, color = c.text)
            hint?.let { Text(it, fontSize = DashtanDimens.fsXs, color = c.textDim) }
        }
        val dec = tr("pbac.counterRow.decreaseAriaLabel", "label" to label)
        val inc = tr("pbac.counterRow.increaseAriaLabel", "label" to label)
        TextButton(onClick = { onChange((value - 1).coerceAtLeast(0)) }, modifier = Modifier.semantics { contentDescription = dec }) { Text("−") }
        Text(LocaleDigits.toLocaleDigits(value), modifier = Modifier.width(28.dp))
        TextButton(onClick = { onChange((value + 1).coerceAtMost(PBAC_COUNTER_MAX)) }, modifier = Modifier.semantics { contentDescription = inc }) { Text("+") }
    }
}

/** PbacScoreBar: filled toward the ≥100 threshold, which is the only band PBAC validates. */
@Composable
private fun PbacScoreBar(total: Int?) {
    val c = DashtanTheme.colors
    val score = (total ?: 0).coerceAtLeast(0)
    val over = score >= CycleEngine.PBAC_MENORRHAGIA_THRESHOLD
    Box(Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)).background(c.surface)) {
        Box(Modifier.fillMaxWidth((score.toFloat() / CycleEngine.PBAC_MENORRHAGIA_THRESHOLD).coerceIn(0f, 1f)).fillMaxHeight()
            .background(if (over) c.signal else c.lineStrong))
    }
    Row(Modifier.fillMaxWidth().padding(top = 3.dp)) {
        Text(tr("pbac.scoreBar.zeroLabel"), fontSize = DashtanDimens.fsXs, color = c.textDim, modifier = Modifier.weight(1f))
        Text(tr("pbac.scoreBar.thresholdLabel", "threshold" to CycleEngine.PBAC_MENORRHAGIA_THRESHOLD), fontSize = DashtanDimens.fsXs, color = c.textDim)
    }
}

/** The red flags PBAC cannot see (a RATE, and no times are logged): stated as a warning, before the counters. */
@Composable
private fun PbacRedFlags() {
    val c = DashtanTheme.colors
    Row(Modifier.fillMaxWidth().padding(bottom = 12.dp).clip(RoundedCornerShape(8.dp)).background(c.signalSoft)) {
        Box(Modifier.width(3.dp).heightIn(min = 120.dp).background(c.signal))
        Row(Modifier.padding(10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            DIcon("warning", 18.dp, c.signalText)
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text(tr("pbac.card.redFlagTitle"), fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text)
                listOf("pbac.card.redFlagRate", "pbac.card.redFlagClots", "pbac.card.redFlagSymptoms").forEach {
                    Text("• ${tr(it)}", fontSize = 13.sp, color = c.text, lineHeight = 20.sp)
                }
                Text(tr("pbac.card.redFlagAction"), fontSize = 13.sp, fontWeight = FontWeight.Bold, color = c.signalText, lineHeight = 20.sp)
                Text(tr("pbac.card.redFlagCannotDetect"), fontSize = DashtanDimens.fsSm, color = c.textDim, lineHeight = 18.sp)
            }
        }
    }
}

/** components.jsx PbacCard: collapsed until she opens it or counts exist; scores first, then the counters. */
@Composable
fun PbacCard(e: DayEntry, episode: BleedEpisode?, onLog: (DayEntry) -> Unit) {
    val c = DashtanTheme.colors
    val p = e.pbac ?: PbacEntry()
    fun save(n: PbacEntry) = onLog(e.copy(pbac = n))
    val todayScore = CycleEngine.pbacDayScore(e.pbac)
    val periodTotal = episode?.pbacTotal ?: todayScore.takeIf { it > 0 }
    GuideShell(
        header = tr("pbac.card.collapsedLabel") + (periodTotal?.let { tr("pbac.card.periodTotalSuffix", "total" to it) } ?: ""),
        title = tr("pbac.card.title"), closeLabel = tr("pbac.card.closeAriaLabel"),
        startOpen = e.pbac != null || episode?.pbacTotal != null,
    ) {
        GuideText(tr("pbac.card.intro"))
        PbacRedFlags()
        Row(Modifier.fillMaxWidth().padding(bottom = 6.dp)) {
            Text(tr("pbac.card.todayScoreLabel", "score" to todayScore), fontSize = DashtanDimens.fsSm, color = c.text, modifier = Modifier.weight(1f))
            Text(tr("pbac.card.periodTotalLabel", "total" to (periodTotal ?: "—")), fontSize = DashtanDimens.fsSm, color = c.text)
        }
        PbacScoreBar(periodTotal)
        Box(Modifier.padding(vertical = 12.dp).fillMaxWidth().height(1.dp).background(c.line))
        SectionTitle(tr("pbac.card.groupTitle.pads"))
        PbacCounter(tr("pbac.label.light"), tr("pbac.hint.light"), p.pads.light) { save(p.copy(pads = p.pads.copy(light = it))) }
        PbacCounter(tr("pbac.label.moderate"), tr("pbac.hint.moderate"), p.pads.moderate) { save(p.copy(pads = p.pads.copy(moderate = it))) }
        PbacCounter(tr("pbac.label.soaked"), tr("pbac.hint.soaked"), p.pads.soaked) { save(p.copy(pads = p.pads.copy(soaked = it))) }
        SectionTitle(tr("pbac.card.groupTitle.tampons"))
        PbacCounter(tr("pbac.label.light"), tr("pbac.hint.light"), p.tampons.light) { save(p.copy(tampons = p.tampons.copy(light = it))) }
        PbacCounter(tr("pbac.label.moderate"), tr("pbac.hint.moderate"), p.tampons.moderate) { save(p.copy(tampons = p.tampons.copy(moderate = it))) }
        PbacCounter(tr("pbac.label.soaked"), tr("pbac.hint.soaked"), p.tampons.soaked) { save(p.copy(tampons = p.tampons.copy(soaked = it))) }
        SectionTitle(tr("pbac.card.groupTitle.clots"))
        PbacCounter(tr("pbac.label.clotSmall"), null, p.clots.small) { save(p.copy(clots = p.clots.copy(small = it))) }
        PbacCounter(tr("pbac.label.clotLarge"), null, p.clots.large) { save(p.copy(clots = p.clots.copy(large = it))) }
        SectionTitle(tr("pbac.card.groupTitle.flooding"))
        PbacCounter(tr("pbac.label.floodingToday"), null, p.flooding) { save(p.copy(flooding = it)) }
        if (episode?.pbacPossibleMenorrhagia == true) {
            Box(Modifier.padding(top = 10.dp).fillMaxWidth().height(1.dp).background(c.line))
            GuideText(tr("pbac.card.menorrhagiaNote"), c.signalText, bottom = 0)
        }
    }
}
