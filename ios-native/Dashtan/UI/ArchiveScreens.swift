import SwiftUI
import UniformTypeIdentifiers

/// A file she picked for a record (≤ 8 MB, checked before it is kept).
struct PickedFile: Equatable { let name: String; let mime: String; let data: Data }

/// An attachment's bytes as a document `.fileExporter` can save where she chooses (triggerDownload).
struct AttachmentDocument: FileDocument {
    static var readableContentTypes: [UTType] { [.data] }
    let data: Data
    init(data: Data) { self.data = data }
    init(configuration: ReadConfiguration) throws { data = configuration.file.regularFileContents ?? Data() }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper { FileWrapper(regularFileWithContents: data) }
}

/// View-local state for the archive pages (no `@State`: see ios-native/AGENTS.md).
@MainActor final class ArchiveViewState: ObservableObject {
    @Published var sub = "doctors"
    @Published var name = ""
    @Published var phone = ArchiveModel.defaultPhonePrefix
    @Published var address = ""
    @Published var query = ""
    @Published var date: String? = DateCore.todayISO()
    @Published var doctorId: String? = nil
    @Published var notes = ""
    @Published var label = ""
    @Published var picked: PickedFile? = nil
    @Published var picking = false
    @Published var expanded: Set<String> = []
    @Published var saving: (doc: AttachmentDocument, name: String)? = nil
    @Published var labText: [String: String] = [:]
    /// A visit or test is being saved (its file written off the main actor): «در حال ذخیره…», further taps ignored.
    @Published var isSaving = false
    lazy var gate = SaveGate { [weak self] in self?.isSaving = $0 }
}

/// The picker and the saver both pages share: a photo or PDF in, a copy out to where she chooses.
private struct AttachmentHost: ViewModifier {
    @ObservedObject var st: ArchiveViewState
    let tooLargeKey: String
    let onPing: (String) -> Void

    func body(content: Content) -> some View {
        content
        .fileImporter(isPresented: $st.picking, allowedContentTypes: [.image, .pdf]) { result in
            guard case .success(let url) = result else { return }
            let scoped = url.startAccessingSecurityScopedResource()
            defer { if scoped { url.stopAccessingSecurityScopedResource() } }
            let size = (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize).map { Int64($0) } ?? 0
            guard !AttachmentModel.tooLarge(size), let data = try? Data(contentsOf: url), !AttachmentModel.tooLarge(Int64(data.count)) else { onPing(tooLargeKey); return }
            let mime = UTType(filenameExtension: url.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
            st.picked = PickedFile(name: String(url.lastPathComponent.prefix(200)), mime: mime, data: data)
        }
        .fileExporter(isPresented: Binding(get: { st.saving != nil }, set: { if !$0 { st.saving = nil } }),
                      document: st.saving?.doc, contentType: .data, defaultFilename: st.saving?.name ?? "file") { _ in st.saving = nil }
    }
}

/// Writes a picked file's bytes off the main actor (AttachmentModel.writeOffMain); nil when there is no file.
private func writeAttachment(_ file: PickedFile?) async throws -> AttachmentModel.NewAttachment? {
    guard let file else { return nil }
    return try await AttachmentModel.writeOffMain(file.data, name: file.name, mime: file.mime,
                                                  files: NativeVaultPersistence.attachmentFiles, now: Int64(Date().timeIntervalSince1970 * 1000))
}

/// Deletes an attachment's file and its metadata; returns the passthrough without it.
private func removeAttachment(_ passthroughJson: String?, _ id: String?) -> String? {
    guard let id else { return passthroughJson }
    NativeVaultPersistence.attachmentFiles.delete(id)
    return AttachmentModel.withRemoved(passthroughJson, id: id)
}

/// Internal, not private: CalendarSections.swift's habit toggle writes through it too.
extension AppNavigationState {
    func writePassthrough(_ p: String?) {
        var next = vaultState
        next.backupPassthroughJson = p
        updateVaultState(next)
    }
}

/// «پزشک» (tabs/DoctorPage.jsx): her doctors (add, search, call, remove; the suggested list marked
/// «پیشنهادی» and shown only in Persian) and her visits (date, doctor, notes, an optional photo or PDF).
/// Under decoy both lists are empty (ArchiveModel.visible); adding still writes to the real lists, never
/// over them. Twin of ArchiveScreens.kt.
struct DoctorScreenView: View {
    @ObservedObject var navigationState: AppNavigationState
    @StateObject private var st = ArchiveViewState()
    @Environment(\.dashtanColors) private var c

