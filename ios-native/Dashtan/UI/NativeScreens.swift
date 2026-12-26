import SwiftUI
import UniformTypeIdentifiers
#if canImport(UIKit)
import UIKit
#else
import AppKit
#endif

// Screens rebuilt on the PWA's own words (I18n), catalogs (Catalog), icons (Icons.xcassets) and
// rules (DayLog, BackupFlow, ScreeningModel, WikiModel, CycleAnalysisModel) — the SwiftUI twin of
// android-native's DaySheet.kt / DataBackup.kt / ContentScreens.kt. The logic lives in the models,
// which are unit-tested; these views only render it.


func isRtlLocale(_ l: String) -> Bool { ["fa", "ar", "ur", "ps"].contains(I18n.baseLanguage(l)) }

/// One of the PWA's icons (Resources/Icons.xcassets), tinted like the web's currentColor.
/// A name with no drawing (not every symptom has one) renders nothing, as DashtanIcons.byName does on Android.
struct DIcon: View {
    let name: String
    var size: CGFloat = 24
    var body: some View {
        if Self.exists(name) {
            Image(name).renderingMode(.template).resizable().scaledToFit().frame(width: size, height: size).accessibilityHidden(true)
        }
    }
    static func exists(_ name: String) -> Bool {
        #if canImport(UIKit)
        return UIImage(named: name) != nil
        #else
        return NSImage(named: name) != nil
        #endif
    }
}

/// An inline edge: where the reading starts, or where it goes.
enum InlineEdge { case start, end }

extension View {
    /// For a glyph DRAWN POINTING LEFT (`chevron_left`, `arrow_circle_left`): turns it to `edge` in the current layout
    /// direction. Left is the start in a left-to-right interface and the end in a right-to-left one, so it is mirrored
    /// for the start in RTL and for the end in LTR (index.css's `html[dir="ltr"] … {transform:scaleX(-1)}` rules).
    /// S21 (2026-12-04): rows that never flipped kept the RTL direction in English, and the grounding game's rule was
    /// inverted, so its arrows pointed inward in both directions. One rule, here, for every directional glyph.
    func pointing(_ edge: InlineEdge) -> some View { modifier(PointingModifier(edge: edge)) }
}

private struct PointingModifier: ViewModifier {
    let edge: InlineEdge
    @Environment(\.layoutDirection) private var direction
    func body(content: Content) -> some View {
        content.scaleEffect(x: (edge == .start) == (direction == .rightToLeft) ? -1 : 1, y: 1)
    }
}

/// The day sheet's head row (DaySheet.jsx `.day-sheet-head`): calendar glyph + heading, close button.
/// DaySheet.jsx `.day-sheet-handle` (946b3f3): a full-width 22pt strip that draws nothing (the frames have no grab
/// bar). Tapping it opens a half-open sheet and lowers a full one, as the PWA's button does; VoiceOver hears it as
/// «باز کردن کامل» / «کوچک کردن» and can activate it, which the hidden system grabber no longer offers.
struct DaySheetHandle: View {
    let full: Bool
    let onToggle: () -> Void

    var body: some View {
        Button(action: onToggle) { Color.clear.frame(maxWidth: .infinity).frame(height: 22).contentShape(Rectangle()) }
            .buttonStyle(.plain)
            .accessibilityLabel(tr(full ? "calendar.daySheet.collapseAriaLabel" : "calendar.daySheet.expandAriaLabel"))
    }
}

/// The sheet's head row (DaySheet.jsx `.day-sheet-head`): calendar glyph, the 26pt/800 heading, the close button,
/// on the frame's start and end insets (a523d8e).
struct DaySheetHeaderView: View {
    let iso: String
    let calSystem: String
    let onClose: () -> Void
    /// The header's quick-lock, here because the sheet covers the header (nil without a PIN, as in the header).
    var onQuickLock: (() -> Void)? = nil
    @Environment(\.dashtanColors) private var c
    @Environment(\.sheetInsets) private var i

    var body: some View {
        HStack(spacing: 14) {
            DIcon(name: "cal", size: 24).foregroundStyle(c.text).accessibilityHidden(true)
            // Whole words (S8, 2026-12-04): at the largest sizes the year was cut to «۱…» on every row.
            WordSafeText(text: DateText.dayHeading(iso, today: DateCore.todayISO(), calSystem: calSystem), size: 26, weight: .heavy,
                         alignment: .leading)
                .foregroundStyle(c.text)
                .accessibilityAddTraits(.isHeader)
            if let onQuickLock { SheetQuickLockButton(action: onQuickLock) }
            Button(action: onClose) { DIcon(name: "close", size: 28).foregroundStyle(c.text).frame(width: 44, height: 44).contentShape(Circle()) }
                .buttonStyle(.plain)
                .accessibilityLabel(tr("calendar.daySheet.closeAriaLabel"))
        }
        // 4 on top: the 22 above it is DaySheetHandle, as on the PWA (.day-sheet-handle + .day-sheet-head's 4px).
        .padding(.leading, i.headStart).padding(.trailing, i.headEnd).padding(.top, 4).padding(.bottom, 18)
    }
}

/// `dashed`: SheetPill strokes its outline dashed (`.symp-chip.is-drsp`, a chip lit only by her DRSP rating).
/// `aria`: SheetPill's spoken name in place of label + level (GranularSymptomGrid's `aria-label`).
struct Glyph: Identifiable { let id: String; let label: String; let icon: String?; var dashed = false; var aria: String? = nil }

// View-local state lives in ObservableObjects, not @State: in the current SDKs @State is a macro
// whose plugin ships only with Xcode, so `swift build` under the Command Line Tools fails on it.
@MainActor final class DaySheetState: ObservableObject {
    @Published var active: String? = nil
    @Published var note = ""
    @Published var bbtText = ""
    /// The BBT stored when she began this edit (the sheet opening, or a BBT field gaining focus): what a text the
    /// field does not save puts back (BbtEntry.nextStored).
    var bbtBaseline: Double? = nil
    @Published var editing: Catalog.Item? = nil
    /// The chip in `editing` came from the symptoms row, the one grid that knows the DRSP source (as the PWA,
    /// where only that grid gets `fromDrsp`); the discharge mirror's chips always open the level sheet.
    @Published var editingDrspAware = false
    /// DRSP item to land on when a DRSP-lit chip's sheet sends her to the rating (PWA 072111db). Cleared by
    /// every other way of opening a row, so opening the energy row by hand behaves as it always has.
    @Published var drspFocusN: Int? = nil
    /// The symptom chip she tapped last: which one the «… طبیعیه؟» card speaks about.
    @Published var lastTappedSymptom: String? = nil
    @Published var drspScreen = 1
    /// DrspCard's «+ ثبت جزئیات بیشتر»: screen 2 shown under the core items on screen 1.
    @Published var drspShowAll = false
    /// The fast log's mucus row, collapsed to «ثبت ترشحات (اختیاری)» until she opens it.
    @Published var fastMucusOpen = false
    /// PainCard's optional note as she types it (at most 80 characters, saved as it changes).
    @Published var painNote = ""
    /// The guides for one locale, parsed once rather than on every redraw.
    private var guidesCache: (locale: String, content: DayGuides.Content?)? = nil
    func guides(_ locale: String) -> DayGuides.Content? {
        if let hit = guidesCache, hit.locale == locale { return hit.content }
        let g = DayGuides.shipped(locale)
        guidesCache = (locale, g)
        return g
    }
}

@MainActor final class BackupState: ObservableObject {
    @Published var askExport = false
    /// «دریافت فایل پشتیبان» asked: the plaintext warning is showing (DataTab.exportBackup).
    @Published var askPlain = false
    @Published var exporting: BackupTextFile? = nil
    /// Which file `exporting` holds: its type, name and toasts follow it.
    @Published var exportingPlain = false
    @Published var importing = false
    @Published var picked: BackupFlow.Picked? = nil
    @Published var pass1 = ""
    @Published var pass2 = ""
    @Published var errKey: String? = nil
    @Published var confirmReplace: (() -> Void)? = nil
    /// The question the replace confirmation asks (plain and encrypted restores word it differently).
    @Published var confirmReplaceKey = "dataTab.encrypted.confirmReplace"
    @Published var restoreIsNewer = false
    @Published var busy = false
    /// What the one file importer is open for: a Dashtan backup, or another app's file.
    @Published var importKind: ImportKind = .backup
    enum ImportKind: Equatable { case backup, foreign(label: String) }
}

