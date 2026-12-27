import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

// «دانستنی‌ها» (Wiki.jsx) and «غربالگری» (Screening.jsx), painted to index.css .screen-* / .wiki-* / .qz-*.
// The content, the groups, each card's title, badge and minutes, and the scoring are data (WikiModel,
// ScreeningModel, screeningList.<l>.json); these views only lay them out. Twin of ContentScreens.kt.

/// View-local state (no `@State`: see ios-native/AGENTS.md).
@MainActor final class WikiState: ObservableObject {
    @Published var query = ""
    @Published var openId: String? = nil
    @Published var filter = "all"
    /// Built once per language, not per keystroke: normalising every answer is the expensive part.
    /// Keyed on language AND reader: an adolescent's index holds only the articles she may see.
    private var searchCache: (key: String, index: [WikiSearch.Entry], synonyms: [[String]])?
    func search(_ articles: [WikiModel.Article], lang: String, reader: String?) -> [WikiModel.Article]? {
        let key = lang + "|" + (reader ?? "")
        if searchCache?.key != key {
            searchCache = (key, WikiSearch.buildIndex(articles), WikiSearch.parseSynonyms(WikiModel.shippedData("wiki.synonyms.\(lang)")))
        }
        guard let c = searchCache else { return nil }
        return WikiSearch.search(c.index, query, c.synonyms)
    }
}

@MainActor final class ScreeningState: ObservableObject {
    @Published var openId: String? = nil
    @Published var values: [Int?] = []
    @Published var step = 0
    @Published var selfHarmOpen = false
    @Published var filter = "all"
    /// The tool whose saved results are open (Screening.jsx historyId).
    @Published var historyId: String? = nil
    /// The record the save just wrote, for its undo; cleared whenever a quiz (re)starts, as the PWA's
    /// SaveResultControl state goes with the result screen.
    @Published var savedId: String? = nil
    /// The record just deleted on the history page, for its undo line; cleared on undo, another delete or leaving.
    @Published var deletedId: String? = nil
}

/// What the Screening tab gets from the app (App.jsx's props to Screening). `results` is the DISPLAY copy
/// (empty under decoy); `onSave` and `onDelete` are nil under decoy, so there is no save button, no list and
/// no delete there, and each action refuses under decoy as well (ScreeningArchive). `onSave` returns the saved
/// record's id, for undo; `onDelete` returns whether it removed one, and `onRestore` (the undo of a delete)
/// puts back only the record just deleted, once.
struct ScreeningSaving {
    var results: [ScreeningResults.Record] = []
    var calSystem = "jalali"
    var onSave: ((String, ScreeningResults.Summary) -> String?)? = nil
    var onDelete: ((String) -> Bool)? = nil
    var onRestore: ((String) -> Bool)? = nil
}

/// .screen-page-head: the page title and its one-line intro.
private struct ContentPageHead: View {
    let title: String
    let intro: String
    @Environment(\.dashtanColors) private var c
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(.dashtan(DashtanDimens.fsLg, .heavy)).foregroundStyle(c.text).accessibilityAddTraits(.isHeader)
            Text(intro).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).cssLine(DashtanDimens.fsSm, 1.9).fixedSize(horizontal: false, vertical: true)
        }
        .padding(.horizontal, 2).padding(.top, 2).padding(.bottom, 20)
    }
}

/// One row of pills that scrolls rather than wraps (no caller since 2026-12-26, when .wiki-filter-strip began to wrap
/// too; a pill wider than the row wraps its text, 18pt corners). `wrap` is .screen-filter-strip since 2026-12-25: the pills wrap onto a second row, 8 apart, so every group is in sight (the fourth showed as a
/// sliver at the edge nobody could tell was a filter).
private struct FilterStrip: View {
    let chips: [(id: String, label: String)]
    let selected: String
    var wrap = false
    let onSelect: (String) -> Void
    @Environment(\.dashtanColors) private var c
    var body: some View {
        if wrap {
            InsightsFlowLayout(spacing: 8) { chipViews }.frame(maxWidth: .infinity, alignment: .leading).padding(.bottom, 16)
        } else {
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) { chipViews }
            }
            // 2pt of padding and 16pt of margin under the strip.
            .padding(.bottom, 18)
        }
    }

    @ViewBuilder private var chipViews: some View {
                ForEach(chips, id: \.id) { chip in
                    let on = chip.id == selected
                    Button { onSelect(chip.id) } label: {
                        Text(chip.label).font(.dashtan(DashtanDimens.fsSm, .semibold)).foregroundStyle(on ? c.signalOnSoft : c.textDim)
                            .padding(.horizontal, 16).padding(.vertical, 8)
                            .background(on ? c.signalSoft : c.surface2, in: RoundedRectangle(cornerRadius: 18))
                            .overlay(RoundedRectangle(cornerRadius: 18).stroke(on ? c.signalLine : .clear, lineWidth: 1))
                            .frame(minHeight: 44)
                    }
                    .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
                }
    }
}

