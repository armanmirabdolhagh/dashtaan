package com.dashtan.nativeapp.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.RoundRect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.disabled
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.core.JalaliCalendar
import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.core.Narengi
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.engine.ForecastAndProfile
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.model.CalendarGrid
import com.dashtan.nativeapp.ui.model.CalendarGrid.RunKind
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/**
 * The Calendar tab, drawn to the PWA's frames (src/tabs/Calendar.jsx + index.css .cycle-headline-*,
 * .cal-*, .cell, .range-pill-*): the cycle-day headline with Narengi, then the month card with its
 * legend and the circular day grid. What each cell shows is decided by [CalendarGrid]; this file only
 * paints it.
 */
@Composable
fun CalendarScreen(
    analysis: CycleEngine.AnalyzeResult,
    displayDays: Map<String, DayEntry>,
    isDecoy: Boolean,
    onSelectDay: (String) -> Unit,
    calSystem: String = "jalali",
    /** Where each Calendar tour step's target sits on screen (HELP_SCREENS calendar: headline, grid, legend). */
    onTourTarget: (Int, androidx.compose.ui.geometry.Rect) -> Unit = { _, _ -> },
    /** The blocks under the month (phase note, today's suggestions, share card). */
    sections: CalendarSectionsRequest? = null,
    /** The wiki's ways in from Calendar (2026-11-01); null under decoy, as App.jsx passes no opener there. */
    wiki: CalendarWiki? = null,
    /** Calendar.jsx's first-run button: log today as a period day (medium flow). Null keeps the plain grid. */
    onLogPeriodToday: (() -> Unit)? = null,
    /** In an unusually long cycle the headline's second line opens the bell, where the advice is. */
    onOpenBell: (() -> Unit)? = null,
    /** The notification ask (NotifPermissionCard.jsx), above everything else; null when it is not due. */
    notifAsk: NotifAsk? = null,
) {
    val today = DateCore.todayISO()
    // Calendar.jsx's first-run empty state (ported 2026-11-24): with nothing logged there is nothing to read
    // off a grid, so the whole tab is one card and a one-tap «امروز پریودمه — ثبت کن». Reached when she
    // skipped the last-period question in onboarding.
    if (!analysis.hasData && onLogPeriodToday != null) {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = DashtanDimens.gutter)) {
            notifAsk?.let { Box(Modifier.padding(top = 16.dp)) { NotifPermissionCard(it) } }
            CalendarEmptyCard(onLogPeriodToday)
        }
        return
    }
    val table = rememberDangerTable()
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = DashtanDimens.gutter),
    ) {
        // App.jsx draws the ask under the header, above the tab (where the install banner otherwise sits).
        notifAsk?.let { Box(Modifier.padding(top = 16.dp)) { NotifPermissionCard(it) } }
        // Tour targets, as HELP_SCREENS' selectors: the headline (falling back to the month), the grid, the month again for the legend.
        Box(Modifier.onGloballyPositioned { onTourTarget(0, it.boundsInRoot()) }) { CycleHeadline(analysis, displayDays, isDecoy, today, table, wiki, onOpenBell) }
        Box(Modifier.onGloballyPositioned { val r = it.boundsInRoot(); onTourTarget(1, r); onTourTarget(2, r) }) {
            MonthCard(analysis, displayDays, today, calSystem, onSelectDay)
        }
        // After a pregnancy ended (Calendar.jsx): what to expect and the red flags. Null under decoy in the engine
        // already (decoy-emptied history); the isDecoy check is belt-and-braces.
        if (analysis.recentPregnancyEnd != null && !isDecoy) PregnancyEndCard(table, wiki?.let { w -> { w.onStartCheck("pregnancyEnded") } })
        sections?.let { CalendarSections(it, analysis, displayDays) { onSelectDay(today) } }
        Spacer(Modifier.height(NavClearance))
    }
}

