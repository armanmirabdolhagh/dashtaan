import SwiftUI

@MainActor final class HelpGuideDrawerState: ObservableObject {
    @Published var screenId: String? = nil
    @Published var step = 0
}

/// The guides drawer (HelpGuideModal.jsx), reached from the tour card's «فهرست همهٔ راهنماها»: every
/// screen's guide behind a row of chips, one step at a time, with dots, «قبلی» and «بعدی»/«متوجه شدم».
/// Opens on the tour's screen when it has a guide, else the Calendar's (TourModel.drawerScreen);
/// switching screen goes back to its first step; the last step's button closes it. Readable under decoy
/// too: no guide names that mode (HELP_SCREENS' own rule). Twin of HelpGuideDrawer.kt.
struct HelpGuideDrawerView: View {
    let screens: [Catalog.HelpScreen]
    let initialScreen: String?
    let onClose: () -> Void
    @StateObject private var s = HelpGuideDrawerState()
    @Environment(\.dashtanColors) private var c

    private func digits(_ n: Int) -> String { LocaleDigits.toLocaleDigits(n, locale: I18n.locale) }

    var body: some View {
        if let screen = TourModel.drawerScreen(s.screenId ?? initialScreen, screens), !screen.steps.isEmpty {
            let total = screen.steps.count
            let i = min(s.step, total - 1)
            let data = screen.steps[i]
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    header(screen)
                    chips(current: screen.id)
                    stepCard(data, i: i, total: total)
                    footer(i: i, total: total)
                }
                .padding(DashtanDimens.gutter)
            }
            .background(c.bg)
            .accessibilityElement(children: .contain)
            .accessibilityLabel(tr("helpGuide.modal.ariaLabel"))
        }
    }

    private func header(_ screen: Catalog.HelpScreen) -> some View {
        HStack(spacing: 12) {
            if let icon = screen.icon {
                // .help-guide-icon-badge: --signal on --signal-soft, a --signal-line edge.
                DIcon(name: icon, size: 24).foregroundStyle(c.signal)
                    .frame(width: 44, height: 44).background(c.signalSoft, in: RoundedRectangle(cornerRadius: DashtanDimens.rMd))
                    .overlay(RoundedRectangle(cornerRadius: DashtanDimens.rMd).stroke(c.signalLine, lineWidth: 1))
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(tr(screen.labelKey)).font(.dashtan(DashtanDimens.fsMd, .bold)).foregroundStyle(c.text).accessibilityAddTraits(.isHeader)
                if let sub = screen.subKey { Text(tr(sub)).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim) }
            }
            Spacer()
            Button(action: onClose) {
                Text(tr("helpGuide.modal.closeGlyph")).font(.dashtan(22)).foregroundStyle(c.text).frame(width: 44, height: 44)
            }
            .buttonStyle(.plain).accessibilityLabel(tr("helpGuide.modal.closeAriaLabel"))
        }
    }

    private func chips(current: String) -> some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                ForEach(screens, id: \.id) { sc in
                    let on = sc.id == current
                    Button { if !on { s.screenId = sc.id; s.step = 0 } } label: {
                        HStack(spacing: 6) {
                            if let icon = sc.icon { DIcon(name: icon, size: 16) }
                            Text(tr(sc.labelKey)).font(.dashtan(DashtanDimens.fsSm))
                        }
                        .foregroundStyle(on ? c.ctaText : c.textDim)
                        .padding(.horizontal, 12).frame(minHeight: 36)
                        .background(on ? c.cta : c.surface2, in: Capsule())
                        .overlay(Capsule().stroke(on ? c.cta : c.line, lineWidth: 1))
                    }
                    .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
                }
            }
        }
        // V5 (2026-12-06): .help-switcher-chips' 4/2/14 padding and the --line rule under the row.
        .padding(.top, 4).padding(.horizontal, 2).padding(.bottom, 14)
        .overlay(alignment: .bottom) { Rectangle().fill(c.line).frame(height: 1) }
        .accessibilityElement(children: .contain).accessibilityLabel(tr("helpGuide.modal.screenSwitcherAriaLabel"))
    }

    private func stepCard(_ data: Catalog.HelpStep, i: Int, total: Int) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                // V5 (2026-12-06): .help-step-badge, a --signal-soft pill (3/10) in --signal-on-soft, weight 600.
                Text(tr("helpGuide.modal.stepBadge", ["step": digits(i + 1), "total": digits(total)]))
                    .font(.dashtan(DashtanDimens.fsXs, .semibold)).foregroundStyle(c.signalOnSoft)
                    .padding(.horizontal, 10).padding(.vertical, 3).background(c.signalSoft, in: Capsule())
                Spacer()
                if i > 0 {
                    // .help-replay-link: IcoRefreshDown at 14, 4 from the words.
                    Button { s.step = 0 } label: {
                        HStack(spacing: 4) {
                            DIcon(name: "refresh_down", size: 14)
                            Text(tr("helpGuide.modal.replayWalkthrough")).font(.dashtan(DashtanDimens.fsXs))
                        }
                        .foregroundStyle(c.textDim).frame(minHeight: 44).contentShape(Rectangle())
                    }
                    .buttonStyle(.plain).accessibilityLabel(tr("helpGuide.modal.replayAriaLabel"))
                }
            }
            Text(tr(data.titleKey)).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text).fixedSize(horizontal: false, vertical: true)
            Text(tr(data.descKey)).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text).cssLine(DashtanDimens.fsSm, 1.7).fixedSize(horizontal: false, vertical: true)
            if let tip = data.tipKey {
                VStack(alignment: .leading, spacing: 4) {
                    // .help-pro-tip-tag: the bulb, then «نکتهٔ کاربردی» in --fs-xs bold --signal, 6 apart; the text --fs-xs dim at 1.6.
                    HStack(spacing: 6) {
                        Text(tr("helpGuide.tip.bulbGlyph")).font(.dashtan(DashtanDimens.fsXs)).accessibilityHidden(true)
                        Text(tr("helpGuide.modal.tipLabel")).font(.dashtan(DashtanDimens.fsXs, .bold)).foregroundStyle(c.signal)
                    }
                    Text(tr(tip)).font(.dashtan(DashtanDimens.fsXs)).foregroundStyle(c.textDim).cssLine(DashtanDimens.fsXs, 1.6)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .padding(.horizontal, 12).padding(.vertical, 10).frame(maxWidth: .infinity, alignment: .leading)
                .background(c.surface, in: RoundedRectangle(cornerRadius: DashtanDimens.rSm))
                .overlay(RoundedRectangle(cornerRadius: DashtanDimens.rSm).stroke(c.line, style: StrokeStyle(lineWidth: 1, dash: [4, 3])))
            }
        }
        .padding(19).frame(maxWidth: .infinity, alignment: .leading)
        .background(c.surface2, in: RoundedRectangle(cornerRadius: DashtanDimens.rMd))
        .overlay(RoundedRectangle(cornerRadius: DashtanDimens.rMd).stroke(c.line, lineWidth: 1))
    }

    private func footer(i: Int, total: Int) -> some View {
        HStack(spacing: 10) {
            HStack(spacing: 6) {
                ForEach(0..<total, id: \.self) { k in
                    Button { s.step = k } label: {
                        // .help-dot: 8pt --line; the current one (.is-active) a 22pt --signal pill.
                        Capsule().fill(k == i ? c.signal : c.line).frame(width: k == i ? 22 : 8, height: 8).frame(minWidth: 24, minHeight: 44)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(tr("helpGuide.modal.stepDotAriaLabel", ["step": digits(k + 1), "total": digits(total)]))
                    .accessibilityAddTraits(k == i ? .isSelected : [])
                }
            }
            .accessibilityElement(children: .contain).accessibilityLabel(tr("helpGuide.modal.stepIndicatorAriaLabel"))
            Spacer()
            if i > 0 {
                Button { s.step = i - 1 } label: {
                    // .btn-quiet.help-btn-prev: a 40pt outlined pill (--line-strong), 0/16, --fs-sm 600.
                    HStack(spacing: 6) { DIcon(name: "arrow_circle_left", size: 18).pointing(.start); Text(tr("helpGuide.modal.prevButton")).font(.dashtan(DashtanDimens.fsSm, .semibold)) }
                        .foregroundStyle(c.text).padding(.horizontal, 16).frame(height: 40)
                        .overlay(Capsule().stroke(c.lineStrong, lineWidth: 1)).frame(minHeight: 44).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
            let last = i + 1 >= total
            Button { if let n = TourModel.next(i, total: total) { s.step = n } else { onClose() } } label: {
                HStack(spacing: 6) {
                    Text(tr(last ? "helpGuide.modal.finishButton" : "helpGuide.modal.nextButton")).font(.dashtan(DashtanDimens.fsSm, .semibold))
                    if !last { DIcon(name: "arrow_circle_left", size: 18).pointing(.end) }
                }
                .foregroundStyle(c.ctaText).padding(.horizontal, 16).frame(height: 40)
                .background(c.cta, in: Capsule()).frame(minHeight: 44).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        }
    }
}
