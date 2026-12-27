package com.dashtan.nativeapp.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.core.JalaliCalendar
import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.engine.ForecastAndProfile
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.model.DatePickRules
import com.dashtan.nativeapp.ui.model.OnboardingFlow
import com.dashtan.nativeapp.ui.model.OnboardingFlow.Draft
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/**
 * First run (src/Onboarding.jsx): one question per screen, the visible list and every step decided
 * by [OnboardingFlow] so this file holds no branching. A single-select answer records AND advances,
 * except on the last question, which always ends on an explicit «شروع کنیم» so a mis-tap on
 * «باردارم» cannot drop her into the app unconfirmed.
 */
@Composable
fun OnboardingScreen(locale: String, onLocaleChange: (String) -> Unit, onComplete: (Draft) -> Unit) {
    val c = DashtanTheme.colors
    var draft by remember { mutableStateOf(Draft()) }
    var currentId by remember { mutableStateOf("lifeStage") }
    // How she TYPES the date only; it never becomes the app-wide calendar (buildProfileWrites).
    // A language picked on the first question brings its calendar to the date pickers too (calendarDefault.js).
    var obCal by remember(locale) { mutableStateOf(com.dashtan.nativeapp.ui.model.SettingsModel.typingCalFor(locale)) }
    val today = DateCore.todayISO()

    val visible = OnboardingFlow.questionsFor(draft)
    val pos = visible.indexOf(currentId).coerceAtLeast(0)
    fun patch(next: Draft) { draft = next }
    fun pick(next: Draft) {
        draft = next
        OnboardingFlow.nextQuestionId(next, currentId)?.let { currentId = it }
    }
    fun goNext() { OnboardingFlow.nextQuestionId(draft, currentId)?.let { currentId = it } ?: onComplete(draft) }
    fun goBack() { if (pos > 0) currentId = visible[pos - 1] }
    BackHandler(enabled = pos > 0) { goBack() }

    val canAdvance = when (currentId) {
        "lifeStage" -> draft.lifeStage != null
        "lastPeriod" -> draft.lastDate.isNotEmpty()
        "postpartumDetails" -> draft.postpartumSince != null
        // The safety gate decides prevent mode: «بعدی» never stands in for her answer (2026-11-29).
        "preventGate" -> draft.preventAnswered
        else -> true
    }

    // The goals list is longer than a phone screen and takes several answers, so nothing moves her on by
    // itself: there the button stays in sight at the bottom while the list scrolls (Onboarding.jsx
    // `.onboarding-cta-fixed`, 2026-12-25).
    val ctaFixed = currentId == "intent"
    @Composable fun Cta() = PwaButton(tr(if (pos + 1 >= visible.size) "onboarding.footer.startButton" else "onboarding.footer.nextButton"), null,
        BtnKind.Signal, enabled = canAdvance, onClick = ::goNext)
    Column(Modifier.fillMaxSize().background(c.bg).statusBarsPadding()) {
    Column(
        Modifier.weight(1f).fillMaxWidth().verticalScroll(rememberScrollState())
            .padding(horizontal = DashtanDimens.gutter, vertical = 32.dp),
    ) {
        Column(
            // `.card`: padding 24 inside a 1px border, which CSS counts inside the box (Compose's border() takes no room).
            Modifier.fillMaxWidth().border(1.dp, c.line, RoundedCornerShape(DashtanDimens.rCard)).padding(25.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            if (pos > 0) {
                // `.btn-sm.btn-ghost.onboarding-back`: a small ghost pill at the start edge, 8px above the dots.
                Box(Modifier.fillMaxWidth().padding(bottom = 8.dp), contentAlignment = Alignment.CenterStart) {
                    PwaButton(tr("onboarding.footer.backButton"), null, BtnKind.Ghost, small = true, onClick = ::goBack)
                }
            }
            // The language switch sits where Back sits on later screens: the first question only (Onboarding.jsx).
            if (pos == 0) LanguageSwitch(locale, onLocaleChange)
            Progress(visible.size, pos)
            Spacer(Modifier.height(24.dp))
            // Onboarding.jsx: the question, the button and the note sit in `padding: 10px 4px 4px` under the progress.
            Column(Modifier.fillMaxWidth().padding(start = 4.dp, end = 4.dp, top = 10.dp, bottom = 4.dp),
                horizontalAlignment = Alignment.CenterHorizontally) {
            when (currentId) {
                "lifeStage" -> LifeStageQuestion(draft, ::pick)
                "menarcheMonth" -> MenarcheQuestion(draft, obCal, { obCal = it }, ::patch, ::pick)
                "postpartumDetails" -> PostpartumQuestion(draft, obCal, today, { obCal = it }, ::patch)
                "contraception" -> ContraceptionQuestion(draft, ::pick)
                "lastPeriod" -> LastPeriodQuestion(draft, obCal, today, { obCal = it }, ::patch, ::pick)
                "periodLength" -> PeriodLengthQuestion(draft, ::patch, ::pick)
                "cycleLength" -> CycleLengthQuestion(draft, ::patch, ::pick)
                "intent" -> IntentQuestion(draft, ::patch)
                "preventGate" -> PreventGateQuestion(draft, ::pick)
                "effort" -> EffortQuestion(draft, ::pick)
                "mrsOffer" -> MrsOfferQuestion()
            }
            Spacer(Modifier.height(20.dp))
            // `.btn.btn-signal`, `disabled` until the step is answered (`.btn[disabled]`: --surface-2, a --line-strong edge, .6).
            if (!ctaFixed) Cta()
            Text(tr("onboarding.footer.note"), style = cssLine(DashtanDimens.fsXs, 1.7.em), color = c.textDim, textAlign = TextAlign.Center,
                modifier = Modifier.padding(top = 14.dp))
            }
        }
    }
    if (ctaFixed) {
        // `.onboarding-cta-fixed`: 14 above, 12 + the safe area below, on the page colour.
        Box(Modifier.fillMaxWidth().background(c.bg).navigationBarsPadding()
            .padding(start = DashtanDimens.gutter, end = DashtanDimens.gutter, top = 14.dp, bottom = 12.dp)) { Cta() }
    }
    }
}

/**
 * Onboarding.jsx `LanguageSwitch` (2026-12-13): the interface language on the first question only. A
 * select, not a row of chips: one stray tap must not flip the whole interface, often RTL to LTR, in front
 * of someone who may not read the result, so it takes a deliberate second tap. Each option names the
 * language in ITSELF (LANGUAGE_LABELS), and the label is Settings' own «زبان» key, so no new copy.
 * `.onboarding-lang`: at the end edge, 8 gap, 8 below, the label 13px --text-dim;
 * `.onboarding-lang-select`: 44 tall at least, 12 inline padding, r 10, a --line-strong edge on --surface, 14px.
 */
/** languageNames.js FIRST_RUN_LANGUAGE_WORD: never translated, so not a message key. */
internal const val FIRST_RUN_LANGUAGE_WORD = "Language"

@Composable
private fun LanguageSwitch(locale: String, onChange: (String) -> Unit) {
    val c = DashtanTheme.colors
    val codes = I18n.SHIPPED
    if (codes.size < 2) return
    val catalog = AppContent.catalog(androidx.compose.ui.platform.LocalContext.current)
    val base = I18n.baseLanguage(locale)
    val current = if (base in codes) base else codes[0]
    // In Persian the label reads «Language», in English (languageNames.js FIRST_RUN_LANGUAGE_WORD, 2026-12-26): the
    // person who needs the switch is the one who cannot read «زبان». Elsewhere it is that language's own word.
    val label = if (current == "fa") FIRST_RUN_LANGUAGE_WORD else tr("settings.language.label")
    val shown = catalog.languageLabels[current] ?: current
    var open by remember { mutableStateOf(false) }
    var size by remember { mutableStateOf(IntSize.Zero) }
    val shape = RoundedCornerShape(10.dp)
    Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End),
        verticalAlignment = Alignment.CenterVertically) {
        Text(label, fontSize = 13.sp, color = c.textDim)
        Box {
            Box(
                Modifier.heightIn(min = 44.dp).widthIn(min = 44.dp).clip(shape).background(c.surface).border(1.dp, c.lineStrong, shape)
                    .onSizeChanged { size = it }.clickable(role = Role.DropdownList) { open = true }
                    .semantics { contentDescription = "$label: $shown" }
                    .padding(horizontal = 12.dp),
                contentAlignment = Alignment.Center,
            ) { Text(shown, fontSize = 14.sp, color = c.text, maxLines = 1) }
            if (open) SelectMenu(size.width, size.height, codes.mapIndexed { i, code -> i to (catalog.languageLabels[code] ?: code) },
                codes.indexOf(current), { open = false }, { i -> codes.getOrNull(i)?.takeIf { it != current }?.let(onChange) }, fitContent = true)
        }
    }
}