/** `.card` > `.empty`, `.divider`, `.btn.btn-signal`. The text's {br} is a line break. */
@Composable
private fun CalendarEmptyCard(onLog: () -> Unit) {
    val c = DashtanTheme.colors
    val shape = RoundedCornerShape(DashtanDimens.rCard)
    Column(Modifier.padding(top = 16.dp, bottom = 24.dp).fillMaxWidth().clip(shape).background(c.surface).border(1.dp, c.line, shape).padding(25.dp)) {
        Text(tr("calendar.empty.text", "br" to "\n"), fontSize = DashtanDimens.fsBase, lineHeight = 26.6.sp, color = c.textDim,
            textAlign = androidx.compose.ui.text.style.TextAlign.Center, modifier = Modifier.fillMaxWidth().padding(start = 6.dp, end = 6.dp, top = 14.dp, bottom = 4.dp))
        Box(Modifier.padding(vertical = 18.dp).fillMaxWidth().height(1.dp).background(c.line))
        PwaButton(tr("calendar.empty.logTodayButton"), null, BtnKind.Signal, onClick = onLog)
    }
}

// ── The headline block (.cycle-headline-block) ───────────────────────────────────────────────

@Composable
private fun CycleHeadline(a: CycleEngine.AnalyzeResult, days: Map<String, DayEntry>, isDecoy: Boolean, today: String,
                          table: com.dashtan.nativeapp.ui.model.WikiMoments.DangerTable, wiki: CalendarWiki?, onOpenBell: (() -> Unit)?) {
    if (!a.hasData) return
    val c = DashtanTheme.colors
    // Under decoy the pregnancy/postpartum state must not surface on the first screen she opens. Until 2026-12-23 one
    // generic sentence stood here, but only in those two states, so the sentence itself gave them away (P3): now nothing.
    when {
        isDecoy && (a.pregnantActive || a.postpartumActive) -> Unit
        // The warning cards open the danger-sign check on the same signs; the pregnancy one opens itself once
        // she logs a danger sign (Calendar.jsx, survey case 21).
        a.pregnantActive -> StatusCard(tr("calendar.pregnantActive.eyebrow"), tr("calendar.pregnantActive.text"), null) {
            PregnancyWarningCard(table, open = a.pregnancyDangerSign != null, onStartCheck = wiki?.let { w -> { w.onStartCheck("pregnancy") } })
        }
        a.postpartumActive -> StatusCard(
            tr("calendar.postpartumActive.eyebrow"),
            tr("calendar.postpartumActive.text"),
            a.lamLikelyEffective?.let { tr(if (it) "calendar.postpartumActive.lamActive" else "calendar.postpartumActive.lamInactive") },
        ) { PostpartumWarningCard(table, onStartCheck = wiki?.let { w -> { w.onStartCheck("afterBirth") } }) }
        // .cycle-headline-block: at least 17vh, its row centred in it.
        else -> Row(
            Modifier.fillMaxWidth().heightIn(min = shellInsets().headlineMinHeight).padding(headlinePadding()),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Column(Modifier.weight(1f)) {
                // .cycle-headline-greeting (2026-11-18): her first name, absent when she has none.
                com.dashtan.nativeapp.i18n.NameCopy.shortName(LocalProfileName.current).takeIf { it.isNotEmpty() }?.let { name ->
                    Text(tr(com.dashtan.nativeapp.i18n.NameCopy.greetingKey(java.time.LocalTime.now().hour), "name" to name),
                        style = cssLine(DashtanDimens.fsMd), color = c.textDim, modifier = Modifier.padding(bottom = 6.dp))
                }
                CycleDayTitle(a.cycleDay ?: 1)
                NextPeriodLine(a, today, onOpenBell?.takeIf { com.dashtan.nativeapp.ui.model.WikiMoments.headlineOpensBell(a) })
                // .cycle-headline-phase-remaining: --fs-sm, dim, 4px under the sub-line, balanced like it.
                phaseRemaining(a, today)?.let { (key, n) ->
                    Text(
                        if (n == null) tr(key) else tr(key, "days" to n, "count" to n),
                        style = cssLine(DashtanDimens.fsSm).cssBalanced(), color = c.textDim, modifier = Modifier.padding(top = 4.dp),
                    )
                }
            }
            // Narengi (src/narengi.js, ported in core/Narengi.kt): only in this branch, as in Calendar.jsx.
            // `days` is displayDays, so under decoy she reflects what the decoy view shows.
            val narengi = Narengi.display(days, today, java.time.LocalTime.now().hour, isDecoy)
            NarengiMascot(narengi, logged = Narengi.loggedOn(days, today))
        }
    }
}

