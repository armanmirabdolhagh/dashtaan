import SwiftUI

/// The screen's own state (no `@State`: it is a macro that the Command Line Tools cannot expand).
@MainActor
final class OnboardingState: ObservableObject {
    @Published var draft = OnboardingFlow.Draft()
    @Published var currentId = "lifeStage"
    /// How she TYPES the date only; it never becomes the app-wide calendar (buildProfileWrites).
    @Published var obCal = "jalali"
    /// Whether `obCal` has been set from the language yet (on first appearance; a switch sets it directly).
    var obCalSeeded = false

    /// Back to the first question with nothing answered: a later run («شروع دوباره») starts clean.
    func reset() { draft = OnboardingFlow.Draft(); currentId = "lifeStage"; obCal = "jalali"; obCalSeeded = false }

    /// The date pickers follow the language's calendar (calendarDefault.js): on first appearance and on a switch.
    func seedTypingCal(for locale: String, force: Bool = false) {
        guard force || !obCalSeeded else { return }
        obCal = SettingsModel.typingCal(for: locale); obCalSeeded = true
    }
}

/// First run (src/Onboarding.jsx): one question per screen, the visible list and every step decided
/// by `OnboardingFlow`, so this view holds no branching. A single-select answer records AND advances,
/// except on the last question, which always ends on an explicit «شروع کنیم» so a mis-tap on
/// «باردارم» cannot drop her into the app unconfirmed. Twin of android-native's `ui/OnboardingScreen.kt`.
struct OnboardingView: View {
    /// Held by ContentView, ABOVE its `.id(locale)`: a language switch redraws the whole tree, and state
    /// owned here would be thrown away with it, losing every answer she had given before going Back.
    @ObservedObject var s: OnboardingState
    let locale: String
    /// Each language named in itself (catalogs.json `languageLabels`, Settings.jsx LANGUAGE_LABELS).
    let languageLabels: [String: String]
    let onLocaleChange: (String) -> Void
    let onComplete: (OnboardingFlow.Draft) -> Void
    @Environment(\.dashtanColors) private var c
    @Environment(\.dynamicTypeSize) private var typeSize

    private var visible: [String] { OnboardingFlow.questionsFor(s.draft) }
    private var pos: Int { visible.firstIndex(of: s.currentId) ?? 0 }
    private var canAdvance: Bool {
        switch s.currentId {
        case "lifeStage": return s.draft.lifeStage != nil
        case "lastPeriod": return !s.draft.lastDate.isEmpty
        case "postpartumDetails": return s.draft.postpartumSince != nil
        // The safety gate decides prevent mode: «بعدی» never stands in for her answer (2026-11-29).
        case "preventGate": return s.draft.preventAnswered
        default: return true
        }
    }

    private func pick(_ change: (inout OnboardingFlow.Draft) -> Void) {
        var d = s.draft; change(&d); s.draft = d
        if let next = OnboardingFlow.nextQuestionId(d, s.currentId) { s.currentId = next }
    }
    private func patch(_ change: (inout OnboardingFlow.Draft) -> Void) { var d = s.draft; change(&d); s.draft = d }
    private func goNext() {
        if let next = OnboardingFlow.nextQuestionId(s.draft, s.currentId) { s.currentId = next } else { onComplete(s.draft) }
    }
    private func goBack() { if pos > 0 { s.currentId = visible[pos - 1] } }

    /// The goals list is longer than a phone screen and takes several answers, so nothing moves her on by
    /// itself: there the button stays in sight at the bottom while the list scrolls (Onboarding.jsx
    /// `.onboarding-cta-fixed`, 2026-12-25).
    private var ctaFixed: Bool { s.currentId == "intent" }

    var body: some View {
        content.onAppear { s.seedTypingCal(for: locale) }
    }

