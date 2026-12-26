import Foundation

/// What the Insights tab says, as data: a port of src/tabs/Insights.jsx's derivations and of WHICH
/// note card appears WHEN, with every sentence built through t() exactly as the component builds it.
/// Swift twin of `android-native/.../ui/model/InsightsModel.kt`; both are checked string-for-string
/// against the rendered PWA component (test/fixtures/native-parity/insights-golden.json,
/// InsightsModelGoldenTests). The screen (UI/InsightsScreen.swift) only paints a `Page`. Most of this
/// is clinical copy: nothing here may reword it, and the rules for when a card shows are the reviewed part.
enum InsightsModel {
    /// What a note card's buttons do; the screen draws only the kinds it can carry out.
    enum ActionKind: Sendable { case dismiss, doctor, screening, settings }

    struct Button: Equatable, Sendable { let label: String; let kind: ActionKind }

    struct Note: Equatable, Sendable, Identifiable {
        /// The id «تأیید و بستن» closes until her next period (noteDismissals.js).
        let id: String
        let title: String
        let lines: [String]
        var items: [String] = []
        var buttons: [Button] = []
        /// PBAC only: the score bar under the score line.
        var pbacTotal: Int? = nil
    }

    struct Stat: Equatable, Sendable { let text: String }
    struct HistoryRow: Equatable, Sendable, Identifiable {
        let start: String; let title: String; let stats: [Stat]; let periodLen: Int?
        var id: String { start }
    }

    struct Labelled: Equatable, Sendable { let first: String; let second: String }

    struct PhaseTrack: Equatable, Sendable {
        let todayPct: Double
        let todayLabel: String
        let periodW: Double
        let pmsStart: Double
        let pmsW: Double
        let fertileStart: Double
        let fertileW: Double
        let fertileOpenStart: Double
        let fertileOpenW: Double
        let ticks: [(pct: Double, label: String)]

        static func == (l: PhaseTrack, r: PhaseTrack) -> Bool {
            l.todayPct == r.todayPct && l.todayLabel == r.todayLabel && l.periodW == r.periodW && l.pmsStart == r.pmsStart
                && l.pmsW == r.pmsW && l.fertileStart == r.fertileStart && l.fertileW == r.fertileW
                && l.fertileOpenStart == r.fertileOpenStart && l.fertileOpenW == r.fertileOpenW
                && l.ticks.map(\.pct) == r.ticks.map(\.pct) && l.ticks.map(\.label) == r.ticks.map(\.label)
        }
    }

    struct Page: Equatable, Sendable {
        let title: String
        /// (value, label)
        let chips: [Labelled]
        let phaseChip: String?
        let phaseId: String?
        let confidence: String
        let confidenceTier: String // "high" | "mid" | "low"
        let confidenceExplainer: [String]
        /// «ثبت پریودهای قبلی» under the explanation (Insights.jsx `confAddPastPeriods`); nil when not offered.
        var confidencePastPeriods: PastPeriods? = nil
        /// The «؟» explanation of `phaseId` (PhaseChip's tooltip): "title — text"; nil when there is no phase.
        var phaseExplanation: String? = nil
        /// Her usual premenstrual symptoms (catalog ids) under the PMS explanation; empty off the PMS phase.
        var usualPmsSymptomIds: [String] = []
        let track: PhaseTrack
        let legend: [String]
        let summaryTitle: String
        /// (label, value)
        let tiles: [Labelled]
        let fullAnalysis: String
        let notes: [Note]
        let historyTitle: String
        let history: [HistoryRow]
        let historyHidden: Int
        let historyToggle: String?
        let disclaimerTitle: String
        let disclaimerBody: String
        var disclaimer: String { "\(disclaimerTitle) \(disclaimerBody)" }
    }

    struct Empty: Equatable, Sendable { let title: String; let body: String; let button: String }

    /// The hint and the button; the button opens the Calendar tab (Insights.jsx `onTabSwitch('calendar')`).
    struct PastPeriods: Equatable, Sendable { let hint: String; let action: String; var opensTab = "calendar" }

    /// engine.js's calendar branch: under 4 complete cycles the confidence is 45 or 60 and rises with
    /// each one, so this is where adding remembered earlier periods actually moves it (Insights.jsx).
    static let CONF_FEW_CYCLES = 4