// MARK: - Day sheet

private let rowIcon = ["clinical": "sec_temp", "bleed": "sec_period", "discharge": "sec_fluid", "energy": "sec_energy", "symptoms": "sec_symptoms", "sex": "sec_sex"]

/// components.jsx `DayEditor`: rows in orderDayTabs order, all CLOSED, demoted rows behind «بیشتر»,
/// a logged-mark per row. Every tap saves through `onLog` at once — nothing waits for a button.
struct DaySheetScreen: View {
    @StateObject private var s = DaySheetState()
    @FocusState private var noteFocused: Bool
    /// Which BBT field has focus ("clinical" or "fastLog"): gaining it starts an edit.
    @FocusState private var bbtFocused: String?
    @Environment(\.dashtanColors) private var c
    @Environment(\.sheetInsets) private var sheet
    /// C6: the scroll to a DRSP item jumps instead of gliding under reduced motion.
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    let iso: String
    let entry: DayEntry
    let analysis: AnalyzeResult
    let profile: UserProfile?
    let trackingGoal: String
    let drspEnabled: Bool
    let calSystem: String
    let catalog: Catalog
    /// App.jsx enabledSymptoms (nil = all): which chips are offered; a logged one always shows.
    var enabledSymptoms: Set<String>? = nil
    var onLog: (DayEntry) -> Void
    let onEmergencyContraception: (String?) -> Void
    var onMissedDoseToggle: () -> Void
    var isDecoy = false
    /// BleedClassificationCard's answer (`notPeriod` or `isPeriod`) on the episode's first day, not this one.
    var onBleedAnswer: (BleedAnswer) -> Void = { _ in }
    /// The fast log's setup footer: closes the sheet and opens «پروفایل من».
    var onOpenProfile: () -> Void = {}
    /// App.jsx seenTours: retires the fast log's setup footer once she has logged through the fast log.
    var seenTours: Set<String> = []
    /// Called after a log made through the fast log while its setup footer shows (FastLog.jsx `onUsed`).
    var onFastLogUsed: () -> Void = {}

    private var pool: DayLog.Pool { DayLog.poolSymptoms(entry, catalog) }
    private var guides: DayGuides.Content? { s.guides(I18n.locale) }
    private var episode: BleedEpisode? { BleedClassification.episodeOn(iso, analysis.bleedEpisodes) }