/// .screen-tool-badge / .wiki-row-badge: a plain pill carrying no verdict.
/// `icon` is `.badge-time` (2026-12-25): the drawn clock, 12 wide and 4 before the minutes, in place of the ⏱
/// emoji the text used to carry.
private struct MetaBadge: View {
    let text: String
    var icon: String? = nil
    @Environment(\.dashtanColors) private var c
    var body: some View {
        HStack(spacing: 4) {
            if let icon { DIcon(name: icon, size: 12).foregroundStyle(c.textDim).accessibilityHidden(true) }
            // One line that shrinks rather than ending in «…» (S13, 2026-12-04: «۱۹ پرس…», «۱۳ د…» at the largest sizes).
            Text(text).font(.dashtan(DashtanDimens.fsXs, .medium)).foregroundStyle(c.textDim).lineLimit(1).minimumScaleFactor(0.5)
        }
        .padding(.horizontal, 9).padding(.vertical, 2).background(c.surface, in: Capsule())
    }
}

/// .screen-group-head / .wiki-group-title: the small dim heading over a group.
private struct GroupHead: View {
    let title: String
    var icon: String? = nil
    @Environment(\.dashtanColors) private var c
    var body: some View {
        HStack(spacing: 8) {
            if let icon {
                DIcon(name: icon, size: 15).foregroundStyle(c.textDim).frame(width: 26, height: 26).background(c.surface2, in: Circle())
            }
            Text(title).font(.dashtan(DashtanDimens.fsSm, .bold)).foregroundStyle(c.textDim)
        }
        .padding(.bottom, 8).accessibilityAddTraits(.isHeader)
    }
}

// MARK: - Wiki

struct WikiScreen: View {
    @StateObject private var s: WikiState
    let locale: String
    /// Under decoy the articles stay and their illustrations go (Wiki.jsx).
    var isDecoy = false
    /// The DISPLAY profile's life stage: an adolescent sees only the allowlist (wikiAudience.js).
    var lifeStage: String? = nil
    /// As the sub-page (WikiPageView): opens and scrolls to one article.
    var initialArticleId: String? = nil
    /// As the sub-page: the caret in the search box.
    var autoFocusSearch = false
    /// The «آزمایشی» answers from her own data; nil under decoy.
    var notes: ArticleNoteContext? = nil
    /// Replaces the page heading (the sub-page has its own, with the ×).
    var header: AnyView? = nil
    @FocusState private var searchFocused: Bool
    @Environment(\.dashtanColors) private var c

    init(locale: String, isDecoy: Bool = false, lifeStage: String? = nil, initialArticleId: String? = nil,
         autoFocusSearch: Bool = false, notes: ArticleNoteContext? = nil, header: AnyView? = nil) {
        self.locale = locale; self.isDecoy = isDecoy; self.lifeStage = lifeStage; self.initialArticleId = initialArticleId
        self.autoFocusSearch = autoFocusSearch; self.notes = notes; self.header = header
        let state = WikiState()
        state.openId = initialArticleId
        _s = StateObject(wrappedValue: state)
    }