/** `.cycle-headline-block{padding:18px 28px 30px}`, 12px at the sides up to 380px wide. */
@Composable
private fun headlinePadding() = shellInsets().blockInline.let { androidx.compose.foundation.layout.PaddingValues(start = it, end = it, top = 18.dp, bottom = 30.dp) }

/** The smallest the one-line cycle-day headline shrinks to, as a share of --fs-2xl. */
private const val MinHeadlineScale = 0.6f

/** «روزِ {day} سیکل» with the number in the signal colour (`.cycle-headline-num`). */
@Composable
private fun CycleDayTitle(day: Int) {
    val c = DashtanTheme.colors
    val marker = ""
    val sentence = tr("calendar.headline.cycleDay", "day" to marker)
    val digits = LocaleDigits.toLocaleDigits(day.toString(), I18n.locale)
    val text = buildAnnotatedString {
        val at = sentence.indexOf(marker)
        if (at < 0) { append(sentence); return@buildAnnotatedString }
        append(sentence.substring(0, at))
        withStyle(SpanStyle(color = c.signalText)) { append(digits) }
        append(sentence.substring(at + marker.length))
    }
    // .cycle-headline: --fs-2xl, 900, -.02em, line-height 1.15, on ONE line: when it
    // does not fit beside the mascot it shrinks a step at a time rather than wrapping.
    // NOT softWrap=false (2026-12-13): that lays the paragraph out at its measured intrinsic width, which for
    // this Black-weight, negatively-tracked Persian line comes out a hair narrower than what is drawn, so
    // Android broke the line anyway and maxLines=1 hid «سیکل» — while didOverflowWidth stayed false, so it
    // never shrank. Wrapping at the real width and reading a hidden second line as overflow catches both.
    // At the smallest step it may take a second line rather than lose a word (large system font sizes).
    var scale by remember(text) { androidx.compose.runtime.mutableFloatStateOf(1f) }
    val headlineSize = DashtanDimens.fs2xl * scale
    val atMin = scale <= MinHeadlineScale
    Text(text, Modifier.cssTightLines(headlineSize, 1.15.em), style = cssLine(headlineSize, 1.15.em, tracking = (-0.02).em), fontWeight = FontWeight.Black, color = c.text,
        maxLines = if (atMin) 2 else 1,
        onTextLayout = { if (!atMin && (it.didOverflowWidth || it.didOverflowHeight)) scale = maxOf(MinHeadlineScale, scale * 0.92f) })
}

/** The sub-line (src/cycleHeadline.js): a soft phrase on its own, or a count plus "until next period". */
@Composable
private fun NextPeriodLine(a: CycleEngine.AnalyzeResult, today: String, onOpenBell: (() -> Unit)?) {
    val h = ForecastAndProfile.nextPeriodHeadline(a, today)
    val key = h.key ?: return
    // The range key's noun agrees with its LAST number (Arabic «٣–٥ أيام», «٢٨–٣٢ يومًا»), so `to` selects.
    val label = tr(key, "count" to (h.count ?: h.to), "from" to h.from, "to" to h.to)
    val line = when {
        h.soft -> label
        h.overdue -> "$label ${tr("calendar.headline.overdueSuffix")}"
        else -> "$label ${tr("calendar.headline.dueSuffix")}"
    }
    // .cycle-headline-sub: --fs-md on the body's line, `text-wrap:balance` (two even lines, not a line and a stub).
    if (onOpenBell == null) {
        Text(line, style = cssLine(DashtanDimens.fsMd).cssBalanced(), color = DashtanTheme.colors.text, modifier = Modifier.padding(top = 10.dp))
        return
    }
    // .cycle-headline-link: underlined, and at least 44dp to tap.
    Box(Modifier.heightIn(min = 44.dp).clickable(role = androidx.compose.ui.semantics.Role.Button, onClick = onOpenBell).padding(top = 10.dp)) {
        Text(line, style = cssLine(DashtanDimens.fsMd).cssBalanced(), color = DashtanTheme.colors.text,
            textDecoration = androidx.compose.ui.text.style.TextDecoration.Underline)
    }
}

