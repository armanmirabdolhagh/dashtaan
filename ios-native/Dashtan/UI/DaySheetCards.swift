import SwiftUI

// The day sheet's cards that are not log controls (the bleed-classification explainer, the PBAC chart,
// the guides and self-checks) and the fast log on top of today's sheet, ported from
// components.jsx and FastLog.jsx. Twin of android-native `DaySheetCards.kt` / `FastLogPanel.kt`.
// View-local state lives in small ObservableObjects (no @State: AGENTS.md, CommandLineTools builds).

@MainActor final class OpenState: ObservableObject {
    @Published var open: Bool
    init(_ open: Bool) { self.open = open }
}

private struct GuideAsHintKey: EnvironmentKey { static let defaultValue = false }

extension EnvironmentValues {
    /// True inside a day-sheet panel (597afb0): a closed guide card is then drawn as the panel's hint line, with no
    /// box (index.css `.day-row-panel .collapsed-card-row`).
    var guideAsHint: Bool {
        get { self[GuideAsHintKey.self] }
        set { self[GuideAsHintKey.self] = newValue }
    }
}

/// The down chevron that opens a fold-away card, turned up while it is open (a0b46d6: it replaced «ⓘ … +» / «×»).
struct DisclosureChevron: View {
    let open: Bool
    var size: CGFloat = 18
    var tint: Color

    var body: some View {
        DIcon(name: "chevron_down", size: size).foregroundStyle(tint).rotationEffect(.degrees(open ? 180 : 0)).accessibilityHidden(true)
    }
}

/// components.jsx CollapsedCardRow: the drawn «i» mark (5bc5b61), the label, the down chevron, on --surface-2 with a
/// --line edge (8pt corners, 12 in). Inside a day-sheet panel it is a hint line instead (`SheetHintLine`'s look:
/// 11pt dim, 16pt mark, 12 apart, between the hint insets), still 44 tall so the whole line is a tap target.
struct CollapsedCardRow: View {
    let label: String
    var top: CGFloat = 12
    let onOpen: () -> Void
    @Environment(\.dashtanColors) private var c
    @Environment(\.guideAsHint) private var asHint
    @Environment(\.sheetInsets) private var i

    var body: some View {
        Button(action: onOpen) {
            HStack(spacing: 12) {
                DIcon(name: "info_mark", size: 16).foregroundStyle(asHint ? c.textDim : c.text).accessibilityHidden(true)
                Text(label).font(.dashtan(asHint ? 11 : 13)).foregroundStyle(c.textDim).multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
                DisclosureChevron(open: false, size: asHint ? 16 : 18, tint: c.textDim)
            }
            .padding(.horizontal, asHint ? 0 : 12)
            .frame(minHeight: 44)
            .background(asHint ? Color.clear : c.surface2, in: RoundedRectangle(cornerRadius: 8))
            .overlay(RoundedRectangle(cornerRadius: 8).stroke(asHint ? Color.clear : c.line, lineWidth: 1))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .padding(.leading, asHint ? i.hintStart : 0).padding(.trailing, asHint ? i.hintEnd : 0)
        .padding(.top, top)
    }
}

/// components.jsx GuideCard: CollapsedCardRow, or the open card whose whole head row closes it (chevron turned up).
struct GuideShell<Inner: View>: View {
    let header: String
    let title: String
    var closeLabel: String = tr("selfCheck.common.closeAriaLabel")
    @ViewBuilder let content: () -> Inner
    @StateObject private var s: OpenState
    @Environment(\.dashtanColors) private var c

    init(header: String, title: String, closeLabel: String = tr("selfCheck.common.closeAriaLabel"), startOpen: Bool = false, @ViewBuilder content: @escaping () -> Inner) {
        self.header = header; self.title = title; self.closeLabel = closeLabel; self.content = content
        _s = StateObject(wrappedValue: OpenState(startOpen))
    }

