import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

// The wiki outside its tab (PWA 2026-11-01): WikiPage.jsx, PersonalAnswers.jsx, DangerCheck.jsx and the
// Calendar warning cards that launch the check. Built from existing pieces only: the card outline, the
// neutral confidence pill for «آزمایشی», PageButton pills, GuideShell, the ring checklist. Which entry
// shows when is WikiMoments' (one place, tested); every opener is nil under decoy (AppNavigationState.openWiki).
// Twin of WikiMomentsScreens.kt.

/// What the wiki sub-page opens on (App.jsx `openWiki` targets).
public enum WikiTarget: Equatable, Sendable {
    case article(String)
    case search
    /// nil: she chooses a path first.
    case check(String?)

    /// A fresh page per target, so switching from an article to the check starts the check clean.
    var key: String {
        switch self {
        case .article(let id): return "article:" + id
        case .search: return "search"
        case .check(let p): return "check:" + (p ?? "")
        }
    }
}

enum DangerTableStore {
    /// Shipped data, read once.
    static let shipped = WikiMoments.parseDangerTable(WikiModel.shippedData("dangerCheck"))
}

// MARK: «آزمایشی»

/// The «آزمایشی» pill: the Insights confidence pill's low tier (.conf-badge.conf-low), so it reads as a label.
struct ExperimentalPill: View {
    @Environment(\.dashtanColors) private var c
    var body: some View {
        Text(tr("experimental.badge.label")).font(.dashtan(DashtanDimens.fsXs, .medium)).foregroundStyle(c.textDim).lineLimit(1)
            .padding(.horizontal, 10).padding(.vertical, 4)  // .conf-badge 9/3 + the 1pt border
            .background(c.surface2, in: Capsule()).overlay(Capsule().stroke(c.line, lineWidth: 1))
    }
}

private struct ExperimentalNote: View {
    @Environment(\.dashtanColors) private var c
    var body: some View {
        Text(tr("experimental.badge.note")).font(.dashtan(DashtanDimens.fsXs)).foregroundStyle(c.textDim)
            .cssLine(DashtanDimens.fsXs, 1.7).fixedSize(horizontal: false, vertical: true)
    }
}

/// ExperimentalBadge: the pill, then its one-line meaning.
struct ExperimentalBadge: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 6) { ExperimentalPill(); ExperimentalNote() }.padding(.bottom, 14)
    }
}

/// The «آزمایشی» badge on Urdu and Pashto reference content (translationReview.js): at the top of an opened wiki
/// article (`articleId`) and of each guide built from CONTENT. Nothing in any other locale, or for an article on the
/// reviewed list. Never placed on the danger check, the pregnancy/postpartum warning cards or the fever/TSS guide.
struct TranslationBadge: View {
    var articleId: String? = nil
    private static let review = WikiModel.parseTranslationReview(WikiModel.shippedData("translationReview"))
    var body: some View {
        if WikiModel.showsTranslationBadge(Self.review, locale: I18n.locale, articleId: articleId) { ExperimentalBadge() }
    }
}

/// PersonalCard: a .card whose title row carries the pill; tinted inside an opened article.
private struct PersonalCard<Content: View>: View {
    let title: String
    var inArticle = false
    @ViewBuilder let content: () -> Content
    @Environment(\.dashtanColors) private var c
    /// .card.personal-answer: 24pt padding; the head row is the .eyebrow title and the pill 8pt apart, 6pt over the
    /// disclaimer (.experimental-note, 12pt under it), then the answers.
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 8) {
                Eyebrow(text: title)
                Spacer(minLength: 0)
                ExperimentalPill()
            }
            .padding(.bottom, 6)
            ExperimentalNote().padding(.bottom, 12)
            content()
        }
        .padding(24).frame(maxWidth: .infinity, alignment: .leading)
        .background(inArticle ? c.surface2 : c.surface, in: RoundedRectangle(cornerRadius: DashtanDimens.rCard))
        .overlay(RoundedRectangle(cornerRadius: DashtanDimens.rCard).stroke(c.line, lineWidth: 1))
        .padding(.bottom, inArticle ? 16 : 14)
    }
}

