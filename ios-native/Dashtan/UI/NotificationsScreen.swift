import SwiftUI

private let tangerine = Color(red: 0xCC / 255, green: 0x44 / 255, blue: 0x29 / 255)
private let cobalt = Color(red: 0x1A / 255, green: 0x69 / 255, blue: 0xC9 / 255)
private let bubble = Color(red: 0x14 / 255, green: 0x14 / 255, blue: 0x14 / 255)
private let oldGrey = Color(red: 0x70 / 255, green: 0x70 / 255, blue: 0x70 / 255)

/// The notification centre (src/NotifCenter.jsx): today's unread cards from `FeedModel`, each with its
/// icon bubble and a check that marks it read, then the last week's read cards. Under decoy the
/// pregnancy-danger, IUD-pregnancy and late-injection signals never surface (they would disclose what
/// the decoy hides). Twin of android-native's `ui/NotificationsScreen.kt`.
struct NotificationsScreenView: View {
    @ObservedObject var navigationState: AppNavigationState
    let analysis: AnalyzeResult
    let displayDays: [String: DayEntry]
    @Environment(\.dashtanColors) private var c

    private var cards: [FeedModel.Card] { navigationState.centreCards(analysis: analysis, displayDays: displayDays) }

    private var lateArticle: (label: String, open: () -> Void)? {
        guard let open = navigationState.wikiOpener else { return nil }
        let link = WikiMoments.lateLink(adolescent: WikiMoments.readsAsAdolescent(
            analysis, lifeStage: navigationState.displayProfile?.lifeStage, audience: navigationState.wikiAudience))
        return (link.label, { open(.article(link.article)) })
    }

    var body: some View {
        let today = DateCore.todayISO()
        let read = navigationState.vaultState.notifRead
        let unread = cards.filter { !FeedModel.isRead($0, today: today, read) }
        let history = navigationState.isDecoyMode ? FeedModel.decoyReadHistory(cards, read, today: today) : FeedModel.readHistory(read, today: today)
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                // .notif-page-title: --fs-lg, 800, -.3pt, margin 4 2 18 (the tab's own 4pt on top).
                Text(tr("notifCenter.header.title")).font(.dashtan(DashtanDimens.fsLg, .heavy)).tracking(-0.3).foregroundStyle(c.text)
                    .padding(.horizontal, 2).padding(.top, 8).padding(.bottom, 18)
                // .notif-section-label: --fs-base, 700, margin 14 4 8; both vertical margins collapse into a larger
                // neighbour's (the title's 18 above, a card's 30 below).
                Text(tr("notifCenter.section.new")).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text)
                    .padding(.horizontal, 4).padding(.bottom, unread.isEmpty ? 8 : 0)
                if unread.isEmpty {
                    Text(tr("notifCenter.section.empty")).font(.dashtan(DashtanDimens.fsBase)).foregroundStyle(oldGrey)
                        .frame(maxWidth: .infinity).padding(22)
                        .overlay(RoundedRectangle(cornerRadius: DashtanDimens.rCard).stroke(oldGrey, lineWidth: 1)).padding(.top, 20)
                }
                ForEach(unread) { card in
                    UnreadCardView(card: card, onRead: {
                        var v = navigationState.vaultState
                        v.notifRead = FeedModel.markRead(card, today: today, v.notifRead)
                        navigationState.updateVaultState(v)
                        Haptics.pulse(HapticRule.tick)
                    }, lateArticle: lateArticle, onAction: { action in
                        // App.jsx opens «پروفایل من» itself for the profile proposals, not just the Settings tab.
                        if FeedExtras.PROFILE_PROPOSAL_ACTIONS.contains(action) && !navigationState.isDecoyMode {
                            navigationState.settingsOpenCard = "profile"
                        }
                        navigationState.openTab(FeedModel.actionTab(action))
                    })
                }
                // The last card's own 8pt (between two cards it collapses into the next one's 30).
                if !unread.isEmpty { Color.clear.frame(height: 8) }
                if !history.isEmpty {
                    Rectangle().fill(c.line).frame(height: 1).padding(.vertical, 18)
                    Text(tr("notifCenter.section.old")).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text).padding(.bottom, 8)
                    ForEach(history, id: \.key) { item in
                        OldCardView(title: item.entry.title, text: item.entry.text,
                                    date: DateText.format(String(item.key.prefix(10)), calSystem: navigationState.vaultState.displayPrefs.calSystem))
                    }
                }
                Color.clear.frame(height: 40)
            }
            .padding(.horizontal, DashtanDimens.gutter)
        }
        // `.full-cream-theme`: the notification centre is on the cream page palette, as on Android (PageSurface.Cream).
        .background(c.cream)
    }
}