    var body: some View {
        if !s.open {
            CollapsedCardRow(label: header) { s.open = true }
        } else {
            VStack(alignment: .leading, spacing: 0) {
                Button { s.open = false } label: {
                    HStack {
                        Text(title).font(.dashtan(13, .medium)).foregroundStyle(c.text)
                        Spacer()
                        DisclosureChevron(open: true, tint: c.textDim)
                    }.padding(.vertical, 6).frame(minHeight: 44).contentShape(Rectangle())  // a wrapped title keeps a gap (.explain-card-head)
                }.buttonStyle(.plain).accessibilityLabel(closeLabel).padding(.horizontal, 14)
                // The guide's prose: her whole text size, past the app's ceiling (ReadingText.swift).
                VStack(alignment: .leading, spacing: 0, content: content).readingText().padding(.horizontal, 14).padding(.bottom, 14)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(c.surface2, in: RoundedRectangle(cornerRadius: 8))
            .overlay(RoundedRectangle(cornerRadius: 8).stroke(c.line, lineWidth: 1))
            .padding(.top, 12)
        }
    }
}

/// Guide prose: 12pt, dim unless told otherwise, wrapping.
struct GuideText: View {
    let text: String
    var color: Color? = nil
    var bottom: CGFloat = 10
    var weight: Font.Weight = .regular
    @Environment(\.dashtanColors) private var c
    var body: some View {
        Text(text).font(.dashtan(DashtanDimens.fsSm, weight)).foregroundStyle(color ?? c.textDim)
            .cssLine(DashtanDimens.fsSm, 1.7).fixedSize(horizontal: false, vertical: true).padding(.bottom, bottom)
    }
}

private struct GuideHeading: View {
    let text: String
    @Environment(\.dashtanColors) private var c
    var body: some View { Text(text).font(.dashtan(13, .medium)).foregroundStyle(c.text).padding(.bottom, 6) }
}

struct GuideBullets: View {
    let items: [String]
    var color: Color? = nil
    var body: some View { ForEach(Array(items.enumerated()), id: \.offset) { _, s in GuideText(text: "• " + s, color: color, bottom: 6) } }
}

/// A boxed disclaimer (the guides' `disclaimer` fields): load-bearing, so always shown, never folded away.
private struct GuideDisclaimer: View {
    let text: String
    @Environment(\.dashtanColors) private var c
    var body: some View {
        Text(text).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text).cssLine(DashtanDimens.fsSm, 1.7).fixedSize(horizontal: false, vertical: true)
            .padding(.horizontal, 10).padding(.vertical, 8).frame(maxWidth: .infinity, alignment: .leading)
            .background(c.surface, in: RoundedRectangle(cornerRadius: 6))
            .overlay(RoundedRectangle(cornerRadius: 6).stroke(c.line, lineWidth: 1)).padding(.bottom, 12)
    }
}

/// A row with a coloured rule on its inline-start side (the PWA's `borderRight` in RTL).
private struct RuledRow<Inner: View>: View {
    let rule: Color
    @ViewBuilder let content: () -> Inner
    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Rectangle().fill(rule).frame(width: 2)
            VStack(alignment: .leading, spacing: 2, content: content)
        }.fixedSize(horizontal: false, vertical: true).padding(.bottom, 10)
    }
}

/// The three self-checks' keys, written out so the key scanner sees each one.
enum SelfCheck {
    case discharge, pain, bleed
    var keys: (trigger: String, title: String, intro: String) {
        switch self {
        case .discharge: return ("dischargeSelfCheck.trigger.label", "dischargeSelfCheck.panel.title", "dischargeSelfCheck.panel.intro")
        case .pain: return ("painSelfCheck.trigger.label", "painSelfCheck.panel.title", "painSelfCheck.panel.intro")
        case .bleed: return ("bleedSelfCheck.trigger.label", "bleedSelfCheck.panel.title", "bleedSelfCheck.panel.intro")
        }
    }
}