    var body: some View {
        let lang = I18n.baseLanguage(locale)
        let audience = WikiModel.parseAudience(WikiModel.shippedData("wiki.audience"))
        // Filtered before anything else reads it (search, groups, counts), as Wiki.jsx does.
        // The copy drawn: Latin runs isolated in RTL (Bidi.swift, the twin of src/bidi.js); ids and links keep their bytes.
        let articles = WikiModel.forReader(WikiModel.shippedData("wiki.\(lang)").flatMap { try? WikiModel.parseArticles(Bidi.isolateJSON($0, rtl: isRtlLocale(lang))) } ?? [],
                                           audience: audience, lifeStage: lifeStage)
        let groups = WikiModel.shippedData("wiki.groups").flatMap { try? WikiModel.parseGroups($0) } ?? []
        let byId = Dictionary(uniqueKeysWithValues: articles.map { ($0.id, $0) })
        // nil = no searchable word in the box (empty, or only two-letter fillers): the browse view stays.
        let results = s.query.trimmingCharacters(in: .whitespaces).isEmpty ? nil : s.search(articles, lang: lang, reader: lifeStage)
        ScrollViewReader { proxy in
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 0) {
                if let header { header } else { ContentPageHead(title: tr("wiki.page.title"), intro: tr("wiki.page.intro")) }
                searchField.padding(.bottom, 8)
                if let results {
                    if results.isEmpty {
                        Text(tr("wiki.search.empty")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).padding(.top, 8)
                    } else {
                        GroupHead(title: tr("wiki.search.resultCount", ["count": results.count]))
                        rows(results)
                    }
                } else {
                    // Hidden while searching: a strip that ignores taps above search results would read as broken.
                    FilterStrip(chips: [("all", tr("wiki.filter.all", ["count": articles.count]))] + groups.compactMap { g in
                        let n = g.ids.filter { byId[$0] != nil }.count
                        guard n > 0, let gid = g.ids.first else { return nil }
                        return (gid, "\(title(g, lang)) (\(LocaleDigits.toLocaleDigits(String(n))))")
                    }, selected: s.filter, wrap: true) { s.filter = $0 }
                    ForEach(Array(groups.enumerated()), id: \.offset) { _, g in
                        let present = g.ids.compactMap { byId[$0] }
                        if !present.isEmpty && (s.filter == "all" || g.ids.first == s.filter) {
                            GroupHead(title: title(g, lang))
                            rows(present).padding(.bottom, 24)
                        }
                    }
                }
                Text(tr("wiki.page.footer")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).cssLine(DashtanDimens.fsSm, 1.9)
                    .fixedSize(horizontal: false, vertical: true).padding(.top, 16)
                Color.clear.frame(height: navClearance)
            }
            .padding(.horizontal, DashtanDimens.gutter)
        }
        // Only ever opened as the .notif-page (WikiPageView): its cream page palette shows through.
        .onAppear {
            // The article she was sent to is brought into view once (Wiki.jsx scrollIntoViewSafe).
            if let id = initialArticleId { DispatchQueue.main.async { proxy.scrollTo(id, anchor: .top) } }
            if autoFocusSearch { searchFocused = true }
        }
        }
    }

    private func title(_ g: WikiModel.Group, _ lang: String) -> String { g.title[lang] ?? g.title["fa"] ?? "" }

    private var searchField: some View {
        HStack(spacing: 10) {
            DIcon(name: "search", size: 17).foregroundStyle(c.textDim)
            TextField("", text: $s.query).fieldPlaceholder(tr("wiki.search.placeholder"), showing: s.query.isEmpty, color: c.textDim)
                .font(.dashtan(DashtanDimens.fsBase)).foregroundStyle(c.text)
                .focused($searchFocused).accessibilityLabel(tr("wiki.search.placeholder"))
        }
        .padding(.horizontal, 14).padding(.vertical, 11)
        .background(c.surface2, in: RoundedRectangle(cornerRadius: DashtanDimens.rSm))
        .overlay(RoundedRectangle(cornerRadius: DashtanDimens.rSm).stroke(c.line, lineWidth: 1))
    }

    private func rows(_ list: [WikiModel.Article]) -> some View {
        VStack(spacing: 0) {
            ForEach(Array(list.enumerated()), id: \.element.id) { i, a in
                if i == 0 { c.line.frame(height: 1) }
                articleRow(a).id(a.id)
                if s.openId != a.id { c.line.frame(height: 1) }
            }
        }
    }

    private func runs(_ line: [WikiModel.Run]) -> Text {
        // A line's edge spaces are dropped, as HTML drops them at a block's edges (S22, 2026-12-04): the generated
        // data carries some (« If periods stop…»), and Text drew them as a stray indent.
        let last = line.count - 1
        return line.enumerated().reduce(Text("")) { acc, e in
            let (i, r) = e
            var s = Substring(r.t)
            if i == 0 { s = s.drop(while: { $0.isWhitespace }) }
            if i == last { while s.last?.isWhitespace == true { s = s.dropLast() } }
            var t = Text(String(s))
            if r.bold { t = t.bold() }
            if r.italic { t = t.italic() }
            if r.href != nil { t = t.underline() }
            return acc + t
        }
    }

    /// .wiki-row: title, a one-line lead and two badges; open, it turns into a soft card with the article.
    private func articleRow(_ a: WikiModel.Article) -> some View {
        let open = s.openId == a.id
        return VStack(alignment: .leading, spacing: 0) {
            Button { s.openId = open ? nil : a.id } label: {
                HStack(alignment: .top, spacing: 10) {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(a.title).font(.dashtan(15, .bold)).foregroundStyle(c.text).multilineTextAlignment(.leading)
                        if !open, let lead = a.lead, !lead.isEmpty {
                            Text(lead).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).lineLimit(1)
                        }
                        InsightsFlowLayout(spacing: 6) { // wraps, as the web's meta row does, rather than cutting a badge
                            MetaBadge(text: tr("wiki.article.itemCount", ["count": a.items.count]))
                            MetaBadge(text: tr("wiki.article.readTime", ["minutes": WikiModel.readMinutes(a)]), icon: "clock")
                        }
                        .padding(.top, 2)
                    }
                    Spacer(minLength: 0)
                    DIcon(name: "chevron_down", size: 18).foregroundStyle(c.textDim).rotationEffect(.degrees(open ? 180 : 0)).padding(.top, 3)
                }
                .padding(.vertical, 13).padding(.horizontal, 12).frame(minHeight: 44).contentShape(Rectangle())
            }
            .buttonStyle(.plain).accessibilityAddTraits(open ? .isSelected : [])
            if open { articleBody(a).padding(.horizontal, 12).padding(.bottom, 16) }
        }
        .background(open ? c.surface2 : .clear, in: RoundedRectangle(cornerRadius: DashtanDimens.rSm))
    }

    private func articleBody(_ a: WikiModel.Article) -> some View {
        let pics = pictures
        return VStack(alignment: .leading, spacing: 0) {
            // Urdu/Pashto: «آزمایشی» until this article is reviewed (translationReview.js). `locale` is the
            // language these articles were loaded in.
            if WikiModel.showsTranslationBadge(Self.translationReview, locale: locale, articleId: a.id) { ExperimentalBadge() }
            if let lead = a.lead, !lead.isEmpty {
                Text(lead).font(.dashtan(13)).foregroundStyle(c.textDim).cssLine(13, 1.75).fixedSize(horizontal: false, vertical: true).padding(.bottom, 16)
            }
            // "For you" (PersonalAnswers.jsx), computed from her own logs and marked «آزمایشی»; absent under decoy.
            if let notes { ArticlePersonalNote(articleId: a.id, ctx: notes) }
            ForEach(Array(a.items.enumerated()), id: \.offset) { i, item in
                VStack(alignment: .leading, spacing: 10) {
                    Text(item.q).font(.dashtan(15, .bold)).foregroundStyle(c.text).fixedSize(horizontal: false, vertical: true)
                    if let pic = pics.flatMap({ WikiModel.picture($0, articleId: a.id, index: i, view: .init(isDecoy: isDecoy, locale: locale, dark: c.isDark)) }) {
                        illustration(pic)
                    }
                    ForEach(Array(item.a.enumerated()), id: \.offset) { _, block in
                        ForEach(Array(block.lines.enumerated()), id: \.offset) { _, line in
                            runs(line).font(.dashtan(DashtanDimens.fsBase)).foregroundStyle(c.text).cssLine(DashtanDimens.fsBase, 2).fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    if !item.sourceList.isEmpty { sources(item.sourceList) }
                }
                .padding(.bottom, 18)
            }
            // Article-level references, shown as further reading rather than dropped. No article carries any today.
            if !a.sourceList.isEmpty { sources(a.sourceList, label: tr("wiki.article.furtherReadingLabel")) }
        }
        .readingText() // prose: her whole text size, past the app's ceiling (ReadingText.swift)
    }

    private var pictures: WikiModel.Illustrations? { WikiModel.shippedData("wikiIllustrations").flatMap(WikiModel.parseIllustrations) }
    private static let translationReview = WikiModel.parseTranslationReview(WikiModel.shippedData("translationReview"))

    /// .wiki-illustration-wrap, drawn by the PWA's component (Resources/wiki); spoken as its caption.
    @ViewBuilder private func illustration(_ pic: WikiModel.Picture) -> some View {
        #if canImport(UIKit)
        if let url = Bundle.main.url(forResource: pic.file, withExtension: "webp", subdirectory: "wiki"), let img = UIImage(contentsOfFile: url.path) {
            Image(uiImage: img).resizable().scaledToFit().frame(maxWidth: .infinity)
                .accessibilityElement().accessibilityLabel(pic.caption).accessibilityAddTraits(.isImage)
                .padding(.vertical, 4)
        }
        #endif
    }

    private func sources(_ list: [WikiModel.Source], label: String = tr("wiki.article.sourcesLabel")) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label).bold()
            ForEach(Array(list.enumerated()), id: \.offset) { _, src in
                if let h = src.href, let url = URL(string: h) { Link(src.t, destination: url).underline() } else { Text(src.t) }
            }
        }
        .font(.dashtan(11.5)).foregroundStyle(c.textDim)
    }
}

