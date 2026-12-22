import SwiftUI

/// The Calendar tab, drawn to the PWA's frames (src/tabs/Calendar.jsx + index.css .cycle-headline-*,
/// .cal-*, .cell, .range-pill-*): the cycle-day headline with Narengi, then the month with its
/// legend and the circular day grid. What each cell shows is decided by `CalendarGrid`; this file
/// only paints it. Twin of android-native's `ui/CalendarScreen.kt`.
struct CalendarScreenView: View {
    @ObservedObject var navigationState: AppNavigationState
    let analysis: AnalyzeResult
    let displayDays: [String: DayEntry]
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let today = DateCore.todayISO()
        // Calendar.jsx's first-run empty state: with nothing logged there is nothing to read off a grid,
        // so the whole tab is one card and a one-tap «log today as a period day». Reached when she skipped
        // the last-period question in onboarding. Twin of Android's CalendarEmptyCard.
        if !analysis.hasData {
            ScrollView {
                CalendarEmptyCard {
                    var entry = displayDays[today] ?? DayEntry()
                    entry.flow = "medium"
                    navigationState.saveDay(today, entry)
                    navigationState.ping("calendar.empty.loggedPing")
                }
                .padding(.top, 16).padding(.bottom, 24)
                .padding(.horizontal, DashtanDimens.gutter)
            }
            .background(c.bg)
        } else {
        ScrollView {
            VStack(spacing: 0) {
                // Tour targets, as HELP_SCREENS' selectors: the headline, the grid, the month again for the legend.
                CycleHeadlineView(a: analysis, days: displayDays, isDecoy: navigationState.isDecoyMode, today: today,
                                  onStartCheck: navigationState.wikiOpener.map { open -> (String) -> Void in { (path: String) in open(.check(path)) } })
                    .anchorPreference(key: TourTargetsKey.self, value: .bounds) { [0: $0] }
                // "Am I late?" against her own variation, with the pregnancy-test (or puberty) article one tap away.
                // Never under decoy: her own lateness is exactly what must not be on screen then.
                if let open = navigationState.wikiOpener, WikiMoments.showsLateCard(isDecoy: navigationState.isDecoyMode, a: analysis),
                   let note = WikiMoments.lateNote(.init(a: analysis, today: today, lifeStage: navigationState.displayProfile?.lifeStage,
                                                         audience: navigationState.wikiAudience)) {
                    LateNoteCard(note: note, onOpenArticle: { (id: String) in open(.article(id)) })
                }
                MonthView(navigationState: navigationState, a: analysis, days: displayDays, today: today)
                    .anchorPreference(key: TourTargetsKey.self, value: .bounds) { [1: $0, 2: $0] }
                // After a pregnancy ended (Calendar.jsx): what to expect and the red flags. Nil under decoy in the
                // engine already (decoy-emptied history); the isDecoy check is belt-and-braces.
                if analysis.recentPregnancyEnd != nil && !navigationState.isDecoyMode {
                    PregnancyEndCard(onStartCheck: navigationState.wikiOpener.map { open -> () -> Void in { open(.check("pregnancyEnded")) } })
                }
                CalendarSectionsView(navigationState: navigationState, analysis: analysis, displayDays: displayDays, today: today)
                Color.clear.frame(height: navClearance)
            }
            .padding(.horizontal, DashtanDimens.gutter)
        }
        .background(c.bg)
        }
    }
}

/// `.card` > `.empty`, `.divider`, `.btn.btn-signal`. The text's {br} is a line break.
private struct CalendarEmptyCard: View {
    let onLog: () -> Void
    @Environment(\.dashtanColors) private var c
    var body: some View {
        VStack(spacing: 0) {
            Text(tr("calendar.empty.text", ["br": "\n"]))
                .font(.dashtan(DashtanDimens.fsBase)).foregroundStyle(c.textDim).multilineTextAlignment(.center).cssLine(DashtanDimens.fsBase, 1.9)
                .fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity).padding(.horizontal, 6).padding(.top, 14).padding(.bottom, 4)
            Rectangle().fill(c.line).frame(height: 1).padding(.vertical, 18)
            PageButton(label: tr("calendar.empty.logTodayButton"), primary: true, action: onLog)
        }
        .padding(25).frame(maxWidth: .infinity)
        .background(c.surface, in: RoundedRectangle(cornerRadius: DashtanDimens.rCard))
        .overlay(RoundedRectangle(cornerRadius: DashtanDimens.rCard).stroke(c.line, lineWidth: 1))
    }
}