/// DischargeSelfCheck / PainSelfCheck / BleedSelfCheck: the intro and the tiers.
struct SelfCheckCard: View {
    let kind: SelfCheck
    let tiers: [DayGuides.Tier]
    @Environment(\.dashtanColors) private var c
    var body: some View {
        GuideShell(header: tr(kind.keys.trigger), title: tr(kind.keys.title)) {
            GuideText(text: tr(kind.keys.intro), bottom: 12)
            ForEach(Array(tiers.enumerated()), id: \.offset) { _, tier in
                RuledRow(rule: DayGuides.isQuiet(tier) ? c.textDim : c.signal) {
                    Text(tier.label).font(.dashtan(13, .medium)).foregroundStyle(c.text)
                    GuideText(text: tier.text, bottom: 0)
                }
            }
        }
    }
}

/// BBTGuideCard: why, the numbered how-to, what the shift means, and the caveat.
struct BbtGuideCard: View {
    let g: DayGuides.Bbt
    @Environment(\.dashtanColors) private var c
    var body: some View {
        GuideShell(header: "\(g.title) \(tr("bbtGuideCard.trigger.suffix"))", title: g.title) {
            TranslationBadge()
            GuideText(text: g.why, bottom: 12)
            GuideHeading(text: tr("bbtGuideCard.panel.howToLabel"))
            ForEach(Array(g.howTo.enumerated()), id: \.offset) { i, step in GuideText(text: "\(LocaleDigits.toLocaleDigits(i + 1)). \(step)", bottom: 6) }
            GuideText(text: g.whatShiftMeans, bottom: 8)
            GuideText(text: g.caveat, color: c.signalText, bottom: 0)
        }
    }
}

/// FeverTSSGuide.
struct FeverGuideCard: View {
    let g: DayGuides.Fever
    @Environment(\.dashtanColors) private var c
    var body: some View {
        // No «آزمایشی» here, even in ur/ps: red flags plus "seek care" (translationReview.js).
        GuideShell(header: g.title, title: g.title) {
            GuideText(text: g.reassurance)
            GuideHeading(text: tr("feverTssGuide.panel.redFlagsLabel"))
            GuideBullets(items: g.redFlags)
            GuideText(text: g.action, color: c.signalText, bottom: 8, weight: .medium)
            GuideText(text: g.prevention, bottom: 0)
        }
    }
}

/// PainReliefGuide (contraindications) and EmergencyContraceptionGuide (dos and don'ts).
struct MedicineGuideCard: View {
    let g: DayGuides.Medicine
    let triggerSuffix: String
    /// An adolescent's pain guide shows this one line instead of the adult doses (pre-review H1.1).
    var doseLine: String? = nil
    @Environment(\.dashtanColors) private var c
    var body: some View {
        GuideShell(header: "\(g.title) \(triggerSuffix)", title: g.title) {
            TranslationBadge()
            GuideDisclaimer(text: g.disclaimer)
            if let doseLine { GuideText(text: doseLine, color: c.signalText) }
            ForEach(Array(g.options.enumerated()), id: \.offset) { _, o in
                RuledRow(rule: c.lineStrong) {
                    Text(doseLine != nil ? o.name : "\(o.name) — \(o.dose)").font(.dashtan(13, .medium)).foregroundStyle(c.text).fixedSize(horizontal: false, vertical: true)
                    GuideText(text: o.note, bottom: 0)
                }
            }
            GuideText(text: g.timingTip)
            if let ci = g.contraindications { GuideText(text: ci, color: c.signalText, bottom: 0) }
            if let dos = g.dos, !dos.isEmpty {
                GuideHeading(text: tr("emergencyContraceptionGuide.panel.dosLabel"))
                GuideBullets(items: dos)
            }
            if let donts = g.donts, !donts.isEmpty {
                GuideHeading(text: tr("emergencyContraceptionGuide.panel.dontsLabel"))
                GuideBullets(items: donts, color: c.signalText)
            }
        }
    }
}