/** The denominator is honest: recomputed on every answer, it can go DOWN when she says she's pregnant. */
@Composable
private fun Progress(total: Int, pos: Int) {
    val c = DashtanTheme.colors
    // Read from the composition, not I18n.locale: with the first question's language switch the locale changes
    // while this stays on screen, and a read of module state alone does not redraw it (it kept ٦ / ١ in Persian).
    val locale = LocalLocale.current
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        repeat(total) { i ->
            Box(Modifier.width(if (i == pos) 26.dp else 9.dp).height(9.dp).clip(RoundedCornerShape(5.dp))
                .background(if (i <= pos) c.signal else c.lineStrong))
        }
    }
    Text(
        "${LocaleDigits.toLocaleDigits((pos + 1).toString(), locale)} / ${LocaleDigits.toLocaleDigits(total.toString(), locale)}",
        fontSize = DashtanDimens.fsSm, color = c.textDim, modifier = Modifier.padding(top = 8.dp),
    )
}

// ── Questions ──────────────────────────────────────────────────────────────────────────────

@Composable
private fun LifeStageQuestion(d: Draft, pick: (Draft) -> Unit) {
    QTitle(tr("onboarding.lifeStage.title", "br" to "\n"))
    QSub(tr("onboarding.lifeStage.sub"))
    QCards {
        ForecastAndProfile.LIFE_STAGE_OPTIONS.forEach { o ->
            val subKey = "lifeStageOption.${o.id}.sub"
            SelectableCard(tr(o.labelKey), tr(subKey).takeIf { it != subKey }, d.lifeStage == o.id) { pick(d.copy(lifeStage = o.id)) }
        }
    }
}