/// Room under the scrolling content for the floating nav pill (index.css `.app` padding-bottom).
let navClearance: CGFloat = 110

// MARK: - The headline block (.cycle-headline-block)

private struct CycleHeadlineView: View {
    let a: AnalyzeResult
    let days: [String: DayEntry]
    let isDecoy: Bool
    let today: String
    /// Opens the danger-sign check on a path; nil under decoy.
    let onStartCheck: ((String) -> Void)?
    @Environment(\.dashtanColors) private var c
    @Environment(\.shellInsets) private var insets
    @Environment(\.profileName) private var profileName

    var body: some View {
        if a.hasData { content }
    }

    @ViewBuilder private var content: some View {
        // Under decoy the pregnancy/postpartum state must not surface on the first screen she opens
        // (Calendar.jsx, 2026-08-09): one generic line instead, whichever state is real.
        if isDecoy && (a.pregnantActive || a.postpartumActive) {
            Text(tr("calendar.decoyHeadline.sub")).font(.dashtan(DashtanDimens.fsMd)).foregroundColor(c.text)
                .frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, insets.blockInline).padding(.top, 18).padding(.bottom, 30)
        } else if a.pregnantActive {
            // The warning cards open the danger-sign check on the same signs; the pregnancy one opens itself once
            // she logs a danger sign (Calendar.jsx, survey case 21).
            StatusCardView(eyebrow: tr("calendar.pregnantActive.eyebrow"), text: tr("calendar.pregnantActive.text"), footnote: nil) {
                PregnancyWarningCard(open: a.pregnancyDangerSign != nil, onStartCheck: onStartCheck.map { s -> () -> Void in { s("pregnancy") } })
            }
        } else if a.postpartumActive {
            StatusCardView(
                eyebrow: tr("calendar.postpartumActive.eyebrow"),
                text: tr("calendar.postpartumActive.text"),
                footnote: a.lamLikelyEffective.map { tr($0 ? "calendar.postpartumActive.lamActive" : "calendar.postpartumActive.lamInactive") }
            ) { PostpartumWarningCard(onStartCheck: onStartCheck.map { s -> () -> Void in { s("afterBirth") } }) }
        } else {
            HStack(alignment: .center, spacing: 10) {
                VStack(alignment: .leading, spacing: 0) {
                    // .cycle-headline-greeting (2026-11-18): her first name, absent when she has none.
                    let name = NameCopy.shortName(profileName)
                    if !name.isEmpty {
                        Text(tr(NameCopy.greetingKey(Calendar.current.component(.hour, from: Date())), ["name": name]))
                            .font(.dashtan(DashtanDimens.fsMd)).foregroundColor(c.textDim).padding(.bottom, 6)
                    }
                    cycleDayTitle
                    nextPeriodLine
                    if let remaining = Self.phaseRemaining(a, today: today) {
                        Text(remaining.1.map { tr(remaining.0, ["days": $0, "count": $0]) } ?? tr(remaining.0))
                            .font(.dashtan(DashtanDimens.fsSm)).foregroundColor(c.textDim).padding(.top, 4)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                let hour = Calendar.current.component(.hour, from: Date())
                let narengi = NotificationsAndWidgets.narengiDisplay(hourOfDay: hour, today: today, displayDays: days, isDecoy: isDecoy)
                // Batch A (2026-12-04): taps, the log reaction, the idle loop and the blink; still under reduced motion.
                NarengiMascot(look: narengi.look, state: narengi.state, logged: CycleEngine.hasLoggedDay(days[today]),
                              height: insets.narengiHeight)
            }
            // .cycle-headline-block{padding:18px 28px 30px} (12 at the sides up to 380 wide), at least 17vh, its row centred.
            .padding(.horizontal, insets.blockInline).padding(.top, 18).padding(.bottom, 30)
            .frame(minHeight: insets.headlineMinHeight)
        }
    }

    /// «روزِ {day} سیکل» with the number in the signal colour (`.cycle-headline-num`).
    private var cycleDayTitle: some View {
        let marker = "\u{E000}"
        let sentence = tr("calendar.headline.cycleDay", ["day": marker])
        let digits = LocaleDigits.toLocaleDigits(a.cycleDay ?? 1, locale: I18n.locale)
        let parts = sentence.components(separatedBy: marker)
        let text: Text = parts.count == 2
            ? Text(parts[0]) + Text(digits).foregroundColor(c.signalText) + Text(parts[1])
            : Text(sentence)
        // One line (2026-11-30): shrinks beside the mascot rather than wrapping. .cycle-headline: 900, -.02em.
        return text.font(.dashtan(DashtanDimens.fs2xl, .black)).tracking(DashtanDimens.fs2xl * -0.02).foregroundColor(c.text)
            .lineLimit(1).minimumScaleFactor(0.6)
    }

    /// The sub-line (src/cycleHeadline.js): a soft phrase on its own, or a count plus "until next period".
    @ViewBuilder private var nextPeriodLine: some View {
        let h = ForecastAndProfile.nextPeriodHeadline(a, today: today)
        if let key = h.key {
            // The range key's noun agrees with its LAST number (Arabic «٣–٥ أيام»), so `to` selects.
            let label = tr(key, ["count": h.count ?? h.to, "from": h.from, "to": h.to])
            let line = h.soft ? label
                : "\(label) \(tr(h.overdue ? "calendar.headline.overdueSuffix" : "calendar.headline.dueSuffix"))"
            Text(line).font(.dashtan(DashtanDimens.fsMd)).foregroundColor(c.text).padding(.top, 10)
        }
    }

    /// How much longer the phase she may be told she is in usually lasts (Calendar.jsx
    /// `phaseRemaining`), as (key, days-or-nil). Reads `claimablePhase`, never `a.phase` directly.
    static func phaseRemaining(_ a: AnalyzeResult, today: String) -> (String, Int?)? {
        guard a.hasData, !a.predictionsSuspended else { return nil }
        switch ForecastAndProfile.claimablePhase(a) {
        case "menstrual":
            let left = a.periodLength - (a.cycleDay ?? 0)
            return left <= 0 ? ("calendar.phaseRemaining.menstrual.done", nil) : ("calendar.phaseRemaining.menstrual.daysLeft", left)
        case "follicular":
            guard let s = a.fertileStart else { return nil }
            let left = DateCore.diff(today, s)
            return left > 0 ? ("calendar.phaseRemaining.follicular.startsIn", left) : nil
        case "ovulation":
            guard let e = a.fertileEnd else { return nil }
            let left = DateCore.diff(today, e)
            return left > 0 ? ("calendar.phaseRemaining.ovulation.endsIn", left) : ("calendar.phaseRemaining.ovulation.almostDone", nil)
        case "luteal":
            guard let p = a.pmsStart else { return nil }
            let left = DateCore.diff(today, p)
            return left > 0 ? ("calendar.phaseRemaining.luteal.endsIn", left) : nil
        // No "pms" case: it repeated the headline's days-to-next figure (removed 2026-11-29, as Calendar.jsx).
        default:
            return nil
        }
    }
}

private struct StatusCardView<Extra: View>: View {
    let eyebrow: String
    let text: String
    let footnote: String?
    @ViewBuilder var extra: () -> Extra
    @Environment(\.dashtanColors) private var c

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(eyebrow).font(.dashtan(DashtanDimens.fsSm, .medium)).foregroundColor(c.textDim)
            // L1 (2026-12-06): `.note` with line-height 1.9 (Calendar.jsx), --fs-sm in --text-dim, not the body size in --text.
            Text(text).font(.dashtan(DashtanDimens.fsSm)).foregroundColor(c.textDim).cssLine(DashtanDimens.fsSm, 1.9)
            if let footnote { Text(footnote).font(.dashtan(13)).foregroundColor(c.textDim) }
            extra()
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(24)
        .overlay(RoundedRectangle(cornerRadius: DashtanDimens.rCard).stroke(c.line, lineWidth: 1))
        .padding(.vertical, 14)
    }
}

