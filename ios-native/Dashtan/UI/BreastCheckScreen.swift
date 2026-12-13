import SwiftUI

@MainActor final class BreastCheckViewState: ObservableObject {
    @Published var formOpen = false
    @Published var side: String? = nil
    @Published var signs: [String] = []
    @Published var note = ""
    func resetForm() { formOpen = false; side = nil; signs = []; note = "" }
}

/// The breast self-check page (tabs/BreastCheckPage.jsx): the status card with "as usual" / "something
/// changed", the monthly reminder, the "next step" card after a change, the guide, and her history.
/// The guide's three illustrations are the PWA's own drawings as images (Resources/breastcheck, see
/// BcIllustration); like the PWA, none is shown under decoy. Under decoy the history shown is empty and
/// nothing hidden can be replaced or deleted (BreastCheckModel). Twin of BreastCheckScreen.kt.
struct BreastCheckScreenView: View {
    @ObservedObject var navigationState: AppNavigationState
    let analysis: AnalyzeResult
    @StateObject private var st = BreastCheckViewState()
    @Environment(\.dashtanColors) private var c

    private var v: CoercionSafeStore.VaultState { navigationState.vaultState }
    private var isDecoy: Bool { navigationState.isDecoyMode }
    private var shown: [BreastCheckModel.Record] { isDecoy ? [] : v.breastChecks }
    private var cal: String { v.displayPrefs.calSystem }

    private func replace(_ records: [BreastCheckModel.Record], ping key: String) {
        var next = navigationState.vaultState
        next.breastChecks = records
        navigationState.updateVaultState(next)
        navigationState.ping(key)
    }

    private func save(_ entry: BreastCheckModel.Entry) {
        let now = Int64(Date().timeIntervalSince1970 * 1000)
        replace(BreastCheckModel.added(v.breastChecks, .init(entry: entry, today: DateCore.todayISO(), replaceSameDay: !isDecoy,
                                                            id: MrsArchive.newId(now: now), now: now)), ping: "breastCheck.record.saved")
        st.resetForm()
    }

