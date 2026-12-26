import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

/// What sits under the month on the Calendar tab, in Calendar.jsx's order: the unconfirmed-fertile note,
/// the phase note (MicroInsight), today's suggestions (DailyHabitCard) and the share card (ShareMessage).
/// The rules live in `CalendarNotes` and `HabitModel`; this file paints them. Twin of CalendarSections.kt.
struct CalendarSectionsView: View {
    @ObservedObject var navigationState: AppNavigationState
    let analysis: AnalyzeResult
    let displayDays: [String: DayEntry]
    let today: String

    var body: some View {
        let phase = ForecastAndProfile.claimablePhase(analysis)
        let cardKey = ForecastAndProfile.phaseCardKey(analysis, today)
        // The day of the month of `today` (DateCore's, so `-dashtanToday` pins it), not of the clock: the line it
        // picks used to follow the real date, and a UI test reading the Calendar could pass or fail by the day.
        let note = CalendarNotes.phaseNote(cardKey, dayOfMonth: Int(today.suffix(2)) ?? 1)
        // DailyHabit.jsx: under decoy the twin state is not even read, and the card is absent.
        let habit: HabitModel.Request? = navigationState.isDecoyMode ? nil : navigationState.catalog.map { catalog in
            .init(a: analysis, days: displayDays, today: today, hour: Calendar.current.component(.hour, from: Date()),
                  passthroughJson: navigationState.vaultState.backupPassthroughJson, catalog: catalog)
        }
        let habitRows = habit.map(HabitModel.rows) ?? []
        let share = CalendarNotes.share(phase)
        VStack(spacing: 0) {
            FertileNoteView(navigationState: navigationState, analysis: analysis, today: today)
            // L4 (2026-12-19): each block is a `.micro-section{margin:28px 0 26px}`, and on the PWA the 26 under one and
            // the 28 over the next COLLAPSE to 28. A VStack adds them (54), so every block takes the 28 above it and
            // only the last keeps the 26 under it.
            if let note {
                PhaseNoteView(note: note, cardKey: cardKey ?? "").padding(.top, 28).padding(.bottom, habitRows.isEmpty && share == nil ? 26 : 0)
            }
            if let habit, !habitRows.isEmpty {
                HabitCardView(navigationState: navigationState, request: habit, rows: habitRows)
                    .padding(.top, 28).padding(.bottom, share == nil ? 26 : 0)
            }
            if let share { ShareCardView(share: share).padding(.top, 28).padding(.bottom, 26) }
        }
    }
}

/// .cal-fertile-note: why some days are dashed, how she closes them, and a × that hides it for this cycle.
private struct FertileNoteView: View {
    @ObservedObject var navigationState: AppNavigationState
    let analysis: AnalyzeResult
    let today: String
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let win = ForecastAndProfile.calendarFertileWindow(analysis)
        let dismissed = BreastCheckTwinAndImporters.isNoteDismissed(navigationState.vaultState.noteDismissals, CalendarNotes.fertileNoteId, analysis.lastStart)
        if let win, win.unconfirmed, today <= win.end, !dismissed {
            VStack(alignment: .leading, spacing: 10) {
                HStack(alignment: .top) {
                    Text(tr(win.basis == "calendar" ? "calendar.fertileOpen.noteCalendar" : "calendar.fertileOpen.note"))
                        .font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text).cssLine(DashtanDimens.fsSm, 1.9).fixedSize(horizontal: false, vertical: true)
                    Spacer(minLength: 8)
                    Button {
                        var next = navigationState.vaultState
                        next.noteDismissals = BreastCheckTwinAndImporters.withNoteDismissed(next.noteDismissals, CalendarNotes.fertileNoteId, analysis.lastStart)
                        navigationState.updateVaultState(next)
                    } label: { Text("×").font(.dashtan(DashtanDimens.fsLg)).foregroundStyle(c.textDim).frame(width: 44, height: 44) }
                    .buttonStyle(.plain).accessibilityLabel(tr("app.banner.close"))
                }
                Button { navigationState.openDaySheet(today) } label: {
                    Text(tr("calendar.fertileOpen.action")).font(.dashtan(DashtanDimens.fsSm, .bold)).foregroundStyle(c.signalText).frame(minHeight: 44)
                }
                .buttonStyle(.plain)
            }
            .padding(.horizontal, 16).padding(.vertical, 8)
            .overlay(RoundedRectangle(cornerRadius: DashtanDimens.rMd).strokeBorder(c.fertileLine, style: StrokeStyle(lineWidth: 1, dash: [5, 4])))
            .padding(.horizontal, 12)
        }
    }
}

/// .micro-section .micro-tip: a soft card, the text at the start, with the phase's colour as a stripe on the inline start.
private struct PhaseNoteView: View {
    let note: CalendarNotes.PhaseNote
    let cardKey: String
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let stripe: Color = cardKey == "luteal" ? c.pms : (cardKey == "follicular" || cardKey == "fertile") ? c.fertileLine : c.signal
        (Text(tr(note.titleKey) + ": ").bold() + Text(tr(note.lineKey)))
            .font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text).cssLine(DashtanDimens.fsSm, 2).multilineTextAlignment(.leading)
            .frame(maxWidth: .infinity, alignment: .leading).padding(.vertical, 20).padding(.horizontal, 22)
            .background(c.surface2)
            .overlay(alignment: .leading) { stripe.frame(width: 5) }  // inset-inline-start
            .clipShape(RoundedRectangle(cornerRadius: DashtanDimens.rCard))
    }
}