    @ViewBuilder private var content: some View {
        ScrollView {
            VStack(spacing: 0) {
                if pos > 0 {
                    // `.btn-sm.btn-ghost.onboarding-back`: a small ghost pill at the start edge, 8pt above the dots.
                    PwaButton(label: tr("onboarding.footer.backButton"), icon: nil, kind: .ghost, small: true, action: goBack)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(.bottom, 8)
                }
                // The language switch sits where Back sits on later screens: the first question only (Onboarding.jsx).
                if pos == 0 { languageSwitch }
                progress.padding(.bottom, 24)
                // Onboarding.jsx: the question, the button and the note sit in `padding: 10px 4px 4px` (3c15cc9).
                VStack(spacing: 0) {
                    question
                    Color.clear.frame(height: 20)
                    if !ctaFixed { primaryButton }
                    Text(tr("onboarding.footer.note")).font(.dashtan(DashtanDimens.fsXs)).foregroundColor(c.textDim)
                        .multilineTextAlignment(.center).cssLine(DashtanDimens.fsXs, 1.7).padding(.top, 14)
                }
                .padding(.top, 10).padding(.horizontal, typeSize.isAccessibilitySize ? 0 : 4).padding(.bottom, 4)
            }
            // `.card`: 24 inside a 1pt border, which CSS counts inside the box (an overlay stroke takes no room).
            // At accessibility sizes the card keeps its edge but not its 24pt inside (S26, 2026-12-04): on an SE the
            // border, the gutter and the inner 4pt left the question about half the screen wide, and each step took
            // two or three screens of scrolling.
            .padding(typeSize.isAccessibilitySize ? 13 : 25)
            .overlay(RoundedRectangle(cornerRadius: DashtanDimens.rCard).stroke(c.line, lineWidth: 1))
            .padding(.horizontal, DashtanDimens.gutter)
            .padding(.vertical, 32)
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if ctaFixed {
                // `.onboarding-cta-fixed`: 14 above, 12 + the safe area below, on the page colour.
                primaryButton.padding(.horizontal, DashtanDimens.gutter).padding(.top, 14).padding(.bottom, 12)
                    .background(c.bg.ignoresSafeArea(edges: .bottom))
            }
        }
        .background(c.bg.ignoresSafeArea())
        #if DEBUG
        .onAppear { Self.applyDebugStep(s) }
        #endif
    }

    #if DEBUG
    /// Simulator checks only: `-dashtanOnboardingStep <id>` opens onboarding on that question, with the fewest answers
    /// that put it on her path (OnboardingFlow's predicates), so a step can be captured without tapping through. The
    /// effort step comes as a prevent user sees it, the precaution box included (the longest version of it).
    static func applyDebugStep(_ s: OnboardingState) {
        let args = ProcessInfo.processInfo.arguments
        guard let k = args.firstIndex(of: "-dashtanOnboardingStep"), k + 1 < args.count else { return }
        let id = args[k + 1]
        var d = OnboardingFlow.Draft()
        d.lifeStage = "reproductive"
        switch id {
        case "menarcheMonth": d.lifeStage = "menarche"
        case "postpartumDetails": d.lifeStage = "postpartum"
        case "mrsOffer": d.lifeStage = "perimenopause"
        case "preventGate": d.intents = ["avoid"]
        case "effort": d.intents = ["avoid"]; d.preventAnswered = true; d.preventConfirmed = true
        case "effortHormonal": d.intents = ["conceive"]; d.contraceptionMethod = "shortActing"; d.contraceptionAnswered = true
        default: break
        }
        s.draft = d
        let step = id == "effortHormonal" ? "effort" : id
        if OnboardingFlow.questionsFor(d).contains(step) { s.currentId = step }
    }
    #endif

    /// The denominator is honest: recomputed on every answer, it can go DOWN when she says she's pregnant.
    private var progress: some View {
        VStack(spacing: 8) {
            HStack(spacing: 6) {
                ForEach(Array(visible.enumerated()), id: \.offset) { i, _ in
                    Capsule().fill(i <= pos ? c.signal : c.text).frame(width: i == pos ? 26 : 9, height: 9)
                }
            }
            // T1 (2026-12-06): digits and a slash carry no strong direction, so without a mark the line is laid out
            // left to right and «۵ / ۶» reads "6 of 5". The RLM (LRM in an LTR locale) sets the paragraph direction,
            // as the PWA's `dir` does: the fifth of six reads «۶ / ۵» on screen, right to left.
            Text("\(isRtlLocale(I18n.locale) ? "\u{200F}" : "\u{200E}")\(LocaleDigits.toLocaleDigits(pos + 1, locale: I18n.locale)) / \(LocaleDigits.toLocaleDigits(visible.count, locale: I18n.locale))")
                .font(.dashtan(DashtanDimens.fsSm)).foregroundColor(c.textDim)
        }
    }

    /// `.btn.btn-signal`, `disabled` until the step is answered (`.btn[disabled]`: --surface-2, a --line-strong edge, .6).
    private var primaryButton: some View {
        let last = pos + 1 >= visible.count
        return PwaButton(label: tr(last ? "onboarding.footer.startButton" : "onboarding.footer.nextButton"), icon: nil, kind: .signal,
                         enabled: canAdvance, action: goNext)
    }

    @ViewBuilder private var question: some View {
        switch s.currentId {
        case "lifeStage": lifeStage
        case "menarcheMonth": menarche
        case "postpartumDetails": postpartum
        case "contraception": contraception
        case "lastPeriod": lastPeriod
        case "periodLength": periodLength
        case "cycleLength": cycleLength
        case "intent": intent
        case "preventGate": preventGate
        case "effort": effort
        default: mrsOffer
        }
    }

    // MARK: Questions

    private var lifeStage: some View {
        VStack(spacing: 0) {
            title(tr("onboarding.lifeStage.title", ["br": "\n"]))
            sub(tr("onboarding.lifeStage.sub"))
            cards(ForecastAndProfile.LIFE_STAGE_OPTIONS.map { o in
                let subKey = "lifeStageOption.\(o.id).sub"
                let subText = tr(subKey)
                return Card(id: o.id, title: tr(o.labelKey), sub: subText == subKey ? nil : subText, selected: s.draft.lifeStage == o.id) {
                    pick { $0.lifeStage = o.id }
                }
            })
        }
    }