private struct UnreadCardView: View {
    let card: FeedModel.Card
    let onRead: () -> Void
    /// The article link a long-cycle card adds (NotifCenter.jsx); nil under decoy.
    var lateArticle: (label: String, open: () -> Void)? = nil
    let onAction: (String) -> Void
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let filled = card.tone != "plain"
        let bg: Color = card.tone == "info" ? cobalt : filled ? tangerine : .clear
        let fg: Color = filled ? .white : c.text
        ZStack(alignment: .topLeading) {
            // .ncard: 22 18 18 padding; .ncard-title --fs-md 800, 6pt over the text; .ncard-text --fs-base at 1.9;
            // .ncard-action a 44pt .btn-sm 12pt under the text. .ncard-check (2026-12-25): a tick alone looked like a
            // status, not a button, so it is a 44pt row at the bottom with the tick and its words, --fs-sm 600, in the
            // card's own text colour (black on the filled tones was under 4.5:1 once it became words); margin 4 0 -10.
            VStack(alignment: .leading, spacing: 0) {
                Text(card.title).font(.dashtan(DashtanDimens.fsMd, .heavy)).foregroundStyle(fg).padding(.bottom, 6)
                Text(card.text).font(.dashtan(DashtanDimens.fsBase)).foregroundStyle(fg.opacity(filled ? 0.94 : 1))
                    .cssLine(DashtanDimens.fsBase, 1.9).fixedSize(horizontal: false, vertical: true)
                if let action = card.action {
                    CardButton(label: card.actionLabel ?? tr("notifCenter.action.view"), filled: filled, fg: fg) { onAction(action) }
                }
                if card.lateArticle, let lateArticle {
                    CardButton(label: lateArticle.label, filled: filled, fg: fg, action: lateArticle.open)
                }
                Button(action: onRead) {
                    HStack(spacing: 6) {
                        DIcon(name: "check", size: 16).accessibilityHidden(true)
                        Text(tr("notifCenter.action.markReadAriaLabel")).font(.dashtan(DashtanDimens.fsSm, .semibold))
                    }
                    .foregroundStyle(fg).frame(minHeight: 44).contentShape(Rectangle())
                }
                .buttonStyle(.plain).padding(.top, 4)
            }
            .padding(.horizontal, 18).padding(.top, 22).padding(.bottom, 18 - 10)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(bg, in: RoundedRectangle(cornerRadius: DashtanDimens.rCard))
            .overlay(RoundedRectangle(cornerRadius: DashtanDimens.rCard).stroke(filled ? Color.clear : tangerine, lineWidth: 1))
            // The icon bubble sits on the card's top edge at the inline start, showing what the card is about.
            DIcon(name: NotifSubjectIcon.iconFor(id: card.id, feedIcon: card.icon), size: 18)
                .foregroundStyle(Color(red: 0xDF / 255, green: 0xDF / 255, blue: 0xEC / 255))
                .frame(width: 46, height: 46)
                .background(bubble, in: UnevenRoundedRectangle(topLeadingRadius: 16, bottomLeadingRadius: 16, bottomTrailingRadius: 4, topTrailingRadius: 16))
                .padding(.leading, 16) // leading follows the layout direction; offset would not
                .offset(y: -22)
        }
        .padding(.top, 30)
    }
}

/// .ncard-action: a 44pt .btn-sm pill, 12pt under what is above it.
private struct CardButton: View {
    let label: String
    let filled: Bool
    let fg: Color
    let action: () -> Void
    @Environment(\.dashtanColors) private var c
    var body: some View {
        Button(action: action) {
            Text(label).font(.dashtan(DashtanDimens.fsSm, .medium)).foregroundStyle(fg).multilineTextAlignment(.leading)
                .padding(.horizontal, 14).frame(minHeight: 44)
                .background(filled ? Color.white.opacity(0.14) : Color.clear, in: Capsule())
                .overlay(Capsule().stroke(filled ? Color.white.opacity(0.5) : c.line, lineWidth: 1))
        }
        .buttonStyle(.plain).padding(.top, 12)
    }
}

private struct OldCardView: View {
    let title: String
    let text: String?
    let date: String
    @Environment(\.dashtanColors) private var c
    var body: some View {
        let col = c.isDark ? Color(red: 0x9A / 255, green: 0x9A / 255, blue: 0x9A / 255) : oldGrey
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(.dashtan(DashtanDimens.fsMd, .black)).foregroundStyle(col)
            if let text { Text(text).font(.dashtan(DashtanDimens.fsBase)).foregroundStyle(col) }
            Text(date).font(.dashtan(DashtanDimens.fsXs)).foregroundStyle(col.opacity(0.8))
        }
        .padding(18).frame(maxWidth: .infinity, alignment: .leading)
        .overlay(RoundedRectangle(cornerRadius: DashtanDimens.rCard).stroke(c.isDark ? Color(red: 0x5A / 255, green: 0x5A / 255, blue: 0x5A / 255) : oldGrey, lineWidth: 1))
        .padding(.top, 12)
    }
}