@Composable
private fun MenarcheQuestion(d: Draft, obCal: String, setCal: (String) -> Unit, patch: (Draft) -> Unit, pick: (Draft) -> Unit) {
    QTitle(tr("onboarding.menarcheMonth.title"))
    QSub(tr("onboarding.menarcheMonth.sub"))
    CalToggle(obCal, setCal)
    // Four years back: she chose «کمتر از سه سال», plus one for not remembering exactly (Onboarding.jsx).
    MonthPicker(d.menarcheApprox, obCal, yearsBack = 4) { patch(d.copy(menarcheApprox = it)) }
    QSkip(tr("onboarding.menarcheMonth.skip")) { pick(d.copy(menarcheApprox = null)) }
}

@Composable
private fun PostpartumQuestion(d: Draft, obCal: String, today: String, setCal: (String) -> Unit, patch: (Draft) -> Unit) {
    val c = DashtanTheme.colors
    QTitle(tr("onboarding.postpartumDetails.title"))
    QSub(tr("onboarding.postpartumDetails.sub"))
    CalToggle(obCal, setCal)
    DatePicker(d.postpartumSince, obCal, today, startEmpty = true, maxToday = true) { patch(d.copy(postpartumSince = it)) }
    Row(Modifier.fillMaxWidth().padding(top = 16.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(tr("postpartumSettings.breastfeeding.label"), fontSize = DashtanDimens.fsBase, color = c.text)
            Text(tr("postpartumSettings.breastfeeding.desc"), fontSize = DashtanDimens.fsSm, color = c.textDim)
        }
        CssToggle(d.postpartumBreastfeeding, tr("postpartumSettings.breastfeeding.label"), { patch(d.copy(postpartumBreastfeeding = it)) })
    }
}

@Composable
private fun ContraceptionQuestion(d: Draft, pick: (Draft) -> Unit) {
    // A menarche girl is asked about hormonal medication, with her own list (OnboardingFlow, 2026-11-29).
    val (titleKey, subKey) = OnboardingFlow.contraceptionCopyFor(d.lifeStage)
    QTitle(tr(titleKey))
    QSub(tr(subKey))
    QCards {
        OnboardingFlow.contraceptionOptionsFor(d.lifeStage).forEach { (id, optionKey) ->
            // Nothing is ticked until she answers: «نه / ترجیح می‌دم نگم» (null) is a choice, not the default.
            SelectableCard(tr(optionKey), null, OnboardingFlow.contraceptionPicked(d, id)) {
                pick(d.copy(contraceptionMethod = id, contraceptionAnswered = true))
            }
        }
    }
}