    private var menarche: some View {
        VStack(spacing: 0) {
            title(tr("onboarding.menarcheMonth.title"))
            sub(tr("onboarding.menarcheMonth.sub"))
            segmented.padding(.bottom, 14)
            // Four years back: she chose «کمتر از سه سال», plus one for not remembering exactly (Onboarding.jsx).
            MonthPickerView(value: s.draft.menarcheApprox, cal: s.obCal, yearsBack: 4) { v in patch { $0.menarcheApprox = v } }
                .padding(.bottom, 20)
            skip(tr("onboarding.menarcheMonth.skip")) { pick { $0.menarcheApprox = nil } }
        }
    }

    private var postpartum: some View {
        VStack(spacing: 0) {
            title(tr("onboarding.postpartumDetails.title"))
            sub(tr("onboarding.postpartumDetails.sub"))
            segmented.padding(.bottom, 14)
            DatePickerView(valueIso: s.draft.postpartumSince, cal: s.obCal, startEmpty: true, maxToday: true) { v in patch { $0.postpartumSince = v } }
            // At accessibility sizes the switch goes under its words (S25, 2026-12-04), as Settings' rows do (S3): beside
            // a column of large text it was a small pill lost at the far edge.
            let layout = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 8)) : AnyLayout(HStackLayout(spacing: 12))
            layout {
                VStack(alignment: .leading, spacing: 2) {
                    Text(tr("postpartumSettings.breastfeeding.label")).font(.dashtan(DashtanDimens.fsBase)).foregroundColor(c.text)
                    Text(tr("postpartumSettings.breastfeeding.desc")).font(.dashtan(DashtanDimens.fsSm)).foregroundColor(c.textDim)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                CssToggle(on: s.draft.postpartumBreastfeeding, label: tr("postpartumSettings.breastfeeding.label")) { v in patch { $0.postpartumBreastfeeding = v } }
            }
            .padding(.top, 16)
        }
    }

    private var contraception: some View {
        // A menarche girl is asked about hormonal medication, with her own list (OnboardingFlow, 2026-11-29).
        let copy = OnboardingFlow.contraceptionCopyFor(s.draft.lifeStage)
        return VStack(spacing: 0) {
            title(tr(copy.title))
            sub(tr(copy.sub))
            cards(OnboardingFlow.contraceptionOptionsFor(s.draft.lifeStage).map { o in
                // Nothing is ticked until she answers: «نه / ترجیح می‌دم نگم» (nil) is a choice, not the default.
                Card(id: o.id ?? "none", title: tr(o.titleKey), sub: nil, selected: OnboardingFlow.contraceptionPicked(s.draft, o.id)) {
                    pick { $0.contraceptionMethod = o.id; $0.contraceptionAnswered = true }
                }
            })
        }
    }

    private var lastPeriod: some View {
        VStack(spacing: 0) {
            title(tr("onboarding.lastPeriod.title"))
            sub(tr("onboarding.lastPeriod.sub"))
            segmented
            DatePickerView(valueIso: s.draft.lastDate.isEmpty ? nil : s.draft.lastDate, cal: s.obCal, startEmpty: true, maxToday: true) { v in patch { $0.lastDate = v; $0.lastPeriodSkipped = false } }
                .padding(.top, 14)
            // A real skip (Onboarding.jsx, 2026-11-29): no invented date; Calendar opens on its log-your-first-day state.
            PwaButton(label: tr("onboarding.lastPeriod.skipButton"), icon: nil, kind: .ghost) { pick { $0.lastDate = ""; $0.lastPeriodSkipped = true } }
            .padding(.top, 20)
        }
    }

    private static let calendarToggles = ["jalali", "gregorian"]

    /// `.seg-toggle` at max 200pt: equal segments in one outlined strip, hairlines between them, the chosen one filled
    /// with the signal colour in white, the others dim (SheetControls' SegToggle on Android).
    private var segmented: some View {
        HStack(spacing: 0) {
            ForEach(Self.calendarToggles.indices, id: \.self) { k in
                let id = Self.calendarToggles[k], on = s.obCal == id
                if k > 0 { Rectangle().fill(c.line).frame(width: 1) }
                Button { s.obCal = id } label: {
                    // Whole words only (S23, 2026-12-04): at the largest sizes «شمسی» and «میلادی» broke inside the word
                    // in the 200pt strip; they shrink to fit instead.
                    WordSafeText(text: tr(id == "jalali" ? "onboarding.lastPeriod.jalaliToggle" : "onboarding.lastPeriod.gregorianToggle"),
                                 size: DashtanDimens.fsSm, weight: on ? .medium : .regular)
                        .foregroundStyle(on ? Color.white : c.textDim)
                        .padding(.horizontal, 8).padding(.vertical, 11).frame(maxWidth: .infinity, minHeight: 40)
                        .background(on ? c.signal : .clear).contentShape(Rectangle())
                }
                .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        .fixedSize(horizontal: false, vertical: true)
        .background(c.surface2).clipShape(Capsule()).overlay(Capsule().stroke(c.line, lineWidth: 1))
        .frame(maxWidth: 200)
    }

    private var periodLength: some View {
        VStack(spacing: 0) {
            title(tr("onboarding.periodLength.title"))
            sub(tr("onboarding.periodLength.sub"))
            stepper(s.draft.periodLen, 1...14) { v in patch { $0.periodLen = v } }
            skip(tr("onboarding.periodLength.skip")) { pick { $0.periodLen = 5 } }
        }
    }

    private var cycleLength: some View {
        let d = s.draft
        return VStack(spacing: 10) {
            title(tr("onboarding.cycleLength.title"))
            sub(tr("onboarding.cycleLength.sub"))
            // Nothing ticked until she taps; «نمی‌دونم» keeps its tick (Onboarding.jsx, 2026-11-29).
            Card(id: "regular", title: tr("onboarding.cycleLength.knowTitle"), sub: tr("onboarding.cycleLength.knowSub"), selected: d.cycleStage == "regular") {
                patch { $0.cycleStage = "regular"; $0.cycleLengthAnswered = true }
            }
            if d.cycleStage == "regular" { stepper(d.cycleLen, 21...45) { v in patch { $0.cycleLen = v } } }
            Card(id: "irregular", title: tr("onboarding.cycleLength.irregularTitle"), sub: tr("onboarding.cycleLength.irregularSub"), selected: d.cycleStage == "irregular") {
                pick { $0.cycleStage = "irregular"; $0.cycleLengthAnswered = true }
            }
            Card(id: "unknown", title: tr("onboarding.cycleLength.unknownTitle"), sub: tr("onboarding.cycleLength.unknownSub"), selected: d.cycleLengthAnswered && d.cycleStage == nil) {
                pick { $0.cycleStage = nil; $0.cycleLengthAnswered = true }
            }
        }
    }

    private var intent: some View {
        VStack(spacing: 0) {
            title(tr("onboarding.intent.title"))
            sub(tr("onboarding.intent.sub"))
            cards(OnboardingFlow.intentOptionsFor(s.draft.lifeStage).map { o in
                Card(id: o.id, title: tr(o.labelKey), sub: tr(OnboardingFlow.intentSubKeyFor(o.id, s.draft.lifeStage)), selected: s.draft.intents.contains(o.id), multi: true) {
                    patch { $0.intents = ForecastAndProfile.toggleIntent($0.intents, o.id) }
                }
            })
        }
    }

    /// §11.5: mandatory once she ticks «avoid»; the FAM warning is the same statement Settings shows.
    private var preventGate: some View {
        VStack(spacing: 0) {
            title(tr("onboarding.preventGate.title"))
            // The prevent gate's FAM warning: 13pt at 1.9, 12pt padding, 18pt below.
            dashedSignalBox(Text(tr("onboarding.preventGate.famWarning")), size: 13, line: 1.9, pad: 12).padding(.bottom, 18)
            sub(tr("onboarding.preventGate.question"))
            cards([
                Card(id: "yes", title: tr("onboarding.preventGate.confirmTitle"), sub: nil, selected: s.draft.preventAnswered && s.draft.preventConfirmed) {
                    pick { $0.preventConfirmed = true; $0.preventAnswered = true }
                },
                Card(id: "no", title: tr("onboarding.preventGate.declineTitle"), sub: tr("onboarding.preventGate.declineSub"), selected: s.draft.preventAnswered && !s.draft.preventConfirmed) {
                    pick { $0.preventConfirmed = false; $0.preventAnswered = true }
                },
            ])
        }
    }

    private var effort: some View {
        // On a hormonal method there is no honest commitment to ask for: the fast log does not ask for
        // BBT or mucus while one is set (rankLogControls, 2026-11-29). She is told instead.
        Group {
            if OnboardingFlow.usesHormonalMethod(s.draft) {
                VStack(spacing: 0) {
                    title(tr("onboarding.effort.hormonalTitle"))
                    sub(tr("onboarding.effort.hormonalNote"))
                }
            } else {
                effortQuestion
            }
        }
    }

    private var effortQuestion: some View {
        VStack(spacing: 0) {
            // An information screen since 2026-11-29 (Onboarding.jsx): what she will be asked every
            // morning, and that a missed day is fine. No answer: nothing ever read it.
            title(tr("onboarding.effort.infoTitle"))
            sub(tr("onboarding.effort.sub"))
            Text(tr("onboarding.effort.infoNote")).font(.dashtan(13)).foregroundColor(c.textDim)
            // Every prevent user sees the precaution now; it was hidden for an answer nothing held her to.
            if OnboardingFlow.derivedTrackingGoal(s.draft) == "prevent" {
                // The effort step's precaution: 12pt at 1.6, 10pt padding, 12pt above.
                dashedSignalBox(precautionText, size: 12, line: 1.6, pad: 10).padding(.top, 12)
            }
        }
    }

    private var precautionText: Text {
        let marker = "\u{E000}"
        let parts = tr("onboarding.effort.precautionBox", ["bold": marker]).components(separatedBy: marker)
        guard parts.count == 2 else { return Text(parts.joined()) }
        return Text(parts[0]) + Text(tr("onboarding.effort.precautionBox.bold")).bold() + Text(parts[1])
    }

    /// Informational, not a persisted toggle (profileControls.js MRS_OFFER_IS_INFORMATIONAL).
    private var mrsOffer: some View {
        VStack(spacing: 0) {
            title(tr("onboarding.mrsOffer.title"))
            sub(tr("onboarding.mrsOffer.sub"))
            Text(tr("onboarding.mrsOffer.note")).font(.dashtan(13)).foregroundColor(c.textDim)
        }
    }

    // MARK: Building blocks (Onboarding.jsx QTitle / QSub / QCards / QSkip, components.jsx SelectableCard)

    private func title(_ t: String) -> some View {
        Text(t).font(.dashtan(DashtanDimens.fsLg, .medium)).foregroundColor(c.text).multilineTextAlignment(.center)
            .cssLine(DashtanDimens.fsLg, 1.4).padding(.bottom, 8)
    }
    private func sub(_ t: String) -> some View {
        Text(t).font(.dashtan(DashtanDimens.fsBase)).foregroundColor(c.textDim).multilineTextAlignment(.center)
            .cssLine(DashtanDimens.fsBase, 1.8).padding(.bottom, 24)
    }
    private func skip(_ t: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(t).font(.dashtan(DashtanDimens.fsSm)).underline().foregroundColor(c.textDim).padding(.horizontal, 8).padding(.vertical, 10)
        }
        .buttonStyle(.plain)
    }
    /// Onboarding.jsx's two inline boxes (Android's OnboardingControls.kt): --signal-soft with a 1px DASHED --signal-line
    /// edge and 8pt corners, the text at the start edge. (Their `color:var(--oxide)` names a token index.css never
    /// defines, so the text keeps --text.)
    private func dashedSignalBox(_ text: Text, size: CGFloat, line: CGFloat, pad: CGFloat) -> some View {
        text.font(.dashtan(size)).foregroundColor(c.text).cssLine(size, line).fixedSize(horizontal: false, vertical: true)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(pad)
            .background(RoundedRectangle(cornerRadius: 8).fill(c.signalSoft))
            .overlay(RoundedRectangle(cornerRadius: 8).stroke(c.signalLine, style: StrokeStyle(lineWidth: 1, dash: [4, 3])))
    }
    private func cards(_ items: [Card]) -> some View {
        VStack(spacing: 10) { ForEach(items, id: \.id) { $0 } }.padding(.bottom, 8)
    }
    private func stepper(_ value: Int, _ range: ClosedRange<Int>, _ set: @escaping (Int) -> Void) -> some View {
        HStack(spacing: 10) {
            stepButton("−", tr("onboarding.stepper.decreaseAriaLabel")) { set(max(range.lowerBound, value - 1)) }
            Text(LocaleDigits.toLocaleDigits(value, locale: I18n.locale)).font(.dashtan(28, .medium)).foregroundColor(c.text).frame(minWidth: 60)
            Text(tr("onboarding.stepper.days", ["count": value])).font(.dashtan(DashtanDimens.fsBase)).foregroundColor(c.textDim)
            stepButton("+", tr("onboarding.stepper.increaseAriaLabel")) { set(min(range.upperBound, value + 1)) }
        }
        .padding(.bottom, 20)
    }
    private func stepButton(_ label: String, _ aria: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(label).font(.system(size: 18)).foregroundColor(c.text).frame(width: 44, height: 44)
                .background(RoundedRectangle(cornerRadius: 8).fill(c.surface2))
                .overlay(RoundedRectangle(cornerRadius: 8).stroke(c.line, lineWidth: 1))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(aria)
    }
}