/**
 * How much longer the phase she may be told she is in usually lasts (Calendar.jsx `phaseRemaining`),
 * as (key, days-or-null). Reads `claimablePhase`, never `a.phase` directly.
 */
private fun phaseRemaining(a: CycleEngine.AnalyzeResult, today: String): Pair<String, Int?>? {
    if (!a.hasData || a.predictionsSuspended) return null
    return when (ForecastAndProfile.claimablePhase(a)) {
        "menstrual" -> {
            val left = a.periodLength - (a.cycleDay ?: 0)
            if (left <= 0) "calendar.phaseRemaining.menstrual.done" to null else "calendar.phaseRemaining.menstrual.daysLeft" to left
        }
        "follicular" -> ForecastAndProfile.fertileCountdownDates(a).first?.let { DateCore.diff(today, it) }?.takeIf { it > 0 }?.let { "calendar.phaseRemaining.follicular.startsIn" to it }
        "luteal" -> a.pmsStart?.let { DateCore.diff(today, it) }?.takeIf { it > 0 }?.let { "calendar.phaseRemaining.luteal.endsIn" to it }
        // No "pms" line: it repeated the headline's days-to-next figure (removed 2026-11-29, as Calendar.jsx).
        else -> null
    }
}

@Composable
private fun StatusCard(eyebrow: String, text: String, footnote: String?, extra: @Composable () -> Unit = {}) {
    val c = DashtanTheme.colors
    Column(
        Modifier.fillMaxWidth().padding(vertical = 14.dp)
            .border(1.dp, c.line, RoundedCornerShape(DashtanDimens.rCard)).padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Text(eyebrow, fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.Medium, color = c.textDim)
        // L1 (2026-12-06): `.note` with line-height 1.9 (Calendar.jsx), --fs-sm in --text-dim, not the body size in --text.
        Text(text, fontSize = DashtanDimens.fsSm, color = c.textDim, lineHeight = 22.8.sp)
        footnote?.let { Text(it, fontSize = 13.sp, color = c.textDim, lineHeight = 24.sp) }
        extra()
    }
}

/** What Calendar needs to open the wiki. */
data class CalendarWiki(
    val onOpenArticle: (String) -> Unit,
    val onStartCheck: (String) -> Unit,
)

// ── The month card (.cal-section) ────────────────────────────────────────────────────────────

@Composable
private fun MonthCard(a: CycleEngine.AnalyzeResult, days: Map<String, DayEntry>, today: String, calSystem: String, onSelectDay: (String) -> Unit) {
    // calendarMonth.js: a Jalali cursor for all three calendars (CalendarMonth).
    val todayJ = remember(today) { JalaliCalendar.g2jFromISO(today) }
    var cursor by remember { mutableStateOf(com.dashtan.nativeapp.ui.model.CalendarMonth.Cursor(todayJ.year, todayJ.month)) }
    val view = remember(cursor, calSystem, today) { com.dashtan.nativeapp.ui.model.CalendarMonth.monthView(calSystem, cursor, today) }
    fun step(dir: Int) { cursor = com.dashtan.nativeapp.ui.model.CalendarMonth.stepMonth(view, cursor, dir) }
    val month = remember(view) {
        val adj = com.dashtan.nativeapp.ui.model.CalendarMonth.adjacentDays(view, cursor, calSystem, today)
        ForecastAndProfile.CalendarMonthView(view.year, view.month, view.total, view.firstDow, view.firstIso, adj.lead, adj.trail)
    }
    val title = com.dashtan.nativeapp.ui.model.CalendarMonth.title(view)
    val forecast = remember(a) { ForecastAndProfile.forecastWindows(a) }
    val rows = remember(month, forecast, days, today) { CalendarGrid.build(CalendarGrid.Request(month, forecast, days, today)) }
    val showUnconfirmed = remember(a) { ForecastAndProfile.calendarFertileWindow(a)?.unconfirmed == true }

    // .cal-section: borderless and transparent, the grid sits straight on the page; at least 42vh, its
    // content centred, 28px in from the column (12px up to 380px wide), 16px under it.
    val insets = shellInsets()
    // .cal-swipe: the whole month, title and legend too (SwipeArea.jsx's third lesson). The arrows stay.
    Column(Modifier.fillMaxWidth().padding(bottom = 16.dp).heightIn(min = insets.monthMinHeight)
            .swipeArea(onPrev = { step(-1); true }, onNext = { step(1); true }).padding(horizontal = insets.blockInline),
        verticalArrangement = Arrangement.Center) {
        MonthHeader(
            title = cssUppercase(listOfNotNull(title.label, title.year).joinToString(" ")),
            onPrev = { step(-1) }, onNext = { step(1) },
        )
        Legend(showUnconfirmed, showSpotting = rows.any { r -> r.cells.any { it.spotting } }, showFertile = ForecastAndProfile.fertileTintApplies(a))
        WeekdayRow(view.kind)
        rows.forEach { row -> GridRow(row, onSelectDay) }
    }
}