@Composable
private fun LastPeriodQuestion(d: Draft, obCal: String, today: String, setCal: (String) -> Unit, patch: (Draft) -> Unit, pick: (Draft) -> Unit) {
    QTitle(tr("onboarding.lastPeriod.title"))
    QSub(tr("onboarding.lastPeriod.sub"))
    CalToggle(obCal, setCal)
    DatePicker(d.lastDate.ifEmpty { null }, obCal, today, startEmpty = true, maxToday = true) { patch(d.copy(lastDate = it, lastPeriodSkipped = false)) }
    Spacer(Modifier.height(20.dp))
    // A real skip (Onboarding.jsx, 2026-11-29): no invented date; Calendar opens on its log-your-first-day state.
    PwaButton(tr("onboarding.lastPeriod.skipButton"), null, BtnKind.Ghost) { pick(d.copy(lastDate = "", lastPeriodSkipped = true)) }
}

/**
 * شمسی/میلادی — how she types a date, never the app calendar. On all three date screens since
 * 2026-11-29 (Onboarding.jsx CalToggle). `.seg-toggle` at max 200px, centred, 14px above the picker.
 */
@Composable
private fun CalToggle(obCal: String, setCal: (String) -> Unit) {
    Box(Modifier.widthIn(max = 200.dp).padding(bottom = 14.dp)) {
        SegToggle(listOf(Glyph("jalali", tr("onboarding.lastPeriod.jalaliToggle"), null), Glyph("gregorian", tr("onboarding.lastPeriod.gregorianToggle"), null)),
            isOn = { it == obCal }, onTap = setCal)
    }
}

@Composable
private fun PeriodLengthQuestion(d: Draft, patch: (Draft) -> Unit, pick: (Draft) -> Unit) {
    QTitle(tr("onboarding.periodLength.title"))
    QSub(tr("onboarding.periodLength.sub"))
    Stepper(d.periodLen, 1, 14) { patch(d.copy(periodLen = it)) }
    QSkip(tr("onboarding.periodLength.skip")) { pick(d.copy(periodLen = 5)) }
}

@Composable
private fun CycleLengthQuestion(d: Draft, patch: (Draft) -> Unit, pick: (Draft) -> Unit) {
    QTitle(tr("onboarding.cycleLength.title"))
    QSub(tr("onboarding.cycleLength.sub"))
    QCards {
        // Nothing ticked until she taps; «نمی‌دونم» keeps its tick (Onboarding.jsx, 2026-11-29).
        SelectableCard(tr("onboarding.cycleLength.knowTitle"), tr("onboarding.cycleLength.knowSub"), d.cycleStage == "regular") { patch(d.copy(cycleStage = "regular", cycleLengthAnswered = true)) }
        if (d.cycleStage == "regular") Stepper(d.cycleLen, 21, 45) { patch(d.copy(cycleLen = it)) }
        SelectableCard(tr("onboarding.cycleLength.irregularTitle"), tr("onboarding.cycleLength.irregularSub"), d.cycleStage == "irregular") { pick(d.copy(cycleStage = "irregular", cycleLengthAnswered = true)) }
        SelectableCard(tr("onboarding.cycleLength.unknownTitle"), tr("onboarding.cycleLength.unknownSub"), d.cycleLengthAnswered && d.cycleStage == null) { pick(d.copy(cycleStage = null, cycleLengthAnswered = true)) }
    }
}

@Composable
private fun IntentQuestion(d: Draft, patch: (Draft) -> Unit) {
    QTitle(tr("onboarding.intent.title"))
    QSub(tr("onboarding.intent.sub"))
    QCards {
        OnboardingFlow.intentOptionsFor(d.lifeStage).forEach { o ->
            SelectableCard(tr(o.labelKey), tr(OnboardingFlow.intentSubKeyFor(o.id, d.lifeStage)), o.id in d.intents, multi = true) {
                patch(d.copy(intents = ForecastAndProfile.toggleIntent(d.intents, o.id)))
            }
        }
    }
}

/** §11.5: mandatory once she ticks «avoid»; the FAM warning is the same statement Settings shows. */
@Composable
private fun PreventGateQuestion(d: Draft, pick: (Draft) -> Unit) {
    QTitle(tr("onboarding.preventGate.title"))
    PreventGateWarning(tr("onboarding.preventGate.famWarning"))
    QSub(tr("onboarding.preventGate.question"))
    QCards {
        SelectableCard(tr("onboarding.preventGate.confirmTitle"), null, d.preventAnswered && d.preventConfirmed) { pick(d.copy(preventConfirmed = true, preventAnswered = true)) }
        SelectableCard(tr("onboarding.preventGate.declineTitle"), tr("onboarding.preventGate.declineSub"), d.preventAnswered && !d.preventConfirmed) { pick(d.copy(preventConfirmed = false, preventAnswered = true)) }
    }
}