    struct Request: Sendable {
        let a: AnalyzeResult
        let days: [String: DayEntry]
        let today: String
        let profile: UserProfile?
        let trackingGoal: String
        let calSystem: String
        let enabledTabs: [String]
        /// noteDismissals: id -> the period start it was closed in.
        let noteDismissals: [String: String]
        var historyExpanded: Bool = false
        /// The MRS archive as the screens may show it (MrsArchive.visible: empty under decoy).
        var mrsAssessments: [MrsArchive.Assessment] = []
        /// Whether she keeps the DRSP form (the full analysis's DRSP section).
        var drspEnabled = false
    }

    /// nil when there is a page; otherwise the "come back after two periods" card.
    static func empty(_ a: AnalyzeResult) -> Empty? {
        if a.hasData && a.periodsCount >= 2 { return nil }
        return Empty(title: t("insights.empty.eyebrow"), body: t("insights.empty.body"), button: t("insights.empty.goToCalendar"))
    }

    private static func t(_ key: String, _ v: [String: Any?] = [:]) -> String { I18n.t(key, v) }
    private static func digits(_ n: Int) -> String { LocaleDigits.toLocaleDigits(String(n), locale: I18n.locale) }
    private static func daysUnit(_ n: Int) -> String { t("insights.hero.daysUnit", ["count": n]) }
    /// JS Math.round: half up, toward +Infinity.
    private static func jsRound(_ x: Double) -> Int { Int((x + 0.5).rounded(.down)) }

    /// The phase track (Insights.jsx: periodW, fWin, pms, today caret). Shared with the cycle widget's bar
    /// (NotificationsAndWidgets.buildAndSaveWidgetSnapshot, Android `InsightsModel.phaseTrack`).
    static func phaseTrack(_ a: AnalyzeResult, today: String) -> PhaseTrack {
        let lastStart = a.lastStart ?? today
        let len = a.cycleLength
        let cycleDay = a.cycleDay ?? 1
        let day = min(cycleDay, len + 7)
        func pct(_ v: Double) -> Double { max(0, min(100, v / Double(len) * 100)) }

        let fWin = ForecastAndProfile.currentFertileWindow(a)
        let winStart = fWin?.start ?? a.fertileStart ?? lastStart
        let winEnd = fWin?.end ?? a.fertileEnd ?? lastStart
        let unconfirmed = fWin?.unconfirmed == true
        // No window while the injection is late (ForecastAndProfile.fertileTintApplies, 2026-12-10, C3);
        // the cycle widget draws from this track too.
        let tint = ForecastAndProfile.fertileTintApplies(a)
        let fStartDay = max(1, DateCore.diff(lastStart, winStart) + 1)
        let fEndDay = max(1, DateCore.diff(lastStart, winEnd) + 1)
        let wholeUnconfirmed = unconfirmed && fWin?.unconfirmedFrom == fWin?.start
        let fSolidEndDay = unconfirmed ? max(1, DateCore.diff(lastStart, fWin?.unconfirmedFrom ?? winEnd)) : fEndDay
        let fStart = pct(Double(fStartDay))
        let fW = (!tint || wholeUnconfirmed) ? 0 : pct(Double(fSolidEndDay)) - fStart
        let fOpenStart = wholeUnconfirmed ? fStart : pct(Double(fSolidEndDay))
        let fOpenW = (tint && unconfirmed) ? pct(Double(fEndDay)) - fOpenStart : 0
        let pmsStartDay = len - a.pmsDays
        return PhaseTrack(
            todayPct: pct(Double(min(day, len))),
            todayLabel: digits(min(day, len)),
            periodW: pct(Double(a.periodLength)),
            pmsStart: pct(Double(pmsStartDay)),
            pmsW: pct(Double(len)) - pct(Double(pmsStartDay)),
            fertileStart: fStart,
            fertileW: max(0, fW),
            fertileOpenStart: fOpenStart,
            fertileOpenW: fOpenW,
            ticks: [(pct(1), digits(1)), (pct(Double(len)), digits(len))]
        )
    }