private struct AnswerText: View {
    let text: String
    var strong = false
    @Environment(\.dashtanColors) private var c
    var body: some View {
        // `.personal-answer-body .note`: --fs-sm at 1.9, 8pt under it.
        Text(text).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(strong ? c.text : c.textDim).cssLine(DashtanDimens.fsSm, 1.9)
            .fixedSize(horizontal: false, vertical: true).padding(.bottom, 8)
    }
}

/// LatenessNote: Calendar shows it under the headline (with the link), the pregnancy-test article at its top (without).
struct LateNoteCard: View {
    let note: WikiMoments.LateNote
    var inArticle = false
    var onOpenArticle: ((String) -> Void)? = nil
    var body: some View {
        PersonalCard(title: tr("personal.late.title"), inArticle: inArticle) {
            VStack(alignment: .leading, spacing: 0) {
                AnswerText(text: note.paragraphs.first ?? "")
                AnswerText(text: note.paragraphs.dropFirst().first ?? "", strong: true)
                // .wiki-moment-link: a .btn.btn-ghost, 10pt under the last answer (whose own 8pt collapses into it).
                if let onOpenArticle { PwaButton(label: note.link, icon: nil, kind: .ghost) { onOpenArticle(note.article) }.padding(.top, 2) }
            }
        }
    }
}

/// DangerCheckLauncher: «do I have one of these now?» under a warning card and at the top of the three articles.
struct DangerCheckLauncher: View {
    let onStart: () -> Void
    var body: some View { PageButton(label: tr("dangerCheck.launch.button"), action: onStart).padding(.top, 10) }
}

/// The data behind the "for you" blocks, computed by the caller outside decoy only (App.jsx `personal`).
struct ArticleNoteContext {
    let late: WikiMoments.LateNote?
    let opk: [String]?
    let drspEnabled: Bool
    let onStartCheck: ((String) -> Void)?

    /// What the wiki page needs to build the notes; built outside decoy only.
    struct Request {
        let reader: WikiMoments.Reader
        let calSystem: String
        let drspEnabled: Bool
        let onStartCheck: ((String) -> Void)?
    }
    init(_ r: Request) {
        late = WikiMoments.lateNote(r.reader)
        opk = WikiMoments.opkNote(r.reader) { DateText.format($0, calSystem: r.calSystem) }
        drspEnabled = r.drspEnabled
        onStartCheck = r.onStartCheck
    }
}

/// What an opened article shows above its answers (PersonalAnswers.jsx `personalNotesFor`).
struct ArticlePersonalNote: View {
    let articleId: String
    let ctx: ArticleNoteContext
    var body: some View {
        switch WikiMoments.articleNotes[articleId] {
        case .late?:
            if let late = ctx.late { LateNoteCard(note: late, inArticle: true) }
        case .opk?:
            if let lines = ctx.opk {
                PersonalCard(title: tr("personal.opk.title"), inArticle: true) {
                    VStack(alignment: .leading, spacing: 8) { ForEach(lines, id: \.self) { AnswerText(text: $0) } }
                }
            }
        case .drsp?:
            let n = WikiMoments.drspNote(drspEnabled: ctx.drspEnabled)
            PersonalCard(title: n.title, inArticle: true) { AnswerText(text: n.text) }
        case .check(let path)?:
            if let start = ctx.onStartCheck { DangerCheckLauncher { start(path) }.padding(.bottom, 12) }
        case nil:
            EmptyView()
        }
    }
}

// MARK: Calendar warning cards (components.jsx PregnancyWarningCard / PostpartumWarningCard / PregnancyEndCard)

/// One warning card's words: the collapsed row, the open title, the intro, the sign keys and the footnote.
private struct WarningCopy {
    let header: String
    let title: String
    let intro: String
    let signs: [String]
    let note: String
}

private struct WarningCard: View {
    let copy: WarningCopy
    var open = false
    let onStartCheck: (() -> Void)?
    @Environment(\.dashtanColors) private var c
    var body: some View {
        GuideShell(header: copy.header, title: copy.title, startOpen: open) {
            GuideText(text: copy.intro, color: c.text, bottom: 6, weight: .medium)
            GuideBullets(items: copy.signs.map { tr($0) })
            GuideText(text: copy.note)
            if let onStartCheck { DangerCheckLauncher(onStart: onStartCheck) }
        }
        // Re-keyed on `open`, as the PWA re-mounts it: a danger sign logged while it is on screen opens it.
        .id(open)
    }
}