@Composable
private fun MonthHeader(title: String, onPrev: () -> Unit, onNext: () -> Unit) {
    val c = DashtanTheme.colors
    // DOM order prev, title, next: RTL puts "previous" on the right. The arrows point outwards.
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    Row(Modifier.fillMaxWidth().padding(bottom = 22.dp), verticalAlignment = Alignment.CenterVertically) {
        NavCircle(if (rtl) "arrow_circle_right" else "arrow_circle_left", tr("calendar.nav.prevMonth"), onPrev)
        // .cal-title: --fs-xl, .01em, line-height 1.15, upper case (the caller's, by language).
        Text(
            title, modifier = Modifier.weight(1f).cssTightLines(DashtanDimens.fsXl, 1.15.em), textAlign = androidx.compose.ui.text.style.TextAlign.Center,
            style = cssLine(DashtanDimens.fsXl, 1.15.em, tracking = 0.01.em), fontWeight = FontWeight.Bold, color = c.text,
        )
        NavCircle(if (rtl) "arrow_circle_left" else "arrow_circle_right", tr("calendar.nav.nextMonth"), onNext)
    }
}

@Composable
private fun NavCircle(icon: String, label: String, onClick: () -> Unit) {
    Box(
        // .cal-nav-btn: 40px on screen (Compose widens a smaller control's touch target by itself).
        Modifier.size(40.dp).clip(CircleShape).clickable(onClick = onClick).semantics { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) { DIcon(icon, 30.dp, tint = DashtanTheme.colors.text) }
}

private enum class LegendMark { FILLED, OUTLINE, DASHED, SOFT }

@Composable
private fun Legend(showUnconfirmed: Boolean, showSpotting: Boolean, showFertile: Boolean) {
    val c = DashtanTheme.colors
    // .cal-legend: one centred row, `gap:0 clamp(6px,3vw,22px)`, 2px in from the sides.
    val gap = (LocalConfiguration.current.screenWidthDp * 0.03f).coerceIn(6f, 22f).dp
    val items: @Composable () -> Unit = {
        LegendItem(tr("calendar.legend.period"), c.signal, LegendMark.FILLED)
        LegendItem(tr("calendar.legend.predicted"), c.signalLine, LegendMark.OUTLINE)
        LegendItem(tr("calendar.legend.pms"), c.pms, LegendMark.OUTLINE)
        // No fertile item while the injection is late: nothing on the grid for it to explain (2026-12-10, C3).
        if (showFertile) LegendItem(tr("calendar.legend.fertile"), c.fertileLine, LegendMark.OUTLINE)
    }
    if (com.dashtan.nativeapp.i18n.I18n.baseLanguage(com.dashtan.nativeapp.i18n.I18n.locale) == "hy") {
        // `.cal-legend:lang(hy){flex-wrap:wrap;row-gap:6px}`: Armenian's longer words take a second line whole
        // instead of «Բեղմնավոր» breaking in two (2026-12-26).
        @OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
        androidx.compose.foundation.layout.FlowRow(Modifier.fillMaxWidth().padding(bottom = 20.dp).padding(horizontal = 2.dp),
            horizontalArrangement = Arrangement.spacedBy(gap, Alignment.CenterHorizontally), verticalArrangement = Arrangement.spacedBy(6.dp)) { items() }
    } else {
        Row(Modifier.fillMaxWidth().padding(bottom = 20.dp).padding(horizontal = 2.dp), horizontalArrangement = Arrangement.spacedBy(gap, Alignment.CenterHorizontally)) { items() }
    }
    // The conditional items share one extra line; spotting only while the month has a spotting day (2026-12-05).
    if (showUnconfirmed || showSpotting) {
        Row(Modifier.fillMaxWidth().padding(bottom = 20.dp), horizontalArrangement = Arrangement.spacedBy(gap, Alignment.CenterHorizontally)) {
            if (showSpotting) LegendItem(tr("calendar.legend.spotting"), c.signalLine, LegendMark.SOFT)
            if (showUnconfirmed) LegendItem(tr("calendar.legend.fertileOpen"), c.fertileLine, LegendMark.DASHED)
        }
    }
}

@Composable
private fun LegendItem(label: String, color: Color, mark: LegendMark) {
    // .cal-leg is row-reverse: the label comes first in reading order, the dot after it. Its sizes are
    // clamps on the screen width: gap clamp(4px,1.5vw,8px), type clamp(11px,3.4vw,14px) at line-height 1.3,
    // dot clamp(14px,4.5vw,18px).
    val vw = LocalConfiguration.current.screenWidthDp / 100f
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy((1.5f * vw).coerceIn(4f, 8f).dp)) {
        val type = (3.4f * vw).coerceIn(11f, 14f).sp
        Text(label, Modifier.cssTightLines(type, 1.3.em), style = cssLine(type, 1.3.em), color = DashtanTheme.colors.text)
        val soft = DashtanTheme.colors.signalSoft
        Canvas(Modifier.size((4.5f * vw).coerceIn(14f, 18f).dp)) {
            when (mark) {
                LegendMark.FILLED -> drawCircle(color)
                LegendMark.OUTLINE -> drawCircle(color, style = Stroke(1.5.dp.toPx()), radius = size.minDimension / 2 - 0.75.dp.toPx())
                LegendMark.DASHED -> drawCircle(color, radius = size.minDimension / 2 - 0.75.dp.toPx(),
                    style = Stroke(1.5.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(4f, 4f))))
                // .leg-spotting: the --signal-soft fill with a --signal-line ring.
                LegendMark.SOFT -> {
                    drawCircle(soft)
                    drawCircle(color, style = Stroke(1.5.dp.toPx()), radius = size.minDimension / 2 - 0.75.dp.toPx())
                }
            }
        }
    }
}