@Composable
private fun EffortQuestion(d: Draft, pick: (Draft) -> Unit) {
    // On a hormonal method there is no honest commitment to ask for: the fast log does not ask for BBT
    // or mucus while one is set (rankLogControls, 2026-11-29). She is told instead.
    if (OnboardingFlow.usesHormonalMethod(d)) {
        QTitle(tr("onboarding.effort.hormonalTitle"))
        QSub(tr("onboarding.effort.hormonalNote"))
        return
    }
    // An information screen since 2026-11-29 (Onboarding.jsx): what she will be asked every morning,
    // and that a missed day is fine. No answer: nothing ever read it.
    QTitle(tr("onboarding.effort.infoTitle"))
    QSub(tr("onboarding.effort.sub"))
    Text(tr("onboarding.effort.infoNote"), fontSize = 13.sp, color = DashtanTheme.colors.textDim, lineHeight = 24.sp)
    // Every prevent user sees the precaution now; it was hidden for an answer nothing held her to.
    if (OnboardingFlow.derivedTrackingGoal(d) == "prevent") {
        Spacer(Modifier.height(12.dp))
        val marker = ""
        val sentence = tr("onboarding.effort.precautionBox", "bold" to marker)
        val bold = tr("onboarding.effort.precautionBox.bold")
        val text = buildAnnotatedString {
            val at = sentence.indexOf(marker)
            if (at < 0) append(sentence) else {
                append(sentence.substring(0, at))
                withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(bold) }
                append(sentence.substring(at + marker.length))
            }
        }
        PrecautionBox(text)
    }
}

/** Informational, not a persisted toggle (profileControls.js MRS_OFFER_IS_INFORMATIONAL). */
@Composable
private fun MrsOfferQuestion() {
    QTitle(tr("onboarding.mrsOffer.title"))
    QSub(tr("onboarding.mrsOffer.sub"))
    Text(tr("onboarding.mrsOffer.note"), fontSize = 13.sp, color = DashtanTheme.colors.textDim, lineHeight = 24.sp)
}

// ── Building blocks (Onboarding.jsx QTitle / QSub / QCards / QSkip, components.jsx SelectableCard) ──

@Composable private fun QTitle(text: String) =
    Text(text, style = cssLine(DashtanDimens.fsLg, 1.4.em), fontWeight = FontWeight.Medium, color = DashtanTheme.colors.text,
        textAlign = TextAlign.Center, modifier = Modifier.padding(bottom = 8.dp))

@Composable private fun QSub(text: String) =
    Text(text, style = cssLine(DashtanDimens.fsBase), color = DashtanTheme.colors.textDim, textAlign = TextAlign.Center,
        modifier = Modifier.padding(bottom = 24.dp))