/// components.jsx SelectableCard.
extension OnboardingView {
    /// languageNames.js FIRST_RUN_LANGUAGE_WORD: never translated, so not a message key.
    static let firstRunLanguageWord = "Language"

    /// Onboarding.jsx `LanguageSwitch` (2026-12-13): the interface language on the first question only. A menu,
    /// not a row of chips: one stray tap must not flip the whole interface, often right-to-left to left-to-right, in
    /// front of someone who may not read the result, so it takes a deliberate second tap. Each option names the
    /// language in ITSELF, and the label is Settings' own «زبان» key, so no new copy. `.onboarding-lang`: at the end
    /// edge, 8 gap, 8 below, the label 13pt --text-dim; `.onboarding-lang-select`: 44 tall at least, 12 inline
    /// padding, r 10, a --line-strong edge on --surface, 14pt. Android's twin is OnboardingScreen.kt `LanguageSwitch`.
    @ViewBuilder var languageSwitch: some View {
        let codes = I18n.shipped
        if codes.count >= 2 {
            let base = I18n.baseLanguage(locale)
            let current = codes.contains(base) ? base : codes[0]
            // In Persian the label reads «Language», in English (languageNames.js FIRST_RUN_LANGUAGE_WORD, 2026-12-26):
            // the person who needs the switch is the one who cannot read «زبان». Elsewhere it is that language's own word.
            let label = current == "fa" ? Self.firstRunLanguageWord : tr("settings.language.label")
            let shown = languageLabels[current] ?? current
            let shape = RoundedRectangle(cornerRadius: 10)
            HStack(spacing: 8) {
                Text(label).font(.dashtan(13)).foregroundColor(c.textDim)
                Menu {
                    ForEach(codes, id: \.self) { code in
                        Button { if code != current { onLocaleChange(code) } } label: {
                            let name = languageLabels[code] ?? code
                            if code == current { Label(name, systemImage: "checkmark") } else { Text(name) }
                        }
                    }
                } label: {
                    Text(shown).font(.dashtan(14)).foregroundColor(c.text).lineLimit(1)
                        .padding(.horizontal, 12)
                        .frame(minWidth: 44, minHeight: 44)
                        .background(c.surface, in: shape)
                        .overlay(shape.stroke(c.lineStrong, lineWidth: 1))
                        .contentShape(shape)
                }
                .accessibilityLabel("\(label): \(shown)")
            }
            .frame(maxWidth: .infinity, alignment: .trailing)
            .padding(.bottom, 8)
        }
    }
}