struct PregnancyWarningCard: View {
    let open: Bool
    let onStartCheck: (() -> Void)?
    var body: some View {
        WarningCard(copy: WarningCopy(header: tr("pregnancyWarning.card.header"), title: tr("pregnancyWarning.card.title"),
                                      intro: tr("pregnancyWarning.card.intro"), signs: DangerTableStore.shipped.cards["pregnancy"] ?? [],
                                      note: tr("pregnancyWarning.card.note")), open: open, onStartCheck: onStartCheck)
    }
}

struct PostpartumWarningCard: View {
    let onStartCheck: (() -> Void)?
    var body: some View {
        WarningCard(copy: WarningCopy(header: tr("postpartumWarning.card.header"), title: tr("postpartumWarning.card.header"),
                                      intro: tr("postpartumWarning.card.intro"), signs: DangerTableStore.shipped.cards["afterBirth"] ?? [],
                                      note: tr("postpartumWarning.card.note")), onStartCheck: onStartCheck)
    }
}

struct PregnancyEndCard: View {
    let onStartCheck: (() -> Void)?
    @Environment(\.dashtanColors) private var c
    var body: some View {
        GuideShell(header: tr("pregnancyEnd.card.header"), title: tr("pregnancyEnd.card.title")) {
            GuideText(text: tr("pregnancyEnd.card.expect"))
            GuideText(text: tr("pregnancyEnd.card.redFlagsLabel"), color: c.text, bottom: 6, weight: .medium)
            GuideBullets(items: (DangerTableStore.shipped.cards["pregnancyEnded"] ?? []).map { tr($0) })
            GuideText(text: tr("pregnancyEnd.card.test"), bottom: 8)
            GuideText(text: tr("pregnancyEnd.card.feelings"))
            if let onStartCheck { DangerCheckLauncher(onStart: onStartCheck) }
        }
    }
}

// MARK: Insights «سؤال داری؟»

/// A heading, then a box that reads as an empty search field (card surface, strong outline, the magnifier at
/// its start). It is a button: it opens the wiki page with the caret in the real box. Absent when `onSearch` is nil.
struct InsightsWikiEntry: View {
    let onSearch: (() -> Void)?
    @Environment(\.dashtanColors) private var c
    var body: some View {
        if let onSearch {
            VStack(alignment: .leading, spacing: 8) {
                Text(tr("wikiEntry.insights.title")).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text).accessibilityAddTraits(.isHeader)
                Button(action: onSearch) {
                    HStack(spacing: 10) {
                        DIcon(name: "search", size: 18).foregroundStyle(c.text)
                        Text(tr("wikiEntry.insights.placeholder")).font(.dashtan(DashtanDimens.fsBase)).foregroundStyle(c.textDim).lineLimit(1)
                        Spacer(minLength: 0)
                    }
                    .padding(.horizontal, 14).padding(.vertical, 12).frame(minHeight: 50).contentShape(Rectangle())
                    .background(c.surface, in: RoundedRectangle(cornerRadius: DashtanDimens.rSm))
                    .overlay(RoundedRectangle(cornerRadius: DashtanDimens.rSm).stroke(c.lineStrong, lineWidth: 1))
                }
                .buttonStyle(.plain)
            }
            .frame(maxWidth: .infinity, alignment: .leading).padding(.bottom, 22)
        }
    }
}

// MARK: The sub-page (WikiPage.jsx)

/// .notif-page-head: the title, then the × , and the intro.
struct SubPageHead: View {
    let title: String
    let intro: String
    var closeLabel: String = tr("wikiPage.header.closeAriaLabel")
    let onClose: () -> Void
    @Environment(\.dashtanColors) private var c
    @Environment(\.notifPageTop) private var top
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text(title).font(.dashtan(DashtanDimens.fsLg, .heavy)).foregroundStyle(c.text).accessibilityAddTraits(.isHeader)
                Spacer()
                Button(action: onClose) { Text("×").font(.dashtan(22)).foregroundStyle(c.text).frame(width: 44, height: 44) }
                    .buttonStyle(.plain).accessibilityLabel(closeLabel)
            }
            // .notif-page's top: `max(env(safe-area-inset-top) + 14px, 56px)` (`\.notifPageTop`): 14 inside the safe area
            // on a phone whose top inset is 42 or more, up to 36 on an iPhone SE.
            .padding(.top, top).padding(.bottom, 10)
            Text(intro).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).cssLine(DashtanDimens.fsSm, 1.8)
                .fixedSize(horizontal: false, vertical: true).padding(.bottom, 14)
        }
    }
}

