import SwiftUI
import UniformTypeIdentifiers

/// What the Data tab writes back; the screen never touches storage itself.
struct DataScreenActions {
    let onReplaceVault: (CoercionSafeStore.VaultState) -> Void
    let onPing: (String) -> Void
    /// Only reachable outside decoy (`DataTabModel.canWipe`), and refused by the caller under decoy too.
    let onWipeAll: () -> Void
    /// Opens a page by id: "doctor", "tests", "breastcheck", "report".
    var onOpenTab: (String) -> Void = { _ in }
    /// «آماده‌سازی برای ویزیت»: the brief, and her ticks (kept in memory only, cleared on lock).
    var visitPrep: VisitPrep? = nil
}

/// The visit-prep row's inputs: the brief from the DISPLAY analysis, and the in-memory ticks.
struct VisitPrep {
    let brief: VisitBriefModel.Brief?
    let ticks: Set<String>
    let onToggle: (String) -> Void
}

/// View-local state (no `@State`: see ios-native/AGENTS.md, CommandLineTools builds).
@MainActor final class DataScreenState: ObservableObject {
    @Published var openRow: String? = nil
    @Published var editingName = false
    @Published var nameDraft = ""
    @Published var visitDate = DateCore.todayISO()
    @Published var confirmWipe = false
    /// The foreign importer chosen in the select (DataTab.jsx's `<select>`); the first one by default.
    @Published var importerId = DataTabModel.importers.first?.id ?? ""
    /// «همگام‌سازی از Apple Health» is reading (the button says «در حال خواندن…» and waits).
    @Published var healthKitSyncing = false
}

/// The Data tab, to the PWA's frames (src/tabs/DataTab.jsx + index.css .data-row): the name heading, then one
/// row per thing she can do with her data, built from DataControls.swift's pieces. The rules live in
/// `DataTabModel` and `BackupFlow`; this file only lays them out. Twin of android-native's `ui/DataScreen.kt`.
struct DataScreenView: View {
    let vault: CoercionSafeStore.VaultState
    let isDecoy: Bool
    let actions: DataScreenActions
    @StateObject private var s = DataScreenState()
    @StateObject private var backup = BackupState()
    @Environment(\.dashtanColors) private var c

    private var calSystem: String { vault.displayPrefs.calSystem }

    var body: some View {
        ScrollView {
            // The rows keep their own CSS margins (14 under each, 26 above the wipe row): no column gap.
            VStack(alignment: .leading, spacing: 0) {
                nameHeading
                archiveRows
                if let prep = actions.visitPrep {
                    DataRow(head: DataRowHead(icon: "rx_pad", title: tr("dataTab.visitPrep.title"), subtitle: tr("dataTab.visitPrep.subtitle")),
                            open: row("visitprep"), hideSubtitleWhenOpen: true) { visitPrepBody(prep) }
                }
                DataRow(head: DataRowHead(icon: "calendar_tick", title: tr("dataTab.visitReminder.title"),
                                          subtitle: DataTabModel.visitSubtitle(vault.doctorVisits, calSystem: calSystem), badge: true),
                        open: row("visitreminder")) { visitBody }
                DataRow(head: DataRowHead(icon: "two_squares", title: tr("dataTab.foreign.title"), subtitle: tr("dataTab.foreign.subtitle")),
                        open: row("foreign")) { foreignBody }
                // Row E2 (2026-12-04): absent under decoy, and syncHealthKit refuses under decoy as well.
                if HealthKitImport.canOffer(isDecoy: isDecoy) {
                    DataRow(head: DataRowHead(icon: "two_squares", title: tr("dataTab.healthKit.title"), subtitle: tr("dataTab.healthKit.subtitle")),
                            open: row("healthkit")) { healthKitBody }
                }
                // C1 (2026-12-18): DataTab.jsx's two rows, as Android. «پشتیبان آفلاین» always, with the
                // «آخرین: …» chip; the encrypted row (the lock, IcoLock) once a PIN is set, as `lock?.enabled` gates it.
                DataRow(head: DataRowHead(icon: "refresh_down", title: tr("dataTab.backup.title"),
                                          subtitle: DataTabModel.backupSubtitle(vault.lastExportMillis, calSystem: calSystem), badge: true),
                        open: row("backup")) { backupBody }
                if DataTabModel.showEncryptedRow(hasPin: vault.pinHash != nil) {
                    DataRow(head: DataRowHead(icon: "lock", title: tr("dataTab.encrypted.title"), subtitle: tr("dataTab.encrypted.subtitle")),
                            open: row("encrypted")) { encryptedBody }
                }
                if DataTabModel.canWipe(isDecoy: isDecoy) {
                    DataRow(head: DataRowHead(icon: "trash_lines", title: tr("dataTab.wipe.title"), subtitle: tr("dataTab.wipe.subtitle"), danger: true),
                            open: row("wipe")) { wipeBody }
                }
                DataFooterView()
                Color.clear.frame(height: navClearance)
            }
            .padding(.horizontal, DashtanDimens.gutter)
        }
        .background(c.bg)
        .modifier(BackupFlowHost(s: backup, vault: vault, isDecoy: isDecoy, onReplaceVault: actions.onReplaceVault, onPing: actions.onPing))
        // The PWA asks with confirm(); like Android (9af49f2) iOS asks in the drawer, the yes as .btn-danger.
        .pwaDrawer(isPresented: $s.confirmWipe) {
            // With the monthly backup on, the question says a copy may remain in her folder (a separate sentence).
            ConfirmDrawer(question: ConfirmQuestion(message: AutoBackup.wipeNoteApplies(vault.autoBackup)
                                                        ? tr("dataTab.wipe.confirm") + " " + tr("dataTab.wipe.confirmAutoBackupNote") : tr("dataTab.wipe.confirm"),
                                                    confirmLabel: tr("dataTab.wipe.button"),
                                                    cancelLabel: tr("dataTab.passphrase.cancel"), destructive: true),
                          onConfirm: { s.confirmWipe = false; actions.onWipeAll() }, onCancel: { s.confirmWipe = false })
        }
    }