    static func build(_ req: Request) -> Page {
        let a = req.a
        let track = phaseTrack(a, today: req.today)
        let fOpenW = track.fertileOpenW

        let phase = ForecastAndProfile.claimablePhase(a)
        var legend: [String] = [t("insights.legend.period")] // the bar's own order
        if ForecastAndProfile.fertileTintApplies(a) { legend.append(t("insights.legend.fertile")) }
        if fOpenW > 0 { legend.append(t("insights.legend.fertileOpen")) }
        legend += [t("calendar.legend.pms"), t("insights.legend.today")] // the web's Insights.jsx legend reads calendar.legend.pms

        let (historyRows, historyHidden) = history(req)
        return Page(
            title: t("insights.hero.title"),
            chips: [Labelled(first: daysUnit(a.periodLength), second: t("insights.hero.periodLengthLabel")),
                    Labelled(first: daysUnit(a.cycleLength), second: t("insights.hero.cycleLengthLabel"))],
            phaseChip: phase.map(phaseLabel),
            phaseId: phase,
            confidence: t("insights.confidence.badge", ["confidence": digits(a.confidence)]),
            confidenceTier: a.confidence >= 80 ? "high" : a.confidence >= 60 ? "mid" : "low",
            confidenceExplainer: confidenceExplainer(a),
            confidencePastPeriods: pastPeriods(a),
            phaseExplanation: phase.flatMap(phaseExplanation),
            usualPmsSymptomIds: phase == "pms" ? NotificationsAndWidgets.usualPmsSymptomIds(a) : [],
            track: track,
            legend: legend,
            summaryTitle: t("insights.summary.title"),
            tiles: tiles(a, req.days),
            fullAnalysis: t("insights.fullAnalysis.title"),
            notes: notes(req),
            historyTitle: t("insights.history.title"),
            history: historyRows,
            historyHidden: historyHidden,
            historyToggle: historyHidden > 0 || req.historyExpanded
                ? t(req.historyExpanded ? "insights.history.showLess" : "insights.history.showMore") : nil,
            disclaimerTitle: t("insights.disclaimer.title"),
            disclaimerBody: t("insights.disclaimer.body")
        )
    }

    private static func phaseLabel(_ phase: String) -> String {
        switch phase {
        case "menstrual": return t("phaseChip.label.menstrual")
        case "follicular": return t("phaseChip.label.follicular")
        case "pms": return t("phaseChip.label.pms")
        case "luteal": return t("phaseChip.label.luteal")
        default: return phase
        }
    }

    /// The reason KEY behind the confidence number (Insights.jsx `confReasonKey`), in its exact order.
    private static func confidenceReasonKey(_ a: AnalyzeResult) -> String {
        let confirmed = a.isOvulationConfirmed
        if a.contraception { return "insights.confidence.hormonal" }
        if a.justStoppedContraception && !confirmed { return "insights.confidence.contraStopped" }
        if a.emergencyContraceptionActive && !confirmed { return "insights.confidence.emergency" }
        if a.missedDoseActive && a.missedDoseManuallyActive && !confirmed { return "insights.confidence.missedDose" }
        if a.missedDoseActive && !a.missedDoseManuallyActive && !confirmed { return "insights.confidence.depoOverdue" }
        if confirmed && a.mucusCorroboratesShift == true { return "insights.confidence.mucusCorroborates" }
        if confirmed && a.mucusCorroboratesShift == false { return "insights.confidence.mucusDisagrees" }
        if confirmed { return "insights.confidence.bbtShift" }
        if ForecastAndProfile.measuredIrregularity(a) { return "insights.confidence.irregular" } // the copy says cycles "fluctuated" (2026-12-16)
        return "insights.confidence.default"
    }

    /// «ثبت پریودهای قبلی» (Insights.jsx `confAddPastPeriods`): only for the plain history reason (no
    /// method, no confirmed shift, not highly irregular), under CONF_FEW_CYCLES complete cycles, and not
    /// while predictions are suspended. Keyed on the reason KEY. Irregular cycles get no button on
    /// purpose: that reason is about her body, not missing data.
    private static func pastPeriods(_ a: AnalyzeResult) -> PastPeriods? {
        let completed = a.cycleHistory.filter { $0.cycleLen != nil }.count
        let offered = confidenceReasonKey(a) == "insights.confidence.default" && completed < CONF_FEW_CYCLES && !a.predictionsSuspended
        return offered ? PastPeriods(hint: t("insights.confidence.pastPeriods.hint"), action: t("insights.confidence.pastPeriods.action")) : nil
    }