private struct Card: View {
    let id: String
    let title: String
    let sub: String?
    let selected: Bool
    /// pickers.jsx SelectableCard `multi` (2026-12-25): a question that takes several answers shows an empty
    /// square on every card, filled with a tick when chosen; the one-answer questions show a disc only when chosen.
    var multi = false
    let action: () -> Void
    @Environment(\.dashtanColors) private var c

    var body: some View {
        Button(action: action) {
            HStack(spacing: 12) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).font(.dashtan(DashtanDimens.fsBase, .medium)).foregroundColor(c.text).multilineTextAlignment(.leading)
                    if let sub { Text(sub).font(.dashtan(DashtanDimens.fsSm)).foregroundColor(c.textDim).multilineTextAlignment(.leading) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                if multi {
                    let box = RoundedRectangle(cornerRadius: 6)
                    ZStack {
                        if selected { box.fill(c.signal); DIcon(name: "check", size: 14).foregroundColor(.white) }
                        else { box.strokeBorder(c.textDim, lineWidth: 1.5) }
                    }
                    .frame(width: 20, height: 20)
                    .accessibilityHidden(true)
                } else if selected {
                    DIcon(name: "check", size: 14).foregroundColor(.white).frame(width: 20, height: 20).background(Circle().fill(c.signal))
                }
            }
            // 14 + the 1pt border, which CSS counts inside the box (an overlay stroke takes no room; 3c15cc9).
            .padding(15)
            .frame(minHeight: 48)
            .background(RoundedRectangle(cornerRadius: 10).fill(selected ? c.signalSoft : c.surface2))
            .overlay(RoundedRectangle(cornerRadius: 10).stroke(selected ? c.signal : c.line, lineWidth: 1))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? [.isSelected, .isButton] : .isButton)
    }
}

