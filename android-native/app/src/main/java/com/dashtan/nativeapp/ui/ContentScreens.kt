package com.dashtan.nativeapp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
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
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.focusRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.model.ScreeningArchive
import com.dashtan.nativeapp.ui.model.ScreeningModel
import com.dashtan.nativeapp.ui.model.WikiModel
import com.dashtan.nativeapp.ui.model.WikiSearch
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme
import kotlinx.coroutines.launch

// ---- Shared pieces (index.css .screen-page-head, the filter strips, the badges, the group heads) -----

@Composable
private fun ContentPageHead(title: String, intro: String) {
    val c = DashtanTheme.colors
    // .screen-page-head{margin:2px 2px 20px}; .screen-title --fs-lg 800 at line-height 1.3; the .note 6px under it at 1.9.
    Column(Modifier.padding(start = 2.dp, end = 2.dp, top = 2.dp, bottom = 20.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(title, style = cssLine(DashtanDimens.fsLg, 1.3.em), fontWeight = FontWeight.ExtraBold, color = c.text,
            modifier = Modifier.cssTightLines(DashtanDimens.fsLg, 1.3.em).semantics { heading() })
        Text(intro, style = cssLine(DashtanDimens.fsSm, 1.9.em), color = c.textDim)
    }
}

/**
 * One row of pills that scrolls rather than wraps, 2px of padding and 16px of margin under it (no caller
 * since 2026-12-26, when .wiki-filter-strip began to wrap too). [wrap] is .screen-filter-strip since 2026-12-25: the pills wrap onto a second row, 8 apart, so
 * every group is in sight (the fourth showed as a sliver at the edge nobody could tell was a filter).
 * A chip is its 8px 16px padding around one --fs-sm line (36px); Compose widens the touch target of a
 * control that small by itself.
 */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
private fun FilterStrip(chips: List<Pair<String, String>>, selected: String, wrap: Boolean = false, onSelect: (String) -> Unit) {
    if (wrap) {
        androidx.compose.foundation.layout.FlowRow(Modifier.fillMaxWidth().padding(bottom = 16.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChips(chips, selected, oneLine = false, onSelect)
        }
        return
    }
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(bottom = 18.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        FilterChips(chips, selected, oneLine = true, onSelect)
    }
}

@Composable
// `oneLine` = false in the wrapping strip (2026-12-26): a pill wider than the row breaks onto a second line rather than
// losing its end and its count (Armenian «Վերարտադրողական առողջություն, կոնք և …» at 360dp).
private fun FilterChips(chips: List<Pair<String, String>>, selected: String, oneLine: Boolean, onSelect: (String) -> Unit) {
    val c = DashtanTheme.colors
    run {
        chips.forEach { (id, label) ->
            val on = id == selected
            Text(label, style = cssLine(DashtanDimens.fsSm, CssNormalLine), fontWeight = FontWeight.SemiBold, color = if (on) c.signalOnSoft else c.textDim, maxLines = if (oneLine) 1 else Int.MAX_VALUE,
                modifier = Modifier.clip(RoundedCornerShape(18.dp)).clickable(role = Role.Tab) { onSelect(id) }.semantics { this.selected = on }
                    .background(if (on) c.signalSoft else c.surface2)
                    .border(1.dp, if (on) c.signalLine else Color.Transparent, RoundedCornerShape(18.dp)).padding(horizontal = 16.dp, vertical = 8.dp))
        }
    }
}

/**
 * .screen-tool-badge / .wiki-row-badge: a plain pill carrying no verdict. [icon] is `.badge-time` (2026-12-25):
 * the drawn clock, 12 wide and 4 before the minutes, in place of the ⏱ emoji the text used to carry.
 */
@Composable
private fun MetaBadge(text: String, icon: String? = null) {
    val c = DashtanTheme.colors
    // 11px at line-height 1.3, 2px 9px padding.
    Row(Modifier.clip(CircleShape).background(c.surface).padding(horizontal = 9.dp, vertical = 2.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        icon?.let { DIcon(it, 12.dp, tint = c.textDim) }
        Text(text, style = cssLine(DashtanDimens.fsXs, 1.3.em), fontWeight = FontWeight.Medium, color = c.textDim, maxLines = 1,
            modifier = Modifier.cssTightLines(DashtanDimens.fsXs, 1.3.em))
    }
}

/** .screen-group-head / .wiki-group-title: the small dim heading over a group. */
@Composable
private fun GroupHead(title: String, icon: String? = null) {
    val c = DashtanTheme.colors
    Row(Modifier.padding(bottom = 8.dp).semantics(mergeDescendants = true) { heading() }, verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        if (icon != null) Box(Modifier.size(26.dp).clip(CircleShape).background(c.surface2), contentAlignment = Alignment.Center) { DIcon(icon, 15.dp, c.textDim) }
        // .screen-group-title / .wiki-group-title: --fs-sm, 600, .02em.
        Text(title, style = cssLine(DashtanDimens.fsSm, tracking = 0.02.em), fontWeight = FontWeight.SemiBold, color = c.textDim)
    }
}

@Composable
private fun ContentColumn(background: Color = DashtanTheme.colors.bg, content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxSize().background(background).verticalScroll(rememberScrollState()).padding(horizontal = DashtanDimens.gutter)) {
        content()
        Spacer(Modifier.height(NavClearance))
    }
}

// ---- Wiki («دانستنی‌ها») ------------------------------------------------------------------------

/**
 * Wiki.jsx: search, the group chips (hidden while searching), groups of rows; a row opens in place. Under decoy
 * the articles stay and their illustrations go. As the sub-page (WikiPageScreen): [header] replaces the page
 * heading, [initialArticleId] opens and scrolls to one article, [autoFocusSearch] puts the caret in the box,
 * and [notes] adds the «آزمایشی» answers from her own data (null under decoy).
 */
@Composable
fun WikiScreen(isDecoy: Boolean = false, lifeStage: String? = null, initialArticleId: String? = null, autoFocusSearch: Boolean = false,
               notes: ArticleNoteContext? = null, header: (@Composable () -> Unit)? = null) {
    val ctx = LocalContext.current
    val locale = LocalLocale.current
    val c = DashtanTheme.colors
    val lang = I18n.baseLanguage(locale)
    val audience = remember { WikiModel.parseAudience(AppContent.readAsset(ctx, "content/wiki.audience.json")) }
    // Filtered before anything else reads it (search, groups, counts), as Wiki.jsx does.
    val articles = remember(locale, lifeStage) {
        WikiModel.forReader(AppContent.readAsset(ctx, "content/wiki.$lang.json")?.let(WikiModel::parseArticles) ?: emptyList(), audience, lifeStage)
    }
    val groups = remember { AppContent.readAsset(ctx, "content/wiki.groups.json")?.let(WikiModel::parseGroups) ?: emptyList() }
    val byId = remember(articles) { articles.associateBy { it.id } }
    // Built once per article list, not per keystroke: normalising every answer is the expensive part.
    val searchIndex = remember(articles) { WikiSearch.buildIndex(articles) }
    val synonyms = remember(lang) { WikiSearch.parseSynonyms(AppContent.readAsset(ctx, "content/wiki.synonyms.$lang.json")) }
    val pictures = remember { WikiModel.parseIllustrations(AppContent.readAsset(ctx, "content/wikiIllustrations.json")) }
    val view = WikiModel.PictureView(isDecoy, locale, c.isDark)
    var query by rememberSaveable { mutableStateOf("") }
    var openId by rememberSaveable { mutableStateOf(initialArticleId) }
    var filter by rememberSaveable { mutableStateOf("all") }
    val focus = remember { androidx.compose.ui.focus.FocusRequester() }
    androidx.compose.runtime.LaunchedEffect(autoFocusSearch) { if (autoFocusSearch) runCatching { focus.requestFocus() } }
    val personal: (@Composable (String) -> Unit)? = notes?.let { n -> @Composable { id: String -> ArticlePersonalNote(id, n) } }
    val rows: @Composable (List<WikiModel.Article>) -> Unit = { list ->
        WikiRows(list, openId, { openId = it }, scrollTo = initialArticleId, personal = personal) { a, i ->
            pictures?.let { WikiModel.picture(it, a, i, view) }
        }
    }
    fun title(g: WikiModel.Group) = g.title[lang] ?: g.title["fa"] ?: ""
    // As the sub-page the column is transparent: the page's own surface shows edge to edge, under the
    // status bar too (it painted --bg below an almond strip until 2026-11-30).
    ContentColumn(if (header != null) Color.Transparent else c.bg) {
        if (header != null) header() else ContentPageHead(tr("wiki.page.title"), tr("wiki.page.intro"))
        Row(Modifier.fillMaxWidth().padding(bottom = 8.dp).clip(RoundedCornerShape(DashtanDimens.rSm)).background(c.surface2)
            .border(1.dp, c.line, RoundedCornerShape(DashtanDimens.rSm)).padding(horizontal = 14.dp, vertical = 11.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            DIcon("search", 17.dp, c.textDim)
            Box(Modifier.weight(1f)) {
                if (query.isEmpty()) Text(tr("wiki.search.placeholder"), fontSize = DashtanDimens.fsBase, color = c.textDim)
                androidx.compose.foundation.text.BasicTextField(query, { query = it }, singleLine = true,
                    textStyle = androidx.compose.ui.text.TextStyle(fontSize = DashtanDimens.fsBase, color = c.text),
                    cursorBrush = androidx.compose.ui.graphics.SolidColor(c.signal),
                    modifier = Modifier.fillMaxWidth().focusRequester(focus))
            }
        }
        // null = no searchable word in the box (empty, or only two-letter fillers): the browse view stays.
        val results = remember(query, searchIndex, synonyms) { if (query.isBlank()) null else WikiSearch.search(searchIndex, query, synonyms) }
        if (results != null) {
            if (results.isEmpty()) Text(tr("wiki.search.empty"), fontSize = DashtanDimens.fsSm, color = c.textDim, modifier = Modifier.padding(top = 8.dp))
            else { GroupHead(tr("wiki.search.resultCount", "count" to results.size)); rows(results) }
        } else {
            // Hidden while searching: a strip that ignores taps above search results would read as broken.
            FilterStrip(listOf("all" to tr("wiki.filter.all", "count" to articles.size)) + groups.mapNotNull { g ->
                val n = g.ids.count { it in byId }
                val gid = g.ids.firstOrNull()
                if (n == 0 || gid == null) null else gid to "${title(g)} (${LocaleDigits.toLocaleDigits(n.toString())})"
            }, filter, wrap = true) { filter = it }
            groups.filter { filter == "all" || it.ids.firstOrNull() == filter }.forEach { g ->
                val present = g.ids.mapNotNull { byId[it] }
                if (present.isNotEmpty()) {
                    GroupHead(title(g))
                    rows(present)
                    Spacer(Modifier.height(24.dp))
                }
            }
        }
        Text(tr("wiki.page.footer"), fontSize = DashtanDimens.fsSm, color = c.textDim, lineHeight = 22.sp, modifier = Modifier.padding(top = 16.dp))
    }
}

// BringIntoViewRequester is still experimental in this Compose release (BOM 2025.01); it is the one
// API for "bring this row into view" inside a scrolling Column.
@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class)
@Composable
private fun WikiRows(list: List<WikiModel.Article>, openId: String?, onOpen: (String?) -> Unit, scrollTo: String? = null,
                     personal: (@Composable (String) -> Unit)? = null, picture: (String, Int) -> WikiModel.Picture?) {
    val c = DashtanTheme.colors
    list.forEachIndexed { i, a ->
        if (i == 0) HorizontalDivider(color = c.line)
        // The article she was sent to is brought into view once (Wiki.jsx scrollIntoViewSafe).
        val bring = remember { androidx.compose.foundation.relocation.BringIntoViewRequester() }
        // One frame first: until the row is laid out there is nothing to bring into view.
        if (a.id == scrollTo) androidx.compose.runtime.LaunchedEffect(a.id) {
            androidx.compose.runtime.withFrameNanos { }
            runCatching { bring.bringIntoView() }
        }
        Box(Modifier.bringIntoViewRequester(bring)) {
            WikiRow(a, open = openId == a.id, personal = personal, picture = picture) { onOpen(if (openId == a.id) null else a.id) }
        }
        if (openId != a.id) HorizontalDivider(color = c.line)
    }
}

/** .wiki-row: title, a one-line lead and two badges; open, it turns into a soft card with the article. */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
private fun WikiRow(raw: WikiModel.Article, open: Boolean, personal: (@Composable (String) -> Unit)?, picture: (String, Int) -> WikiModel.Picture?, onToggle: () -> Unit) {
    val c = DashtanTheme.colors
    // The copy drawn: Latin runs isolated in RTL (Bidi.kt, the twin of src/bidi.js); `raw` stays the data.
    val rtl = isRtlLocale(LocalLocale.current)
    val a = remember(raw, rtl) { com.dashtan.nativeapp.ui.model.Bidi.isolate(raw, WikiModel.Article.serializer(), rtl) }
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(DashtanDimens.rSm)).background(if (open) c.surface2 else Color.Transparent)) {
        Row(Modifier.fillMaxWidth().heightIn(min = 44.dp).clickable(onClick = onToggle).semantics { selected = open }.padding(horizontal = 12.dp, vertical = 13.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(a.title, fontSize = 15.sp, fontWeight = FontWeight.Bold, color = c.text, lineHeight = 21.sp)
                if (!open && a.lead.isNotEmpty()) Text(a.lead, fontSize = DashtanDimens.fsSm, color = c.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis)
                // Wraps, as the web's meta row does, rather than squeezing a badge.
                androidx.compose.foundation.layout.FlowRow(Modifier.padding(top = 2.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    MetaBadge(tr("wiki.article.itemCount", "count" to a.items.size))
                    MetaBadge(tr("wiki.article.readTime", "minutes" to WikiModel.readMinutes(raw)), icon = "clock")
                }
            }
            Box(Modifier.padding(top = 3.dp).graphicsLayer(rotationZ = if (open) 180f else 0f)) { DIcon("chevron_down", 18.dp, c.textDim) }
        }
        if (open) Column(Modifier.padding(start = 12.dp, end = 12.dp, bottom = 16.dp)) {
            TranslationBadge(a.id) // Urdu/Pashto: «آزمایشی» until this article is reviewed (translationReview.js)
            if (a.lead.isNotEmpty()) Text(a.lead, fontSize = 13.sp, color = c.textDim, lineHeight = 23.sp, modifier = Modifier.padding(bottom = 16.dp))
            // "For you" (PersonalAnswers.jsx), computed from her own logs and marked «آزمایشی»; absent under decoy.
            personal?.invoke(a.id)
            a.items.forEachIndexed { qi, item ->
                Column(Modifier.padding(bottom = 18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(item.q, fontSize = 15.sp, fontWeight = FontWeight.Bold, color = c.text)
                    picture(a.id, qi)?.let { WikiIllustration(it) }
                    item.a.forEach { block ->
                        block.lines.forEach { line ->
                            Text(buildAnnotatedString {
                                line.forEach { r ->
                                    when {
                                        r.href != null -> withStyle(SpanStyle(textDecoration = TextDecoration.Underline)) { append(r.t) }
                                        r.bold -> withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(r.t) }
                                        r.italic -> withStyle(SpanStyle(fontStyle = FontStyle.Italic)) { append(r.t) }
                                        else -> append(r.t)
                                    }
                                }
                            }, fontSize = DashtanDimens.fsBase, color = c.text, lineHeight = 28.sp)
                        }
                    }
                    if (item.sources.isNotEmpty()) WikiSources(tr("wiki.article.sourcesLabel"), item.sources)
                }
            }
            // Wiki.jsx's article-level references: citations the extractor could not tie to one answer, shown as
            // further reading rather than dropped (scripts/extract-wiki.cjs). No article carries any today.
            if (a.sources.isNotEmpty()) WikiSources(tr("wiki.article.furtherReadingLabel"), a.sources)
        }
    }
}

/** A source list under an answer or an article: the bold label, then each source, linked when it has an address. */
@Composable
private fun WikiSources(label: String, sources: List<WikiModel.Source>) {
    val c = DashtanTheme.colors
    val uri = LocalUriHandler.current
    Column {
        Text(label, fontSize = 11.5.sp, fontWeight = FontWeight.Bold, color = c.textDim)
        sources.forEach { s ->
            Text(s.t, fontSize = 11.5.sp, color = c.textDim, lineHeight = 18.sp,
                textDecoration = if (s.href != null) TextDecoration.Underline else null,
                modifier = if (s.href != null) Modifier.clickable { uri.openUri(s.href) } else Modifier)
        }
    }
}

// ---- Screening («غربالگری») ---------------------------------------------------------------------

private val GROUP_ICONS = mapOf("mind" to "moon", "reproductive" to "drop", "general" to "heart")

/**
 * What the Screening tab gets from the app (App.jsx's props to Screening). [results] is the DISPLAY copy
 * (empty under decoy); [onSave] and [onDelete] are null under decoy, so there is no save button, no list
 * and no delete there, and each action refuses under decoy as well (ScreeningArchive). [onSave] returns
 * the saved record's id, for undo; [onDelete] returns whether it removed one, and [onRestore] (the undo of a
 * delete) puts back only the record just deleted, once.
 */
data class ScreeningRequest(
    val results: List<com.dashtan.nativeapp.engine.ScreeningResults.Record> = emptyList(),
    val calSystem: String = "jalali",
    val onSave: ((String, com.dashtan.nativeapp.engine.ScreeningResults.Summary) -> String?)? = null,
    val onDelete: ((String) -> Boolean)? = null,
    val onRestore: ((String) -> Boolean)? = null,
    val onOpenBreastCheck: () -> Unit = {},
)

/**
 * Screening.jsx: the picker (title, the banner, chips, cards per group), one tool's quiz, or one tool's
 * saved results. Her answers are never stored; a result is stored only when she taps save (2026-12-16).
 */
@Composable
fun ScreeningScreen(req: ScreeningRequest = ScreeningRequest()) {
    val onOpenBreastCheck = req.onOpenBreastCheck
    val ctx = LocalContext.current
    val locale = LocalLocale.current
    val c = DashtanTheme.colors
    val lang = I18n.baseLanguage(locale)
    val model = remember(locale) { AppContent.readAsset(ctx, "content/screening.$lang.json")?.let(ScreeningModel::parse) }
    val list = remember(locale) { ScreeningModel.PickerList.parse(AppContent.readAsset(ctx, "content/screeningList.$lang.json")) }
    var openId by rememberSaveable { mutableStateOf<String?>(null) }
    var historyId by rememberSaveable { mutableStateOf<String?>(null) }
    var filter by rememberSaveable { mutableStateOf("all") }
    val tool = model?.readyTools()?.firstOrNull { it.id == openId }
    if (model == null || list == null) {
        ContentColumn { Text(tr("screening.page.loadError"), fontSize = DashtanDimens.fsSm, color = c.textDim) }
        return
    }
    if (tool != null) { Quiz(QuizRequest(model, tool, list.cards[tool.id], onOpenBreastCheck, req)) { openId = null }; return }
    val historyTool = model.readyTools().firstOrNull { it.id == historyId }
    if (historyTool != null) { SavedHistory(model, historyTool, list.cards[historyTool.id], req) { historyId = null }; return }
    if (model.withheld) {
        ContentColumn { ContentPageHead(tr("screening.page.title"), tr("screening.page.withheldNote")) }
        return
    }
    val groups = model.pickerGroups(list)
    ContentColumn {
        ContentPageHead(tr("screening.page.title"), tr("screening.page.intro"))
        // .storage-banner.is-info: nothing in this tab is stored, said up front rather than at the bottom.
        Row(Modifier.fillMaxWidth().padding(bottom = 16.dp).clip(RoundedCornerShape(DashtanDimens.rMd)).background(c.fertileSoft)
            .border(1.dp, c.fertileLine, RoundedCornerShape(DashtanDimens.rMd))
            .drawBehind { val w = 3.dp.toPx(); val x = if (layoutDirection == LayoutDirection.Rtl) size.width - w else 0f; drawRect(c.fertileLine, Offset(x, 0f), Size(w, size.height)) }
            .padding(horizontal = 14.dp, vertical = 12.dp).semantics(mergeDescendants = true) {},
            horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Box(Modifier.size(24.dp).clip(CircleShape).background(if (c.isDark) Color.White.copy(alpha = 0.1f) else Color.Black.copy(alpha = 0.06f)),
                contentAlignment = Alignment.Center) { DIcon("info", 16.dp, c.text) }
            // Which sentence is TRUE depends on whether saving is possible in this view: under decoy there is no
            // save button, so the old "nothing is saved" line is the accurate one there.
            Text(if (req.onSave != null) tr("screening.page.savedOnTapNote") else tr("screening.page.statelessNote"),
                style = cssLine(13.sp), color = c.text, modifier = Modifier.weight(1f))
        }
        FilterStrip(listOf("all" to tr("screening.filter.all", "count" to groups.sumOf { it.second.size })) +
            groups.map { (g, tools) -> g.id to "${tr(g.titleKey)} (${LocaleDigits.toLocaleDigits(tools.size.toString())})" }, filter, wrap = true) { filter = it }
        groups.filter { filter == "all" || it.first.id == filter }.forEach { (g, tools) ->
            val icon = GROUP_ICONS[g.id] ?: "leaf"
            GroupHead(tr(g.titleKey), icon)
            tools.forEach { t ->
                // Her last SAVED result for this tool, never a result she did not save.
                val mine = com.dashtan.nativeapp.engine.ScreeningResults.forTool(req.results, t.id)
                val last = mine.firstOrNull()?.let { savedParts(model, t, it, req.calSystem) }?.let(ScreeningArchive::lastLine)
                ToolRow(t, list.cards[t.id], icon, last) { openId = t.id }
                if (mine.isNotEmpty()) SmallGhostButton(tr("screening.history.open", "n" to mine.size), Modifier.padding(bottom = 10.dp)) { historyId = t.id }
            }
            // .screen-group{margin-bottom:var(--lg)}: 32px under the last row, whose own 10px is already there.
            Spacer(Modifier.height(22.dp))
        }
        Text(tr("screening.page.footer"), fontSize = DashtanDimens.fsSm, color = c.textDim, lineHeight = 22.sp, modifier = Modifier.padding(top = 8.dp))
    }
}

/** .screen-row: the whole card is the control. */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
private fun ToolRow(t: ScreeningModel.Tool, card: ScreeningModel.PickerList.Card?, icon: String, lastSaved: String?, onOpen: () -> Unit) {
    val c = DashtanTheme.colors
    Row(Modifier.fillMaxWidth().padding(bottom = 10.dp).clip(RoundedCornerShape(DashtanDimens.rCard)).background(c.surface2)
        .clickable(role = Role.Button, onClick = onOpen).padding(horizontal = 18.dp, vertical = 16.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(Modifier.size(34.dp).clip(CircleShape).background(c.surface), contentAlignment = Alignment.Center) { DIcon(icon, 16.dp, c.textDim) }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            // .screen-row-title 15px 700 at line-height 1.4; .screen-row-desc --fs-sm at 1.65.
            Text(card?.title ?: t.title, Modifier.cssTightLines(15.sp, 1.4.em), style = cssLine(15.sp, 1.4.em), fontWeight = FontWeight.Bold, color = c.text)
            Text(card?.desc ?: t.lead, style = cssLine(DashtanDimens.fsSm, 1.65.em), color = c.textDim)
            // .screen-tool-meta{flex-wrap:wrap;gap:6px}: a badge goes to a new row rather than being squeezed.
            androidx.compose.foundation.layout.FlowRow(Modifier.padding(top = 2.dp), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                card?.code?.let { MetaBadge(it) }
                MetaBadge(tr("screening.tool.meta.questions", "n" to t.questions.size))
                card?.let { MetaBadge(tr("screening.tool.meta.minutes", "n" to it.minutes), icon = "clock") }
            }
            // .screen-row-status.screen-saved-last
            lastSaved?.let { Text(it, fontSize = 12.5.sp, color = c.textDim, lineHeight = 20.sp, modifier = Modifier.padding(top = 2.dp)) }
        }
        ForwardChevron(16.dp, c.textDim) // .screen-row-chev
    }
}

/** .btn.btn-ghost.btn-sm, sized to its label. */
@Composable
private fun SmallGhostButton(label: String, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val c = DashtanTheme.colors
    Box(modifier.heightIn(min = 44.dp).clickable(role = Role.Button, onClick = onClick), contentAlignment = Alignment.Center) {
        Text(label, fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.Medium, color = c.text,
            modifier = Modifier.border(1.dp, c.line, CircleShape).padding(horizontal = 15.dp, vertical = 9.dp))
    }
}

private fun savedParts(model: ScreeningModel, tool: ScreeningModel.Tool, r: com.dashtan.nativeapp.engine.ScreeningResults.Record, cal: String) =
    ScreeningArchive.LineParts(DateText.format(r.date, cal, withYear = true), r.totalScore, model.scoreMax(tool), r.band?.let { model.bandTitle(tool, it) })

/** Screening.jsx SavedHistory: her saved results for one tool, newest first, each deletable. */
@Composable
private fun SavedHistory(model: ScreeningModel, tool: ScreeningModel.Tool, card: ScreeningModel.PickerList.Card?, req: ScreeningRequest, onClose: () -> Unit) {
    val c = DashtanTheme.colors
    val rows = com.dashtan.nativeapp.engine.ScreeningResults.forTool(req.results, tool.id)
    // After a delete: the same quiet line + undo as after a save, until she undoes, deletes another or leaves.
    var deletedId by remember(tool.id) { mutableStateOf<String?>(null) }
    ContentColumn {
        SmallGhostButton(tr("screening.quiz.back"), Modifier.padding(bottom = 12.dp), onClick = onClose)
        Text(tr("screening.history.title"), fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.Medium, color = c.textDim)
        Text(card?.title ?: tool.title, fontSize = 20.sp, fontWeight = FontWeight.Bold, color = c.text,
            modifier = Modifier.padding(top = 4.dp).semantics { heading() })
        Text(tr("screening.history.note"), fontSize = DashtanDimens.fsSm, color = c.textDim, lineHeight = 24.sp, modifier = Modifier.padding(top = 6.dp, bottom = 16.dp))
        deletedId?.let { gone ->
            Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(tr("screening.history.deleted"), fontSize = DashtanDimens.fsSm, color = c.textDim, modifier = Modifier.weight(1f, fill = false))
                req.onRestore?.let { restore -> SmallGhostButton(tr("screening.save.undo")) { restore(gone); deletedId = null } }
            }
        }
        if (rows.isEmpty()) Text(tr("screening.history.empty"), fontSize = DashtanDimens.fsSm, color = c.textDim)
        rows.forEach { r ->
            val p = savedParts(model, tool, r, req.calSystem)
            val line = ScreeningArchive.itemLine(p)
            Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(p.date, fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text)
                    if (line.isNotEmpty()) Text(line, fontSize = DashtanDimens.fsSm, color = c.textDim)
                }
                req.onDelete?.let { del -> PageIconButton("trash", tr("screening.history.deleteAria", "date" to p.date)) { if (del(r.id)) deletedId = r.id } }
            }
            HorizontalDivider(color = c.line)
        }
    }
}