    /// PHASE_EXPLANATIONS (content-core.js) as PhaseChip shows them: "<title> — <text>".
    private static func phaseExplanation(_ phase: String) -> String? {
        let keys: (String, String)
        switch phase {
        case "menstrual": keys = ("phase.explain.menstrual.title", "phase.explain.menstrual.text")
        case "follicular": keys = ("phase.explain.follicular.title", "phase.explain.follicular.text")
        case "pms": keys = ("phase.explain.pms.title", "phase.explain.pms.text")
        case "luteal": keys = ("phase.explain.luteal.title", "phase.explain.luteal.text")
        default: return nil
        }
        return "\(t(keys.0)) — \(t(keys.1))"
    }

    /// The line under the PMS explanation (PhaseChip's `phaseChip.usualSymptoms.line`), from the labels
    /// of `Page.usualPmsSymptomIds`; nil when there is nothing to name. Labels as the PWA's
    /// `symptomLabel`: the catalog's label, or the id itself when the catalog does not carry it.
    static func usualSymptomsLine(_ page: Page, _ catalog: Catalog) -> String? {
        guard page.phaseId == "pms", !page.usualPmsSymptomIds.isEmpty else { return nil }
        let labels = page.usualPmsSymptomIds.map { id in catalog.symptomLabelKey(id).map { t($0) } ?? id }
        return t("phaseChip.usualSymptoms.line", ["symptoms": labels.joined(separator: t("phaseChip.usualSymptoms.separator"))])
    }

    /// The «what does this % mean» explainer: one honest reason, never the hand-tuned numbers.
    private static func confidenceExplainer(_ a: AnalyzeResult) -> [String] {
        let confirmed = a.isOvulationConfirmed
        let reason = t(confidenceReasonKey(a))
        var out = ["\(t("insights.confidence.whatIsTitle")) \(t("insights.confidence.whatIsBody"))", reason, t("insights.confidence.strictNote")]
        if (!a.contraception || a.missedDoseActive) && !confirmed { out.append(t("insights.confidence.bbtTip")) }
        return out
    }

    private static let flowLevel = ["spotting": 1, "light": 2, "medium": 3, "heavy": 4]

    private static func tiles(_ a: AnalyzeResult, _ days: [String: DayEntry]) -> [Labelled] {
        // Period intensity = the TYPICAL per-day flow (mean tier), never the single heaviest day.
        let label = [1: t("insights.flow.spotting"), 2: t("insights.flow.light"), 3: t("insights.flow.medium"), 4: t("insights.flow.heavy")]
        let tiers: [Int] = a.lastStart.map { s in (0..<max(0, a.periodLength)).compactMap { i in days[DateCore.addISO(s, i)]?.flow.flatMap { flowLevel[$0] } } } ?? []
        let latestIsPregnancyEnd = a.lastStart.map { a.pregnancyEndBleedStarts.contains($0) } ?? false
        let intensity = !tiers.isEmpty && !latestIsPregnancyEnd ? (label[jsRound(Double(tiers.reduce(0, +)) / Double(tiers.count))] ?? "—") : "—"

        // The ONE ovulation day this tab may show (Insights.jsx ovDay: absent on a hormonal method,
        // while suspended, after a no-period note, on a late injection, or inside her own period).
        var ovDay: Int? = nil
        if let ov = a.ovulation, let s = a.lastStart, a.noPeriodNote == nil, !a.contraception, !a.predictionsSuspended, a.injectableLate == nil {
            let raw = DateCore.diff(s, ov) + 1
            if raw > a.periodLength { ovDay = raw }
        }
        let ov: String
        if let d = ovDay {
            ov = a.isOvulationConfirmed ? t("insights.summary.ovDayVal", ["day": digits(d)]) : t("insights.summary.ovDayApprox", ["day": d])
        } else {
            ov = t("insights.summary.ovDayUnknown")
        }
        return [
            Labelled(first: t("insights.summary.periodIntensityLabel"), second: intensity),
            Labelled(first: t("insights.summary.pmsWindowLabel"), second: daysUnit(a.pmsDays)),
            Labelled(first: t("insights.summary.ovDayLabel"), second: ov),
            Labelled(first: t("insights.summary.lutealPhaseLabel"), second: a.lutealSamples > 0 ? daysUnit(a.avgLuteal) : "—"),
        ]
    }

    private static func closed(_ req: Request, _ id: String) -> Bool {
        BreastCheckTwinAndImporters.isNoteDismissed(req.noteDismissals, id, req.a.lastStart)
    }