    private var p: String? { navigationState.vaultState.backupPassthroughJson }
    private var isDecoy: Bool { navigationState.isDecoyMode }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                PageTitle(text: tr("doctorPage.page.title"), icon: "briefcase")
                if st.sub == "doctors" { doctorsPart } else { visitsPart }
            }
            .padding(.horizontal, DashtanDimens.gutter).padding(.bottom, 120)
        }
        .background(c.bg)
        .modifier(AttachmentHost(st: st, tooLargeKey: "doctorPage.visits.attachmentTooLarge", onPing: navigationState.ping))
    }

    @ViewBuilder private var doctorsPart: some View {
        let all = ArchiveModel.doctors(p)
        let visible = ArchiveModel.visibleDoctors(all, .init(isDecoy: isDecoy, locale: I18n.locale))
        ArchiveToolbar(fabLabel: tr("doctorPage.fab.addDoctor"), onAdd: {
            let now = Int64(Date().timeIntervalSince1970 * 1000)
            guard let next = ArchiveModel.addedDoctor(all, .init(name: st.name, phone: st.phone, address: st.address, id: MrsArchive.newId(now: now), now: now)) else {
                navigationState.ping("doctorPage.doctors.validation.nameRequired"); return
            }
            navigationState.writePassthrough(ArchiveModel.withDoctors(p, next))
            st.name = ""; st.phone = ArchiveModel.defaultPhonePrefix; st.address = ""
            navigationState.ping("doctorPage.doctors.added")
        }) { subTabs }
        PageHeading(text: tr("doctorPage.doctors.form.title"))
        ArchiveField(placeholder: tr("doctorPage.doctors.form.namePlaceholder"), text: $st.name)
        ArchiveField(placeholder: tr("doctorPage.doctors.form.phonePlaceholder"), text: $st.phone, keypad: .phone, ltrWhenFilled: true)
        ArchiveField(placeholder: tr("doctorPage.doctors.form.addressPlaceholder"), text: $st.address)
        // The list keeps its own CSS margins (head 22/12, search 14, card 12): no page-column gap inside it.
        VStack(alignment: .leading, spacing: 0) {
            ArchiveListHead(icon: "user_circle", label: tr("doctorPage.doctors.listHead"),
                            count: visible.isEmpty ? nil : tr("doctorPage.doctors.listCount", ["count": visible.count]))
            if !visible.isEmpty {
                ArchiveSearch(text: $st.query, placeholder: tr("doctorPage.doctors.searchPlaceholder"), clearAria: tr("doctorPage.doctors.searchClearAriaLabel"))
            }
            let shown = ArchiveModel.search(visible, st.query)
            if visible.isEmpty { ArchiveEmpty(text: tr("doctorPage.doctors.empty")) }
            else if shown.isEmpty { ArchiveEmpty(text: tr("doctorPage.doctors.searchEmpty")) }
            ForEach(shown, id: \.id) { d in
                // SUGGESTED, never "safe": someone else's recommendation passed on, not a vetting.
                ArchiveDoctorCard(card: DoctorCard(
                    name: d.name,
                    badge: ArchiveModel.isSuggested(d) ? tr("doctorPage.doctors.suggestedBadge") : nil,
                    phones: d.phone.isEmpty ? [] : ArchiveModel.dialable(d.phone),
                    phoneSeparator: tr("doctorPage.doctors.phoneSeparator"),
                    address: d.address,
                    removeAria: tr("doctorPage.doctors.removeAriaLabel", ["name": d.name]))) {
                    navigationState.writePassthrough(ArchiveModel.withDoctors(p, all.filter { $0.id != d.id }))
                }
            }
        }
    }

    /// .archive-toolbar's leading side on this page: the two sub-tabs.
    private var subTabs: some View {
        // .archive-subtabs: the buttons 8pt apart, each its own width.
        HStack(spacing: 8) {
            ArchiveSubtab(label: tr("doctorPage.subtab.doctors"), on: st.sub == "doctors") { st.sub = "doctors" }
            ArchiveSubtab(label: tr("doctorPage.subtab.visits"), on: st.sub == "visits") { st.sub = "visits" }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    /// DoctorPage.jsx addVisit: one save at a time, the file written off the main actor, «در حال ذخیره…»
    /// meanwhile, and a failed write reported as the PWA's catch does (as Android's VisitsPart, 788a48a).
    private func addVisit() {
        if st.gate.busy { return }
        guard let d = st.date, DateCore.isValidIsoDate(d) else { navigationState.ping("doctorPage.visits.validation.invalidDate"); return }
        let (file, doctor, text) = (st.picked, st.doctorId, st.notes)
        let (nav, st) = (navigationState, st)
        Task { @MainActor in
            await st.gate.run(onFailure: { _ in nav.ping("doctorPage.visits.attachmentTooLarge") }) {
                let att = try await writeAttachment(file)
                // The archive as it is NOW: a visit removed while the file was being written stays removed.
                let pass = nav.vaultState.backupPassthroughJson
                let now = Int64(Date().timeIntervalSince1970 * 1000)
                guard let next = ArchiveModel.addedVisit(ArchiveModel.visits(pass), .init(date: d, doctorId: doctor, notes: text, attachmentId: att?.id, id: MrsArchive.newId(now: now), now: now)) else {
                    if let att { NativeVaultPersistence.attachmentFiles.delete(att.id) }
                    return
                }
                nav.writePassthrough(ArchiveModel.withVisits(att.map { AttachmentModel.withAdded(pass, $0) } ?? pass, next))
                st.date = DateCore.todayISO(); st.notes = ""; st.doctorId = nil; st.picked = nil
                nav.ping("doctorPage.visits.added")
            }
        }
    }

    @ViewBuilder private var visitsPart: some View {
        let cal = navigationState.vaultState.displayPrefs.calSystem
        let all = ArchiveModel.visits(p)
        let doctors = ArchiveModel.visibleDoctors(ArchiveModel.doctors(p), .init(isDecoy: isDecoy, locale: I18n.locale))
        ArchiveToolbar(fabLabel: tr("doctorPage.fab.addVisit"), onAdd: { addVisit() }) { subTabs }
        visitPrepCard
        PageHeading(text: tr("doctorPage.visits.form.title"))
        DatePickerView(valueIso: st.date, cal: cal, bordered: true) { st.date = $0 }
        if !doctors.isEmpty {
            // DoctorPage.jsx's <select aria-label>: the chips are one named choice.
            VStack(alignment: .leading, spacing: 6) {
                PageChip(label: tr("doctorPage.visits.form.noDoctorOption"), on: st.doctorId == nil) { st.doctorId = nil }
                ForEach(doctors, id: \.id) { d in PageChip(label: d.name, on: st.doctorId == d.id) { st.doctorId = d.id } }
            }
            .accessibilityElement(children: .contain).accessibilityLabel(tr("doctorPage.visits.form.doctorAriaLabel"))
        }
        PageText(text: tr("doctorPage.visits.form.notesLabel"), dim: true)
        ArchiveField(placeholder: tr("doctorPage.visits.form.notesPlaceholder"), text: $st.notes, multiline: true)
        PageButton(label: st.picked?.name ?? tr("doctorPage.visits.form.attachButton"), primary: true, icon: "paperclip") { st.picking = true }
        if st.isSaving { PageText(text: tr("doctorPage.visits.form.saving"), dim: true) }
        PageHeading(text: tr("doctorPage.visits.listHead"))
        let shown = ArchiveModel.visitsNewestFirst(ArchiveModel.visible(all, isDecoy: isDecoy))
        if shown.isEmpty { PageText(text: tr("doctorPage.visits.empty"), dim: true) }
        ForEach(shown, id: \.id) { v in
            let att = v.attachmentId.flatMap { AttachmentModel.meta(p, id: $0) }
            let doctorName = doctors.first { $0.id == v.doctorId }?.name
            PageCard {
                HStack {
                    Text(DateText.format(v.date, calSystem: cal, withYear: true) + (doctorName.map { " · \($0)" } ?? ""))
                        .font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text)
                    Spacer()
                    if let a = att {
                        PageIconButton(icon: "paperclip", aria: tr("doctorPage.visits.record.downloadAriaLabel",
                                                                    ["name": a.name.isEmpty ? tr("doctorPage.visits.record.attachmentFallbackName") : a.name])) {
                            if let data = AttachmentModel.bytes(a, NativeVaultPersistence.attachmentFiles) { st.saving = (AttachmentDocument(data: data), a.name) }
                        }
                    }
                    PageIconButton(icon: "trash", aria: tr("doctorPage.visits.record.removeAriaLabel")) {
                        navigationState.writePassthrough(ArchiveModel.withVisits(removeAttachment(p, v.attachmentId), all.filter { $0.id != v.id }))
                    }
                }
                if !v.notes.isEmpty {
                    let long = v.notes.count > ArchiveModel.notePreviewChars
                    let open = st.expanded.contains(v.id)
                    PageText(text: long && !open ? String(v.notes.prefix(ArchiveModel.notePreviewChars)) + "…" : v.notes)
                    if long {
                        Button(tr(open ? "doctorPage.visits.record.less" : "doctorPage.visits.record.more")) {
                            if open { st.expanded.remove(v.id) } else { st.expanded.insert(v.id) }
                        }
                        .font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.signalText)
                    }
                }
            }
        }
    }

    /// components.jsx VisitPrepCard: a GuideCard that opens to six tips for a visit (a0b46d6).
    private var visitPrepCard: some View {
        GuideShell(header: tr("visitPrep.card.header"), title: tr("visitPrep.card.title")) {
            GuideBullets(items: ["visitPrep.card.tips.report", "visitPrep.card.tips.impact", "visitPrep.card.tips.goal",
                                 "visitPrep.card.tips.examine", "visitPrep.card.tips.next", "visitPrep.card.tips.second"].map { tr($0) })
        }
    }
}