/// BirthControlComparisonGuide: the intro, the disclaimer before the numbers, then each tier's methods.
struct BirthControlGuideCard: View {
    let g: DayGuides.BirthControl
    @Environment(\.dashtanColors) private var c
    var body: some View {
        GuideShell(header: "\(g.title) \(tr("birthControlComparisonGuide.trigger.suffix"))", title: g.title) {
            TranslationBadge()
            GuideText(text: g.intro)
            GuideDisclaimer(text: g.dashtanDisclaimer)
            ForEach(Array(g.tiers.enumerated()), id: \.offset) { _, tier in
                Text(tier.label).font(.dashtan(12.5, .medium)).foregroundStyle(c.text).padding(.bottom, 6)
                ForEach(Array(tier.methods.enumerated()), id: \.offset) { i, m in
                    if i > 0 { Rectangle().fill(c.line).frame(height: 1) }
                    let name = Text(m.name).font(.dashtan(12.5)).foregroundStyle(c.text)
                    let rates = Text("\(tr("birthControlComparisonGuide.method.typicalLabel")) \(m.typical)   \(tr("birthControlComparisonGuide.method.perfectLabel")) \(m.perfect)")
                        .font(.dashtan(DashtanDimens.fsXs)).foregroundStyle(c.textDim)
                    // Side by side while both fit whole; under each other at the sizes reading text now reaches.
                    ViewThatFits(in: .horizontal) {
                        HStack(spacing: 8) { name; Spacer(); rates }
                        VStack(alignment: .leading, spacing: 2) {
                            name.fixedSize(horizontal: false, vertical: true)
                            rates.fixedSize(horizontal: false, vertical: true)
                        }
                    }.padding(.vertical, 7)
                }
                Spacer().frame(height: 14)
            }
            Text(g.sourceNote).font(.dashtan(DashtanDimens.fsXs)).foregroundStyle(c.textDim).fixedSize(horizontal: false, vertical: true)
        }
    }
}

/// Her answer on the bleed-classification card, written on the episode's first day.
struct BleedAnswer { let start: String; let action: BleedClassification.Action }

/// BleedClassificationCard: the one-line verdict; opened, the reason, the colour note and the exclude/restore link.
struct BleedClassificationCardView: View {
    let iso: String
    let episode: BleedEpisode
    let onAnswer: (BleedAnswer) -> Void
    @StateObject private var s = OpenState(false)
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let card = BleedClassification.card(iso, episode)
        VStack(alignment: .leading, spacing: 0) {
            Button { s.open.toggle() } label: {
                HStack(spacing: 8) {
                    RoundedRectangle(cornerRadius: 2).fill(card.isPeriod ? c.signal : c.lineStrong).frame(width: 8, height: 8)
                    Text(tr(card.headerKey)).font(.dashtan(13, .medium)).foregroundStyle(c.text).multilineTextAlignment(.leading)
                    Spacer()
                    DIcon(name: "chevron_down", size: 14).foregroundStyle(c.textDim).rotationEffect(.degrees(s.open ? 180 : 0))
                }.frame(minHeight: 32).contentShape(Rectangle())
            }.buttonStyle(.plain).accessibilityAddTraits(s.open ? .isSelected : [])
            if s.open {
                let suffix = card.action == .unconfirm ? "" : " " + tr("bleed.classification.reason_suffix")
                GuideText(text: tr(card.reasonKey) + suffix, bottom: 6)
                GuideText(text: tr(card.colorNoteKey), bottom: 0)
                if let labelKey = card.action.labelKey {
                    let exclude = card.action == .exclude
                    Rectangle().fill(c.line).frame(height: 1).padding(.top, 10)
                    Button { onAnswer(BleedAnswer(start: episode.start, action: card.action)) } label: {
                        Text(tr(labelKey))
                            .font(.dashtan(DashtanDimens.fsSm)).underline().foregroundStyle(exclude ? c.textDim : c.signalText)
                            .frame(minHeight: 32)
                    }.buttonStyle(.plain).padding(.top, 6)
                    if exclude { GuideText(text: tr("bleed.classification.excludeNote"), bottom: 0) }
                }
            }
        }
        .padding(.horizontal, 12).padding(.vertical, 10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(c.surface2, in: RoundedRectangle(cornerRadius: 8))
        .overlay(RoundedRectangle(cornerRadius: 8).stroke(c.line, lineWidth: 1))
        .padding(.top, 16)
    }
}