@Composable
private fun WeekdayRow(kind: String) {
    val labels = com.dashtan.nativeapp.ui.model.CalendarMonth.weekdayLabels(kind)
    Row(Modifier.fillMaxWidth().padding(bottom = 10.dp), horizontalArrangement = Arrangement.spacedBy(CellGap)) {
        // Labels in grid order: Sunday-first for Gregorian, Saturday-first otherwise (CalendarMonth.weekStart).
        for (i in 0..6) {
            // .cal-weekdays div: --fs-xs on the body's line, 4px above and below.
            Text(
                labels[i], modifier = Modifier.weight(1f).padding(vertical = 4.dp),
                textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                style = cssLine(DashtanDimens.fsXs), fontWeight = FontWeight.Medium, color = DashtanTheme.colors.textDim,
            )
        }
    }
}

private val CellGap = 3.dp
/** `.cal-grid{row-gap:14px}`. */
private val RowGap = 14.dp
private val TodayInset = 4.dp

@Composable
private fun GridRow(row: CalendarGrid.Row, onSelectDay: (String) -> Unit) {
    val c = DashtanTheme.colors
    BoxWithConstraints(Modifier.fillMaxWidth().padding(bottom = RowGap)) {
        val cell = (maxWidth - CellGap * 6) / 7
        // The range pills sit UNDER the cells, one per multi-day run (Calendar.jsx `.cal-grid-overlay`).
        Canvas(Modifier.fillMaxWidth().height(cell)) {
            row.pills.forEach { drawPill(it, cell.toPx(), CellGap.toPx(), c) }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(CellGap)) {
            row.cells.forEach { DayCell(it, cell, onSelectDay) }
        }
    }
}