@Composable private fun QCards(content: @Composable () -> Unit) =
    Column(Modifier.fillMaxWidth().padding(bottom = 8.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) { content() }

@Composable private fun QSkip(text: String, onClick: () -> Unit) =
    Text(text, fontSize = DashtanDimens.fsSm, color = DashtanTheme.colors.textDim, textDecoration = TextDecoration.Underline,
        modifier = Modifier.clip(RoundedCornerShape(8.dp)).clickable(onClick = onClick).padding(horizontal = 8.dp, vertical = 10.dp))

@Composable
private fun SelectableCard(title: String, sub: String?, selected: Boolean, multi: Boolean = false, onClick: () -> Unit) {
    val c = DashtanTheme.colors
    val shape = RoundedCornerShape(10.dp)
    Row(
        Modifier.fillMaxWidth().heightIn(min = 48.dp).clip(shape)
            .background(if (selected) c.signalSoft else c.surface2)
            .border(1.dp, if (selected) c.signal else c.line, shape)
            .clickable(onClick = onClick).semantics { this.selected = selected; role = Role.Button }
            // 14 + the 1dp border: CSS counts the border inside the box, Compose's border() draws over the padding.
            .padding(15.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Column(Modifier.weight(1f)) { CssButtonText {
            Text(title, fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Medium, color = c.text)
            sub?.let { Text(it, fontSize = DashtanDimens.fsSm, color = c.textDim, modifier = Modifier.padding(top = 2.dp)) }
        } }
        // pickers.jsx SelectableCard `multi` (2026-12-25): a question that takes several answers shows an empty
        // square on every card, filled with a tick when chosen; the one-answer questions show a disc only when chosen.
        if (multi) {
            val box = RoundedCornerShape(6.dp)
            Box(Modifier.size(20.dp).clip(box).then(if (selected) Modifier.background(c.signal) else Modifier.border(1.5.dp, c.textDim, box)),
                contentAlignment = Alignment.Center) {
                if (selected) DIcon("check", 14.dp, tint = androidx.compose.ui.graphics.Color.White)
            }
        } else if (selected) Box(Modifier.size(20.dp).clip(CircleShape).background(c.signal), contentAlignment = Alignment.Center) {
            DIcon("check", 14.dp, tint = androidx.compose.ui.graphics.Color.White)
        }
    }
}

@Composable
private fun Stepper(value: Int, min: Int, max: Int, onChange: (Int) -> Unit) {
    val c = DashtanTheme.colors
    @Composable fun btn(label: String, aria: String, next: Int) = Box(
        Modifier.size(44.dp).clip(RoundedCornerShape(8.dp)).background(c.surface2).border(1.dp, c.line, RoundedCornerShape(8.dp))
            .clickable { onChange(next.coerceIn(min, max)) }.semantics { contentDescription = aria },
        contentAlignment = Alignment.Center,
    ) { Text(label, style = cssButtonLine(18.sp), color = c.text) }
    Row(Modifier.fillMaxWidth().padding(bottom = 20.dp), horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically) {
        btn("−", tr("onboarding.stepper.decreaseAriaLabel"), value - 1)
        Text(LocaleDigits.toLocaleDigits(value.toString(), I18n.locale), fontSize = 28.sp, fontWeight = FontWeight.Medium, color = c.text,
            textAlign = TextAlign.Center, modifier = Modifier.widthIn(min = 60.dp))
        Text(tr("onboarding.stepper.days", "count" to value), fontSize = DashtanDimens.fsBase, color = c.textDim)
        btn("+", tr("onboarding.stepper.increaseAriaLabel"), value + 1)
    }
}





// ── Date entry (components.jsx JalaliPicker, Onboarding.jsx MonthPicker) ───────────────────────

/** A calendar date as she reads it: in Jalali or Gregorian, converted to and from ISO. */
private data class CalDate(val y: Int, val m: Int, val d: Int)

private fun toCal(iso: String, cal: String): CalDate {
    if (cal == "gregorian") { val (y, m, d) = iso.split("-").map(String::toInt); return CalDate(y, m, d) }
    val j = JalaliCalendar.g2jFromISO(iso)
    return CalDate(j.year, j.month, j.day)
}

private fun daysIn(cal: String, y: Int, m: Int): Int =
    if (cal == "gregorian") java.time.YearMonth.of(y, m).lengthOfMonth() else JalaliCalendar.daysIn(y, m)

private fun toIso(cal: String, v: CalDate): String {
    val d = minOf(v.d, daysIn(cal, v.y, v.m))
    // Locale.ROOT: the phone's locale would write Persian digits into the ISO date (see CalendarMonth.iso).
    if (cal == "gregorian") return String.format(java.util.Locale.ROOT, "%04d-%02d-%02d", v.y, v.m, d)
    val g = JalaliCalendar.j2g(v.y, v.m, d)
    return String.format(java.util.Locale.ROOT, "%04d-%02d-%02d", g.year, g.month, g.day)
}

private fun monthLabel(cal: String, m: Int): String =
    if (cal == "gregorian") java.text.DateFormatSymbols(java.util.Locale.forLanguageTag(I18n.baseLanguage(I18n.locale))).months[m - 1]
    else I18n.t("month.jalali.$m")

/**
 * Day / month / year selects. Like JalaliPicker, an empty value starts at today and reports it. [bordered]
 * is the archive forms' look (.archive-form .jp-row): one signal-outlined pill, the three parts split by «/».
 * [startEmpty] / [maxToday] are JalaliPicker's onboarding-only props (2026-11-29): an empty value stays
 * empty («—») instead of reporting today, so «بعدی» waits for a date she picked; and nothing after today
 * is offered or emitted. While EMPTY every day and month is offered, and the first tap means the most
 * recent such date ([DatePickRules], 2026-12-25). Plain pickers name each field above it.
 */
@Composable
internal fun DatePicker(valueIso: String?, cal: String, today: String, bordered: Boolean = false,
                        startEmpty: Boolean = false, maxToday: Boolean = false, onChange: (String) -> Unit) {
    val iso = valueIso ?: today
    if (valueIso == null && !startEmpty) androidx.compose.runtime.LaunchedEffect(Unit) { onChange(today) }
    val v = toCal(iso, cal)
    val t = toCal(today, cal)
    val ty = t.y
    val empty = startEmpty && valueIso == null
    val after = { x: CalDate -> maxToday && (x.y > t.y || (x.y == t.y && (x.m > t.m || (x.m == t.m && x.d > t.d)))) }
    val emit = { x: CalDate -> onChange(toIso(cal, if (after(x)) t else x)) }
    val shown = { s: String -> if (empty) "—" else s }
    val digits = { n: Int -> LocaleDigits.toLocaleDigits(n.toString(), I18n.locale) }
    val c = DashtanTheme.colors
    @Composable fun Slash() = Text("/", fontSize = DashtanDimens.fsMd, color = c.textDim)
    val ctx = DatePickRules.Context(DatePickRules.Ymd(t.y, t.m, t.d), maxToday) { y, m -> daysIn(cal, y, m) }
    val first = { r: DatePickRules.Ymd -> onChange(toIso(cal, CalDate(r.y, r.m, r.d))) }
    val dayOptions = if (empty) (1..31).toList() else (1..daysIn(cal, v.y, v.m)).filter { !after(v.copy(d = it)) }
    val monthOptions = if (empty) (1..12).toList() else (1..12).filter { !after(v.copy(m = it, d = 1)) }
    // JalaliPicker: plain, day 65 / month the rest at 16px / year 80, 8 apart; bordered (.jalali-picker-pill,
    // 12/20 padding), day 54 / month the rest / year 68, all 14px, split by «/».
    val row = if (bordered) Modifier.fillMaxWidth().clip(CircleShape).border(1.dp, c.signalLine, CircleShape).padding(horizontal = 21.dp) else Modifier.fillMaxWidth()
    // A flex row stretches every select to the tallest (the 16px month): IntrinsicSize.Max + fillMaxHeight.
    Row(row.height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally), verticalAlignment = Alignment.CenterVertically) {
        PickerColumn(tr("jalaliPicker.label.day"), !bordered, Modifier.width(if (bordered) 54.dp else 65.dp)) {
            Select(shown(digits(v.d)), tr("jalaliPicker.aria.day"), dayOptions.map { it to digits(it) }, Modifier.fillMaxWidth(), SelectLook(plain = bordered)) {
                if (empty) first(DatePickRules.firstDay(it, ctx)) else emit(v.copy(d = it))
            }
        }
        if (bordered) Slash()
        PickerColumn(tr("jalaliPicker.label.month"), !bordered, Modifier.weight(1f)) {
            Select(shown(monthLabel(cal, v.m)), tr("jalaliPicker.aria.month"), monthOptions.map { it to monthLabel(cal, it) }, Modifier.fillMaxWidth(), SelectLook(plain = bordered, large = !bordered)) {
                if (empty) first(DatePickRules.firstMonth(it, ctx)) else emit(v.copy(m = it))
            }
        }
        if (bordered) Slash()
        PickerColumn(tr("jalaliPicker.label.year"), !bordered, Modifier.width(if (bordered) 68.dp else 80.dp)) {
            Select(shown(digits(v.y)), tr("jalaliPicker.aria.year"), ((ty - 1)..(if (maxToday) ty else ty + 1)).map { it to digits(it) }, Modifier.fillMaxWidth(), SelectLook(plain = bordered)) { emit(v.copy(y = it)) }
        }
    }
}

/**
 * pickers.jsx PickerColumn (`.picker-col`, 2026-12-25): the field's name above it, --fs-sm, --text-dim,
 * centred, 6 apart. The select keeps its own spoken name. [labelled] false is the archive pill, which has none.
 */
@Composable
private fun PickerColumn(label: String, labelled: Boolean, modifier: Modifier, content: @Composable () -> Unit) {
    if (!labelled) { Box(modifier.fillMaxHeight()) { content() }; return }
    Column(modifier.fillMaxHeight(), verticalArrangement = Arrangement.spacedBy(6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Text(label, fontSize = DashtanDimens.fsSm, color = DashtanTheme.colors.textDim, textAlign = TextAlign.Center, maxLines = 1,
            modifier = Modifier.fillMaxWidth().clearAndSetSemantics { })
        Box(Modifier.fillMaxWidth().weight(1f)) { content() }
    }
}

/** Month + year for the first period, ~15 years back; the value is Gregorian 'YYYY-MM'. */
@Composable
private fun MonthPicker(value: String?, cal: String, yearsBack: Int = 15, onChange: (String) -> Unit) {
    val today = DateCore.todayISO()
    val v = toCal(value?.let { "$it-01" } ?: today, cal)
    val t = toCal(today, cal)
    val ty = t.y
    // Onboarding.jsx MonthPicker (2026-11-29): empty shows «—», nothing after this month.
    val after = { y: Int, m: Int -> y > t.y || (y == t.y && m > t.m) }
    fun emit(y: Int, m: Int) = onChange(toIso(cal, if (after(y, m)) CalDate(t.y, t.m, 1) else CalDate(y, m, 1)).substring(0, 7))
    val shown = { s: String -> if (value == null) "—" else s }
    val digits = { n: Int -> LocaleDigits.toLocaleDigits(n.toString(), I18n.locale) }
    // Onboarding.jsx MonthPicker: the month takes the rest at 16px, the year 100 wide at 14px, 8 apart.
    Row(Modifier.fillMaxWidth().padding(bottom = 20.dp).height(IntrinsicSize.Max), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally)) {
        PickerColumn(tr("jalaliPicker.label.month"), true, Modifier.weight(1f)) {
            Select(shown(monthLabel(cal, v.m)), tr("jalaliPicker.aria.month"), (1..12).filter { !after(v.y, it) }.map { it to monthLabel(cal, it) }, Modifier.fillMaxWidth(), SelectLook(large = true)) { emit(v.y, it) }
        }
        PickerColumn(tr("jalaliPicker.label.year"), true, Modifier.width(100.dp)) {
            Select(shown(digits(v.y)), tr("jalaliPicker.aria.year"), (0..yearsBack).map { ty - it }.map { it to digits(it) }, Modifier.fillMaxWidth()) { emit(it, v.m) }
        }
    }
}

/** How a date [Select] draws: [plain] is a bare .jalali-picker-seg inside the archive pill; [large] is the 16px month. */
internal data class SelectLook(val plain: Boolean = false, val large: Boolean = false)

/**
 * One field of the date picker: `select.field` with `appearance:none` (--surface-2, a --line edge, the r-pill,
 * 12/8 padding, the value centred at 14px, the month at 16px), or a bare segment of the archive pill
 * ([PlainSegHeight] tall). Opens [SelectMenu], not Material's menu.
 */
@Composable
internal fun Select(shown: String, aria: String, options: List<Pair<Int, String>>, modifier: Modifier, look: SelectLook = SelectLook(), onPick: (Int) -> Unit) {
    val c = DashtanTheme.colors
    var open by remember { mutableStateOf(false) }
    var size by remember { mutableStateOf(IntSize.Zero) }
    val shape = RoundedCornerShape(DashtanDimens.rLg)
    val fontSize = if (look.large) DashtanDimens.fsMd else DashtanDimens.fsBase
    Box(modifier.fillMaxHeight()) {
        Box(
            (if (look.plain) Modifier.fillMaxWidth().heightIn(min = PlainSegHeight)
            else Modifier.fillMaxWidth().fillMaxHeight().heightIn(min = FieldSelectHeight).clip(shape).background(c.surface2).border(1.dp, c.line, shape))
                .onSizeChanged { size = it }.clickable(role = Role.DropdownList) { open = true }
                .semantics { contentDescription = "$aria: $shown" }
                .then(if (look.plain) Modifier else Modifier.padding(horizontal = 8.dp, vertical = 12.dp)),
            contentAlignment = Alignment.Center,
        ) { Text(shown, fontSize = fontSize, lineHeight = fontSize * 1.5f, color = c.text, maxLines = 1) }
        if (open) SelectMenu(size.width, size.height, options, options.firstOrNull { it.second == shown }?.first, { open = false }, onPick)
    }
}

/*
 * Chromium draws a <select> taller than its text line, so these are the PWA's boxes as measured on its
 * frames (visual-parity, 2026-11-12): select.field 51 with the 16px month in the row, and the archive
 * pill 55. Compose draws the pill's edge inside its box, so the bare segment is the whole 55.
 */
private val FieldSelectHeight = 51.dp
private val PlainSegHeight = 55.dp