// Narengi herself (the drawing, the tap sequence, the motion): UI/NarengiMascot.swift.

// MARK: - The month (.cal-section)

private struct MonthView: View {
    @ObservedObject var navigationState: AppNavigationState
    let a: AnalyzeResult
    let days: [String: DayEntry]
    let today: String
    @Environment(\.dashtanColors) private var c
    @Environment(\.shellInsets) private var insets

    var body: some View {
        let cal = navigationState.calSystem
        let cursor = navigationState.calendarCursor
        let view = CalendarMonth.monthView(cal, cursor, today: today)
        let adj = CalendarMonth.adjacentDays(view, cursor, calSystem: cal, today: today)
        let month = ForecastAndProfile.CalendarMonthView(year: view.year, month: view.month, total: view.total, firstDow: view.firstDow,
                                                         firstIso: view.firstIso, leadDays: adj.lead, trailDays: adj.trail)
        let title = CalendarMonth.title(view)
        let rows = CalendarGrid.build(.init(month: month, forecast: ForecastAndProfile.forecastWindows(a), days: days, today: today))
        let showUnconfirmed = ForecastAndProfile.calendarFertileWindow(a)?.unconfirmed == true
        // .cal-section: borderless and transparent, the grid sits straight on the page; at least 42vh, its content
        // centred, 28 in from the column (12 up to 380 wide), 16 under it.
        VStack(spacing: 0) {
            MonthHeaderView(
                title: ShellInsets.uppercase([title.label, title.year].compactMap { $0 }.joined(separator: " "), locale: I18n.locale),
                onStep: { dir in navigationState.calendarCursor = CalendarMonth.stepMonth(view, cursor, dir) }
            )
            LegendView(showUnconfirmed: showUnconfirmed, showSpotting: rows.contains { $0.cells.contains { $0.spotting } },
                       showFertile: ForecastAndProfile.fertileTintApplies(a))
            WeekdayRowView(labels: CalendarMonth.weekdayLabels(view.kind))
            ForEach(Array(rows.enumerated()), id: \.offset) { _, row in
                GridRowView(row: row) { navigationState.openDaySheet($0) }
            }
        }
        .padding(.horizontal, insets.blockInline)
        .frame(minHeight: insets.monthMinHeight)
        .padding(.bottom, 16)
        // .cal-swipe: the whole month, title and legend too (SwipeArea.jsx's third lesson). The arrows stay.
        .swipeArea(onPrev: { navigationState.calendarCursor = CalendarMonth.stepMonth(view, cursor, -1); return true },
                   onNext: { navigationState.calendarCursor = CalendarMonth.stepMonth(view, cursor, 1); return true })
    }
}