/// «آزمایش» (tabs/TestsPage.jsx): a test with a date, an optional name and an optional photo or PDF; her
/// history; and the lab values (AMH, FSH) with the hormonal-horizon card, which counts corroborating signals
/// and never reads one number as a diagnosis. Empty under decoy, the lab panel absent.
struct TestsScreenView: View {
    @ObservedObject var navigationState: AppNavigationState
    let analysis: AnalyzeResult
    @StateObject private var st = ArchiveViewState()
    @Environment(\.dashtanColors) private var c

    private var p: String? { navigationState.vaultState.backupPassthroughJson }
    private var isDecoy: Bool { navigationState.isDecoyMode }

    /// TestsPage.jsx addTest: as DoctorScreenView.addVisit — one save at a time, the file off the main actor.
    private func addTest() {
        if st.gate.busy { return }
        guard let d = st.date, DateCore.isValidIsoDate(d) else { navigationState.ping("testsPage.alert.invalidDate"); return }
        let (file, text) = (st.picked, st.label)
        let (nav, st) = (navigationState, st)
        Task { @MainActor in
            await st.gate.run(onFailure: { _ in nav.ping("testsPage.alert.fileTooLarge") }) {
                let att = try await writeAttachment(file)
                let pass = nav.vaultState.backupPassthroughJson
                let now = Int64(Date().timeIntervalSince1970 * 1000)
                guard let next = ArchiveModel.addedTest(ArchiveModel.tests(pass), .init(date: d, label: text, attachmentId: att?.id, id: MrsArchive.newId(now: now), now: now)) else {
                    if let att { NativeVaultPersistence.attachmentFiles.delete(att.id) }
                    return
                }
                nav.writePassthrough(ArchiveModel.withTests(att.map { AttachmentModel.withAdded(pass, $0) } ?? pass, next))
                st.date = DateCore.todayISO(); st.label = ""; st.picked = nil
                nav.ping("testsPage.alert.saved")
            }
        }
    }