// MARK: - Date entry (components.jsx JalaliPicker, Onboarding.jsx MonthPicker)

/// A date as she reads it, in Jalali or Gregorian, converted to and from ISO.
private struct CalDate { var y: Int; var m: Int; var d: Int }

private enum CalMath {
    static func toCal(_ iso: String, _ cal: String) -> CalDate {
        if cal == "gregorian" {
            let p = iso.split(separator: "-").compactMap { Int($0) }
            return CalDate(y: p[0], m: p[1], d: p[2])
        }
        let j = JalaliCalendar.g2jFromISO(iso)
        return CalDate(y: j.year, m: j.month, d: j.day)
    }
    static func daysIn(_ cal: String, _ y: Int, _ m: Int) -> Int {
        if cal == "gregorian" {
            var comps = DateComponents(); comps.year = y; comps.month = m
            let g = Calendar(identifier: .gregorian)
            return g.date(from: comps).flatMap { g.range(of: .day, in: .month, for: $0)?.count } ?? 30
        }
        return JalaliCalendar.daysIn(jy: y, jm: m)
    }
    static func toIso(_ cal: String, _ v: CalDate) -> String {
        let d = min(v.d, daysIn(cal, v.y, v.m))
        if cal == "gregorian" { return "\(v.y)-\(DateCore.pad(v.m))-\(DateCore.pad(d))" }
        let g = JalaliCalendar.j2g(jy: v.y, jm: v.m, jd: d)
        return "\(g.year)-\(DateCore.pad(g.month))-\(DateCore.pad(g.day))"
    }
    static func monthLabel(_ cal: String, _ m: Int) -> String {
        if cal == "gregorian" {
            let f = DateFormatter(); f.locale = Locale(identifier: I18n.baseLanguage(I18n.locale))
            return f.standaloneMonthSymbols[m - 1]
        }
        return tr("month.jalali.\(m)")
    }
    static func digits(_ n: Int) -> String { LocaleDigits.toLocaleDigits(n, locale: I18n.locale) }
}