private struct MonthHeaderView: View {
    let title: String
    let onStep: (Int) -> Void
    @Environment(\.dashtanColors) private var c
    @Environment(\.layoutDirection) private var direction

    var body: some View {
        // Order prev, title, next: RTL puts "previous" on the right. The arrows point outwards.
        let rtl = direction == .rightToLeft
        HStack {
            navButton(rtl ? "arrow_circle_right" : "arrow_circle_left", tr("calendar.nav.prevMonth")) { onStep(-1) }
            // .cal-title: --fs-xl, .01em, upper case (the caller's, by language).
            Text(title).font(.dashtan(DashtanDimens.fsXl, .bold)).tracking(DashtanDimens.fsXl * 0.01).foregroundColor(c.text).frame(maxWidth: .infinity)
            navButton(rtl ? "arrow_circle_left" : "arrow_circle_right", tr("calendar.nav.nextMonth")) { onStep(1) }
        }
        .padding(.bottom, 22)
    }

    private func navButton(_ icon: String, _ label: String, _ action: @escaping () -> Void) -> some View {
        // .cal-nav-btn: 40pt on screen, its tap area the 44pt the platform asks for.
        Button(action: action) { DIcon(name: icon, size: 30).foregroundColor(c.text).frame(width: 40, height: 40).frame(width: 44, height: 44) }
            .buttonStyle(.plain)
            .accessibilityLabel(label)
    }
}

private enum LegendMark { case filled, outline, dashed, soft }

private struct LegendView: View {
    let showUnconfirmed: Bool
    /// Only while the month shows a spotting day (2026-12-05, worklist item 7).
    let showSpotting: Bool
    /// No fertile item while the injection is late: nothing on the grid for it to explain (2026-12-10, C3).
    let showFertile: Bool
    @Environment(\.dashtanColors) private var c
    @Environment(\.shellInsets) private var insets