private fun DrawScope.drawPill(p: CalendarGrid.Pill, cell: Float, gap: Float, c: com.dashtan.nativeapp.ui.theme.DashtanColors) {
    val inset = if (p.inset) TodayInset.toPx() else 0f
    val stroke = 1.5.dp.toPx()
    // Columns are LOGICAL (0 = inline start); under RTL column 0 is the right-most.
    val startX = p.colStart * (cell + gap)
    val endX = p.colEnd * (cell + gap) + cell
    val rtl = layoutDirection == LayoutDirection.Rtl
    val left = if (rtl) size.width - endX else startX
    val right = left + (endX - startX)
    // A cut end (the run carries on in the other week) is square and open, and the inset pill reaches
    // the row's edge there (index.css `.range-pill.cut-start` / `.cut-end`, 2026-12-25).
    val openLeft = if (rtl) p.cutEnd else p.cutStart
    val openRight = if (rtl) p.cutStart else p.cutEnd
    val l = left + if (openLeft) 0f else inset
    val r = right - if (openRight) 0f else inset
    val t = inset
    val b = cell - inset
    when (p.kind) {
        RunKind.PERIOD -> drawPath(pillFill(l, t, r, b, openLeft, openRight), c.signal)
        RunKind.SPOTTING -> drawPath(pillFill(l, t, r, b, openLeft, openRight), c.signalSoft)
        RunKind.PREDICTED -> drawPath(pillOutline(l, t, r, b, stroke, openLeft, openRight), c.signalLine, style = Stroke(stroke))
        RunKind.PMS -> drawPath(pillOutline(l, t, r, b, stroke, openLeft, openRight), c.pms, style = Stroke(stroke))
        RunKind.FERTILE -> drawPath(pillOutline(l, t, r, b, stroke, openLeft, openRight), c.fertileLine, style = Stroke(stroke))
        RunKind.FERTILE_OPEN -> drawPath(pillOutline(l, t, r, b, stroke, openLeft, openRight), c.fertileLine,
            style = Stroke(stroke, pathEffect = PathEffect.dashPathEffect(floatArrayOf(6f, 5f))))
    }
}

/** A filled pill: round ends, except a cut end, which is square. */
internal fun pillFill(l: Float, t: Float, r: Float, b: Float, openLeft: Boolean, openRight: Boolean): Path {
    val rad = CornerRadius((b - t) / 2)
    val lr = if (openLeft) CornerRadius.Zero else rad
    val rr = if (openRight) CornerRadius.Zero else rad
    return Path().apply { addRoundRect(RoundRect(l, t, r, b, topLeftCornerRadius = lr, topRightCornerRadius = rr, bottomRightCornerRadius = rr, bottomLeftCornerRadius = lr)) }
}

/**
 * A pill's outline, centred on the stroke so it stays inside the box: round ends, except a cut end,
 * which has no line at all, so the range runs on off the edge of the row.
 */
internal fun pillOutline(l: Float, t: Float, r: Float, b: Float, stroke: Float, openLeft: Boolean, openRight: Boolean): Path {
    val h = stroke / 2
    val top = t + h
    val bottom = b - h
    val rad = (bottom - top) / 2
    val x0 = if (openLeft) l else l + h
    val x1 = if (openRight) r else r - h
    if (!openLeft && !openRight) {
        return Path().apply { addRoundRect(RoundRect(x0, top, x1, bottom, CornerRadius(rad))) }
    }
    return Path().apply {
        moveTo(if (openLeft) x0 else x0 + rad, top)
        lineTo(if (openRight) x1 else x1 - rad, top)
        if (openRight) moveTo(x1, bottom) else arcTo(Rect(x1 - 2 * rad, top, x1, bottom), -90f, 180f, false)
        lineTo(if (openLeft) x0 else x0 + rad, bottom)
        if (!openLeft) arcTo(Rect(x0, top, x0 + 2 * rad, bottom), 90f, 180f, false)
    }
}