    var body: some View {
        let today = DateCore.todayISO()
        let guide = BreastCheckModel.guide(for: I18n.locale)
        let profile = navigationState.displayProfile
        let adolescent = BreastCheckTwinAndImporters.breastCheckAdolescent(profile: profile, analyzeResult: analysis)
        let schedule = BreastCheckTwinAndImporters.breastCheckSchedule(.init(bleedEpisodes: analysis.bleedEpisodes,
            predictionsSuspended: analysis.predictionsSuspended, checks: shown, since: v.notifSettings.breastCheckSince, today: today))
        let status = adolescent ? BreastCheckModel.adolescentStatus() : BreastCheckModel.statusCopy(schedule, calSystem: cal)
        // BreastCheckPage.jsx's .bc-page, margin for margin (BreastCheckControls.swift): no uniform gap between blocks.
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                BcTitle(text: tr("breastCheck.page.title"))
                if let guide, !adolescent { BcText(text: guide.intro).padding(.horizontal, 2).padding(.bottom, 18) }
                if adolescent, let guide { BcCard(soft: true) { BcHeading(text: guide.adolescent.title); BcText(text: guide.adolescent.text) } }
                BcCard(due: schedule.state == "due") {
                    BcStatus(line: status.line, sub: status.sub)
                    VStack(alignment: .leading, spacing: 10) {
                        if st.formOpen { changeForm } else {
                            PwaButton(label: tr("breastCheck.record.usual"), icon: "check", kind: .signal) { save(.init(result: "usual")) }
                            PwaButton(label: tr("breastCheck.record.changed"), icon: nil, kind: .quiet) { st.formOpen = true }
                        }
                    }
                    .padding(.top, 16)
                    if !adolescent { reminder(profile: profile, today: today) }
                }
                if let r = BreastCheckModel.nextStepRecord(shown, today: today) {
                    BcCard(soft: true) {
                        BcHeading(text: tr("breastCheck.next.title"))
                        BcText(text: tr("breastCheck.next.text")).padding(.bottom, 10)
                        if let wait = guide?.doctor.wait { BcText(text: wait, dim: true) }
                        PwaButton(label: tr("breastCheck.next.doctorButton"), icon: nil, kind: .quiet) { navigationState.openTab("doctor") }
                            .padding(.top, 4)
                        PwaButton(label: tr("breastCheck.next.followedUp"), icon: nil, kind: .quiet) {
                            guard !isDecoy else { return }
                            replace(BreastCheckTwinAndImporters.markBreastCheckFollowedUp(v.breastChecks, id: r.id), ping: "breastCheck.next.followedUpDone")
                        }
                        .padding(.top, 8)
                    }
                }
                if let guide { guideView(guide) } else { PageText(text: tr("breastCheck.page.loadError"), dim: true) }
                history
            }
            .padding(.horizontal, DashtanDimens.gutter).padding(.top, 4).padding(.bottom, 120)
        }
        .background(c.bg)
    }

    private var changeForm: some View {
        VStack(alignment: .leading, spacing: 10) {
            PageHeading(text: tr("breastCheck.form.title"))
            PageText(text: tr("breastCheck.form.signsLabel"), dim: true)
            LazyVGrid(columns: [GridItem(.flexible(), spacing: 6), GridItem(.flexible(), spacing: 6)], spacing: 6) {
                ForEach(BreastCheckTwinAndImporters.BREAST_CHECK_SIGNS, id: \.self) { id in
                    PageChip(label: tr(BreastCheckModel.signLabelKeys[id] ?? id), on: st.signs.contains(id)) {
                        if st.signs.contains(id) { st.signs.removeAll { $0 == id } } else { st.signs.append(id) }
                    }
                }
            }
            PageText(text: tr("breastCheck.form.sideLabel"), dim: true)
            HStack(spacing: 6) {
                ForEach(BreastCheckTwinAndImporters.BREAST_CHECK_SIDES, id: \.self) { id in
                    PageChip(label: tr(BreastCheckModel.sideLabelKeys[id] ?? id), on: st.side == id) { st.side = st.side == id ? nil : id }
                }
            }
            TextField("", text: Binding(get: { st.note },
                      set: { st.note = String($0.prefix(BreastCheckTwinAndImporters.BREAST_CHECK_NOTE_MAX)) }), axis: .vertical)
                .fieldPlaceholder(tr("breastCheck.form.notePlaceholder"), showing: st.note.isEmpty, color: c.textDim, alignment: .topLeading)
                .lineLimit(2...4).padding(10).overlay(RoundedRectangle(cornerRadius: 12).stroke(c.line, lineWidth: 1))
                .accessibilityLabel(tr("breastCheck.form.noteLabel"))
            PageButton(label: tr("breastCheck.form.save"), primary: true) {
                let entry = BreastCheckModel.Entry(result: "changed", side: st.side, signs: st.signs, note: st.note)
                if BreastCheckModel.canSave(entry) { save(entry) } else { navigationState.ping("breastCheck.form.needSign") }
            }
            PageButton(label: tr("breastCheck.form.cancel")) { st.resetForm() }
        }
    }

    /// ReminderRow: needs a profile; offered only for the adult stages; turning it ON asks for permission first.
    @ViewBuilder private func reminder(profile: UserProfile?, today: String) -> some View {
        if profile == nil {
            PageText(text: tr("breastCheck.reminder.profileNeeded"), dim: true)
            PageButton(label: tr("breastCheck.reminder.openProfile")) { navigationState.openTab("settings") }
        } else if BreastCheckTwinAndImporters.breastCheckReminderOffered(profile: profile, analyzeResult: analysis) {
            BcReminderRow(label: tr("breastCheck.reminder.label"), desc: tr("breastCheck.reminder.desc"), on: v.notifSettings.breastCheck) {
                navigationState.setBreastCheckReminder($0)
            }
            .onAppear { navigationState.refreshNotificationPermission() }
            // BreastCheckPage.jsx `.bc-permission`: on, but notifications are off for the app, so it would never arrive.
            if v.notifSettings.breastCheck && navigationState.notificationsBlocked {
                VStack(alignment: .leading, spacing: 10) {
                    PageText(text: tr("breastCheck.reminder.permissionNeeded"), dim: true)
                    PageButton(label: tr("breastCheck.reminder.allow")) { navigationState.askNotificationPermissionAgain() }
                }
                .padding(.horizontal, 14).padding(.vertical, 12).frame(maxWidth: .infinity, alignment: .leading)
                .background(c.surface2, in: RoundedRectangle(cornerRadius: DashtanDimens.rMd))
                .padding(.top, 12)
            }
        }
    }

    @ViewBuilder private func guideView(_ g: BreastCheckModel.Guide) -> some View {
        BcSection(afterCard: true) { BcHeading(text: g.when.title); BcText(text: g.when.cycle).padding(.bottom, 10); BcText(text: g.when.noCycle) }
        BcSteps {
            ForEach(Array(g.steps.enumerated()), id: \.offset) { i, step in
                BcStep(number: i + 1, title: step.title, text: step.text) {
                    // Never under decoy: a drawing of a body is the loudest tell on this screen (BreastCheckPage.jsx).
                    if !isDecoy {
                        ForEach(BreastCheckModel.figuresForStep(i), id: \.self) { name in
                            BcIllustration(name: name, caption: g.figures?[name] ?? "")
                        }
                    }
                }
            }
        }
        BcTip(text: g.shower)
        BcSection { BcHeading(text: g.normal.title); BcList(points: g.normal.points); if let rule = g.normal.rule { BcRule(text: rule) } }
        // `.bc-section-doctor` is a section like the others on the PWA, not a card.
        BcSection {
            BcHeading(text: g.doctor.title); BcList(points: g.doctor.points, signs: true)
            if let note = g.doctor.note { BcText(text: note).padding(.bottom, 10) }
            if let wait = g.doctor.wait { BcText(text: wait, dim: true) }
        }
        BcSection { BcHeading(text: g.screening.title); BcText(text: g.screening.text) }
        BcSection { BcHeading(text: g.pregnancy.title); BcText(text: g.pregnancy.text) }
    }

    @ViewBuilder private var history: some View {
        let rows = BreastCheckModel.history(shown)
        if !rows.isEmpty {
            BcSection {
                BcHeading(text: tr("breastCheck.history.title"))
                historyRows(rows)
            }
        }
    }

    private func historyRows(_ rows: [BreastCheckModel.Record]) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            ForEach(rows, id: \.id) { r in
                let date = DateText.format(r.date, calSystem: cal)
                let changed = r.result == "changed"
                HStack {
                    VStack(alignment: .leading, spacing: 4) {
                        Text("\(date) — \(tr(changed ? "breastCheck.history.changed" : "breastCheck.history.usual"))")
                            .font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(changed ? c.signalText : c.text)
                        if changed {
                            let tags = [r.side.flatMap { BreastCheckModel.sideLabelKeys[$0] }].compactMap { $0 } + r.signs.compactMap { BreastCheckModel.signLabelKeys[$0] }
                            PageText(text: tags.map { tr($0) }.joined(separator: " · "), dim: true)
                            if !r.note.isEmpty { PageText(text: r.note) }
                        }
                    }
                    Spacer()
                    PageIconButton(icon: "trash", aria: tr("breastCheck.history.deleteAria", ["date": date])) {
                        guard !isDecoy else { return }
                        replace(v.breastChecks.filter { $0.id != r.id }, ping: "breastCheck.history.deleted")
                    }
                }
            }
        }
    }
}