    private static func dismiss(_ key: String = "insights.action.dismiss") -> Button { Button(label: t(key), kind: .dismiss) }

    /// The note cards, in Insights.jsx's order and on its exact conditions.
    static func notes(_ req: Request) -> [Note] {
        let a = req.a
        var out: [Note] = []

        if let hf = a.hotFlashNote, !closed(req, "hotFlash"), !(a.perimenopauseEarlySignal || a.perimenopauseLateSignal) {
            out.append(Note(id: "hotFlash", title: t("insights.hotFlash.title"),
                            lines: [hf == "perimenopause" ? t("insights.hotFlash.perimenopause") : t("insights.hotFlash.general")],
                            buttons: [dismiss()]))
        }
        if let co = a.clinicalCoOccurrence {
            // Keyed by its AXIS SET, as notifications re-arm on it: two axes becoming three re-opens it.
            let id = "coOccurrence:\(co.axes.joined(separator: "+"))"
            if !closed(req, id) {
                let axisLabel = [
                    "pain": t("insights.coOccurrence.axis.pain"),
                    "bleedVolume": t("insights.coOccurrence.axis.bleedVolume"),
                    "bleedPattern": t("insights.coOccurrence.axis.bleedPattern"),
                    "vulvovaginal": t("insights.coOccurrence.axis.vulvovaginal"),
                    "ovulation": t("insights.coOccurrence.axis.ovulation"),
                ]
                out.append(Note(id: id, title: t("insights.coOccurrence.title"),
                                lines: [t("insights.coOccurrence.body", ["count": co.count]), t("insights.coOccurrence.footer")],
                                items: co.axes.compactMap { axisLabel[$0] },
                                buttons: [Button(label: t("insights.coOccurrence.action"), kind: .doctor), dismiss("insights.coOccurrence.dismiss")]))
            }
        }
        if let help = fertilityHelpNote(req), !closed(req, "fertilityHelp") {
            let body: String
            switch help.variant {
            case "irregularOverdue": body = t("insights.fertilityHelp.irregularOverdue", ["months": help.months, "count": help.months])
            case "irregular": body = t("insights.fertilityHelp.irregular")
            default: body = t("insights.fertilityHelp.time", ["months": help.months, "count": help.months])
            }
            out.append(Note(id: "fertilityHelp", title: t("insights.fertilityHelp.title"), lines: [body, t("insights.fertilityHelp.partners")], buttons: [dismiss()]))
        }
        if let n = a.offPeriodPainNote, !closed(req, "offPeriodPain") {
            out.append(Note(id: "offPeriodPain", title: t("insights.offPeriodPain.title"),
                            lines: [n.allMonths ? t("insights.offPeriodPain.bodyAll") : t("insights.offPeriodPain.body", ["months": n.months, "count": n.months])],
                            buttons: [dismiss()]))
        }
        if let n = a.heavyFlowNote, !a.pbacMenorrhagiaSignal, !closed(req, "heavyFlow") {
            out.append(Note(id: "heavyFlow", title: t("insights.heavyFlow.title"),
                            lines: [t("insights.heavyFlow.body", ["periods": n.periods, "evaluated": n.evaluated, "count": n.evaluated])], buttons: [dismiss()]))
        }
        if let n = a.postcoitalBleedNote, !closed(req, "postcoitalBleed") {
            out.append(Note(id: "postcoitalBleed", title: t("insights.postcoital.title"),
                            lines: [t("insights.postcoital.body", ["count": n.episodes])], buttons: [dismiss()]))
        }
        if a.betweenPeriodsBleedNote != nil, !closed(req, "betweenPeriodsBleed") {
            out.append(Note(id: "betweenPeriodsBleed", title: t("insights.betweenPeriods.title"), lines: [t("insights.betweenPeriods.body")], buttons: [dismiss()]))
        }
        if a.spottingPatternNote == "recurring-premenstrual-spotting", !closed(req, "premenstrualSpotting") {
            out.append(Note(id: "premenstrualSpotting", title: t("insights.spotting.title"), lines: [t("insights.spotting.body")], buttons: [dismiss()]))
        }
        if let n = a.vaginalSymptomNote, !closed(req, "vaginalSymptom") {
            let count = digits(n.count)
            let base: String
            switch n.pattern {
            case "post-menstrual": base = t("insights.vaginal.postMenstrual", ["count": count])
            case "premenstrual": base = t("insights.vaginal.premenstrual", ["count": count])
            case "no-cycle-anchor": base = t("insights.vaginal.noCycleAnchor", ["count": count])
            default: base = t("insights.vaginal.persistent", ["count": count])
            }
            let text = base + (n.dryMucusContext ? " " + t("insights.vaginal.dryMucusContext") : "") + " " + t("insights.vaginal.visitPrepTip")
            out.append(Note(id: "vaginalSymptom", title: t("insights.vaginal.title"), lines: [text], buttons: [dismiss()]))
        }
        if let n = a.painPatternNote, !closed(req, "painPattern") {
            out.append(painPatternNote(n))
        }
        if (a.perimenopauseEarlySignal || a.perimenopauseLateSignal) && !closed(req, "perimenopause") {
            var lines: [String] = []
            if a.perimenopauseEarlySignal { lines.append(t("insights.perimenopause.early")) }
            if a.perimenopauseLateSignal { lines.append(t("insights.perimenopause.late")) }
            lines.append(t("insights.perimenopause.disclaimer"))
            out.append(Note(id: "perimenopause", title: t("insights.perimenopause.title"), lines: lines, buttons: [dismiss()]))
        }
        if let total = a.latestPbacTotal {
            out.append(pbacNote(req, total))
        }
        // The MRS card (Insights.jsx): the latest total with its change from the one before, and the three subscales.
        if let row = MrsArchive.history(req.mrsAssessments).first {
            let s = row.assessment.score
            var head = t("insights.mrs.latestAssessment", ["date": DateText.format(row.assessment.date, calSystem: req.calSystem, withYear: true), "total": digits(s.total)])
            if let d = row.delta {
                head += d == 0 ? t("insights.mrs.noChange") : d > 0 ? t("insights.mrs.increase", ["delta": digits(d)]) : t("insights.mrs.decrease", ["delta": digits(d)])
            }
            let values = ["somatic": s.somatic, "psychological": s.psychological, "urogenital": s.urogenital]
            let breakdown = MrsArchive.domains.map { "\(t($0.labelKey)) \(digits(values[$0.id] ?? 0))" }.joined(separator: " · ")
            out.append(Note(id: "mrs", title: t("insights.mrs.title"), lines: [head, breakdown],
                            buttons: [Button(label: t("insights.mrs.viewInSettings"), kind: .settings)]))
        }
        let ovText: String?
        switch a.ovulationPatternNote {
        case "possible-anovulatory-pattern": ovText = t("insights.ovulation.anovulatory")
        case "possible-short-luteal-pattern": ovText = t("insights.ovulation.shortLuteal", ["avg": a.avgLuteal, "count": a.avgLuteal])
        case "possible-very-short-highphase": ovText = t("insights.ovulation.veryShortHighphase")
        default: ovText = nil
        }
        if let text = ovText, !closed(req, "ovulationPattern") {
            out.append(Note(id: "ovulationPattern", title: t("insights.ovulation.title"), lines: [text], buttons: [dismiss()]))
        }
        return out
    }