/**
 * Screening.jsx SaveResultControl: nothing happens until she taps; then a quiet line says it is kept on this
 * phone, with an undo that removes exactly that record. Absent when saving is not offered (decoy). Its state
 * lives only while the result is on screen, so a restart starts unsaved, as on the PWA.
 */
@Composable
private fun SaveResultControl(req: ScreeningRequest, toolId: String, summary: () -> com.dashtan.nativeapp.engine.ScreeningResults.Summary) {
    val onSave = req.onSave ?: return
    val c = DashtanTheme.colors
    var savedId by remember(toolId) { mutableStateOf<String?>(null) }
    val id = savedId
    if (id != null) {
        Row(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(tr("screening.save.done"), fontSize = DashtanDimens.fsSm, color = c.textDim, modifier = Modifier.weight(1f, fill = false))
            SmallGhostButton(tr("screening.save.undo")) { req.onDelete?.invoke(id); savedId = null }
        }
        return
    }
    Column(Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        PageButton(tr("screening.save.button")) { onSave(toolId, summary())?.let { savedId = it } }
        Text(tr("screening.save.explain"), fontSize = DashtanDimens.fsSm, color = c.textDim, lineHeight = 22.sp)
    }
}

private data class QuizRequest(val model: ScreeningModel, val tool: ScreeningModel.Tool, val card: ScreeningModel.PickerList.Card?,
    val onOpenBreastCheck: () -> Unit, val screen: ScreeningRequest)