    /// .cal-legend: one centred row, `gap:0 clamp(6px,3vw,22px)`, 2pt in from the sides. When the four labels cannot
    /// sit whole on one row (the largest text sizes, S6 of the iOS parity audit) they go two to a row rather than
    /// end in «…»; CSS's nowrap row runs past the screen there instead.
    var body: some View {
        let gap = insets.clampVw(6, 3, 22)
        VStack(spacing: 10) {
            ViewThatFits(in: .horizontal) {
                HStack(spacing: gap) { first; second }
                VStack(spacing: 8) {
                    HStack(spacing: gap) { first }
                    HStack(spacing: gap) { second }
                }
            }
            .frame(maxWidth: .infinity)
            // The conditional items share one extra line, as in Calendar.jsx.
            if showUnconfirmed || showSpotting {
                HStack(spacing: gap) {
                    if showSpotting { item(tr("calendar.legend.spotting"), c.signalLine, .soft) }
                    if showUnconfirmed { item(tr("calendar.legend.fertileOpen"), c.fertileLine, .dashed) }
                }
            }
        }
        .padding(.horizontal, 2)
        .padding(.bottom, 20)
    }

    @ViewBuilder private var first: some View {
        item(tr("calendar.legend.period"), c.signal, .filled)
        item(tr("calendar.legend.predicted"), c.signalLine, .outline)
    }

    @ViewBuilder private var second: some View {
        item(tr("calendar.legend.pms"), c.pms, .outline)
        if showFertile { item(tr("calendar.legend.fertile"), c.fertileLine, .outline) }
    }

    // .cal-leg is row-reverse: the label comes first in reading order, the dot after it. Its sizes are clamps on the
    // screen width: gap clamp(4px,1.5vw,8px), type clamp(11px,3.4vw,14px), dot clamp(14px,4.5vw,18px).
    private func item(_ label: String, _ color: Color, _ mark: LegendMark) -> some View {
        let dot = insets.clampVw(14, 4.5, 18)
        return HStack(spacing: insets.clampVw(4, 1.5, 8)) {
            Text(label).font(.dashtan(insets.clampVw(11, 3.4, 14))).foregroundColor(c.text).lineLimit(1)
                .minimumScaleFactor(0.6)
            Group {
                switch mark {
                case .filled: Circle().fill(color)
                case .outline: Circle().strokeBorder(color, lineWidth: 1.5)
                case .dashed: Circle().strokeBorder(color, style: StrokeStyle(lineWidth: 1.5, dash: [3, 3]))
                // .leg-spotting: the --signal-soft fill with a --signal-line ring.
                case .soft: Circle().fill(c.signalSoft).overlay(Circle().strokeBorder(color, lineWidth: 1.5))
                }
            }
            .frame(width: dot, height: dot)
        }
    }
}

private struct WeekdayRowView: View {
    /// In grid order: Sunday-first for Gregorian, Saturday-first otherwise (CalendarMonth.weekStart).
    let labels: [String]
    @Environment(\.dashtanColors) private var c

    var body: some View {
        HStack(spacing: cellGap) {
            ForEach(0..<7, id: \.self) { i in
                // .cal-weekdays div: --fs-xs, 4pt above and below.
                Text(labels[i]).font(.dashtan(DashtanDimens.fsXs, .medium)).foregroundColor(c.textDim)
                    .frame(maxWidth: .infinity).padding(.vertical, 4)
            }
        }
        .padding(.bottom, 10)
    }
}

private let cellGap: CGFloat = 3
/// `.cal-grid{row-gap:14px}`.
private let rowGap: CGFloat = 14
private let todayInset: CGFloat = 4

private struct GridRowView: View {
    let row: CalendarGrid.Row
    let onSelect: (String) -> Void
    @Environment(\.dashtanColors) private var c

    var body: some View {
        HStack(spacing: cellGap) {
            ForEach(Array(row.cells.enumerated()), id: \.offset) { _, cell in
                DayCellView(cell: cell, onSelect: onSelect)
            }
        }
        // The range pills sit UNDER the cells, one per multi-day run (Calendar.jsx `.cal-grid-overlay`).
        // Built from HStacks rather than absolute x positions, so RTL mirrors them like the cells.
        .background(GeometryReader { geo in
            let cell = (geo.size.width - cellGap * 6) / 7
            ForEach(Array(row.pills.enumerated()), id: \.offset) { _, pill in
                HStack(spacing: 0) {
                    Color.clear.frame(width: CGFloat(pill.colStart) * (cell + cellGap))
                    pillShape(pill)
                        .padding(pill.inset ? todayInset : 0)
                        .frame(width: CGFloat(pill.colEnd - pill.colStart + 1) * cell + CGFloat(pill.colEnd - pill.colStart) * cellGap, height: cell)
                    Spacer(minLength: 0)
                }
            }
        })
        .padding(.bottom, rowGap)
    }