    /// One open row at a time, as DataTab.jsx's `open` state.
    private func row(_ id: String) -> RowOpen {
        .inPlace(expanded: s.openRow == id) { s.openRow = s.openRow == id ? nil : id }
    }

    /// The archives' subtitles read the DISPLAY lists (empty under decoy), as DataTab.jsx's do. DataTab.jsx's
    /// order: doctors, tests, the self-check page; visit prep follows them (in `body`).
    @ViewBuilder private var archiveRows: some View {
        let p = vault.backupPassthroughJson
        let doctors = ArchiveModel.visible(ArchiveModel.doctors(p), isDecoy: isDecoy).count
        let visits = ArchiveModel.visible(ArchiveModel.visits(p), isDecoy: isDecoy).count
        DataRow(head: DataRowHead(icon: "briefcase", title: tr("dataTab.doctor.title"),
                                  subtitle: doctors + visits > 0 ? tr("dataTab.doctor.subtitleWithData", ["doctors": doctors, "visits": visits]) : tr("dataTab.doctor.subtitleEmpty")),
                open: .page { actions.onOpenTab("doctor") }) { EmptyView() }
        let tests = ArchiveModel.visible(ArchiveModel.tests(p), isDecoy: isDecoy).count
        DataRow(head: DataRowHead(icon: "microscope", title: tr("dataTab.test.title"),
                                  subtitle: tests > 0 ? tr("dataTab.test.subtitleWithData", ["count": tests]) : tr("dataTab.test.subtitleEmpty")),
                open: .page { actions.onOpenTab("tests") }) { EmptyView() }
        let lastCheck = ArchiveModel.visible(vault.breastChecks, isDecoy: isDecoy).map(\.date).max()
        DataRow(head: DataRowHead(icon: "self_check", title: tr("breastCheck.page.title"),
                                  subtitle: lastCheck.map { tr("dataTab.breastCheck.subtitleLast", ["date": DateText.format($0, calSystem: calSystem)]) } ?? tr("dataTab.breastCheck.subtitleEmpty")),
                open: .page { actions.onOpenTab("breastcheck") }) { EmptyView() }
    }

    // MARK: The name heading (.data-profile-head)