/** The quiz: back, the instrument's name (full on question one), progress, the timeframe anchor, the options, then the result. */
@Composable
private fun Quiz(q: QuizRequest, onClose: () -> Unit) {
    val (model, tool, card, onOpenBreastCheck) = q
    val c = DashtanTheme.colors
    val values = remember(tool.id) { mutableStateListOf<Int?>().apply { repeat(tool.questions.size) { add(null) } } }
    var step by rememberSaveable(tool.id) { androidx.compose.runtime.mutableIntStateOf(0) }
    var selfHarmOpen by rememberSaveable(tool.id) { mutableStateOf(false) }
    val total = tool.questions.size
    val done = step >= total
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    // Screening.jsx pick: a positive answer to the self-harm item waits for her; every other answer moves on after a short pause.
    fun pick(option: Int) {
        values[step] = option
        if (model.pausesAfter(tool, step, option)) { selfHarmOpen = true; return }
        selfHarmOpen = false
        val at = step
        scope.launch { kotlinx.coroutines.delay(120); if (step == at) step = at + 1 }
    }
    ContentColumn {
        Box(Modifier.padding(bottom = 12.dp).heightIn(min = 44.dp).clickable(onClick = onClose), contentAlignment = Alignment.Center) {
            Text(tr("screening.quiz.back"), fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.Medium, color = c.text,
                modifier = Modifier.border(1.dp, c.line, CircleShape).padding(horizontal = 15.dp, vertical = 10.dp)) // .btn-sm 14/9 + border
        }
        if (step == 0 && !done) {
            ContentPageHead(tool.title, tool.lead)
            TranslationBadge() // Urdu/Pashto: «آزمایشی», never on the result (translationReview.js)
        } else Text(tool.title, fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.Bold, color = c.textDim,
            modifier = Modifier.padding(bottom = 14.dp).semantics { heading() })
        if (done) {
            model.resultBlocks(tool, values.toList()).forEachIndexed { i, text ->
                if (i == 0) Text(text, fontSize = 15.sp, fontWeight = FontWeight.Bold, color = c.text,
                    modifier = Modifier.padding(bottom = 12.dp).clip(RoundedCornerShape(20.dp)).background(c.surface2).padding(horizontal = 14.dp, vertical = 8.dp))
                else Text(text, fontSize = 13.sp, color = c.text, lineHeight = 24.sp, modifier = Modifier.padding(bottom = 12.dp))
            }
            // App-side, as the PWA's: the breast checklist's result links to the self-check guide and reminder.
            if (tool.id == "breast") PageButton(tr("screening.breast.openGuide"), icon = "self_check", onClick = onOpenBreastCheck)
            // Only the two scalars summarize returns reach the save; the answers stay in this composable.
            // No score and no titled band (breast, thyroid, uterine, perinatal, cervical) means no save button at
            // all: nothing she could compare next time (2026-12-16). The save action refuses it too.
            val summary = model.summarize(tool, values.toList())
            if (summary.totalScore != null || !summary.band?.let { model.bandTitle(tool, it) }.isNullOrEmpty())
                SaveResultControl(q.screen, tool.id) { summary }
            Row(Modifier.padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Box(Modifier.weight(1f)) { PageButton(tr("screening.result.restart")) { for (i in values.indices) values[i] = null; step = 0; selfHarmOpen = false } }
                Box(Modifier.weight(1f)) { PageButton(tr("screening.result.backToList"), onClick = onClose) }
            }
            return@ContentColumn
        }
        Row(Modifier.fillMaxWidth().padding(bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(tr("screening.quiz.progress", "n" to step + 1, "total" to total), fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.Medium,
                color = c.textDim, modifier = Modifier.weight(1f))
            if (step > 0) Text(tr("screening.quiz.previous"), fontSize = DashtanDimens.fsSm, color = c.textDim,
                modifier = Modifier.heightIn(min = 32.dp).clickable { selfHarmOpen = false; step = maxOf(0, step - 1) }.padding(4.dp))
        }
        Box(Modifier.fillMaxWidth().padding(bottom = 18.dp).height(5.dp).clip(CircleShape).background(c.surface2)) {
            Box(Modifier.fillMaxWidth(step.toFloat() / total).fillMaxHeight().clip(CircleShape).background(c.signal))
        }
        card?.timeframe?.let { tf ->
            Text(buildAnnotatedString {
                withStyle(SpanStyle(fontWeight = FontWeight.Bold, color = c.text)) { append(tr("screening.quiz.timeframeLabel")) }
                append(" $tf")
            }, fontSize = 12.5.sp, color = c.textDim, lineHeight = 20.sp,
                modifier = Modifier.fillMaxWidth().padding(bottom = 16.dp).clip(RoundedCornerShape(DashtanDimens.rSm)).background(c.fertileSoft)
                    .border(1.dp, c.fertileLine, RoundedCornerShape(DashtanDimens.rSm)).padding(horizontal = 14.dp, vertical = 10.dp))
        }
        Text(tool.questions[step], fontSize = 18.sp, fontWeight = FontWeight.Bold, color = c.text, lineHeight = 28.sp, modifier = Modifier.padding(bottom = 14.dp))
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            model.options(tool, step).forEachIndexed { i, label ->
                val on = values[step] == i
                Text(label, fontSize = 14.5.sp, fontWeight = if (on) FontWeight.Bold else FontWeight.Medium, color = if (on) c.signalOnSoft else c.text,
                    modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp).clip(RoundedCornerShape(DashtanDimens.rSm))
                        .background(if (on) c.signalSoft else c.surface2).border(1.dp, if (on) c.signal else c.line, RoundedCornerShape(DashtanDimens.rSm))
                        .clickable(role = Role.Button) { pick(i) }.semantics { selected = on }.padding(horizontal = 18.dp, vertical = 14.dp))
            }
        }
        if (values[step] == null) Text(tr("screening.quiz.tapHint"), fontSize = DashtanDimens.fsSm, color = c.textDim, modifier = Modifier.padding(top = 10.dp))
        // .qz-support-note: the note under the question, and «ادامه» she taps herself.
        if (selfHarmOpen) Column(Modifier.fillMaxWidth().padding(top = 14.dp).clip(RoundedCornerShape(DashtanDimens.rSm)).background(c.signalSoft)
            .border(1.dp, c.signalLine, RoundedCornerShape(DashtanDimens.rSm)).padding(horizontal = 14.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(model.selfHarmNote, fontSize = DashtanDimens.fsSm, color = c.text, lineHeight = 22.sp)
            Box(Modifier.heightIn(min = 44.dp).clickable { selfHarmOpen = false; step++ }, contentAlignment = Alignment.Center) {
                Text(tr("screening.quiz.continue"), fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.Medium, color = c.ctaText,
                    modifier = Modifier.clip(CircleShape).background(c.cta).padding(horizontal = 18.dp, vertical = 8.dp))
            }
        }
    }
}

/** .wiki-illustration-wrap, drawn by the PWA's component (assets/wiki); spoken as its caption. */
@Composable
private fun WikiIllustration(pic: WikiModel.Picture) {
    val ctx = LocalContext.current
    val bitmap = remember(pic.file) {
        runCatching { ctx.assets.open(pic.file).use { android.graphics.BitmapFactory.decodeStream(it) }?.asImageBitmap() }.getOrNull()
    } ?: return
    androidx.compose.foundation.Image(bitmap, contentDescription = pic.caption, modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
        contentScale = androidx.compose.ui.layout.ContentScale.FillWidth)
}