/// Day / month / year menus. Like JalaliPicker, an empty value starts at today and reports it.
/// components.jsx JalaliPicker: day, month and year. Plain, three fields (65 / flexible / 80 wide); `bordered`,
/// one outlined pill with the parts split by «/» (the archive pages). Until 2026-10-25 the month field
/// took every point of width and day and year were not visible at all.
struct DatePickerView: View {
    let valueIso: String?
    let cal: String
    var bordered = false
    /// JalaliPicker's onboarding-only props (2026-11-29): an empty value stays empty («—») instead of
    /// reporting today, so «بعدی» waits for a date she picked; and nothing after today is offered or emitted.
    var startEmpty = false
    var maxToday = false
    let onChange: (String) -> Void
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let today = DateCore.todayISO()
        let v = CalMath.toCal(valueIso ?? today, cal)
        let t = CalMath.toCal(today, cal)
        let ty = t.y
        let empty = startEmpty && valueIso == nil
        let maxToday = self.maxToday
        let after: (CalDate) -> Bool = { x in maxToday && (x.y > t.y || (x.y == t.y && (x.m > t.m || (x.m == t.m && x.d > t.d)))) }
        let emit: (CalDate) -> Void = { x in onChange(CalMath.toIso(cal, after(x) ? t : x)) }
        let shown: (String) -> String = { empty ? "—" : $0 }
        // While EMPTY every day and month is offered, and the first tap means the most recent such date
        // (DatePickRules, 2026-12-25).
        let cal = self.cal
        let ctx = DatePickRules.Context(today: .init(y: t.y, m: t.m, d: t.d), maxToday: maxToday) { CalMath.daysIn(cal, $0, $1) }
        let first: (DatePickRules.Ymd) -> Void = { r in onChange(CalMath.toIso(cal, CalDate(y: r.y, m: r.m, d: r.d))) }
        let dayOptions = empty ? Array(1...31) : (1...CalMath.daysIn(cal, v.y, v.m)).filter { !after(CalDate(y: v.y, m: v.m, d: $0)) }
        let monthOptions = empty ? Array(1...12) : (1...12).filter { !after(CalDate(y: v.y, m: $0, d: 1)) }
        let day = MenuField(shown: shown(CalMath.digits(v.d)), aria: tr("jalaliPicker.aria.day"), plain: bordered,
                            options: dayOptions.map { ($0, CalMath.digits($0)) }) { d in
            if empty { first(DatePickRules.firstDay(d, ctx)) } else { emit(CalDate(y: v.y, m: v.m, d: d)) }
        }
        let month = MenuField(shown: shown(CalMath.monthLabel(cal, v.m)), aria: tr("jalaliPicker.aria.month"), plain: bordered, large: !bordered,
                              options: monthOptions.map { ($0, CalMath.monthLabel(cal, $0)) }) { m in
            if empty { first(DatePickRules.firstMonth(m, ctx)) } else { emit(CalDate(y: v.y, m: m, d: v.d)) }
        }
        let year = MenuField(shown: shown(CalMath.digits(v.y)), aria: tr("jalaliPicker.aria.year"), plain: bordered,
                             options: ((ty - 1)...(maxToday ? ty : ty + 1)).map { ($0, CalMath.digits($0)) }) { y in emit(CalDate(y: y, m: v.m, d: v.d)) }
        // JalaliPicker (9af49f2): plain, day 65 / month the rest at 16pt / year 80, 8 apart; bordered
        // (.jalali-picker-pill, 20 either side), day 54 / month the rest / year 68, all 14pt, split by «/».
        // A flex row stretches every select to the tallest (the 16pt month), hence the fixed vertical size.
        Group {
            if bordered {
                HStack(spacing: 8) {
                    day.frame(width: 54)
                    slash
                    month
                    slash
                    year.frame(width: 68)
                }
                .fixedSize(horizontal: false, vertical: true)
                .padding(.horizontal, 21)  // 20 + the 1pt border
                .overlay(Capsule().stroke(c.signalLine, lineWidth: 1))
            } else {
                HStack(spacing: 8) {
                    PickerColumn(label: tr("jalaliPicker.label.day")) { day }.frame(width: 65)
                    PickerColumn(label: tr("jalaliPicker.label.month")) { month }
                    PickerColumn(label: tr("jalaliPicker.label.year")) { year }.frame(width: 80)
                }
                .fixedSize(horizontal: false, vertical: true)
            }
        }
        .onAppear { if valueIso == nil && !startEmpty { onChange(today) } }
    }

    private var slash: some View {
        Text("/").font(.dashtan(DashtanDimens.fsMd)).foregroundStyle(c.textDim).accessibilityHidden(true)
    }
}