/// DailyHabitCard: a plain heading and three open rows; a tap ticks the row and teaches the habit weights.
private struct HabitCardView: View {
    @ObservedObject var navigationState: AppNavigationState
    let request: HabitModel.Request
    /// `HabitModel.rows(request)`, worked out once by the parent, which needs to know whether the card shows.
    let rows: [HabitModel.Row]
    @Environment(\.dashtanColors) private var c
    private static let icons = ["movement": "battery", "nutrition": "bowl", "sleep": "moon", "stress": "breath", "hydration": "cup", "cycle": "ring"]

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(tr("twin.actions.title")).font(.dashtan(DashtanDimens.fsLg)).foregroundStyle(c.text).padding(.bottom, 8)
                .accessibilityAddTraits(.isHeader)
            ForEach(rows, id: \.id) { row in
                Button { toggle(row.id, shown: rows.map(\.id)) } label: { rowView(row) }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(row.done ? [.isSelected] : [])
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func rowView(_ row: HabitModel.Row) -> some View {
        HStack(alignment: .top, spacing: 16) {
            ZStack(alignment: .bottomTrailing) {
                DIcon(name: Self.icons[row.category] ?? "leaf", size: 26).foregroundStyle(c.text).frame(width: 32, height: 32)
                // Always present, shown only when done, so ticking it pops (Motion.motionPop, habit-pop; C1).
                DIcon(name: "check", size: 10).foregroundStyle(c.bg).frame(width: 16, height: 16)
                    .background(c.fertileLine, in: Circle())
                    .motionPop(trigger: row.done)
                    .opacity(row.done ? 1 : 0).accessibilityHidden(!row.done)
                    .offset(x: 4, y: 2)
            }
            .opacity(row.done ? 0.55 : 1)
            VStack(alignment: .leading, spacing: 2) {
                Text(tr(row.titleKey)).font(.dashtan(DashtanDimens.fsBase)).foregroundStyle(row.done ? c.textDim : c.text).strikethrough(row.done)
                Text(tr(row.descKey)).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(row.done ? c.textDim : c.text).strikethrough(row.done)
                    .cssLine(DashtanDimens.fsSm, 1.8).fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 0)
        }
        .padding(.vertical, 8).padding(.horizontal, 4).frame(minHeight: 56).contentShape(Rectangle())
    }

    private func toggle(_ id: String, shown: [String]) {
        let hour = Calendar.current.component(.hour, from: Date())
        navigationState.writePassthrough(HabitModel.withToggled(navigationState.vaultState.backupPassthroughJson,
                                                                 .init(id: id, shown: shown, today: request.today, hour: hour)))
    }
}

/// View-local state (no `@State`: see ios-native/AGENTS.md).
@MainActor final class ShareCardState: ObservableObject { @Published var audience = "partner" }

/// ShareMessage: icon and title, the lead over a hairline, two text tabs, the message in an outlined box
/// with a round send button, and «کپی متن» under it.
private struct ShareCardView: View {
    let share: CalendarNotes.Share
    @StateObject private var s = ShareCardState()
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let text = tr(s.audience == "partner" ? share.partnerKey : share.friendKey)
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 14) {
                DIcon(name: "chat_bubbles", size: 26).foregroundStyle(c.text)
                Text(tr("shareMessage.card.title")).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text)
            }
            .padding(.bottom, 14)
            Text(tr("shareMessage.card.lead")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text).cssLine(DashtanDimens.fsSm, 1.8)
                .fixedSize(horizontal: false, vertical: true).padding(.bottom, 18)
            Rectangle().fill(c.line).frame(height: 0.5)
            HStack(spacing: 28) {
                tab("partner", tr("shareMessage.audience.partner"))
                tab("friend", tr("shareMessage.audience.friend"))
            }
            .padding(.top, 6).padding(.bottom, 10)
            .accessibilityElement(children: .contain).accessibilityLabel(tr("shareMessage.toggle.ariaLabel"))
            HStack(spacing: 12) {
                ShareLink(item: text) {
                    DIcon(name: "send_tilted", size: 22).foregroundStyle(c.signal).frame(width: 44, height: 44).background(c.text, in: Circle())
                }
                .accessibilityLabel(tr("shareMessage.actions.send"))
                Text(text).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text).cssLine(DashtanDimens.fsSm, 1.8)
                    .frame(maxWidth: .infinity, alignment: .leading).fixedSize(horizontal: false, vertical: true)
            }
            .padding(.vertical, 16).padding(.leading, 18).padding(.trailing, 14)
            .overlay(RoundedRectangle(cornerRadius: 28).stroke(c.text, lineWidth: 1))
            .accessibilityLabel(tr("shareMessage.preview.label"))
            Button { copy(text) } label: {
                Text(tr("shareMessage.actions.copy")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).underline().frame(minHeight: 44)
            }
            .buttonStyle(.plain).frame(maxWidth: .infinity).padding(.top, 4)
        }
        .padding(.vertical, 24).padding(.horizontal, 22)
        .background(c.surface2, in: RoundedRectangle(cornerRadius: 28))
    }

    private func tab(_ id: String, _ label: String) -> some View {
        let on = s.audience == id
        return Button { s.audience = id } label: {
            Text(label).font(.dashtan(DashtanDimens.fsSm, on ? .bold : .medium)).foregroundStyle(on ? c.signalText : c.textDim)
                .padding(.horizontal, 6).frame(minHeight: 44)
        }
        .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
    }

    private func copy(_ text: String) {
        #if canImport(UIKit)
        UIPasteboard.general.string = text
        #endif
        Haptics.pulse(HapticRule.copy)
    }
}