// MARK: - Screening

struct ScreeningScreen: View {
    @StateObject private var s = ScreeningState()
    let locale: String
    /// Saving results on her tap (2026-12-16); the default offers no saving, as under decoy.
    var saved = ScreeningSaving()
    /// The breast checklist's result links to the self-check guide and reminder (app-side, as the PWA's).
    var onOpenBreastCheck: () -> Void = {}
    @Environment(\.dashtanColors) private var c
    private static let groupIcons = ["mind": "moon", "reproductive": "drop", "general": "heart"]

    var body: some View {
        let lang = I18n.baseLanguage(locale)
        let model = WikiModel.shippedData("screening.\(lang)").flatMap { ScreeningModel(data: $0) }
        let list = WikiModel.shippedData("screeningList.\(lang)").flatMap(ScreeningModel.parsePickerList)
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                if let model, let list {
                    if let tool = model.readyTools().first(where: { $0.id == s.openId }) {
                        quiz(model, tool, list.cards[tool.id])
                    } else if let tool = model.readyTools().first(where: { $0.id == s.historyId }) {
                        savedHistory(model, tool, list.cards[tool.id])
                    } else if model.withheld {
                        ContentPageHead(title: tr("screening.page.title"), intro: tr("screening.page.withheldNote"))
                    } else {
                        picker(model, list)
                    }
                } else {
                    Text(tr("screening.page.loadError")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
                }
                Color.clear.frame(height: navClearance)
            }
            .padding(.horizontal, DashtanDimens.gutter)
        }
        .background(c.bg)
        #if DEBUG
        // `-dashtanOpenTool <n>`: the n-th ready tool opened at launch (the screen tour, ScreenTourTests). Never in release.
        .onAppear {
            let args = ProcessInfo.processInfo.arguments
            guard let k = args.firstIndex(of: "-dashtanOpenTool"), k + 1 < args.count, let n = Int(args[k + 1]), s.openId == nil,
                  let model = WikiModel.shippedData("screening.\(I18n.baseLanguage(locale))").flatMap({ ScreeningModel(data: $0) }) else { return }
            let tools = model.readyTools()
            if tools.indices.contains(n) { open(tools[n]) }
        }
        #endif
    }

    // The picker: title, the stateless banner, the group chips, then the cards per group.
    @ViewBuilder private func picker(_ model: ScreeningModel, _ list: ScreeningModel.PickerList) -> some View {
        let groups = model.pickerGroups(list)
        let total = groups.reduce(0) { $0 + $1.tools.count }
        ContentPageHead(title: tr("screening.page.title"), intro: tr("screening.page.intro"))
        // .storage-banner.is-info: nothing in this tab is stored, said up front rather than at the bottom.
        HStack(alignment: .top, spacing: 10) {
            DIcon(name: "info", size: 16).foregroundStyle(c.text).frame(width: 24, height: 24)
                .background(c.isDark ? Color.white.opacity(0.1) : Color.black.opacity(0.06), in: Circle())
            // Which sentence is TRUE depends on whether saving is possible in this view: under decoy there is no
            // save button, so the old "nothing is saved" line is the accurate one there.
            Text(saved.onSave != nil ? tr("screening.page.savedOnTapNote") : tr("screening.page.statelessNote")).font(.dashtan(13)).foregroundStyle(c.text).cssLine(13, 1.8).fixedSize(horizontal: false, vertical: true)
        }
        .padding(.vertical, 12).padding(.horizontal, 14).frame(maxWidth: .infinity, alignment: .leading)
        .background(c.fertileSoft, in: RoundedRectangle(cornerRadius: DashtanDimens.rMd))
        .overlay(RoundedRectangle(cornerRadius: DashtanDimens.rMd).stroke(c.fertileLine, lineWidth: 1))
        .overlay(alignment: .leading) { c.fertileLine.frame(width: 3).clipShape(RoundedRectangle(cornerRadius: 1.5)) }
        .padding(.bottom, 16).accessibilityElement(children: .combine)
        FilterStrip(chips: [("all", tr("screening.filter.all", ["count": total]))]
                    + groups.map { ($0.group.id, "\(tr($0.group.titleKey)) (\(LocaleDigits.toLocaleDigits(String($0.tools.count))))") },
                    selected: s.filter, wrap: true) { s.filter = $0 }
        ForEach(groups.filter { s.filter == "all" || $0.group.id == s.filter }, id: \.group.id) { g in
            GroupHead(title: tr(g.group.titleKey), icon: Self.groupIcons[g.group.id])
            ForEach(g.tools, id: \.id) { t in
                // Her last SAVED result for this tool, never a result she did not save.
                let mine = ScreeningResults.forTool(saved.results, t.id)
                toolRow(t, list.cards[t.id], icon: Self.groupIcons[g.group.id] ?? "leaf",
                        lastSaved: mine.first.map { ScreeningArchive.lastLine(parts(model, t, $0)) })
                if !mine.isEmpty {
                    ghostButton(tr("screening.history.open", ["n": mine.count])) { s.deletedId = nil; s.historyId = t.id }.padding(.bottom, 10)
                }
            }
            // .screen-group{margin-bottom:var(--lg)}: 32pt under the last row, whose own 10pt is already there.
            Color.clear.frame(height: 22)
        }
        Text(tr("screening.page.footer")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).cssLine(DashtanDimens.fsSm, 1.9)
            .fixedSize(horizontal: false, vertical: true).padding(.top, 8)
    }

    /// .screen-row: the whole card is the control.
    private func toolRow(_ t: ScreeningModel.Tool, _ card: ScreeningModel.Card?, icon: String, lastSaved: String?) -> some View {
        Button { open(t) } label: {
            HStack(spacing: 12) {
                DIcon(name: icon, size: 16).foregroundStyle(c.textDim).frame(width: 34, height: 34).background(c.surface, in: Circle())
                VStack(alignment: .leading, spacing: 4) {
                    Text(card?.title ?? t.title).font(.dashtan(15, .bold)).foregroundStyle(c.text).multilineTextAlignment(.leading)
                    Text(card?.desc ?? t.lead).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).cssLine(DashtanDimens.fsSm, 1.65)
                        .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                    InsightsFlowLayout(spacing: 6) { // .screen-tool-meta{flex-wrap:wrap}: a badge goes to a new row, never «…»
                        if let code = card?.code { MetaBadge(text: code) }
                        MetaBadge(text: tr("screening.tool.meta.questions", ["n": t.questions.count]))
                        if let m = card?.minutes { MetaBadge(text: tr("screening.tool.meta.minutes", ["n": m]), icon: "clock") }
                    }
                    .padding(.top, 2)
                    // .screen-row-status.screen-saved-last
                    if let lastSaved {
                        Text(lastSaved).font(.dashtan(12.5)).foregroundStyle(c.textDim).multilineTextAlignment(.leading)
                            .fixedSize(horizontal: false, vertical: true).padding(.top, 2)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                DIcon(name: "chevron_left", size: 16).foregroundStyle(c.textDim).pointing(.end)  // as .screen-row-chev
            }
            .padding(.vertical, 16).padding(.horizontal, 18)
            .background(c.surface2, in: RoundedRectangle(cornerRadius: DashtanDimens.rCard))
        }
        .buttonStyle(.plain).padding(.bottom, 10)
    }

    private func open(_ t: ScreeningModel.Tool) {
        s.values = Array(repeating: nil, count: t.questions.count); s.step = 0; s.selfHarmOpen = false; s.savedId = nil; s.openId = t.id
    }

    /// .btn.btn-ghost.btn-sm, sized to its label.
    private func ghostButton(_ label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(label).font(.dashtan(DashtanDimens.fsSm, .medium)).foregroundStyle(c.text)
                .padding(.horizontal, 15).padding(.vertical, 9).overlay(Capsule().stroke(c.line, lineWidth: 1)).frame(minHeight: 44)
        }
        .buttonStyle(.plain)
    }

    private func parts(_ m: ScreeningModel, _ t: ScreeningModel.Tool, _ r: ScreeningResults.Record) -> ScreeningArchive.LineParts {
        .init(date: DateText.format(r.date, calSystem: saved.calSystem, withYear: true), score: r.totalScore,
              max: m.scoreMax(t), bandTitle: r.band.flatMap { m.bandTitle(t, $0) })
    }

    /// Screening.jsx SavedHistory: her saved results for one tool, newest first, each deletable.
    @ViewBuilder private func savedHistory(_ m: ScreeningModel, _ tool: ScreeningModel.Tool, _ card: ScreeningModel.Card?) -> some View {
        let rows = ScreeningResults.forTool(saved.results, tool.id)
        ghostButton(tr("screening.quiz.back")) { s.historyId = nil; s.deletedId = nil }.padding(.bottom, 12)
        Text(tr("screening.history.title")).font(.dashtan(DashtanDimens.fsSm, .medium)).foregroundStyle(c.textDim)
        Text(card?.title ?? tool.title).font(.dashtan(20, .bold)).foregroundStyle(c.text).accessibilityAddTraits(.isHeader).padding(.top, 4)
        Text(tr("screening.history.note")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).cssLine(DashtanDimens.fsSm, 1.9)
            .fixedSize(horizontal: false, vertical: true).padding(.top, 6).padding(.bottom, 16)
        if let gone = s.deletedId {
            HStack(spacing: 8) {
                Text(tr("screening.history.deleted")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
                if let restore = saved.onRestore {
                    ghostButton(tr("screening.save.undo")) { _ = restore(gone); s.deletedId = nil }
                }
            }
            .accessibilityElement(children: .contain).padding(.bottom, 8)
        }
        if rows.isEmpty {
            Text(tr("screening.history.empty")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
        }
        ForEach(rows, id: \.id) { r in
            let p = parts(m, tool, r)
            let line = ScreeningArchive.itemLine(p)
            HStack(alignment: .center, spacing: 8) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(p.date).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text)
                    if !line.isEmpty { Text(line).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                if let del = saved.onDelete {
                    PageIconButton(icon: "trash", aria: tr("screening.history.deleteAria", ["date": p.date])) { if del(r.id) { s.deletedId = r.id } }
                }
            }
            .padding(.vertical, 6)
            Divider().overlay(c.line)
        }
    }

    /// Screening.jsx SaveResultControl: nothing happens until she taps; then a quiet line says it is kept on this
    /// phone, with an undo that removes exactly that record. Absent when saving is not offered (decoy). Only the
    /// two scalars `summarize` returns reach the save; the answers stay in this screen's state.
    @ViewBuilder private func saveControl(_ m: ScreeningModel, _ tool: ScreeningModel.Tool) -> some View {
        // No score and no titled band (breast, thyroid, uterine, perinatal, cervical) means no save button at all:
        // nothing she could compare next time (2026-12-16). The save action refuses it too.
        let summary = m.summarize(tool, s.values)
        if let onSave = saved.onSave, summary.totalScore != nil || !(summary.band.flatMap { m.bandTitle(tool, $0) } ?? "").isEmpty {
            if let id = s.savedId {
                HStack(spacing: 8) {
                    Text(tr("screening.save.done")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
                    ghostButton(tr("screening.save.undo")) { _ = saved.onDelete?(id); s.savedId = nil }
                }
                .accessibilityElement(children: .contain)
            } else {
                VStack(alignment: .leading, spacing: 6) {
                    PageButton(label: tr("screening.save.button")) {
                        if let id = onSave(tool.id, summary) { s.savedId = id }
                    }
                    Text(tr("screening.save.explain")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
                        .cssLine(DashtanDimens.fsSm, 1.9).fixedSize(horizontal: false, vertical: true)
                }
            }
        }
    }

    // The quiz: back, the instrument's name (full on question one), progress, the timeframe anchor, the options.
    @ViewBuilder private func quiz(_ m: ScreeningModel, _ tool: ScreeningModel.Tool, _ card: ScreeningModel.Card?) -> some View {
        let total = tool.questions.count
        let done = s.step >= total
        Button { s.openId = nil; s.savedId = nil } label: {
            Text(tr("screening.quiz.back")).font(.dashtan(DashtanDimens.fsSm, .medium)).foregroundStyle(c.text)
                // .btn-sm 14/9 + the 1pt border, which CSS counts inside the box.
                .padding(.horizontal, 15).padding(.vertical, 10).overlay(Capsule().stroke(c.line, lineWidth: 1)).frame(minHeight: 44)
        }
        .buttonStyle(.plain).padding(.bottom, 12)
        if s.step == 0 && !done {
            ContentPageHead(title: tool.title, intro: tool.lead)
            TranslationBadge() // Urdu/Pashto: «آزمایشی», never on the result (translationReview.js)
        } else {
            Text(tool.title).font(.dashtan(DashtanDimens.fsSm, .bold)).foregroundStyle(c.textDim).padding(.bottom, 14).accessibilityAddTraits(.isHeader)
        }
        if done {
            result(m, tool)
        } else {
            question(m, tool, total: total, timeframe: card?.timeframe)
        }
    }

    @ViewBuilder private func question(_ m: ScreeningModel, _ tool: ScreeningModel.Tool, total: Int, timeframe: String?) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(tr("screening.quiz.progress", ["n": s.step + 1, "total": total])).font(.dashtan(DashtanDimens.fsSm, .medium)).foregroundStyle(c.textDim)
                Spacer()
                if s.step > 0 {
                    Button { s.selfHarmOpen = false; s.step = max(0, s.step - 1) } label: {
                        Text(tr("screening.quiz.previous")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).frame(minHeight: 32)
                    }
                    .buttonStyle(.plain)
                }
            }
            GeometryReader { g in
                ZStack(alignment: .leading) {
                    Capsule().fill(c.surface2)
                    Capsule().fill(c.signal).frame(width: g.size.width * CGFloat(s.step) / CGFloat(max(1, total)))
                }
            }
            .frame(height: 5).accessibilityHidden(true)
        }
        .padding(.bottom, 18)
        if let timeframe {
            (Text(tr("screening.quiz.timeframeLabel")).bold().foregroundColor(c.text) + Text(" " + timeframe))
                .font(.dashtan(12.5)).foregroundStyle(c.textDim).cssLine(12.5, 1.6).fixedSize(horizontal: false, vertical: true)
                .padding(.vertical, 10).padding(.horizontal, 14).frame(maxWidth: .infinity, alignment: .leading)
                .background(c.fertileSoft, in: RoundedRectangle(cornerRadius: DashtanDimens.rSm))
                .overlay(RoundedRectangle(cornerRadius: DashtanDimens.rSm).stroke(c.fertileLine, lineWidth: 1))
                .padding(.bottom, 16)
        }
        Text(tool.questions[s.step]).font(.dashtan(18, .bold)).foregroundStyle(c.text).cssLine(18, 1.55).fixedSize(horizontal: false, vertical: true)
            .padding(.bottom, 14)
        VStack(spacing: 8) {
            ForEach(Array(m.options(tool, s.step).enumerated()), id: \.offset) { i, label in
                let on = s.values.indices.contains(s.step) && s.values[s.step] == i
                Button { pick(m, tool, i) } label: {
                    Text(label).font(.dashtan(14.5, on ? .bold : .medium)).foregroundStyle(on ? c.signalOnSoft : c.text)
                        .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading).padding(.horizontal, 18).padding(.vertical, 8)
                        .background(on ? c.signalSoft : c.surface2, in: RoundedRectangle(cornerRadius: DashtanDimens.rSm))
                        .overlay(RoundedRectangle(cornerRadius: DashtanDimens.rSm).stroke(on ? c.signal : c.line, lineWidth: 1))
                }
                .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        if s.values.indices.contains(s.step) && s.values[s.step] == nil {
            Text(tr("screening.quiz.tapHint")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).padding(.top, 10).padding(.horizontal, 2)
        }
        if s.selfHarmOpen { supportNote(m) }
    }

    /// Screening.jsx pick: a positive answer to the self-harm item waits for her; every other answer moves on.
    private func pick(_ m: ScreeningModel, _ tool: ScreeningModel.Tool, _ option: Int) {
        guard s.values.indices.contains(s.step) else { return }
        s.values[s.step] = option
        if m.pausesAfter(tool, step: s.step, option: option) { s.selfHarmOpen = true; return }
        s.selfHarmOpen = false
        // A short pause so the selected state is seen before the next question replaces it.
        let st = s, step = s.step, id = tool.id
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 120_000_000)
            if st.step == step && st.openId == id { st.step += 1 }
        }
    }

    /// .qz-support-note: the note under the question, and «ادامه» she taps herself.
    private func supportNote(_ m: ScreeningModel) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(m.selfHarmNote).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text).cssLine(DashtanDimens.fsSm, 1.9).fixedSize(horizontal: false, vertical: true)
            Button { s.selfHarmOpen = false; s.step += 1 } label: {
                Text(tr("screening.quiz.continue")).font(.dashtan(DashtanDimens.fsSm, .medium)).foregroundStyle(c.ctaText)
                    .padding(.horizontal, 18).frame(height: 36).background(c.cta, in: Capsule()).frame(minHeight: 44)
            }
            .buttonStyle(.plain)
        }
        .padding(.vertical, 12).padding(.horizontal, 14).frame(maxWidth: .infinity, alignment: .leading)
        .background(c.signalSoft, in: RoundedRectangle(cornerRadius: DashtanDimens.rSm))
        .overlay(RoundedRectangle(cornerRadius: DashtanDimens.rSm).stroke(c.signalLine, lineWidth: 1))
        .overlay(alignment: .leading) { c.signal.frame(width: 3) }
        .padding(.top, 14)
    }

    @ViewBuilder private func result(_ m: ScreeningModel, _ tool: ScreeningModel.Tool) -> some View {
        let blocks = m.resultBlocks(tool, s.values)
        VStack(alignment: .leading, spacing: 12) {
            ForEach(Array(blocks.enumerated()), id: \.offset) { i, text in
                if i == 0 {
                    Text(text).font(.dashtan(15, .bold)).foregroundStyle(c.text).fixedSize(horizontal: false, vertical: true)
                        .padding(.vertical, 8).padding(.horizontal, 14).background(c.surface2, in: RoundedRectangle(cornerRadius: 20))
                } else {
                    Text(text).font(.dashtan(13)).foregroundStyle(c.text).cssLine(13, 1.85).fixedSize(horizontal: false, vertical: true)
                }
            }
            if tool.id == "breast" {
                PageButton(label: tr("screening.breast.openGuide"), icon: "self_check", action: onOpenBreastCheck)
            }
            saveControl(m, tool)
            HStack(spacing: 8) {
                PageButton(label: tr("screening.result.restart")) { open(tool) }
                PageButton(label: tr("screening.result.backToList")) { s.openId = nil; s.savedId = nil }
            }
            .padding(.top, 8)
        }
    }
}