    var body: some View {
        let cal = navigationState.vaultState.displayPrefs.calSystem
        let all = ArchiveModel.tests(p)
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                PageTitle(text: tr("testsPage.header.title"), icon: "microscope")
                ArchiveToolbar(fabLabel: tr("testsPage.fab.addAriaLabel"), onAdd: { addTest() }) {
                    Text(tr("testsPage.header.intro")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).cssLine(DashtanDimens.fsSm, 1.5)
                        .fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
                }
                PageHeading(text: tr("testsPage.form.title"))
                DatePickerView(valueIso: st.date, cal: cal, bordered: true) { st.date = $0 }
                ArchiveField(placeholder: tr("testsPage.form.labelPlaceholder"), text: $st.label)
                PageButton(label: st.picked?.name ?? tr("testsPage.form.attachButton"), primary: true, icon: "paperclip") { st.picking = true }
                if st.isSaving { PageText(text: tr("testsPage.form.saving"), dim: true) }
                // .archive-list-head: a folder glyph and the heading.
                HStack(spacing: 6) {
                    DIcon(name: "folder", size: 16).foregroundStyle(c.textDim)
                    PageHeading(text: tr("testsPage.history.title"))
                }
                .padding(.top, 8)
                let shown = ArchiveModel.testsNewestFirst(ArchiveModel.visible(all, isDecoy: isDecoy))
                if shown.isEmpty {
                    Text(tr("testsPage.history.empty")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
                        .frame(maxWidth: .infinity).padding(.vertical, 24).padding(.horizontal, 8)
                }
                ForEach(shown, id: \.id) { t in
                    let att = t.attachmentId.flatMap { AttachmentModel.meta(p, id: $0) }
                    HStack {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(t.label.isEmpty ? tr(ArchiveModel.categoryLabelKey(t.category)) : t.label).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text)
                            PageText(text: DateText.format(t.date, calSystem: cal, withYear: true), dim: true)
                        }
                        Spacer()
                        if let a = att {
                            PageIconButton(icon: "down", aria: tr("testsPage.record.downloadAriaLabel", ["name": a.name.isEmpty ? tr("testsPage.record.defaultFileName") : a.name])) {
                                if let data = AttachmentModel.bytes(a, NativeVaultPersistence.attachmentFiles) { st.saving = (AttachmentDocument(data: data), a.name) }
                            }
                        }
                        PageIconButton(icon: "trash", aria: tr("testsPage.record.deleteAriaLabel")) {
                            navigationState.writePassthrough(ArchiveModel.withTests(removeAttachment(p, t.attachmentId), all.filter { $0.id != t.id }))
                        }
                    }
                }
                if !isDecoy { labsPanel }
            }
            .padding(.horizontal, DashtanDimens.gutter).padding(.bottom, 120)
        }
        .background(c.bg)
        .modifier(AttachmentHost(st: st, tooLargeKey: "testsPage.alert.fileTooLarge", onPing: navigationState.ping))
    }

    @ViewBuilder private var labsPanel: some View {
        let labs = ArchiveModel.labs(p)
        // TestsPage.jsx ClinicalLabsPanel: the twin-glyph eyebrow, the disclaimer (11pt at 1.4, dim), the two inputs.
        PageCard {
            VStack(alignment: .leading, spacing: 0) {
                IconEyebrow(icon: "twin", text: tr("twin.labs.title"))
                Text(tr("twin.labs.disclaimer")).font(.dashtan(DashtanDimens.fsXs)).foregroundStyle(c.textDim)
                    .cssLine(DashtanDimens.fsXs, 1.4).fixedSize(horizontal: false, vertical: true).padding(.top, 20)
                VStack(spacing: 12) {
                    ForEach([("amh", "twin.labs.amh", "twin.labs.unit.ngml"), ("fsh", "twin.labs.fsh", "twin.labs.unit.iul")], id: \.0) { key, labelKey, unitKey in
                        let stored = key == "amh" ? labs.amh : labs.fsh
                        HStack {
                            Text(tr(labelKey)).font(.dashtan(13)).foregroundStyle(c.text).frame(maxWidth: .infinity, alignment: .leading)
                            HStack(spacing: 6) {
                                LabInput(text: Binding(
                                    get: { st.labText[key] ?? stored.map { $0 == $0.rounded() ? String(Int64($0)) : String($0) } ?? "" },
                                    set: { v in st.labText[key] = v; if let next = ArchiveModel.withLab(p, key: key, raw: v) { navigationState.writePassthrough(next) } }),
                                         aria: tr(labelKey))
                                // TestsPage.jsx's 32px unit box, which «ng/mL» overflows on one line there; here it
                                // broke over two (S16, 2026-12-04). One line, at least 32pt.
                                Text(tr(unitKey)).font(.dashtan(DashtanDimens.fsXs)).foregroundStyle(c.textDim).lineLimit(1).fixedSize()
                                    .frame(minWidth: 32, alignment: .leading)
                            }
                        }
                    }
                }
                .padding(.top, 12)
            }
        }
        // OvarianHorizonCard: the heart-glyph eyebrow, the status (15pt bold, 28pt under it), the description (13pt at 1.5).
        let h = ArchiveModel.horizon(labs, regularity: analysis.regularity, cycleStage: analysis.cycleStage)
        // OvarianHorizonCard: --signal-soft in a transition, no fill otherwise (its old --tangerine-dim was undefined).
        PageCard(fill: h.isTransition ? c.signalSoft : nil) {
            VStack(alignment: .leading, spacing: 0) {
                IconEyebrow(icon: "heart", text: tr("twin.horizon.title"))
                Text(tr(h.statusKey)).font(.dashtan(15, .bold)).foregroundStyle(c.text).padding(.top, 28)
                Text(tr(h.descKey)).font(.dashtan(13)).foregroundStyle(c.textDim).cssLine(13, 1.5)
                    .fixedSize(horizontal: false, vertical: true).padding(.top, 4)
            }
        }
    }
}