@Composable
private fun DayCell(cell: CalendarGrid.Cell, size: Dp, onSelectDay: (String) -> Unit) {
    val c = DashtanTheme.colors
    val digits = LocaleDigits.toLocaleDigits(cell.dayNumber.toString(), I18n.locale)
    if (cell.isAdjacent) {
        // The future days' colour, not .38 of the text: both are days she cannot tap.
        Box(Modifier.size(size), contentAlignment = Alignment.Center) {
            Text(digits, fontSize = DashtanDimens.fsBase, color = c.textDim)
        }
        return
    }
    val iso = cell.iso!!
    val spoken = cell.stateKeys().map { tr(it) }.takeIf { it.isNotEmpty() }?.joinToString(", ")
    val ownFill: Color? = when {
        cell.inRun -> null
        cell.period -> c.signal
        cell.spotting -> c.signalSoft
        else -> null
    }
    // A day that is not part of a pill draws its own circle (.cell.predicted / .pms-predicted / .fertile).
    val ownRing: Pair<Color, Boolean>? = when {
        cell.inRun || cell.period || cell.spotting -> null
        cell.predicted -> c.signalLine to false
        cell.pms -> c.pms to false
        cell.fertileOpen -> c.fertileLine to true
        cell.fertile -> c.fertileLine to false
        else -> null
    }
    val numberColor = when {
        cell.isToday -> c.bg
        cell.period -> Color.White
        // .cell.spotting{color:var(--signal-on-soft)}
        cell.spotting -> c.signalOnSoft
        cell.future -> c.textDim
        // .cell.pms-predicted{color:var(--pms-color)}: a past PMS day's number takes the PMS colour.
        cell.pms -> c.pms
        else -> c.text
    }
    Box(
        Modifier.size(size).clip(CircleShape)
            .then(if (cell.future) Modifier.semantics { disabled() } else Modifier.clickable { onSelectDay(iso) })
            // What the colours say, for a screen reader (Calendar.jsx dayStateKeys, 2026-12-23, P16).
            .semantics { spoken?.let { stateDescription = it } },
        contentAlignment = Alignment.Center,
    ) {
        Canvas(Modifier.fillMaxSize()) {
            val r = this.size.minDimension / 2
            ownFill?.let { drawCircle(it, r) }
            ownRing?.let { (color, dashed) ->
                drawCircle(color, r - 0.75.dp.toPx(), style = Stroke(1.5.dp.toPx(),
                    pathEffect = if (dashed) PathEffect.dashPathEffect(floatArrayOf(6f, 5f)) else null))
            }
            // Today is a solid disc in the text colour, inset so a ring or pill around it still shows.
            if (cell.isToday) drawCircle(c.text, r - TodayInset.toPx())
        }
        Text(
            digits, style = cssButtonLine(DashtanDimens.fsBase), color = numberColor,
            fontWeight = if (cell.isToday) FontWeight.Medium else FontWeight.Normal,
        )
        if (cell.hasNote) {
            Text("·", fontSize = DashtanDimens.fsMd, color = if (cell.isToday) c.bg else if (cell.period) Color.White else c.textDim,
                modifier = Modifier.align(Alignment.BottomCenter).padding(bottom = 1.dp))
        }
        if (cell.hasHeart) {
            Text("♥", fontSize = 9.sp, color = if (cell.period) Color.White else c.signalText,
                modifier = Modifier.align(Alignment.TopEnd).padding(top = 3.dp, end = 5.dp))
        }
    }
}

/** Room under the scrolling content for the floating nav pill (index.css `.app` padding-bottom). */
val NavClearance = 110.dp