/// Month + year for the first period, ~15 years back; the value is Gregorian 'YYYY-MM'.
private struct MonthPickerView: View {
    let value: String?
    let cal: String
    var yearsBack = 15
    let onChange: (String) -> Void

    // Onboarding.jsx MonthPicker (2026-11-29): empty shows «—», nothing after this month.
    var body: some View {
        let today = DateCore.todayISO()
        let v = CalMath.toCal(value.map { "\($0)-01" } ?? today, cal)
        let t = CalMath.toCal(today, cal)
        let ty = t.y
        let shown: (String) -> String = { value == nil ? "—" : $0 }
        // Onboarding.jsx MonthPicker: the month takes the rest at 16pt, the year 100 wide at 14pt, 8 apart.
        HStack(spacing: 8) {
            PickerColumn(label: tr("jalaliPicker.label.month")) {
                MenuField(shown: shown(CalMath.monthLabel(cal, v.m)), aria: tr("jalaliPicker.aria.month"), large: true,
                          options: (1...12).filter { !after(v.y, $0, t) }.map { ($0, CalMath.monthLabel(cal, $0)) }) { m in emit(v.y, m, t) }
            }
            PickerColumn(label: tr("jalaliPicker.label.year")) {
                MenuField(shown: shown(CalMath.digits(v.y)), aria: tr("jalaliPicker.aria.year"),
                          options: (0...yearsBack).map { ty - $0 }.map { ($0, CalMath.digits($0)) }) { y in emit(y, v.m, t) }
            }
            .frame(width: 100)
        }
        .fixedSize(horizontal: false, vertical: true)
    }

    private func after(_ y: Int, _ m: Int, _ t: CalDate) -> Bool { y > t.y || (y == t.y && m > t.m) }
    private func emit(_ y: Int, _ m: Int, _ t: CalDate) {
        let d = after(y, m, t) ? CalDate(y: t.y, m: t.m, d: 1) : CalDate(y: y, m: m, d: 1)
        onChange(String(CalMath.toIso(cal, d).prefix(7)))
    }
}

/// pickers.jsx PickerColumn (`.picker-col`, 2026-12-25): the field's name above it, --fs-sm, --text-dim,
/// centred, 6 apart. The field keeps its own spoken name, so the label is hidden from VoiceOver.
private struct PickerColumn<Content: View>: View {
    let label: String
    @ViewBuilder let content: Content
    @Environment(\.dashtanColors) private var c

    var body: some View {
        VStack(spacing: 6) {
            Text(label).font(.dashtan(DashtanDimens.fsSm)).foregroundColor(c.textDim).lineLimit(1).minimumScaleFactor(0.8)
                .frame(maxWidth: .infinity).accessibilityHidden(true)
            content
        }
    }
}

/// One field of the date picker (JalaliPicker's day / month / year selects): `select.field` with
/// `appearance:none` (--surface-2, a --line edge, the r-pill, 12/8 padding, the value centred at 14pt, the month at
/// 16pt), or, `plain`, a bare segment of the archive pill. Chromium draws a <select> taller than its text line, so
/// the heights are the PWA's boxes as Android measured them on its frames (9af49f2): 51, the pill 55. The open list
/// stays the system menu, the chosen option ticked: the PWA's own <select> opens the system's picker on iPhone.
struct MenuField: View {
    let shown: String
    let aria: String
    /// No field background or outline: the part of a bordered pill.
    var plain = false
    /// The 16pt month.
    var large = false
    let options: [(Int, String)]
    let onPick: (Int) -> Void
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 20)  // --r-pill
        Menu {
            ForEach(options.indices, id: \.self) { i in
                Button { onPick(options[i].0) } label: {
                    if options[i].1 == shown { Label(options[i].1, systemImage: "checkmark") } else { Text(options[i].1) }
                }
            }
        } label: {
            Text(shown).font(.dashtan(large ? DashtanDimens.fsMd : DashtanDimens.fsBase)).foregroundColor(c.text)
                .lineLimit(1).minimumScaleFactor(0.8)
                .padding(.horizontal, plain ? 0 : 8).padding(.vertical, plain ? 0 : 12)
                .frame(maxWidth: .infinity, minHeight: plain ? 55 : 51, maxHeight: .infinity)
                .background(plain ? Color.clear : c.surface2, in: shape)
                .overlay(shape.stroke(plain ? Color.clear : c.line, lineWidth: 1))
                .contentShape(shape)
        }
        .accessibilityLabel("\(aria): \(shown)")
    }
}