    var body: some View {
        let forecast = ForecastAndProfile.dayForecast(analysis, iso: iso, entry: entry)
        let order = ForecastAndProfile.orderDayTabs(profile: profile, hasContraception: analysis.contraceptionActive, forecast: forecast)
        // Every row is shown, as on the PWA and Android (2026-11-18): no «بیشتر» expander. The profile
        // decides only the ORDER; primaryCount is not read.
        let shown = order.order
        ScrollViewReader { proxy in
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                // FastLog.jsx, on TODAY only: the controls ranked for her, above the rows; absent when none rank.
                if iso == DateCore.todayISO() { fastLog }
                // The PWA's rows (index.css `.day-row`, a523d8e): chevron, glyph, label, then the logged dot right after
                // the label. The open row drops its glyph and turns --signal-text; its panel sits under it, 22 below.
                // `.day-rows` stacks its rows with no gap.
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(shown, id: \.self) { id in
                        let open = s.active == id
                        VStack(alignment: .leading, spacing: 0) {
                            DayRow(open: open, onTap: { s.drspFocusN = nil; s.active = open ? nil : id }) {
                                if !open { DIcon(name: rowIcon[id] ?? "dots", size: 24).accessibilityHidden(true) }
                                Text(tr(catalog.dayRows.first { $0.id == id }?.labelKey ?? id)).font(.dashtan(14, .bold))
                                if DayLog.sectionLogged(id, entry) {
                                    Circle().fill(c.signal).frame(width: 8, height: 8).offset(x: -4)
                                        .accessibilityLabel(tr("dayEditor.rows.loggedAriaLabel"))
                                }
                            }
                            // Closed guide cards in a panel are drawn as hint lines (597afb0).
                            if open { VStack(alignment: .leading, spacing: 0) { panel(id) }.environment(\.guideAsHint, true).padding(.bottom, 22) }
                        }
                    }
                }
                .accessibilityElement(children: .contain).accessibilityLabel(tr("dayEditor.tablist.ariaLabel"))
                noteBox
            }
            .padding(.horizontal, SheetInsets.bodyPadding).padding(.bottom, 18)
        }
        // DrspCard `focusN`: scroll to the item she was sent to, once the energy row has laid it out.
        .onChange(of: s.drspFocusN) { _, n in
            guard let n else { return }
            let reduce = reduceMotion
            DispatchQueue.main.async {
                if reduce { proxy.scrollTo("drsp-\(n)", anchor: .center) }
                else { withAnimation { proxy.scrollTo("drsp-\(n)", anchor: .center) } }
            }
        }
        }
        .onAppear {
            s.note = entry.notes ?? ""; s.bbtText = entry.bbt.map { BbtEntry.display(String($0), locale: I18n.locale) } ?? ""; s.bbtBaseline = entry.bbt
            #if DEBUG
            // Simulator checks only (see ContentView's `-dashtanOpenDay`).
            let args = ProcessInfo.processInfo.arguments
            if let k = args.firstIndex(of: "-dashtanOpenRow"), k + 1 < args.count { s.active = args[k + 1] }
            #endif
        }
        // Only the note can still be pending here: BBT saves as it is typed. Two saves at this point
        // would each start from the same stale entry, and the second would undo the first.
        .onDisappear(perform: flushNote)
        .onChange(of: bbtFocused) { _, field in if field != nil { s.bbtBaseline = entry.bbt } }
        // GranularSymptomGrid's level drawer (aeede39: was a system alert): the title, the hint, the three levels as a
        // .seg-toggle 24pt above the two actions, «حذف» (.btn-danger) and «بستن» (.btn-quiet).
        .pwaDrawer(isPresented: Binding(get: { s.editing != nil }, set: { if !$0 { s.editing = nil } })) {
            if let item = s.editing { symptomDrawer(item) }
        }
    }

    /// Which sheet a selected chip opens (DayLog.symptomSheet, PWA 072111db).
    @ViewBuilder private func symptomDrawer(_ item: Catalog.Item) -> some View {
        let kind = s.editingDrspAware ? DayLog.symptomSheet(pool, item.id, drspEnabled: drspEnabled) : .levels
        switch kind {
        case .drspLink, .drspOff: drspChipDrawer(item, link: kind == .drspLink)
        case .levels, .levelsDrspNote: levelDrawer(item, drspNote: kind == .levelsDrspNote)
        }
    }

    /// A chip lit only by the DRSP rating: no levels and no delete (it removed nothing, the reported bug). The
    /// sheet names the form and, while the form is on, opens the energy row on this item. Never edits `drsp`.
    private func drspChipDrawer(_ item: Catalog.Item, link: Bool) -> some View {
        let title = tr("granularSymptomGrid.drawer.drspTitle", ["name": tr(item.labelKey)])
        return PwaDrawer(ariaLabel: title, onDismiss: { s.editing = nil }) {
            DrawerTitle(text: title)
            DrawerSub(text: tr(link ? "granularSymptomGrid.drawer.drspBody" : "granularSymptomGrid.drawer.drspBodyOff"), bottom: 20)
            HStack(spacing: 10) {
                if link {
                    PwaButton(label: tr("granularSymptomGrid.drawer.openDrspButton"), icon: nil, kind: .signal) { openDrsp(for: item.id) }
                }
                PwaButton(label: tr("granularSymptomGrid.drawer.closeButton"), icon: nil, kind: .quiet) { s.editing = nil }
            }
        }
    }

    /// DayEditor `openDrspFor`: the energy row, DrspCard on the item's screen, scrolled to it.
    private func openDrsp(for sid: String) {
        let n = catalog.symptoms.drspIdToN[sid]
        s.editing = nil
        s.drspScreen = DayLog.drspFocusScreen(catalog, n)
        s.drspShowAll = false
        s.active = "energy"
        s.drspFocusN = n
    }

    private func levelDrawer(_ item: Catalog.Item, drspNote: Bool) -> some View {
        let title = tr("granularSymptomGrid.drawer.title", ["name": tr(item.labelKey)])
        let current = pool.levels[item.id] ?? 2
        let levels = [(1, "granularSymptomGrid.level.mild"), (2, "granularSymptomGrid.level.moderate"), (3, "granularSymptomGrid.level.severe")]
        return PwaDrawer(ariaLabel: title, onDismiss: { s.editing = nil }) {
            DrawerTitle(text: title)
            DrawerSub(text: tr("granularSymptomGrid.drawer.subtitle"), bottom: 20)
            // Tapped AND DRSP-rated: deleting here clears her tap and the rating keeps the chip lit. Say so first.
            if drspNote { DrawerSub(text: tr("granularSymptomGrid.drawer.drspAlsoNote"), bottom: 20) }
            SegToggle(options: levels.map { Glyph(id: String($0.0), label: tr($0.1), icon: nil) }, isOn: { $0 == String(current) },
                      onTap: { id in onLog(DayLog.setSymptomLevel(entry, item.id, Int(id) ?? 2, catalog)); s.editing = nil })
                .padding(.bottom, 24)
            HStack(spacing: 10) {
                PwaButton(label: tr("granularSymptomGrid.drawer.deleteButton"), icon: nil, kind: .danger) {
                    onLog(DayLog.setSymptomLevel(entry, item.id, 0, catalog)); s.editing = nil
                }
                PwaButton(label: tr("granularSymptomGrid.drawer.closeButton"), icon: nil, kind: .quiet) { s.editing = nil }
            }
        }
    }

    private func flushNote() { if (entry.notes ?? "") != s.note { var n = entry; n.notes = s.note.isEmpty ? nil : s.note; onLog(n) } }

    /// What is stored and which warning shows is BbtEntry.fieldState: the number she typed once it is complete and
    /// plausible, otherwise the value from before this edit, never a prefix of what she is typing (2026-12-03).
    private func commitBbt() {
        let next = BbtEntry.nextStored(s.bbtText, baseline: s.bbtBaseline)
        if next != entry.bbt { var n = entry; n.bbt = next; onLog(n) }
    }

    /// GranularSymptomGrid as `.symptom-group` blocks (23 apart, the first 20 below what precedes it): the first tap
    /// logs at the moderate level, a second opens the level drawer. `light` is the symptoms row's hairline pills.
    /// `drspAware`: the symptoms row, whose chips know the DRSP source (dashed when lit only by the rating, PWA 072111db).
    private func symptomPills(_ blocks: [[Catalog.Item]], light: Bool, drspAware: Bool = false) -> some View {
        let items = blocks.flatMap { $0 }
        let pool = self.pool
        func glyph(_ it: Catalog.Item) -> Glyph {
            let drspOnly = drspAware && pool.selected.contains(it.id) && DayLog.drspOnly(pool, it.id)
            return Glyph(id: it.id, label: tr(it.labelKey), icon: "symptom_\(it.id)", dashed: drspOnly,
                         aria: drspOnly ? tr("granularSymptomGrid.chip.drspAria", ["name": tr(it.labelKey)]) : nil)
        }
        return VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(blocks.enumerated()), id: \.offset) { idx, block in
                SheetPillGrid(pills: block.map(glyph), isOn: { pool.selected.contains($0) },
                              onTap: { id in
                                  s.lastTappedSymptom = id
                                  if pool.selected.contains(id) { s.editingDrspAware = drspAware; s.editing = items.first { $0.id == id } }
                                  else { onLog(DayLog.setSymptomLevel(entry, id, 2, catalog)) }
                              },
                              light: light, top: idx == 0 ? 20 : 23,
                              stateLabel: { id in tr("symptom.severity.\(pool.levels[id] ?? 2)") })
            }
        }
    }

    // MARK: Controls (one each, shared by the rows and the fast log)

    /// FlowPicker: the levels as a glyph band, and its hint under them. The hint is part of the picker, so the fast log
    /// has it too (Android 774e392 F1); a second tap on the active level clears it.
    private func flowControl() -> some View {
        VStack(alignment: .leading, spacing: 0) {
            GlyphBand(items: catalog.flowLevels.map { f in
                BandItem(id: f.v, label: tr(f.labelKey), on: entry.flow == f.v, onTap: { onLog(DayLog.toggleFlow(entry, f.v)) },
                         picture: iconPicture("flow_drop_\(f.level)", size: 24))
            }, groupLabel: tr("flowPicker.group.ariaLabel"))
            SheetHintLine(text: tr("flowPicker.hint.text"))
        }
    }

    /// BBTField's column: the input (`.clin-bbt .bbt-input`, an 82×33 outlined pill, 14pt centred), then its warning,
    /// which follows the text live as the PWA's does (12pt, --warning, at most 150 wide, physically right-aligned).
    private func bbtField(_ id: String) -> some View {
        VStack(alignment: .trailing, spacing: 4) {
            TextField("", text: $s.bbtText, prompt: Text(BbtEntry.display("36.45", locale: I18n.locale)).foregroundStyle(c.textDim))
                .keypad(.decimal).font(.system(size: 14)).foregroundStyle(c.text).tint(c.signal).multilineTextAlignment(.center)
                .padding(.horizontal, 8).padding(.vertical, 7)
                .frame(width: 82).frame(minHeight: 33)
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(c.text, lineWidth: 1))
                .environment(\.layoutDirection, .leftToRight)
                .accessibilityLabel(tr("dayEditor.clinical.bbtLabel"))
                .focused($bbtFocused, equals: id)
                .onChange(of: s.bbtText) { commitBbt() } // the decimal pad has no return key
            if let warn = BbtEntry.fieldState(s.bbtText).warnKey {
                Text(tr(warn)).font(.dashtan(12)).foregroundStyle(c.signalText).cssLine(12, 1.6)
                    .multilineTextAlignment(.trailing).fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: 150, alignment: .trailing)
            }
        }
        .environment(\.layoutDirection, .leftToRight)
    }

    /// LhPicker's strip (`.seg-toggle`); a second tap clears. Its status line under it, --signal once positive.
    private func lhControl() -> some View {
        VStack(spacing: 0) {
            SegToggle(options: catalog.lhResults.map { Glyph(id: $0.v, label: tr($0.labelKey), icon: nil) }, isOn: { entry.lh == $0 },
                      onTap: { onLog(DayLog.toggleLh(entry, $0)) }, groupLabel: tr("lhPicker.card.groupAriaLabel"))
            Text(tr(DayLog.lhStatusKey(entry.lh))).font(.dashtan(12))
                .foregroundStyle(entry.lh == "positive" || entry.lh == "peak" ? c.signal : c.textDim)
                .multilineTextAlignment(.center).frame(maxWidth: .infinity).padding(.top, 8)
        }
    }

    /// MucusPicker: the glyph band, then the chosen type's description (the card's prompt before she picks one) and
    /// the charting-error note (semen, arousal fluid and lubricant read as fertile mucus the day after sex).
    @ViewBuilder private func mucusControl() -> some View {
        GlyphBand(items: catalog.mucusTypes.map { m in
            BandItem(id: m.id, label: tr(m.labelKey), on: entry.mucus == m.id, onTap: { onLog(DayLog.toggleMucus(entry, m.id)) },
                     picture: iconPicture("mucus_\(m.id)", size: 29))
        }, groupLabel: tr("mucusPicker.card.title"))
        SheetHintLine(text: tr(catalog.mucusTypes.first(where: { $0.id == entry.mucus })?.descKey ?? "mucusPicker.card.subtitle"))
        // Folded behind a neutral line (worklist 2026-12-05 item 8, components.jsx); `.id(iso)` folds it again per day.
        ConfoundersHint().id(iso)
    }

    private func energyControl() -> some View {
        GlyphBand(items: catalog.energyLevels.map { l in
            BandItem(id: String(l.v), label: tr(l.labelKey), on: entry.energy == l.v, onTap: { onLog(DayLog.toggleEnergy(entry, l.v)) },
                     picture: iconPicture("energy_face_\(l.v)", size: 24))
        }, groupLabel: tr("dayTab.label.energy"))
    }

    /// «چطور بود؟» (`.sex-grid`: a heart at each option's start, filled when chosen), then protected / unprotected once
    /// it happened (two centred pills), and the EC nudge.
    @ViewBuilder private func sexControl() -> some View {
        let feel = DayLog.feelOptions(entry, pool, enabled: enabledSymptoms)
        SexGrid(items: feel.map { f in
            BandItem(id: "\(f.feel)", label: tr(f.labelKey), on: f.on, onTap: { onLog(DayLog.tapFeel(entry, f.feel, pool, catalog)) },
                     picture: { tint in AnyView(DIcon(name: f.on ? "sex_heart_filled" : "sex_heart", size: 21).foregroundStyle(tint)) })
        }, groupLabel: tr("dayEditor.sex.feelTitle"))
        if entry.sex?.happened == true {
            SheetPillGrid(pills: [Glyph(id: "protected", label: tr("sexControl.protection.protected"), icon: nil),
                                  Glyph(id: "unprotected", label: tr("sexControl.protection.unprotected"), icon: nil)],
                          isOn: { entry.sex?.protection == $0 }, onTap: { onLog(DayLog.toggleProtection(entry, $0)) },
                          columns: 2, centred: true, top: 16, groupLabel: tr("sexControl.toggle.happened"))
        }
        if entry.sex?.protection == "unprotected" {
            Text(tr("sexControl.ecNudge.label")).font(.dashtan(12)).foregroundStyle(c.textDim).cssLine(12, 1.8)
                .multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity).padding(.top, 12)
        }
    }

    /// The fast log's sex control, as FastLog.jsx renders components.jsx SexControl: one «رابطه‌ی جنسی داشتم»
    /// chip, then protected / unprotected once on (they SET), then the EC nudge, which opens the sex row.
    @ViewBuilder private func fastSexControl() -> some View {
        let happened = entry.sex?.happened == true
        VStack(spacing: 12) {
            PageChip(label: tr("sexControl.toggle.happened"), on: happened) { onLog(DayLog.toggleHappened(entry)) }
            if happened {
                SheetPillGrid(pills: [Glyph(id: "protected", label: tr("sexControl.protection.protected"), icon: nil),
                                      Glyph(id: "unprotected", label: tr("sexControl.protection.unprotected"), icon: nil)],
                              isOn: { entry.sex?.protection == $0 }, onTap: { onLog(DayLog.setProtection(entry, $0)) },
                              columns: 2, centred: true, top: 0)
                    .frame(maxWidth: 260)
            }
            if happened && entry.sex?.protection == "unprotected" {
                Button { s.active = ForecastAndProfile.dayTabForControl("sex") } label: {
                    Text(tr("sexControl.ecNudge.label")).font(.dashtan(12.5)).foregroundStyle(c.textDim).underline()
                        .multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
                }
                .buttonStyle(.plain)
            }
        }
        .frame(maxWidth: .infinity)
    }

    /// The missed-dose pill, one centred pill; `off`/`on` are its two labels' keys.
    private func missedDoseControl(off: String, on: String) -> some View {
        SheetPillGrid(pills: [Glyph(id: "missed", label: tr(analysis.missedDoseManuallyActive ? on : off), icon: nil)],
                      isOn: { _ in analysis.missedDoseManuallyActive }, onTap: { _ in onMissedDoseToggle() }, columns: 1, centred: true, top: 16)
    }

    // MARK: Rows

    @ViewBuilder private func panel(_ id: String) -> some View {
        switch id {
        case "bleed":
            flowControl()
            // When SHE said spotting and the engine agrees, neither card explains her own call back to her.
            // PBAC still shows while counts already exist for the day (they must stay reachable).
            let selfDeclaredSpotting = entry.flow == "spotting" && episode?.classification != "period"
            if let ep = episode, BleedClassification.shows(entry.flow, ep) {
                BleedClassificationCardView(iso: iso, episode: ep, onAnswer: onBleedAnswer)
            }
            if entry.flow != nil && (!selfDeclaredSpotting || CycleEngine.pbacDayScore(entry.pbac) > 0) {
                PbacCardView(entry: entry, episode: episode, onLog: onLog)
            }
            if let g = guides { SelfCheckCard(kind: .bleed, tiers: g.bleedSelfCheck) }
        case "clinical":
            // `.clin-bbt`: thermometer, its two lines, the input pill at the far end.
            HStack(spacing: 14) {
                DIcon(name: "sec_temp", size: 26).foregroundStyle(c.text).accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(tr("dayEditor.clinical.bbtLabel")).font(.dashtan(11, .bold)).foregroundStyle(c.text).cssLine(11, 1.5)
                    Text(tr("dayEditor.clinical.bbtHint")).font(.dashtan(11)).foregroundStyle(c.textDim).cssLine(11, 1.5)
                        .fixedSize(horizontal: false, vertical: true)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                bbtField("clinical")
            }
            .padding(.top, 22).padding(.leading, sheet.pillStart).padding(.trailing, sheet.pillEnd)
            ClinDivider()
            SheetPillGrid(pills: catalog.disturbances.map { Glyph(id: $0.id, label: tr($0.labelKey), icon: "disturbance_\($0.id)") },
                          isOn: { entry.disturbances.contains($0) }, onTap: { onLog(DayLog.toggleDisturbance(entry, $0)) },
                          groupLabel: tr("dayEditor.clinical.disturbancesTitle"))
            SheetHintLine(text: tr("dayEditor.clinical.disturbancesHint"))
            if let g = guides { BbtGuideCard(g: g.bbtGuide) }
            // LhPicker: title and subtitle on one line, then the strip.
            HStack(alignment: .lastTextBaseline) {
                Text(tr("lhPicker.card.title")).font(.dashtan(12, .medium)).foregroundStyle(c.text)
                Spacer()
                Text(tr("lhPicker.card.subtitle")).font(.dashtan(12)).foregroundStyle(c.textDim)
            }
            .padding(.top, 18).padding(.bottom, 8)
            lhControl()
            if let g = guides { FeverGuideCard(g: g.feverTssGuide) }
        case "discharge":
            mucusControl()
            // «ظاهر» over colour swatches, «بو» over the smell faces, each with its hint line.
            GlyphGroupTitle(text: tr("discharge.label.consistency"))
            GlyphBand(items: catalog.discharge.consistency.map { o in
                let on = entry.discharge?.consistency == o.id
                return BandItem(id: o.id, label: tr(o.labelKey), on: on, onTap: { onLog(DayLog.toggleDischarge(entry, field: "consistency", id: o.id)) },
                                picture: { _ in AnyView(DischargeSwatch(id: o.id, on: on)) })
            }, groupLabel: tr("discharge.aria.consistency"), top: 16)
            SheetHintLine(text: tr("discharge.card.subtitle"))
            GlyphGroupTitle(text: tr("discharge.label.odor"))
            GlyphBand(items: catalog.discharge.odor.map { o in
                BandItem(id: o.id, label: tr(o.labelKey), on: entry.discharge?.odor == o.id, onTap: { onLog(DayLog.toggleDischarge(entry, field: "odor", id: o.id)) },
                         picture: iconPicture("smell_\(o.id)", size: 24))
            }, groupLabel: tr("discharge.aria.odor"), top: 16)
            SheetHintLine(text: tr("discharge.card.footnote"))
            let mirror = DayLog.vaginalMirror(catalog, trackingGoal: trackingGoal, entry: entry, enabled: enabledSymptoms, selected: pool.selected)
            if !mirror.isEmpty { GlyphGroupTitle(text: tr("dayEditor.discharge.mirrorTitle")); symptomPills([mirror], light: false) }
            if let g = guides { SelfCheckCard(kind: .discharge, tiers: g.dischargeSelfCheck) }
        case "energy":
            energyControl()
            if drspEnabled { drspCard }
        case "symptoms":
            symptomPills(DayLog.symptomBlocks(catalog, enabled: enabledSymptoms, selected: pool.selected), light: true, drspAware: true)
            // One card under the whole grid, never between rows (a card there would move the next chip).
            if let sid = DayLog.contextSymptomId(lastTapped: s.lastTappedSymptom, selected: pool.selected, catalog: catalog),
               let ctx = catalog.symptomContext?[sid] {
                SymptomContextCard(sid: sid, context: ctx, name: catalog.symptomLabelKey(sid).map { tr($0) }).id(sid)
            }
            SheetHintLine(text: tr("dayEditor.symptoms.subtitle"))
            painCard
            if let g = guides {
                SelfCheckCard(kind: .pain, tiers: g.painSelfCheck)
                // PainReliefGuide (components.jsx): hidden while pregnant, and without the adult doses for the
                // «اولین پریودم» stage (wikiAudience.js ADOLESCENT_LIFE_STAGES), pre-review H1.1.
                if !analysis.pregnantActive {
                    MedicineGuideCard(g: g.painReliefGuide, triggerSuffix: tr("painReliefGuide.trigger.suffix"),
                                      doseLine: profile?.lifeStage == "menarche" ? tr("painReliefGuide.adolescent.doseLine") : nil)
                }
            }
        case "sex":
            GlyphGroupTitle(text: tr("dayEditor.sex.feelTitle"))
            sexControl()
            // «قرص اورژانسی»: the capsule beside the title, then the two types as coloured discs.
            HStack(spacing: 12) {
                DIcon(name: "ec_pill", size: 20).foregroundStyle(c.text).accessibilityHidden(true)
                Text(tr("dayEditor.ec.sectionTitle")).font(.dashtan(11, .bold)).foregroundStyle(c.text).accessibilityAddTraits(.isHeader)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.top, 40).padding(.leading, sheet.glyphTitle)
            SexGrid(items: catalog.emergencyContraceptionTypes.map { t in
                let on = analysis.emergencyContraceptionActive && analysis.emergencyContraceptionType == t.id
                // The dose on its own line under the drug name (subKey), as the PWA.
                return BandItem(id: t.id, label: tr(t.labelKey) + (t.subKey.map { "\n" + tr($0) } ?? ""), on: on,
                                onTap: { onEmergencyContraception(on ? nil : t.id) }, picture: { _ in AnyView(EcDisc(type: t.id, on: on)) })
            }, groupLabel: tr("dayEditor.ec.groupAriaLabel"))
            let missable = analysis.contraceptionMethod.map { CycleEngine.hasMissableDose($0) } == true && analysis.contraceptionStoppedAt == nil
            if missable {
                missedDoseControl(off: "contraception.missedDose.toggleButton", on: "contraception.missedDose.cancelButton")
                if analysis.missedDoseActive { SheetHintLine(text: tr("contraception.missedDose.activeNote")) }
                if analysis.missedDoseActive && !analysis.missedDoseManuallyActive { SheetHintLine(text: tr("contraception.missedDose.autoOnlyNote")) }
            }
            SheetHintLine(text: tr(analysis.emergencyContraceptionActive ? "dayEditor.ec.activeNote" : "dayEditor.ec.inactiveNote"))
            if let g = guides {
                MedicineGuideCard(g: g.emergencyContraceptionGuide, triggerSuffix: tr("emergencyContraceptionGuide.trigger.suffix"))
                BirthControlGuideCard(g: g.birthControlComparisonGuide)
            }
        default: EmptyView()
        }
    }

    /// `.day-note`: the bold title, then a 29pt-radius outlined box (--signal while she types) with the round save mark
    /// at its end. Buffers; saves on the mark, on return and when the sheet leaves.
    private var noteBox: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(tr("dayEditor.notes.title")).font(.dashtan(12, .semibold)).foregroundStyle(c.text).padding(.leading, 25).padding(.bottom, 14)
            HStack(spacing: 14) {
                TextField("", text: $s.note, axis: .vertical)
                    .fieldPlaceholder(tr("dayEditor.notes.placeholder"), showing: s.note.isEmpty, color: c.textDim, alignment: .topLeading)
                    .font(.dashtan(12)).foregroundStyle(c.text).tint(c.signal).lineLimit(3...8)
                    .focused($noteFocused)
                    .accessibilityLabel(tr("dayEditor.notes.ariaLabel"))
                    .onSubmit(flushNote)
                Button(action: flushNote) {
                    DIcon(name: "check", size: 20).foregroundStyle(c.signal).frame(width: 36, height: 36).background(c.cta, in: Circle())
                        .frame(width: 44, height: 44).contentShape(Circle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(tr("dayEditor.notes.saveAriaLabel"))
            }
            .padding(.leading, 22).padding(.trailing, 26).padding(.vertical, 10)
            .frame(minHeight: 84)
            .overlay(RoundedRectangle(cornerRadius: 29).stroke(noteFocused ? c.signal : c.text, lineWidth: 1))
        }
        .padding(.top, 22).padding(.horizontal, sheet.note)
    }

    // MARK: Fast log (FastLog.jsx FastLogPanel)

    /// FastLog.jsx CONTROL_LABEL_KEYS.
    private static let fastLogLabelKeys = [
        "missedDose": "fastLog.controlLabel.missedDose", "flow": "fastLog.controlLabel.flow", "pbac": "fastLog.controlLabel.pbac",
        "bbt": "fastLog.controlLabel.bbt", "mucus": "fastLog.controlLabel.mucus", "lh": "fastLog.controlLabel.lh",
        "sex": "fastLog.controlLabel.sex", "symptoms": "fastLog.controlLabel.symptoms", "drsp": "fastLog.controlLabel.drsp",
        "pain": "fastLog.controlLabel.pain", "energy": "dayTab.label.energy",
    ]

    /// The controls profileControls.js ranks for her today, cut to her cap, each saving on tap. With nothing
    /// ranked it renders NOTHING (the empty state is absence); under decoy the ranking offers flow at most.
    /// The setup footer shows only to a user with no profile at all, which is never the decoy view, and only
    /// until her first log through this panel (FastLog.jsx `markUsed`, seenTours.fastLogSetup).
    @ViewBuilder private var fastLog: some View {
        let controls = ForecastAndProfile.fastLogControls(.init(profile: profile, a: analysis, entry: entry,
            drspEnabled: drspEnabled, isDecoy: isDecoy, today: DateCore.todayISO()))
        let setupNeeded = CoercionSafeStore.fastLogSetupFooterShows(profile: profile, seenTours: seenTours)
        // The panel's controls are the sheet's own, drawn from a copy whose saves also retire the footer.
        let panel = setupNeeded ? markingFastLogUse() : self
        if !controls.isEmpty {
            // FastLogControls.swift: the panel, a row per control (a rule under all but the last), the setup footer.
            FastLogPanelBox(title: tr("fastLog.pill.title"), saves: tr("fastLog.sheet.saveOnTapNote")) {
                ForEach(Array(controls.enumerated()), id: \.element) { i, id in
                    FastLogRow(label: tr(Self.fastLogLabelKeys[id] ?? id), last: i == controls.count - 1) { panel.fastLogControl(id) }
                }
                if setupNeeded { fastLogSetup(controls) }
            }
        }
    }

    /// This sheet with every save also calling `onFastLogUsed` (FastLog.jsx `markUsed`): the fast log's own controls.
    private func markingFastLogUse() -> DaySheetScreen {
        var v = self
        let log = onLog, toggle = onMissedDoseToggle, used = onFastLogUsed
        v.onLog = { log($0); used() }
        v.onMissedDoseToggle = { toggle(); used() }
        return v
    }

    @ViewBuilder private func fastLogControl(_ id: String) -> some View {
        switch id {
        case "missedDose": missedDoseControl(off: "fastLog.missedDose.forgotButton", on: "fastLog.missedDose.cancelButton")
        case "flow": flowControl()
        case "pbac": PbacCardView(entry: entry, episode: nil, onLog: onLog)
        case "bbt": FastLogBbt(unit: tr("fastLog.bbt.unitHint")) { bbtField("fastLog") }
        case "mucus":
            // FastLog.jsx's MucusPicker collapsedDefault: one «ثبت ترشحات (اختیاری)» row until she opens it.
            if s.fastMucusOpen || entry.mucus != nil { mucusControl() }
            else {
                Button { s.fastMucusOpen = true } label: {
                    HStack {
                        Text(tr("mucusPicker.card.collapsedLabel")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
                        Spacer()
                        DIcon(name: "chevron_down", size: 18)
                    }
                    .frame(minHeight: 44).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
            }
        case "lh": lhControl()
        case "sex": fastSexControl()
        case "symptoms":
            let ids = ForecastAndProfile.topSymptomIds(analysis, fallback: enabledSymptoms.map { Array($0) } ?? catalog.symptoms.defaultEnabled)
            let items = ids.compactMap { id in catalog.symptoms.all.first { $0.id == id } }
            SheetPillGrid(pills: items.map { Glyph(id: $0.id, label: tr($0.labelKey), icon: nil) }, isOn: { (pool.levels[$0] ?? 0) > 0 },
                          onTap: { id in onLog(DayLog.setSymptomLevel(entry, id, (pool.levels[id] ?? 0) > 0 ? 0 : 2, catalog)) }, top: 0)
        case "drsp":
            PwaButton(label: tr("fastLog.drsp.goToFormButton"), icon: nil, kind: .ghost) { s.drspFocusN = nil; s.active = ForecastAndProfile.dayTabForControl("drsp") }
            if profile?.drspPromptSince != nil { FastLogNote(text: tr("fastLog.drsp.autoStartNote")) }
        case "pain": painCard
        case "energy": energyControl()
        default: EmptyView()
        }
    }

    /// The legacy-user footer: names the goal that put BBT and mucus here, and opens «پروفایل من».
    private func fastLogSetup(_ controls: [String]) -> some View {
        let goal = ForecastAndProfile.symptothermalGoalKey(controls, trackingGoal: analysis.trackingGoal)
        let text = tr("fastLog.setup.text") + (goal.map { tr("fastLog.setup.goalSuffix", ["goal": tr($0)]) } ?? "")
        return FastLogSetup(title: tr("fastLog.setup.title"), text: text) {
            PwaButton(label: tr("fastLog.setup.button"), icon: nil, kind: .ghost, action: onOpenProfile)
        }
    }

    /// DrspCard (components.jsx, Android 2026-11-24): the placement notice, then the core items with
    /// «+ ثبت جزئیات بیشتر» revealing screen 2 under them, «ادامه» to screen 2, then prev / next.
    private var drspCard: some View {
        let last = catalog.drspItems.map(\.screen).max() ?? 1
        return VStack(alignment: .leading, spacing: 0) {
            drspPlacementNotice
            if s.drspScreen == 1 {
                drspSection("drsp.card.screenTitle.core", 1, first: true)
                if !s.drspShowAll {
                    Button { s.drspShowAll = true } label: {
                        Text(tr("drsp.card.moreDetailsButton")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
                            .frame(maxWidth: .infinity, minHeight: 44)
                            .overlay(RoundedRectangle(cornerRadius: 8).stroke(c.line, style: StrokeStyle(lineWidth: 1, dash: [6, 4])))
                    }
                    .buttonStyle(.plain).padding(.top, 8)
                } else {
                    drspSection("drsp.card.screenTitle.screen2", 2, first: false)
                }
                Divider().padding(.top, 18)
                PageButton(label: tr("drsp.card.continueButton"), primary: true) { s.drspScreen = 2; s.drspShowAll = false }.padding(.top, 14)
            } else {
                drspSection("drsp.card.screenTitle.screen\(s.drspScreen)", s.drspScreen, first: true)
                Divider().padding(.top, 18)
                HStack(spacing: 8) {
                    PageButton(label: tr("drsp.card.prevButton")) { s.drspScreen -= 1 }
                    if s.drspScreen < last { PageButton(label: tr("drsp.card.nextButton"), primary: true) { s.drspScreen += 1 } }
                }
                .padding(.top, 14)
            }
        }
        .padding(.top, 14)
    }

    /// `.drsp-placement-notice`: dim on surface-2, the title and the emphasised phrase bold in the text colour.
    private var drspPlacementNotice: some View {
        let body = tr("drsp.card.placementBody").components(separatedBy: "{emphasis}")
        var text = Text(tr("drsp.card.placementTitle")).bold().foregroundColor(c.text) + Text("\n" + body[0])
        if body.count > 1 { text = text + Text(tr("drsp.card.placementEmphasis")).bold().foregroundColor(c.text) + Text(body[1]) }
        return text.font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
            .padding(.horizontal, 12).padding(.vertical, 10).frame(maxWidth: .infinity, alignment: .leading)
            .background(c.surface2, in: RoundedRectangle(cornerRadius: 8))
            .overlay(RoundedRectangle(cornerRadius: 8).stroke(c.line, lineWidth: 1))
            .padding(.bottom, 16)
    }

    @ViewBuilder private func drspSection(_ titleKey: String, _ screen: Int, first: Bool) -> some View {
        Text(tr(titleKey)).font(.dashtan(DashtanDimens.fsSm, .semibold)).foregroundStyle(c.text).padding(.top, first ? 0 : 16).padding(.bottom, 4)
        ForEach(catalog.drspItems.filter { $0.screen == screen }, id: \.n) { item in drspItemRow(item) }
    }

    /// DrspItemRow: the item's DRSP question, then one segment per scale point (its number and word; spoken
    /// «word — gloss»). `.drsp-seg` is `direction:rtl` in every locale, so 1 sits at the right.
    private func drspItemRow(_ item: Catalog.DrspItem) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            // promptKey / glossKey are optional in the catalog: fall back to the label / the bare word.
            Text(tr(item.promptKey ?? item.labelKey)).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text)
            HStack(spacing: 4) {
                ForEach(catalog.drspScale, id: \.v) { sc in
                    let on = entry.drsp[item.n] == sc.v
                    let label = tr(sc.labelKey)
                    Button {
                        var e = entry
                        if on { e.drsp.removeValue(forKey: item.n) } else { e.drsp[item.n] = sc.v }
                        onLog(e)
                    } label: {
                        VStack(spacing: 2) {
                            Text(LocaleDigits.toLocaleDigits(sc.v)).font(.dashtan(DashtanDimens.fsXs, on ? .bold : .semibold))
                            // Between words only (S10, 2026-12-04): «متو/سط», «شدی/د» at the largest sizes.
                            WordSafeText(text: label, size: 9, weight: on ? .bold : .regular, minScale: 0.4)
                        }
                        .foregroundStyle(on ? c.signalOnSoft : c.textDim)
                        .frame(maxWidth: .infinity, minHeight: 52).padding(.horizontal, 2)
                        .background(on ? c.signalSoft : c.surface2, in: RoundedRectangle(cornerRadius: 6))
                        .overlay(RoundedRectangle(cornerRadius: 6).stroke(on ? c.signal : c.line, lineWidth: 1))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(sc.glossKey.map { "\(label) — \(tr($0))" } ?? label)
                    .accessibilityAddTraits(on ? .isSelected : [])
                }
            }
            .environment(\.layoutDirection, .rightToLeft)
            .accessibilityElement(children: .contain).accessibilityLabel(tr(item.labelKey))
        }
        .padding(.bottom, 18)
        .id("drsp-\(item.n)")
    }

    /// PainCard's note input: `maxLength={80}`.
    static let painNoteMax = 80

    private func setPain(_ n: PainEntry) { var e = entry; e.pain = n == PainEntry() ? nil : n; onLog(e) }

    /// One PainCard row: its dim 12pt label 5 above a `.seg-toggle`; a second tap on the chosen value clears it.
    private func painRow(_ labelKey: String, _ ids: [String], _ prefix: String, _ cur: String?, _ write: @escaping (String?) -> PainEntry) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(tr(labelKey)).font(.dashtan(12)).foregroundStyle(c.textDim).padding(.bottom, 5)
            SegToggle(options: ids.map { Glyph(id: $0, label: tr("\(prefix).\($0)"), icon: nil) }, isOn: { cur == $0 },
                      onTap: { id in setPain(write(cur == id ? nil : id)) })
        }
        .padding(.bottom, 10)
    }

    /// PainCard: --surface-2 with a --line edge, 10pt corners, 14 padding, 16 above; the dim title with «پاک کردن» at its
    /// end, then the `.seg-toggle` rows and the optional note.
    private var painCard: some View {
        let p = entry.pain ?? PainEntry()
        let shape = RoundedRectangle(cornerRadius: 10)
        return VStack(alignment: .leading, spacing: 0) {
            HStack {
                Text(tr("painCard.card.title")).font(.dashtan(12, .medium)).foregroundStyle(c.textDim)
                Spacer()
                // PainCard's «پاک کردن» clears the whole entry, the note too (now that the note is on screen).
                if entry.pain != nil {
                    Button { s.painNote = ""; setPain(PainEntry()) } label: {
                        Text(tr("painCard.actions.clear")).font(.dashtan(11)).foregroundStyle(c.textDim).padding(8).contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
            }
            .padding(.bottom, 12)
            painRow("painCard.side.label", ["right", "left", "center", "unsure"], "pain.side", p.side) { var n = p; n.side = $0; return n }
            painRow("painCard.location.label", ["upper_abdomen", "lower_abdomen", "pelvic", "lower_back"], "pain.location", p.location) { var n = p; n.location = $0; return n }
            // radiatesToLeg (PWA 2026-11-18): one on/off button rather than a fifth location, so pelvic pain that
            // also runs down the leg is one entry. Only `true` is stored. The note shows once she has marked it.
            let leg = p.radiatesToLeg == true
            VStack(alignment: .leading, spacing: 0) {
                SegToggle(options: [Glyph(id: "radiatesToLeg", label: tr("painCard.radiatesToLeg.label"), icon: nil)], isOn: { _ in leg },
                          onTap: { _ in var n = p; n.radiatesToLeg = leg ? nil : true; setPain(n) })
                if leg {
                    Text(tr("painCard.radiatesToLeg.note")).font(.dashtan(12)).foregroundStyle(c.textDim).cssLine(12, 1.8)
                        .fixedSize(horizontal: false, vertical: true).padding(.top, 6)
                }
            }
            .padding(.bottom, 10)
            painRow("painCard.severity.label", ["1", "2", "3"], "pain.severity", p.severity.map { String($0) }) { var n = p; n.severity = $0.flatMap { Int($0) }; return n }
            painRow("painCard.duration.label", ["brief", "hours", "all_day"], "pain.duration", p.duration) { var n = p; n.duration = $0; return n }
            painRow("painCard.relief.label", ["not_taken", "helped", "not_helped"], "pain.relief", p.relief) { var n = p; n.relief = $0; return n }
            painRow("painCard.impact.label", ["none", "limited", "stopped"], "pain.impact", p.impact) { var n = p; n.impact = $0; return n }
            // PainCard's optional note, at most 80 characters: `.field-text` at 13pt with 8/12 padding.
            Text(tr("painCard.note.label")).font(.dashtan(12)).foregroundStyle(c.textDim).padding(.bottom, 5)
            FieldText(text: $s.painNote, placeholder: tr("painCard.note.placeholder"), style: .painNote)
                .onAppear { s.painNote = p.note ?? "" }
                .onChange(of: s.painNote) {
                    if s.painNote.count > DaySheetScreen.painNoteMax { s.painNote = String(s.painNote.prefix(DaySheetScreen.painNoteMax)); return }
                    let cur = entry.pain ?? PainEntry()
                    if (cur.note ?? "") != s.painNote { var n = cur; n.note = s.painNote.isEmpty ? nil : s.painNote; setPain(n) }
                }
        }
        .padding(14)
        .background(c.surface2, in: shape).overlay(shape.stroke(c.line, lineWidth: 1))
        .padding(.top, 16)
    }
}

// MARK: - Backup (the PWA's own file format)

struct BackupTextFile: FileDocument {
    static var readableContentTypes: [UTType] { [.plainText, .json, .data] }
    var text: String
    init(text: String) { self.text = text }
    init(configuration: ReadConfiguration) throws { text = String(decoding: configuration.file.regularFileContents ?? Data(), as: UTF8.self) }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper { FileWrapper(regularFileWithContents: Data(text.utf8)) }
}

/// DataTab.jsx's encrypted export and restore, and the import drawer that a file from another app goes
/// through too. Masked passphrase, asked twice on export, strength checked on EXPORT only; REPLACE (and
/// so any encrypted restore) is absent under decoy. Hosted on the Data screen; its rows set `s`.
struct BackupFlowHost: ViewModifier {
    @ObservedObject var s: BackupState
    let vault: CoercionSafeStore.VaultState
    let isDecoy: Bool
    let onReplaceVault: (CoercionSafeStore.VaultState) -> Void
    let onPing: (String) -> Void

    func body(content: Content) -> some View {
        content
        .fileExporter(isPresented: Binding(get: { s.exporting != nil }, set: { if !$0 { s.exporting = nil } }), document: s.exporting,
                      contentType: s.exportingPlain ? .json : .plainText,
                      defaultFilename: s.exportingPlain ? BackupFlow.plainExportFileName(DateCore.todayISO()) : BackupFlow.exportFileName(DateCore.todayISO())) { result in
            let plain = s.exportingPlain
            if case .success = result {
                var v = vault; v.lastExportMillis = Int64(Date().timeIntervalSince1970 * 1000); onReplaceVault(v)
                onPing(plain ? "dataTab.backup.pingReady" : "dataTab.encrypted.pingReady")
            } else { onPing(plain ? "dataTab.backup.pingSaveError" : "dataTab.encrypted.pingEncryptError") }
            s.exporting = nil
        }
        .fileImporter(isPresented: $s.importing, allowedContentTypes: [.plainText, .json, .commaSeparatedText, .data]) { result in
            guard case .success(let url) = result else { return }
            let scoped = url.startAccessingSecurityScopedResource()
            defer { if scoped { url.stopAccessingSecurityScopedResource() } }
            guard let text = try? String(contentsOf: url, encoding: .utf8) else {
                onPing(s.importKind == .backup ? "dataTab.backup.pingUnreadable" : "dataTab.foreign.pingUnreadable"); return
            }
            picked(text)
        }
        // ONE drawer for the passphrase, the import and the replace question (9af49f2): going from the import
        // drawer to its replace question changes what the drawer shows instead of closing one cover while
        // opening another, which UIKit can refuse.
        .pwaDrawer(isPresented: Binding(get: { s.askExport || s.askPlain || s.picked != nil || s.confirmReplace != nil },
                                        set: { if !$0 { s.askExport = false; s.askPlain = false; s.picked = nil; s.confirmReplace = nil } })) { drawer }
    }

    private func picked(_ text: String) {
        switch s.importKind {
        case .backup:
            // DataTab.jsx importBackup: an encrypted file under decoy is «unreadable», as the PWA says it,
            // because an encrypted restore is a REPLACE and replace is absent under decoy.
            switch BackupFlow.classify(text, state: vault) {
            case .notDashtan: onPing("dataTab.backup.pingNotDashtan")
            case .unreadable: onPing("dataTab.backup.pingUnreadable")
            case .encrypted where isDecoy: onPing("dataTab.backup.pingUnreadable")
            case let p: s.pass1 = ""; s.pass2 = ""; s.errKey = nil; s.picked = p
            }
        case .foreign(let label):
            let p = BackupFlow.classifyForeign(text, label: label, state: vault)
            if case .notDashtan = p { onPing("dataTab.foreign.pingUnrecognized") } else { s.picked = p }
        }
    }

    /// What the one drawer shows: the replace question, else the export passphrase, else the picked file.
    @ViewBuilder private var drawer: some View {
        if s.confirmReplace != nil {
            let warning = s.restoreIsNewer ? tr("dataTab.importDrawer.newerVersion") + " " : ""
            ConfirmDrawer(question: ConfirmQuestion(message: warning + tr(s.confirmReplaceKey), confirmLabel: tr("dataTab.importDrawer.replaceButton"),
                                                    cancelLabel: tr("dataTab.passphrase.cancel"), destructive: true),
                          onConfirm: { let go = s.confirmReplace; s.confirmReplace = nil; go?() }, onCancel: { s.confirmReplace = nil })
        } else if s.askPlain {
            // DataTab.exportBackup: the plaintext warning before the file; «بله» / «انصراف» as the PWA's ConfirmDialog.
            ConfirmDrawer(question: ConfirmQuestion(message: tr("dataTab.backup.confirmPlaintext"), confirmLabel: tr("confirmDialog.button.confirm"),
                                                    cancelLabel: tr("confirmDialog.button.cancel"), destructive: false),
                          onConfirm: { startPlainExport() }, onCancel: { s.askPlain = false })
        } else if s.askExport {
            PassphraseDrawer(s: s, export: true, onCancel: { s.askExport = false }) { pass in startExport(pass) }
        } else {
            switch s.picked {
            case .plain(let backup, let fileDays, let haveDays, let newDays, let overlap, let foreign):
                ImportDrawer(fileDays: fileDays, haveDays: haveDays, newDays: newDays, overlap: overlap, foreign: foreign,
                             fromNewerVersion: PwaBackupCodec.isFromNewerVersion(backup), isDecoy: isDecoy,
                             onMerge: { apply(backup, .merge, encrypted: false) },
                             onReplace: { s.picked = nil; s.restoreIsNewer = false; s.confirmReplaceKey = "dataTab.importDrawer.replaceConfirm"; s.confirmReplace = { apply(backup, .replace, encrypted: false) } },
                             onCancel: { s.picked = nil })
            case .encrypted(let text):
                PassphraseDrawer(s: s, export: false, onCancel: { s.picked = nil }) { pass in startRestore(text, pass) }
            default: EmptyView()
            }
        }
    }

    /// The PWA backup document. Attachments added on this device live in files; the backup carries them as data URLs.
    /// Under decoy it is the decoy view's document.
    nonisolated private static func exportDocument(_ state: CoercionSafeStore.VaultState, isDecoy: Bool) -> [String: JSONValue] {
        var withFiles = state
        withFiles.backupPassthroughJson = AttachmentModel.forExport(state.backupPassthroughJson, NativeVaultPersistence.attachmentFiles)
        return PwaBackupCodec.toDocument(withFiles, PwaBackupCodec.DocumentOptions(isDecoy: isDecoy, exportedIso: ISO8601DateFormatter().string(from: Date())))
    }

    private func startPlainExport() {
        let state = vault, decoy = isDecoy
        s.askPlain = false; s.busy = true
        Task {
            let text = await Task.detached { JSONValue.object(Self.exportDocument(state, isDecoy: decoy)).encoded() }.value
            s.busy = false
            s.exportingPlain = true; s.exporting = BackupTextFile(text: text)
        }
    }

    private func startExport(_ pass: String) {
        let state = vault, decoy = isDecoy
        s.askExport = false; s.busy = true
        Task {
            let blob = await Task.detached { try? PwaBackupCodec.encryptedExport(Self.exportDocument(state, isDecoy: decoy), passphrase: pass) }.value
            s.busy = false
            if let b = blob { s.exportingPlain = false; s.exporting = BackupTextFile(text: b) } else { onPing("dataTab.encrypted.pingEncryptError") }
        }
    }

    private func apply(_ backup: [String: JSONValue], _ mode: PwaBackupCodec.ImportMode, encrypted: Bool) {
        let r = PwaBackupCodec.applyImport(PwaBackupCodec.ImportRequest(state: vault, backup: backup, mode: mode, isDecoy: isDecoy, nowMillis: Int64(Date().timeIntervalSince1970 * 1000)))
        if case .applied(let s) = r {
            // A replace swaps the attachment metadata for the backup's: delete the files it no longer points at.
            let files = NativeVaultPersistence.attachmentFiles
            for id in AttachmentModel.filesOrphanedBy(vault.backupPassthroughJson, s.backupPassthroughJson) { files.delete(id) }
            onReplaceVault(s); onPing(BackupFlow.importDoneKey(s, mode: mode, encrypted: encrypted))
        }
        s.picked = nil
    }

    private func startRestore(_ text: String, _ pass: String) {
        s.busy = true
        Task {
            let r = await Task.detached { BackupFlow.openEncrypted(text, passphrase: pass) }.value
            s.busy = false; s.picked = nil
            switch r {
            case .failed(let key): onPing(key)
            case .ready(let backup): s.restoreIsNewer = PwaBackupCodec.isFromNewerVersion(backup); s.confirmReplaceKey = "dataTab.encrypted.confirmReplace"; s.confirmReplace = { apply(backup, .replace, encrypted: true) }
            }
        }
    }
}

/// DataTab's import drawer (.drawer): what the file holds, the other app's report in its grey box, merge always
/// (a bare .btn), the overlap note, replace never under decoy (.btn-ghost in --warning), cancel. Twin of
/// DataBackup.kt's ImportDrawer (9af49f2).
private struct ImportDrawer: View {
    let fileDays: Int
    let haveDays: Int
    let newDays: Int
    let overlap: Int
    let foreign: DataTabModel.Foreign?
    /// Written by a newer app version: warn before importing (PWA 2026-12-23, E12).
    let fromNewerVersion: Bool
    let isDecoy: Bool
    let onMerge: () -> Void
    let onReplace: () -> Void
    let onCancel: () -> Void
    @Environment(\.dashtanColors) private var c

    var body: some View {
        PwaDrawer(ariaLabel: tr("dataTab.importDrawer.title"), onDismiss: onCancel) {
            DrawerTitle(text: tr("dataTab.importDrawer.title"))
            DrawerSub(text: (foreign?.header ?? "") + tr("dataTab.importDrawer.fileContains", ["count": fileDays])
                      + tr("dataTab.importDrawer.currentlyHave", ["count": haveDays]))
            if fromNewerVersion {
                Text(tr("dataTab.importDrawer.newerVersion")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.signal).cssLine(DashtanDimens.fsSm, 1.9)
                    .frame(maxWidth: .infinity, alignment: .leading).padding(.bottom, 14)
            }
            if let lines = foreign?.lines, !lines.isEmpty {
                // The report box: --surface-2, a --line edge, 8pt corners, 12/10 padding (+ the 1pt border), 12pt dim at 1.9.
                let box = RoundedRectangle(cornerRadius: 8)
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(lines, id: \.self) { line in
                        Text(line).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).cssLine(DashtanDimens.fsSm, 1.9)
                    }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 13).padding(.vertical, 11)
                .background(c.surface2, in: box).overlay(box.stroke(c.line, lineWidth: 1))
                .padding(.bottom, 14)
            }
            PwaButton(label: tr("dataTab.importDrawer.mergeButton", ["count": newDays]), icon: nil, kind: .plain, action: onMerge)
                .padding(.bottom, 10)
            if overlap > 0 {
                // 12pt dim at 1.7, centred, 14 below.
                Text(tr("dataTab.importDrawer.overlapNote", ["count": overlap])).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
                    .cssLine(DashtanDimens.fsSm, 1.7).multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity).padding(.bottom, 14)
            }
            if !isDecoy {
                PwaButton(label: tr("dataTab.importDrawer.replaceButton"), icon: nil, kind: .ghost, ink: c.signal, action: onReplace)
                    .padding(.bottom, 10)
            }
            PwaButton(label: tr("dataTab.importDrawer.cancelButton"), icon: nil, kind: .ghost, action: onCancel)
        }
    }
}