/// What the wiki page opens on and reads. `notes` is nil under decoy.
struct WikiPageRequest {
    let target: WikiTarget
    let locale: String
    let isDecoy: Bool
    let lifeStage: String?
    let notes: ArticleNoteContext?
    let onClose: () -> Void
}

/// The wiki as a full-screen page over the tabs: an article, the search with the caret in it, or the check.
struct WikiPageView: View {
    let req: WikiPageRequest
    @Environment(\.dashtanColors) private var c
    var body: some View {
        Group {
            if case .check(let path) = req.target {
                ScrollView {
                    VStack(alignment: .leading, spacing: 0) {
                        SubPageHead(title: tr("dangerCheck.page.title"), intro: tr("dangerCheck.chooser.intro"), onClose: req.onClose)
                        DangerCheckCard(table: DangerTableStore.shipped, initialPath: path)
                        Color.clear.frame(height: navClearance)
                    }
                    .padding(.horizontal, DashtanDimens.gutter)
                }
            } else {
                let articleId: String? = { if case .article(let id) = req.target { return id } else { return nil } }()
                WikiScreen(locale: req.locale, isDecoy: req.isDecoy, lifeStage: req.lifeStage,
                           initialArticleId: articleId, autoFocusSearch: req.target == .search, notes: req.notes,
                           header: AnyView(SubPageHead(title: tr("wiki.page.title"), intro: tr("wiki.page.intro"), onClose: req.onClose)))
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        // .notif-page: the whole wiki page, articles and the danger check alike, sits on the page palette (almond in
        // light, #1A150E in dark), as on Android and the PWA.
        .background(c.cream.ignoresSafeArea())
    }
}

// MARK: The danger-sign check (DangerCheck.jsx)

/// View-local state (no `@State`: see ios-native/AGENTS.md).
@MainActor final class DangerCheckState: ObservableObject {
    @Published var path: String?
    @Published var ticked: [String] = []
    @Published var result: WikiMoments.Outcome? = nil
    init(_ path: String?) { self.path = path }
    func choose(_ p: String?) { path = p; ticked = []; result = nil }
    func toggle(_ key: String) { if let i = ticked.firstIndex(of: key) { ticked.remove(at: i) } else { ticked.append(key) } }
}

/// One screen per step, no timers, nothing stored: she ticks what she has now and reads one outcome.
struct DangerCheckCard: View {
    let table: WikiMoments.DangerTable
    /// A valid path from a warning card or an article: she starts on it and is not offered the chooser.
    private let fixed: String?
    @StateObject private var s: DangerCheckState
    @Environment(\.dashtanColors) private var c

    init(table: WikiMoments.DangerTable, initialPath: String?) {
        self.table = table
        let valid = initialPath.flatMap { p in table.paths.contains { $0.id == p } ? p : nil }
        fixed = valid
        _s = StateObject(wrappedValue: DangerCheckState(valid))
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            if WikiMoments.showsBadge(s.path == nil ? nil : s.result) { ExperimentalBadge() }
            if let current = s.path.flatMap({ p in table.paths.first { $0.id == p } }) {
                if let result = s.result { resultBox(current, result) } else { signs(current) }
            } else {
                VStack(spacing: 8) {
                    // .btn.btn-ghost.danger-check-path: filled --surface-2 with a --line edge.
                    ForEach(table.paths, id: \.id) { p in PwaButton(label: tr("dangerCheck.path.\(p.id)"), icon: nil, kind: .ghost) { s.choose(p.id) } }
                }
            }
        }
        .padding(24).frame(maxWidth: .infinity, alignment: .leading)
        .background(c.surface, in: RoundedRectangle(cornerRadius: DashtanDimens.rCard))
        .overlay(RoundedRectangle(cornerRadius: DashtanDimens.rCard).stroke(c.line, lineWidth: 1))
    }

    @ViewBuilder private func signs(_ current: WikiMoments.Path) -> some View {
        Text(tr("dangerCheck.signs.question")).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text)
            .fixedSize(horizontal: false, vertical: true).padding(.bottom, 4)
        ForEach(Array(current.signs.enumerated()), id: \.element.key) { i, sign in
            if i > 0 { c.line.frame(height: 1) }
            SignRow(label: tr(sign.key, (sign.values ?? [:]).mapValues { $0 as Any? }), on: s.ticked.contains(sign.key)) { s.toggle(sign.key) }
        }
        HStack(spacing: 8) {
            PageButton(label: tr("dangerCheck.button.result"), primary: true) { s.result = WikiMoments.outcome(table, path: current.id, ticked: s.ticked) }
            if fixed == nil { PageButton(label: tr("dangerCheck.button.choose")) { s.choose(nil) } }
        }
        .padding(.top, 14)
    }