private let pbacCounterMax = 20

/// components.jsx PbacCard: collapsed until she opens it or counts exist; the red flags it cannot see,
/// the scores, then the counters.
struct PbacCardView: View {
    let entry: DayEntry
    let episode: BleedEpisode?
    let onLog: (DayEntry) -> Void
    @Environment(\.dashtanColors) private var c

    private func save(_ n: PbacEntry) { var e = entry; e.pbac = n; onLog(e) }

    var body: some View {
        let p = entry.pbac ?? PbacEntry()
        let todayScore = CycleEngine.pbacDayScore(entry.pbac)
        let periodTotal: Int? = episode?.pbacTotal ?? (todayScore > 0 ? todayScore : nil)
        GuideShell(header: tr("pbac.card.collapsedLabel") + (periodTotal.map { tr("pbac.card.periodTotalSuffix", ["total": $0]) } ?? ""),
                   title: tr("pbac.card.title"), closeLabel: tr("pbac.card.closeAriaLabel"),
                   startOpen: entry.pbac != nil || episode?.pbacTotal != nil) {
            GuideText(text: tr("pbac.card.intro"))
            redFlags
            HStack {
                Text(tr("pbac.card.todayScoreLabel", ["score": todayScore]))
                Spacer()
                Text(tr("pbac.card.periodTotalLabel", ["total": periodTotal.map { $0 as Any } ?? "—"]))
            }.font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text).padding(.bottom, 6)
            scoreBar(periodTotal ?? 0)
            Rectangle().fill(c.line).frame(height: 1).padding(.vertical, 12)
            group("pbac.card.groupTitle.pads")
            counter(tr("pbac.label.light"), tr("pbac.hint.light"), p.pads.light) { var n = p; n.pads.light = $0; save(n) }
            counter(tr("pbac.label.moderate"), tr("pbac.hint.moderate"), p.pads.moderate) { var n = p; n.pads.moderate = $0; save(n) }
            counter(tr("pbac.label.soaked"), tr("pbac.hint.soaked"), p.pads.soaked) { var n = p; n.pads.soaked = $0; save(n) }
            group("pbac.card.groupTitle.tampons")
            counter(tr("pbac.label.light"), tr("pbac.hint.light"), p.tampons.light) { var n = p; n.tampons.light = $0; save(n) }
            counter(tr("pbac.label.moderate"), tr("pbac.hint.moderate"), p.tampons.moderate) { var n = p; n.tampons.moderate = $0; save(n) }
            counter(tr("pbac.label.soaked"), tr("pbac.hint.soaked"), p.tampons.soaked) { var n = p; n.tampons.soaked = $0; save(n) }
            group("pbac.card.groupTitle.clots")
            counter(tr("pbac.label.clotSmall"), nil, p.clots.small) { var n = p; n.clots.small = $0; save(n) }
            counter(tr("pbac.label.clotLarge"), nil, p.clots.large) { var n = p; n.clots.large = $0; save(n) }
            group("pbac.card.groupTitle.flooding")
            counter(tr("pbac.label.floodingToday"), nil, p.flooding) { var n = p; n.flooding = $0; save(n) }
            if episode?.pbacPossibleMenorrhagia == true {
                Rectangle().fill(c.line).frame(height: 1).padding(.top, 10)
                GuideText(text: tr("pbac.card.menorrhagiaNote"), color: c.signalText, bottom: 0).padding(.top, 10)
            }
        }
    }

    /// The red flags PBAC cannot see (a RATE, and no times are logged): a warning, before the counters.
    private var redFlags: some View {
        HStack(alignment: .top, spacing: 8) {
            DIcon(name: "warning", size: 18).foregroundStyle(c.signalText)
            VStack(alignment: .leading, spacing: 4) {
                Text(tr("pbac.card.redFlagTitle")).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text)
                ForEach(["pbac.card.redFlagRate", "pbac.card.redFlagClots", "pbac.card.redFlagSymptoms"], id: \.self) {
                    Text("• " + tr($0)).font(.dashtan(13)).foregroundStyle(c.text).fixedSize(horizontal: false, vertical: true)
                }
                Text(tr("pbac.card.redFlagAction")).font(.dashtan(13, .bold)).foregroundStyle(c.signalOnSoft).fixedSize(horizontal: false, vertical: true)
                Text(tr("pbac.card.redFlagCannotDetect")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(10).frame(maxWidth: .infinity, alignment: .leading)
        .background(c.signalSoft, in: RoundedRectangle(cornerRadius: 8))
        .overlay(alignment: .leading) { Rectangle().fill(c.signal).frame(width: 3) }
        .padding(.bottom, 12)
    }

    /// PbacScoreBar: filled toward the ≥100 threshold, which is the only band PBAC validates.
    private func scoreBar(_ total: Int) -> some View {
        let threshold = CycleEngine.PBAC_MENORRHAGIA_THRESHOLD
        let fill = min(1, max(0, Double(total) / Double(threshold)))
        return VStack(spacing: 3) {
            GeometryReader { geo in
                ZStack(alignment: .leading) {
                    Capsule().fill(c.surface)
                    Capsule().fill(total >= threshold ? c.signal : c.lineStrong).frame(width: geo.size.width * fill)
                }
            }.frame(height: 6)
            HStack {
                Text(tr("pbac.scoreBar.zeroLabel"))
                Spacer()
                Text(tr("pbac.scoreBar.thresholdLabel", ["threshold": threshold]))
            }.font(.dashtan(DashtanDimens.fsXs)).foregroundStyle(c.textDim)
        }
    }

    private func group(_ key: String) -> some View { Text(tr(key)).font(.dashtan(13)).foregroundStyle(c.text).padding(.top, 6) }

    private func counter(_ label: String, _ hint: String?, _ value: Int, _ set: @escaping (Int) -> Void) -> some View {
        HStack {
            VStack(alignment: .leading, spacing: 0) {
                Text(label).font(.dashtan(13)).foregroundStyle(c.text)
                if let hint { Text(hint).font(.dashtan(DashtanDimens.fsXs)).foregroundStyle(c.textDim) }
            }
            Spacer()
            Button("−") { set(max(0, value - 1)) }.accessibilityLabel(tr("pbac.counterRow.decreaseAriaLabel", ["label": label]))
            Text(LocaleDigits.toLocaleDigits(value)).frame(minWidth: 24)
            Button("+") { set(min(pbacCounterMax, value + 1)) }.accessibilityLabel(tr("pbac.counterRow.increaseAriaLabel", ["label": label]))
        }.frame(minHeight: 40)
    }
}

/// MucusPicker's charting-error note (components.jsx, worklist 2026-12-05 item 8): a neutral `CollapsedCardRow` line
/// until she taps it, then the full hint. «منی» and «رابطه» are not in plain view every day.
struct ConfoundersHint: View {
    @StateObject private var s = OpenState(false)

    var body: some View {
        if s.open {
            SheetHintLine(text: tr("mucusPicker.card.confounders"))
        } else {
            CollapsedCardRow(label: tr("mucusPicker.card.confoundersToggle"), top: 22) { s.open = true }
        }
    }
}