/// DataTab's PassphraseDialog (.drawer): masked .field inputs written left to right, no reveal toggle, asked twice
/// on export, the rule shown up front and replaced by the error in --warning. Same order of checks as the PWA
/// (BackupFlow.checkPassphraseForm): an empty field does nothing, then the mismatch, then the strength rule.
struct PassphraseDrawer: View {
    @ObservedObject var s: BackupState
    let export: Bool
    let onCancel: () -> Void
    let onSubmit: (String) -> Void
    @Environment(\.dashtanColors) private var c

    private func submit() {
        switch BackupFlow.checkPassphraseForm(export: export, first: s.pass1, second: s.pass2) {
        case .incomplete: break
        case .invalid(let key): s.errKey = key
        case .ready: onSubmit(s.pass1)
        }
    }

    var body: some View {
        let title = tr(export ? "dataTab.passphrase.exportTitle" : "dataTab.passphrase.restoreTitle")
        PwaDrawer(ariaLabel: title, onDismiss: onCancel) {
            DrawerTitle(text: title)
            DrawerSub(text: tr(export ? "dataTab.passphrase.exportDesc" : "dataTab.passphrase.restoreDesc"))
            PinField(text: Binding(get: { s.pass1 }, set: { s.pass1 = $0; s.errKey = nil }), placeholder: tr("dataTab.passphrase.placeholder"),
                     keypad: .text, ariaLabel: tr("dataTab.passphrase.fieldAria"), onDone: { if !export { submit() } })
                .padding(.bottom, 10)
            if export {
                PinField(text: Binding(get: { s.pass2 }, set: { s.pass2 = $0; s.errKey = nil }), placeholder: tr("dataTab.passphrase.repeatPlaceholder"),
                         keypad: .text, ariaLabel: tr("dataTab.passphrase.repeatAria"), onDone: submit)
                    .padding(.bottom, 10)
            }
            Text(tr(s.errKey ?? (export ? "dataTab.passphrase.rule" : "dataTab.passphrase.restoreHint")))
                .font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(s.errKey != nil ? c.signal : c.textDim)
                .frame(maxWidth: .infinity, alignment: .leading).padding(.bottom, 14)
            PwaButton(label: tr(export ? "dataTab.passphrase.exportAction" : "dataTab.encrypted.restoreButton"), icon: nil, kind: .plain,
                      enabled: !s.busy, action: submit)
                .padding(.bottom, 10)
            PwaButton(label: tr("dataTab.passphrase.cancel"), icon: nil, kind: .ghost, action: onCancel)
        }
    }
}