    @ViewBuilder private func resultBox(_ current: WikiMoments.Path, _ result: WikiMoments.Outcome) -> some View {
        let kind = WikiMoments.resultKind(result)
        let emergency = kind == "emergency"
        let border: Color = kind == "emergency" ? c.signalLine : kind == "today" ? c.signal : c.line
        VStack(alignment: .leading, spacing: 6) {
            Text(tr("dangerCheck.result.\(kind).title")).font(.dashtan(DashtanDimens.fsLg, .heavy))
                .foregroundStyle(emergency ? c.signalText : c.text).accessibilityAddTraits(.isHeader)
            // Outside Persian: no number in the text and no call button (115 is Iran's; pre-review G2).
            let number = table.numberFor(I18n.locale)
            let text = number == nil && (kind == "emergency" || kind == "today")
                ? tr("dangerCheck.result.\(kind).textNoNumber") : tr("dangerCheck.result.\(kind).text", ["number": number ?? table.emergencyNumber])
            Text(text).font(.dashtan(DashtanDimens.fsSm))
                .foregroundStyle(c.text).cssLine(DashtanDimens.fsSm, 1.8).fixedSize(horizontal: false, vertical: true)
            // One tap to the phone's dialler; the number is not dialled for her.
            if emergency, let number, let url = URL(string: "tel:\(number)") {
                PageButton(label: tr("dangerCheck.result.callButton", ["number": number]), primary: true) { Self.dial(url) }.padding(.top, 6)
            }
            HStack(spacing: 8) {
                PageButton(label: tr("dangerCheck.button.again")) { s.choose(current.id) }
                if fixed == nil { PageButton(label: tr("dangerCheck.button.choose")) { s.choose(nil) } }
            }
            .padding(.top, 6)
        }
        .padding(16).frame(maxWidth: .infinity, alignment: .leading)
        .background(emergency ? c.signalSoft : c.surface2, in: RoundedRectangle(cornerRadius: DashtanDimens.rMd))
        .overlay(RoundedRectangle(cornerRadius: DashtanDimens.rMd).stroke(border, lineWidth: 1))
        .accessibilityElement(children: .contain)
    }

    private static func dial(_ url: URL) {
        #if canImport(UIKit)
        UIApplication.shared.open(url)
        #endif
    }
}

/// The Visit-prep ring checklist row: the tangerine ring fills when ticked; the state is announced, not only drawn.
private struct SignRow: View {
    let label: String
    let on: Bool
    let onToggle: () -> Void
    @Environment(\.dashtanColors) private var c
    var body: some View {
        Button(action: onToggle) {
            HStack(alignment: .top, spacing: 12) {
                ZStack {
                    Circle().fill(on ? c.signal : Color.clear)
                    Circle().stroke(c.signal, lineWidth: 1.5)
                    if on { DIcon(name: "check", size: 12).foregroundStyle(Color.white) }
                }
                .frame(width: 20, height: 20)
                Text(label).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text).multilineTextAlignment(.leading)
                    .cssLine(DashtanDimens.fsSm, 1.7).fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
            }
            .padding(.vertical, 12).frame(minHeight: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}
