package com.dashtan.nativeapp.ui

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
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
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.toggleableState
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.ui.model.WikiMoments
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

// The wiki outside its tab (PWA 2026-11-01): WikiPage.jsx, PersonalAnswers.jsx, DangerCheck.jsx and the
// Calendar warning cards that launch the check. Built from existing pieces only: the card outline, the
// neutral confidence pill for «آزمایشی», PageButton pills, GuideShell, the ring checklist. Which entry
// shows when is WikiMoments' (one place, tested); every opener is null under decoy (MainActivity).

/** What the wiki sub-page opens on (App.jsx `openWiki` targets). */
sealed interface WikiTarget {
    data class Article(val id: String) : WikiTarget
    data object Search : WikiTarget
    /** [path] null: she chooses a path first. */
    data class Check(val path: String?) : WikiTarget
}

@Composable
fun rememberDangerTable(): WikiMoments.DangerTable {
    val ctx = LocalContext.current
    return remember { WikiMoments.parseDangerTable(AppContent.readAsset(ctx, "content/dangerCheck.json")) }
}

// ── «آزمایشی» ──

/** The «آزمایشی» pill: the Insights confidence pill's low tier (.conf-badge.conf-low), so it reads as a label. */
@Composable
fun ExperimentalPill() {
    val c = DashtanTheme.colors
    Text(tr("experimental.badge.label"), style = cssLine(DashtanDimens.fsXs), fontWeight = FontWeight.Medium, color = c.textDim, maxLines = 1,
        modifier = Modifier.clip(CircleShape).background(c.surface2).border(1.dp, c.line, CircleShape).padding(horizontal = 10.dp, vertical = 4.dp)) // 9/3 + the 1px border
}

@Composable
private fun ExperimentalNote() =
    Text(tr("experimental.badge.note"), fontSize = DashtanDimens.fsXs, color = DashtanTheme.colors.textDim, lineHeight = 19.sp)