    private static func painPatternNote(_ n: PainPatternNote) -> Note {
        let cyclic = n.timing == "cyclic-with-menses"
        let f = n.flags
        // «period pain is common» must not be said when painkillers fail or it stops her day.
        let severeCyclic = cyclic && (f.reliefFailed || f.dailyLifeImpact)
        let baseKey: String
        if severeCyclic { baseKey = "insights.painPattern.cyclicSevere" }
        else if f.intensity { baseKey = cyclic ? "insights.painPattern.cyclic" : "insights.painPattern.nonCyclic" }
        else { baseKey = cyclic ? "insights.painPattern.cyclicLowIntensity" : "insights.painPattern.nonCyclicLowIntensity" }
        var parts = [t(baseKey, ["cycles": n.cycles, "count": n.cycles])]
        switch n.laterality {
        case "unilateral":
            parts.append(t("insights.painPattern.unilateral", ["side": n.side == "left" ? t("insights.painPattern.side.left") : t("insights.painPattern.side.right")]))
        case "midline": parts.append(t("insights.painPattern.midline"))
        default: break
        }
        if f.worsening { parts.append(t("insights.painPattern.worsening")) }
        if f.lingering { parts.append(t("insights.painPattern.lingering")) }
        if f.reliefFailed { parts.append(t("insights.painPattern.reliefFailed")) }
        if f.dailyLifeImpact { parts.append(t("insights.painPattern.dailyLifeImpact")) }
        return Note(id: "painPattern", title: t("insights.painPattern.title"), lines: [parts.joined(separator: " ")],
                    buttons: [dismiss("insights.painPattern.dismiss")])
    }