    @ViewBuilder private var nameHeading: some View {
        let name = DataTabModel.profileName(vault.backupPassthroughJson)
        Group {
            if s.editingName {
                // .data-profile-head's row: the name field, then a .btn-sm.btn-ghost «ذخیره», 10pt apart.
                HStack(spacing: 10) {
                    ProfileNameInput(text: $s.nameDraft, placeholder: tr("dataTab.profileName.placeholder"), onDone: saveName)
                    PwaButton(label: tr("dataTab.profileName.save"), icon: nil, kind: .ghost, small: true, action: saveName)
                }
            } else {
                Button { s.nameDraft = name; s.editingName = true } label: {
                    HStack(spacing: 8) {
                        Text(name.isEmpty ? tr("dataTab.profileName.placeholderButton") : name).font(.dashtan(DashtanDimens.fsXl, .black)).foregroundStyle(c.text)
                        DIcon(name: "edit", size: 18).foregroundStyle(c.textDim)
                    }
                    // V1 (2026-12-06): .data-profile-name-btn's 4pt padding, inside the head's 2pt inline margin (below).
                    .padding(.horizontal, 4).frame(minHeight: 44).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
        }
        .padding(.horizontal, 2).frame(maxWidth: .infinity, alignment: .leading).padding(.top, 12).padding(.bottom, 28)
    }

    private func saveName() {
        var v = vault
        v.backupPassthroughJson = DataTabModel.withProfileName(vault.backupPassthroughJson, s.nameDraft)
        actions.onReplaceVault(v)
        s.editingName = false
    }

    // MARK: Row bodies

    /// DataTab.jsx VisitQuestions: the report link, the facts, then the questions she can tick off at the visit.
    /// No questions (or no brief): the heading and the «not enough data yet» note.
    @ViewBuilder private func visitPrepBody(_ prep: VisitPrep) -> some View {
        VisitPrepLink(label: tr("dataTab.pdf.previewButton"), icon: "doc_fold") { actions.onOpenTab("report") }
        let title = tr("visitBrief.panel.questionsHeading")
        if let brief = prep.brief, !brief.questions.isEmpty {
            VisitPrepFacts(facts: brief.facts)
            VisitPrepQTitle(text: title, icon: "clipboard")
            VStack(alignment: .leading, spacing: 12) {
                ForEach(brief.questions.indices, id: \.self) { i in
                    let q = brief.questions[i]
                    VisitPrepQuestion(question: q.text, evidence: q.evidence.map { tr("visitBrief.panel.evidence", ["ev": $0]) },
                                      asked: prep.ticks.contains(q.text)) { prep.onToggle(q.text) }
                }
            }
            VisitPrepQNote(text: tr("dataTab.visitPrep.ticksNote"))
        } else {
            VisitPrepQTitle(text: title, icon: "clipboard")
            DataNote(text: tr("dataTab.brief.pingNoData"), top: 0)
        }
    }

    @ViewBuilder private var visitBody: some View {
        DataNote(text: tr("dataTab.visitReminder.desc"), top: 0, bottom: 14)
        DatePickerView(valueIso: s.visitDate, cal: calSystem == "gregorian" ? "gregorian" : "jalali") { s.visitDate = $0 }
        PwaButton(label: tr("dataTab.visitReminder.addButton"), icon: "calendar_plus", kind: .ghost) {
            guard let next = try? DataTabModel.addVisit(vault.doctorVisits, s.visitDate) else { return }
            var v = vault; v.doctorVisits = next
            actions.onReplaceVault(v)
            actions.onPing("dataTab.visitReminder.pingAdded")
        }
        .padding(.top, 12)
        ForEach(DataTabModel.visitsNewestFirst(vault.doctorVisits), id: \.self) { iso in
            HStack {
                // `.data-row-body .kv .k`: the dates in the ink card's dimmed white.
                Text(DateText.format(iso, calSystem: calSystem, withYear: true)).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(DataInk.dim)
                    .frame(maxWidth: .infinity, alignment: .leading)
                Button {
                    var v = vault; v.doctorVisits = DataTabModel.removeVisit(vault.doctorVisits, iso)
                    actions.onReplaceVault(v)
                } label: { DIcon(name: "close", size: 18).foregroundStyle(DataInk.dim).frame(width: 44, height: 44).contentShape(Circle()) }
                .buttonStyle(.plain).accessibilityLabel(tr("dataTab.visitReminder.removeAriaLabel"))
            }
        }
    }

    /// DataTab.jsx: the source app in a select, then one «انتخاب فایل خروجی» for whichever is chosen.
    @ViewBuilder private var foreignBody: some View {
        DataNote(text: tr("dataTab.foreign.desc"), top: 0, bottom: 14)
        if DataTabModel.importers.isEmpty {
            DataNote(text: tr("dataTab.foreign.noneAvailable"), top: 0)
        } else {
            SelectField(options: DataTabModel.importers, selectedId: s.importerId, ariaLabel: tr("dataTab.foreign.sourceAriaLabel")) { s.importerId = $0 }
            let label = DataTabModel.importers.first { $0.id == s.importerId }?.label ?? DataTabModel.importers[0].label
            PwaButton(label: tr("dataTab.foreign.chooseFile"), icon: "up", kind: .quiet, enabled: !backup.busy) {
                backup.importKind = .foreign(label: label)
                backup.importing = true
            }
            .padding(.top, 10)
        }
    }

    /// Android's HealthConnectBody: the note, then one sync button for the last LOOKBACK_DAYS.
    @ViewBuilder private var healthKitBody: some View {
        DataNote(text: tr("dataTab.healthKit.desc"), top: 0, bottom: 14)
        PwaButton(label: s.healthKitSyncing ? tr("dataTab.healthConnect.syncing")
                                            : tr("dataTab.healthConnect.syncButton", ["days": HealthKitImport.LOOKBACK_DAYS, "count": HealthKitImport.LOOKBACK_DAYS]),
                  icon: "up", kind: .quiet, enabled: !s.healthKitSyncing && !backup.busy) { syncHealthKit() }
    }

    /// The ONLY caller of NativeHealthKitReader.read, so HealthKit's permission sheet appears only after this tap
    /// (HealthKitImportTests.onlyOnTap). Refused under decoy here, in the reader and in classify: the button being hidden is
    /// not the only guard. What was read opens the same merge/replace drawer a file from another app does.
    private func syncHealthKit() {
        guard HealthKitImport.canOffer(isDecoy: isDecoy), !s.healthKitSyncing else { return }
        s.healthKitSyncing = true
        let range = HealthKitImport.range(today: DateCore.todayISO())
        let (decoy, state, ui, flow, ping) = (isDecoy, vault, s, backup, actions.onPing)
        Task { @MainActor in
            let out = await NativeHealthKitReader.read(from: range.from, to: range.to, isDecoy: decoy)
            ui.healthKitSyncing = false
            switch out {
            case .refusedDecoy: return
            case .failed(let key): ping(key)
            case .read(let records):
                switch HealthKitImport.classify(records, state: state, isDecoy: decoy) {
                case .refusedDecoy: return
                case .noNewData: ping("dataTab.healthKit.noNewData")
                case .picked(let p): flow.picked = p
                }
            }
        }
    }

    @ViewBuilder private var backupBody: some View {
        DataNote(text: tr("dataTab.backup.desc"), top: 0, bottom: 14)
        // DataTab.jsx's age line: 12pt / 1.8, the signal colour once stale.
        if let age = DataTabModel.backupAge(vault.lastExportMillis, nowMillis: Int64(Date().timeIntervalSince1970 * 1000)) {
            DataNote(text: age.text, top: 0, bottom: 12, color: age.stale ? c.signal : nil)
        }
        PwaButton(label: tr("dataTab.backup.exportButton"), icon: "down", kind: .ghost, enabled: !backup.busy) { backup.askPlain = true }
        // Restore offers merge always; replace and every encrypted restore are refused under decoy inside the flow.
        PwaButton(label: tr("dataTab.backup.restoreButton"), icon: "refresh_down", kind: .quiet, enabled: !backup.busy) {
            backup.importKind = .backup
            backup.importing = true
        }
        .padding(.top, 8)
    }

    /// DataTab.jsx's «پشتیبان رمزنگاری‌شده» row: its restore button is absent under decoy (`isDecoy===false`).
    @ViewBuilder private var encryptedBody: some View {
        DataNote(text: tr("dataTab.encrypted.desc"), top: 0, bottom: 14)
        PwaButton(label: tr("dataTab.encrypted.exportButton"), icon: "lock", kind: .ghost, enabled: !backup.busy) {
            backup.pass1 = ""; backup.pass2 = ""; backup.errKey = nil; backup.askExport = true
        }
        if !isDecoy {
            PwaButton(label: tr("dataTab.encrypted.restoreButton"), icon: "refresh_down", kind: .quiet, enabled: !backup.busy) {
                backup.importKind = .backup
                backup.importing = true
            }
            .padding(.top, 8)
        }
    }

    /// .btn-danger: an outline in the signal colour, so the destructive action never reads as the main one.
    @ViewBuilder private var wipeBody: some View {
        PwaButton(label: tr("dataTab.wipe.button"), icon: "trash_lines", kind: .danger) { s.confirmWipe = true }
        DataNote(text: tr("dataTab.wipe.desc"))
    }
}

/// .data-footer: "built with love" tagline and social links at the bottom of the Data tab.
private struct DataFooterView: View {
    private let links: [(String, String)] = [
        (tr("dataTab.footer.website"), "https://dashtaan.com"),
        ("Instagram", "https://www.instagram.com/dashtaancom"),
        ("Telegram", "https://t.me/dashtaancom"),
        ("YouTube", "https://youtube.com/@dashtaan-1405")
    ]
    // The colours come from the environment, as in every other iOS view: `DashtanTheme.colors` is the Android
    // name and does not exist here (it broke the iOS build from 22e5aae until 2026-12-10).
    @Environment(\.dashtanColors) private var c
    var body: some View {
        VStack(spacing: 12) {
            Text(tr("dataTab.footer.builtWithLove"))
                .font(.dashtan(DashtanDimens.fsSm))
                .foregroundColor(c.textDim)
                .multilineTextAlignment(.center)
            // .data-footer-links: gap 16px.
            HStack(spacing: 16) {
                ForEach(links, id: \.0) { label, url in
                    Link(label, destination: URL(string: url)!)
                        .font(.dashtan(DashtanDimens.fsSm))
                        .foregroundColor(c.textDim.opacity(0.7))
                }
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.top, 40)
        .padding(.bottom, 32) // .data-footer: margin-top 40px, padding-bottom 32px
    }
}