/** ExperimentalBadge: the pill, then its one-line meaning. */
@Composable
fun ExperimentalBadge() {
    Column(Modifier.padding(bottom = 14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) { ExperimentalPill(); ExperimentalNote() }
}

/**
 * The «آزمایشی» badge on Urdu and Pashto reference content (translationReview.js): at the top of an opened
 * wiki article ([articleId]) and of each guide built from CONTENT. Renders nothing in any other locale, or for
 * an article on the reviewed list. Never placed on the danger check, the pregnancy/postpartum warning cards or the fever/TSS guide.
 */
@Composable
fun TranslationBadge(articleId: String? = null) {
    val ctx = LocalContext.current
    val review = remember { com.dashtan.nativeapp.ui.model.WikiModel.parseTranslationReview(AppContent.readAsset(ctx, "content/translationReview.json")) }
    if (com.dashtan.nativeapp.ui.model.WikiModel.showsTranslationBadge(review, LocalLocale.current, articleId)) ExperimentalBadge()
}

/**
 * PersonalCard (.card.personal-answer): 24px padding, 14px under it; the head row is the .eyebrow title and the
 * pill 8px apart, 6px over the disclaimer (.experimental-note: --fs-xs, line-height 1.7, 12px under it), then
 * the answers. Tinted inside an opened article (.wiki-row-body .personal-answer).
 */
@Composable
private fun PersonalCard(title: String, inArticle: Boolean = false, body: @Composable ColumnScope.() -> Unit) {
    val c = DashtanTheme.colors
    val shape = RoundedCornerShape(DashtanDimens.rCard)
    Column(
        Modifier.fillMaxWidth().padding(bottom = if (inArticle) 16.dp else 14.dp).clip(shape)
            .background(if (inArticle) c.surface2 else c.surface).border(1.dp, c.line, shape).padding(25.dp), // .card 24 + the 1px border
    ) {
        Row(Modifier.fillMaxWidth().padding(bottom = 6.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Eyebrow(title, Modifier.weight(1f))
            ExperimentalPill()
        }
        Text(tr("experimental.badge.note"), Modifier.padding(bottom = 12.dp), style = cssLine(DashtanDimens.fsXs, 1.7.em), color = c.textDim)
        body()
    }
}

/** `.personal-answer-body .note`: --fs-sm, line-height 1.9, 8px under it; `.personal-answer-step` in the text colour. */
@Composable
private fun AnswerText(s: String, strong: Boolean = false) =
    Text(s, Modifier.padding(bottom = 8.dp), style = cssLine(DashtanDimens.fsSm, 1.9.em), color = if (strong) DashtanTheme.colors.text else DashtanTheme.colors.textDim)

/** LatenessNote: Calendar shows it under the headline (with the link), the pregnancy-test article at its top (without). */
@Composable
fun LateNoteCard(note: WikiMoments.LateNote, inArticle: Boolean = false, onOpenArticle: ((String) -> Unit)? = null) {
    PersonalCard(tr("personal.late.title"), inArticle) {
        AnswerText(note.paragraphs[0])
        AnswerText(note.paragraphs[1], strong = true)
        // .wiki-moment-link: a .btn.btn-ghost, 10px under the last answer (whose own 8px margin collapses into it).
        onOpenArticle?.let { open -> Spacer(Modifier.height(2.dp)); PwaButton(note.link, null, BtnKind.Ghost) { open(note.article) } }
    }
}

/** DangerCheckLauncher: «do I have one of these now?» under a warning card and at the top of the three articles. */
@Composable
fun DangerCheckLauncher(onStart: () -> Unit) {
    Spacer(Modifier.height(10.dp))
    PageButton(tr("dangerCheck.launch.button"), onClick = onStart)
}

/** What an opened article shows above its answers (PersonalAnswers.jsx `personalNotesFor`). */
@Composable
fun ArticlePersonalNote(articleId: String, ctx: ArticleNoteContext) {
    when (val n = WikiMoments.ARTICLE_NOTES[articleId]) {
        WikiMoments.ArticleNote.Late -> ctx.late?.let { LateNoteCard(it, inArticle = true) }
        WikiMoments.ArticleNote.Opk -> ctx.opk?.let { lines -> PersonalCard(tr("personal.opk.title"), inArticle = true) { lines.forEach { AnswerText(it) } } }
        WikiMoments.ArticleNote.Drsp -> WikiMoments.drspNote(ctx.drspEnabled).let { (title, text) -> PersonalCard(title, inArticle = true) { AnswerText(text) } }
        is WikiMoments.ArticleNote.Check -> ctx.onStartCheck?.let { start -> Column(Modifier.padding(bottom = 12.dp)) { DangerCheckLauncher { start(n.path) } } }
        null -> {}
    }
}

/** The data behind the "for you" blocks, computed by the caller outside decoy only. */
data class ArticleNoteContext(
    val late: WikiMoments.LateNote?,
    val opk: List<String>?,
    val drspEnabled: Boolean,
    val onStartCheck: ((String) -> Unit)?,
)

// ── Calendar warning cards (components.jsx PregnancyWarningCard / PostpartumWarningCard / PregnancyEndCard) ──

/** One warning card's words: the collapsed row, the open title, the intro, the sign keys and the footnote. */
private data class WarningCopy(val header: String, val title: String, val intro: String, val signs: List<String>, val note: String)

@Composable
private fun WarningCard(copy: WarningCopy, open: Boolean, onStartCheck: (() -> Unit)?) {
    val c = DashtanTheme.colors
    // Re-keyed on `open`, as the PWA re-mounts it: a danger sign logged while it is on screen opens it.
    key(open) {
        GuideShell(copy.header, copy.title, startOpen = open) {
            GuideText(copy.intro, c.text, bottom = 6, weight = FontWeight.Medium)
            GuideBullets(copy.signs.map { tr(it) })
            GuideText(copy.note)
            onStartCheck?.let { DangerCheckLauncher(it) }
        }
    }
}

@Composable
fun PregnancyWarningCard(table: WikiMoments.DangerTable, open: Boolean, onStartCheck: (() -> Unit)?) =
    WarningCard(WarningCopy(tr("pregnancyWarning.card.header"), tr("pregnancyWarning.card.title"), tr("pregnancyWarning.card.intro"),
        table.cards["pregnancy"].orEmpty(), tr("pregnancyWarning.card.note")), open, onStartCheck)

@Composable
fun PostpartumWarningCard(table: WikiMoments.DangerTable, onStartCheck: (() -> Unit)?) =
    WarningCard(WarningCopy(tr("postpartumWarning.card.header"), tr("postpartumWarning.card.header"), tr("postpartumWarning.card.intro"),
        table.cards["afterBirth"].orEmpty(), tr("postpartumWarning.card.note")), open = false, onStartCheck)

@Composable
fun PregnancyEndCard(table: WikiMoments.DangerTable, onStartCheck: (() -> Unit)?) {
    val c = DashtanTheme.colors
    GuideShell(tr("pregnancyEnd.card.header"), tr("pregnancyEnd.card.title")) {
        GuideText(tr("pregnancyEnd.card.expect"))
        GuideText(tr("pregnancyEnd.card.redFlagsLabel"), c.text, bottom = 6, weight = FontWeight.Medium)
        GuideBullets(table.cards["pregnancyEnded"].orEmpty().map { tr(it) })
        GuideText(tr("pregnancyEnd.card.test"), bottom = 8)
        GuideText(tr("pregnancyEnd.card.feelings"))
        onStartCheck?.let { DangerCheckLauncher(it) }
    }
}

// ── Insights «سؤال داری؟» ──

/**
 * A heading, then a box that reads as an empty search field (card surface, strong outline, the magnifier at
 * its start). It is a button: it opens the wiki page with the caret in the real box. Absent when [onSearch] is null.
 */
@Composable
fun InsightsWikiEntry(onSearch: (() -> Unit)?) {
    if (onSearch == null) return
    val c = DashtanTheme.colors
    val shape = RoundedCornerShape(DashtanDimens.rSm)
    Column(Modifier.fillMaxWidth().padding(bottom = 22.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(tr("wikiEntry.insights.title"), fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text, modifier = Modifier.semantics { heading() })
        Row(Modifier.fillMaxWidth().heightIn(min = 50.dp).clip(shape).background(c.surface).border(1.dp, c.lineStrong, shape)
            .clickable(role = Role.Button, onClick = onSearch).padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            DIcon("search", 18.dp, c.text)
            Text(tr("wikiEntry.insights.placeholder"), fontSize = DashtanDimens.fsBase, color = c.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

// ── The sub-page (WikiPage.jsx) ──

/** .notif-page-head: the title, then the × (closes through the same path as the back gesture), and the intro. */
@Composable
private fun SubPageHead(title: String, intro: String, onClose: () -> Unit) {
    val c = DashtanTheme.colors
    Row(Modifier.fillMaxWidth().padding(bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(title, fontSize = DashtanDimens.fsLg, fontWeight = FontWeight.ExtraBold, color = c.text, modifier = Modifier.weight(1f).semantics { heading() })
        // The wiki page covers the header and its lock (QuickLock.kt).
        QuickLockButton()
        val close = tr("wikiPage.header.closeAriaLabel")
        Box(Modifier.size(44.dp).clip(CircleShape).clickable(role = Role.Button, onClick = onClose).semantics { contentDescription = close },
            contentAlignment = Alignment.Center) { Text("×", fontSize = 22.sp, color = c.text) }
    }
    Text(intro, fontSize = DashtanDimens.fsSm, color = c.textDim, lineHeight = 22.sp, modifier = Modifier.padding(bottom = 14.dp))
}

/** What the wiki page opens on and reads. [notes] is null under decoy. */
data class WikiPageRequest(val target: WikiTarget, val isDecoy: Boolean, val lifeStage: String?, val notes: ArticleNoteContext?, val onClose: () -> Unit)

/** The wiki as a full-screen page over the tabs: an article, the search with the caret in it, or the check. */
@Composable
fun WikiPageScreen(req: WikiPageRequest) {
    val c = DashtanTheme.colors
    val (target, isDecoy, lifeStage, notes, onClose) = req
    // .notif-page: the page palette (almond in light, the warm #1A150E in dark), as on «پروفایل من» and privacy.
    Box(Modifier.fillMaxSize().background(com.dashtan.nativeapp.ui.theme.PageSurfaces.background(com.dashtan.nativeapp.ui.theme.PageSurface.Cream))
        .padding(top = notifPageTop())) {
        if (target is WikiTarget.Check) {
            Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = DashtanDimens.gutter)) {
                SubPageHead(tr("dangerCheck.page.title"), tr("dangerCheck.chooser.intro"), onClose)
                DangerCheckCard(rememberDangerTable(), target.path)
                Spacer(Modifier.height(NavClearance))
            }
        } else {
            WikiScreen(isDecoy = isDecoy, lifeStage = lifeStage,
                initialArticleId = (target as? WikiTarget.Article)?.id, autoFocusSearch = target is WikiTarget.Search,
                notes = notes, header = { SubPageHead(tr("wiki.page.title"), tr("wiki.page.intro"), onClose) })
        }
    }
}

// ── The danger-sign check (DangerCheck.jsx) ──

/** One screen per step, no timers, nothing stored: she ticks what she has now and reads one outcome. */
@Composable
fun DangerCheckCard(table: WikiMoments.DangerTable, initialPath: String?) {
    val c = DashtanTheme.colors
    val ctx = LocalContext.current
    val fixed = initialPath?.takeIf { p -> table.paths.any { it.id == p } }
    var path by rememberSaveable { mutableStateOf(fixed) }
    var ticked by rememberSaveable { mutableStateOf(listOf<String>()) }
    var result by remember { mutableStateOf<WikiMoments.Outcome?>(null) }
    fun choose(p: String?) { path = p; ticked = emptyList(); result = null }
    val shape = RoundedCornerShape(DashtanDimens.rCard)
    Column(Modifier.fillMaxWidth().clip(shape).background(c.surface).border(1.dp, c.line, shape).padding(25.dp)) { // .card 24 + the 1px border
        if (WikiMoments.showsBadge(result.takeIf { path != null })) ExperimentalBadge()
        val current = path?.let { p -> table.paths.firstOrNull { it.id == p } }
        when {
            current == null -> Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                table.paths.forEach { p ->
                    // .btn.btn-ghost.danger-check-path: filled --surface-2 with a --line edge.
                    PwaButton(tr("dangerCheck.path.${p.id}"), null, BtnKind.Ghost) { choose(p.id) }
                }
            }
            result == null -> {
                Text(tr("dangerCheck.signs.question"), fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text,
                    lineHeight = 24.sp, modifier = Modifier.padding(bottom = 4.dp))
                current.signs.forEachIndexed { i, s ->
                    if (i > 0) HorizontalDivider(color = c.line)
                    val on = s.key in ticked
                    SignRow(tr(s.key, *(s.values ?: emptyMap()).map { it.key to it.value }.toTypedArray()), on) {
                        ticked = if (on) ticked - s.key else ticked + s.key
                    }
                }
                Spacer(Modifier.height(14.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Box(Modifier.weight(1f)) { PageButton(tr("dangerCheck.button.result"), primary = true) { result = WikiMoments.outcome(table, current.id, ticked) } }
                    if (fixed == null) Box(Modifier.weight(1f)) { PageButton(tr("dangerCheck.button.choose")) { choose(null) } }
                }
            }
            else -> {
                val kind = WikiMoments.resultKind(result!!)
                val emergency = kind == "emergency"
                val box = RoundedCornerShape(DashtanDimens.rMd)
                Column(Modifier.fillMaxWidth().clip(box)
                    .background(if (emergency) c.signalSoft else c.surface2)
                    .border(1.dp, when (kind) { "emergency" -> c.signalLine; "today" -> c.signal; else -> c.line }, box)
                    .padding(16.dp).semantics { liveRegion = LiveRegionMode.Polite },
                    verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(tr("dangerCheck.result.$kind.title"), fontSize = DashtanDimens.fsLg, fontWeight = FontWeight.ExtraBold,
                        color = if (emergency) c.signalText else c.text, modifier = Modifier.semantics { heading() })
                    // Outside Persian: no number in the text and no call button (115 is Iran's; pre-review G2).
                    val number = table.numberFor(com.dashtan.nativeapp.i18n.I18n.locale)
                    val text = if (number == null && (kind == "emergency" || kind == "today")) tr("dangerCheck.result.$kind.textNoNumber")
                               else tr("dangerCheck.result.$kind.text", "number" to (number ?: table.emergencyNumber))
                    Text(text, fontSize = DashtanDimens.fsSm, color = c.text, lineHeight = 23.sp)
                    // One tap to the phone's dialler; the number is not dialled for her.
                    if (emergency && number != null) {
                        Spacer(Modifier.height(6.dp))
                        PageButton(tr("dangerCheck.result.callButton", "number" to number), primary = true) {
                            runCatching { ctx.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:$number"))) }
                        }
                    }
                    Spacer(Modifier.height(6.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Box(Modifier.weight(1f)) { PageButton(tr("dangerCheck.button.again")) { choose(current.id) } }
                        if (fixed == null) Box(Modifier.weight(1f)) { PageButton(tr("dangerCheck.button.choose")) { choose(null) } }
                    }
                }
            }
        }
    }
}

/** The Visit-prep ring checklist row: the tangerine ring fills when ticked; the state is announced, not only drawn. */
@Composable
private fun SignRow(label: String, on: Boolean, onToggle: () -> Unit) {
    val c = DashtanTheme.colors
    Row(Modifier.fillMaxWidth().heightIn(min = 44.dp).clickable(role = Role.Checkbox, onClick = onToggle)
        .semantics(mergeDescendants = true) { toggleableState = if (on) ToggleableState.On else ToggleableState.Off }
        .padding(vertical = 12.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(Modifier.size(20.dp).clip(CircleShape).background(if (on) c.signal else androidx.compose.ui.graphics.Color.Transparent)
            .border(1.5.dp, c.signal, CircleShape), contentAlignment = Alignment.Center) {
            if (on) DIcon("check", 12.dp, androidx.compose.ui.graphics.Color.White)
        }
        Text(label, fontSize = DashtanDimens.fsSm, color = c.text, lineHeight = 21.sp, modifier = Modifier.weight(1f))
    }
}

/** What the wiki page needs to build the notes; the caller builds it outside decoy only (App.jsx `personal`). */
data class ArticleNoteRequest(val reader: WikiMoments.Reader, val calSystem: String, val drspEnabled: Boolean, val onStartCheck: ((String) -> Unit)?)

fun articleNoteContext(req: ArticleNoteRequest) = ArticleNoteContext(
    late = WikiMoments.lateNote(req.reader),
    opk = WikiMoments.opkNote(req.reader) { DateText.format(it, req.calSystem) },
    drspEnabled = req.drspEnabled,
    onStartCheck = req.onStartCheck,
)