    @ViewBuilder private func pillShape(_ p: CalendarGrid.Pill) -> some View {
        switch p.kind {
        case .period: Capsule().fill(c.signal)
        case .spotting: Capsule().fill(c.signalSoft)
        case .predicted: Capsule().strokeBorder(c.signalLine, lineWidth: 1.5)
        case .pms: Capsule().strokeBorder(c.pms, lineWidth: 1.5)
        case .fertile: Capsule().strokeBorder(c.fertileLine, lineWidth: 1.5)
        case .fertileOpen: Capsule().strokeBorder(c.fertileLine, style: StrokeStyle(lineWidth: 1.5, dash: [6, 5]))
        }
    }
}

private struct DayCellView: View {
    let cell: CalendarGrid.Cell
    let onSelect: (String) -> Void
    @Environment(\.dashtanColors) private var c

    var body: some View {
        // A flexible square slot that always takes its seventh of the row; the content is laid over it.
        // (A row made only of Buttons shrank to their content width, collapsing every week but the
        // first, which the neighbour-month numbers happened to stretch: seen on the simulator 2026-10-23.)
        Color.clear
            .aspectRatio(1, contentMode: .fit)
            .frame(maxWidth: .infinity)
            .overlay { content }
    }

    @ViewBuilder private var content: some View {
        let digits = LocaleDigits.toLocaleDigits(cell.dayNumber, locale: I18n.locale)
        if let iso = cell.iso {
            SwipeSafeButton { onSelect(iso) } label: { face(digits) }
                .buttonStyle(.plain)
                .disabled(cell.future)
                .accessibilityIdentifier("calendar.day.\(iso)") // DashtanUITests opens a day by its date
        } else {
            Text(digits).font(.dashtan(DashtanDimens.fsBase)).foregroundColor(c.textDim) // the future days' colour (2026-11-30)
                .accessibilityHidden(true)
        }
    }

    private func face(_ digits: String) -> some View {
        ZStack {
            if cell.period && !cell.inRun { Circle().fill(c.signal) }
            else if cell.spotting && !cell.inRun { Circle().fill(c.signalSoft) }
            ring
            // Today is a solid disc in the text colour, inset so a ring or pill around it still shows.
            if cell.isToday { Circle().fill(c.text).padding(todayInset) }
            Text(digits).font(.dashtan(DashtanDimens.fsBase, cell.isToday ? .medium : .regular)).foregroundColor(numberColor)
            if cell.hasNote {
                VStack { Spacer(); Text("·").font(.dashtan(DashtanDimens.fsMd)).foregroundColor(markColor) }
            }
            if cell.hasHeart {
                VStack { HStack { Spacer(); Text("♥").font(.system(size: 9)).foregroundColor(cell.period ? .white : c.signalText) }; Spacer() }
                    .padding(4)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .contentShape(Circle())
    }

    /// A day that is not part of a pill draws its own circle (.cell.predicted / .pms-predicted / .fertile).
    @ViewBuilder private var ring: some View {
        if !cell.inRun && !cell.period && !cell.spotting {
            if cell.predicted { Circle().strokeBorder(c.signalLine, lineWidth: 1.5) }
            else if cell.pms { Circle().strokeBorder(c.pms, lineWidth: 1.5) }
            else if cell.fertileOpen { Circle().strokeBorder(c.fertileLine, style: StrokeStyle(lineWidth: 1.5, dash: [6, 5])) }
            else if cell.fertile { Circle().strokeBorder(c.fertileLine, lineWidth: 1.5) }
        }
    }

    private var numberColor: Color {
        if cell.isToday { return c.bg }
        if cell.period { return .white }
        // .cell.spotting{color:var(--signal-on-soft)}
        if cell.spotting { return c.signalOnSoft }
        if cell.future { return c.textDim }
        // .cell.pms-predicted{color:var(--pms-color)}: a past PMS day's number takes the PMS colour.
        if cell.pms { return c.pms }
        return c.text
    }

    private var markColor: Color { cell.isToday ? c.bg : (cell.period ? .white : c.textDim) }
}