    private static func pbacNote(_ req: Request, _ total: Int) -> Note {
        let a = req.a
        let eps = a.bleedEpisodes.filter { $0.classification == "period" && $0.pbacTotal != nil }
        let delta = eps.count > 1 ? eps[eps.count - 2].pbacTotal.map { total - $0 } : nil
        var lines = [t("insights.pbac.latestScore", ["score": digits(total)])]
        if let d = delta {
            if d == 0 { lines.append(t("insights.pbac.noChange")) }
            else if d > 0 { lines.append(t("insights.pbac.increase", ["delta": digits(d)])) }
            else { lines.append(t("insights.pbac.decrease", ["delta": LocaleDigits.toLocaleDigits(String(d), locale: I18n.locale)])) }
        }
        lines.append(a.pbacMenorrhagiaSignal ? t("insights.pbac.menorrhagiaSignal") : t("insights.pbac.normalSignal"))
        lines.append(t("insights.pbac.qualityOfLife"))
        let buttons = req.enabledTabs.contains("screening") ? [Button(label: t("insights.pbac.screenerLink"), kind: .screening)] : []
        return Note(id: "pbac", title: t("insights.pbac.title"), lines: lines, buttons: buttons, pbacTotal: total)
    }

    /// profileControls.js fertilityHelpNote: (months, variant) or nil. Reads the DISPLAY profile, so
    /// under decoy conceiveSince is nil and the card does not exist.
    static func fertilityHelpNote(_ req: Request) -> (months: Int, variant: String)? {
        guard let since = req.profile?.conceiveSince else { return nil }
        let a = req.a
        if req.trackingGoal != "conceive" || a.pregnantActive || a.postpartumActive { return nil }
        let months = Int((Double(DateCore.diff(since, req.today)) / 30.44).rounded(.down))
        if a.isHighlyIrregular || a.noPeriodNote != nil { return (months, months >= 12 ? "irregularOverdue" : "irregular") }
        return months >= 6 ? (months, "time") : nil
    }

    private static let historyCollapsed = 3

    /// Newest first; three unless expanded (Insights.jsx histList).
    private static func history(_ req: Request) -> ([HistoryRow], Int) {
        let a = req.a
        let all: [(start: String, periodLen: Int?, cycleLen: Int?)] = a.starts.enumerated().map { i, start in
            (start, i < a.lens.count ? a.lens[i] : nil, i < a.starts.count - 1 ? DateCore.diff(start, a.starts[i + 1]) : nil)
        }.reversed()
        let shown = req.historyExpanded ? all : Array(all.prefix(historyCollapsed))
        let rows = shown.map { r -> HistoryRow in
            var stats: [Stat] = []
            if let c = r.cycleLen { stats.append(Stat(text: t("insights.hero.cycleLengthLabel") + " " + t("insights.history.days", ["count": c]))) }
            stats.append(Stat(text: t("insights.hero.periodLengthLabel") + " " + t("insights.history.days", ["count": r.periodLen.map(digits) ?? "?"])))
            return HistoryRow(start: r.start, title: DateText.format(r.start, calSystem: req.calSystem, withYear: true), stats: stats, periodLen: r.periodLen)
        }
        return (rows, all.count - shown.count)
    }

    /// An open history row's symptoms (catalog ids, first-seen order) and notes.
    static func historyDetail(_ row: HistoryRow, _ days: [String: DayEntry]) -> (symptoms: [String], notes: [String]) {
        guard let len = row.periodLen else { return ([], []) }
        var seen: [String] = []
        var notes: [String] = []
        for d in 0..<max(0, len) {
            guard let rec = days[DateCore.addISO(row.start, d)] else { continue }
            for s in rec.symptoms + rec.pmsSymptoms + rec.postSymptoms where !seen.contains(s) { seen.append(s) }
            if let n = rec.notes?.trimmingCharacters(in: .whitespacesAndNewlines), !n.isEmpty { notes.append(n) }
        }
        return (seen, notes)
    }
}
