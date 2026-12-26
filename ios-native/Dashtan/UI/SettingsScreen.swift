import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

/// View-local state (no `@State`: see ios-native/AGENTS.md, CommandLineTools builds).
@MainActor final class SettingsViewState: ObservableObject {
    @Published var open: String? = nil
    @Published var confirmPrevent = false
    @Published var confirmRestart = false
    // Lock
    @Published var lockMode: String? = nil // nil | set | off | decoySet
    @Published var p1 = ""
    @Published var p2 = ""
    @Published var busy = false
    @Published var confirmEnable = false
    @Published var confirmRemoveDecoy = false
    func resetLock() { lockMode = nil; p1 = ""; p2 = "" }
}

/// Settings, to the PWA's frames (src/tabs/Settings.jsx + index.css .settings-page): in-place choices
/// first (language, calendar, theme, optional tabs), then the rows that open (profile, this device's
/// data, app lock). Profile and lock are ABSENT under decoy: the profile there is DECOY_PROFILE and writing
/// it back would overwrite her real one; the lock section's own copy promises the decoy option is hidden.
/// The rules live in `SettingsModel`, `ProfileEditModel` and `LockModel`. Twin of android-native's
/// `ui/SettingsScreen.kt` (which also has the home-screen widget row; iOS has no widget target).
struct SettingsScreenView: View {
    @ObservedObject var navigationState: AppNavigationState
    let analysis: AnalyzeResult
    @StateObject private var s = SettingsViewState()
    @Environment(\.dashtanColors) private var c

    private var v: CoercionSafeStore.VaultState { navigationState.vaultState }
    private var isDecoy: Bool { navigationState.isDecoyMode }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                // .settings-page-title (2026-12-25): --fs-lg 800, -.3px, margin 4 2 18 (the stack's 14 plus 4 below).
                Text(tr("settings.page.title")).font(.dashtan(DashtanDimens.fsLg, .heavy)).tracking(-0.3).foregroundStyle(c.text)
                    .padding(.top, 12).padding(.bottom, 4)
                SettingsDisclosure(icon: nil, label: tr("settings.language.label"), value: SettingsModel.nativeName(navigationState.catalog, navigationState.locale),
                                   open: binding("language"), blackWhenOpen: true) { languageBody }
                SettingsCard {
                    SettingsChoiceRow {
                        SettingsRowHead(icon: "menu_board", label: tr("settings.calendar.label"))
                    } control: {
                        SettingsCalToggle(ids: SettingsModel.calSystems, selected: SettingsModel.shownCalSystem(v.displayPrefs.calSystem),
                                          label: { SettingsModel.calSystemLabel($0) }) { id in
                            var next = v; next.displayPrefs.calSystem = id; navigationState.updateVaultState(next)
                        }
                    }
                }
                SettingsCard {
                    SettingsChoiceRow {
                        SettingsRowHead(icon: "brush", label: tr("settings.theme.label"))
                    } control: {
                        SettingsGlyphToggle(ids: ["light", "dark"], selected: navigationState.theme,
                                            icon: { $0 == "light" ? "lamp_on" : "lamp_off" },
                                            aria: { $0 == "light" ? tr("settings.theme.lightAriaLabel") : tr("settings.theme.darkAriaLabel") }) {
                            navigationState.setDisplayPrefs(theme: $0)
                        }
                    }
                }
                // Absent under decoy: the row itself would tell whoever holds the phone that she hid the app.
                if LauncherIconModel.isShown(isDecoy: isDecoy) { LauncherIconRow() }
                // Row E1 (Android's WidgetRow): the one setting that writes cycle text outside the app, default OFF;
                // its description is the consent and names the discreet widget as the alternative.
                SettingsCard {
                    SettingsRowHead(icon: nil, label: tr("settings.widget.label"))
                    SettingsHint(text: tr("settings.widget.desc"))
                    SettingsCalToggle(ids: ["on", "off"], selected: v.widgetDetail ? "on" : "off",
                                      label: { tr($0 == "on" ? "settings.widget.on" : "settings.widget.off") }) { id in
                        var next = v; next.widgetDetail = id == "on"; navigationState.updateVaultState(next)
                    }
                }
                tabsCard
                // «پروفایل من» opens as its own page (D2, 2026-12-04), as ProfileSettings.jsx and Android's ProfileScreen
                // do: a head with ×, the body in a card. Absent under decoy, page and row alike.
                if !isDecoy {
                    SettingsCard {
                        Button { s.open = "profile" } label: {
                            HStack {
                                SettingsRowHead(icon: "smile", label: tr("settings.profileRow.label"), value: SettingsModel.profileRowDesc(v.profile))
                                Spacer()
                                DIcon(name: "chevron_left", size: 20).foregroundStyle(c.text).pointing(.end)
                            }
                            .frame(minHeight: 44).contentShape(Rectangle())
                        }
                        .buttonStyle(.plain).accessibilityLabel(tr("settings.profileRow.label"))
                    }
                }
                SettingsDisclosure(icon: "phone", label: tr("dataTab.overview.title"), value: tr("dataTab.overview.subtitle", ["count": analysis.loggedCount]), open: binding("device")) {
                    deviceBody
                }
                // Notifications open IN PLACE, as in Settings.jsx (2026-09-23).
                SettingsDisclosure(icon: "notification", label: tr("settings.notifRow.label"), value: nil, open: binding("notif")) {
                    SettingsNotifBody(navigationState: navigationState)
                }
                if LockModel.canManage(isDecoy: isDecoy) {
                    SettingsDisclosure(icon: "lock_circle", label: tr("settings.lockRow.label"),
                                       value: tr(LockModel.isLockOn(v) ? "settings.lockRow.active" : "settings.lockRow.inactive"), open: binding("lock")) {
                        SettingsLockBody(navigationState: navigationState, s: s)
                    }
                }
                // «پشتیبان خودکار ماهانه» (2026-12-18): absent under decoy, as the lock row.
                if AutoBackup.canOffer(isDecoy: isDecoy) {
                    let status = AutoBackup.status(v.autoBackup, calSystem: v.displayPrefs.calSystem)
                    SettingsDisclosure(icon: "refresh_down", label: tr("settings.autoBackup.title"), value: status.isEmpty ? nil : status,
                                       open: binding("autobackup")) {
                        AutoBackupSettingsBody(navigationState: navigationState)
                    }
                }
                SettingsCard {
                    NavigationLink { PrivacyScreenView() } label: {
                        HStack {
                            SettingsRowHead(icon: "shield_tick", label: tr("settings.privacyRow.label"))
                            Spacer()
                            DIcon(name: "chevron_left", size: 20).foregroundStyle(c.text).pointing(.end)
                        }
                        .frame(minHeight: 44).contentShape(Rectangle())
                    }
                    .buttonStyle(.plain)
                }
                if PrivacyModel.canRestartOnboarding(isDecoy: isDecoy) {
                    SettingsCard {
                        HStack {
                            SettingsRowHead(icon: "refresh_dashed", label: tr("settings.restartRow.label"))
                            Spacer()
                            Button { s.confirmRestart = true } label: {
                                // .btn-signal draws in the CTA colours since the redesign: ink on light, smoke on dark.
                                Text(tr("settings.restartRow.button")).font(.dashtan(DashtanDimens.fsSm, .medium)).foregroundStyle(c.ctaText)
                                    .padding(.horizontal, 16).padding(.vertical, 10).frame(minHeight: 44).background(c.cta, in: Capsule())
                            }
                            .buttonStyle(.plain)
                        }
                    }
                    // Asked first since 2026-12-23 (P7): the new answers replace her profile, goal and method.
                    .pwaDrawer(isPresented: $s.confirmRestart) {
                        ConfirmDrawer(question: ConfirmQuestion(message: tr("settings.restartRow.confirm"), confirmLabel: tr("settings.restartRow.button"),
                                                                cancelLabel: tr("confirmDialog.button.cancel"), destructive: false),
                                      onConfirm: { s.confirmRestart = false; navigationState.restartOnboarding() },
                                      onCancel: { s.confirmRestart = false })
                    }
                }
                Color.clear.frame(height: navClearance)
            }
            .padding(.horizontal, DashtanDimens.gutter)
        }
        // `.settings-white`: white in light, warm #1A150E in dark (Android's PageSurface.Settings).
        .background(c.settingsPage)
        // The fast log's «تکمیل پروفایل من» arrives with the profile card asked for: open it, once. For the profile
        // that is the page below, pushed as soon as Settings appears.
        .onAppear { if let card = navigationState.settingsOpenCard { s.open = card; navigationState.settingsOpenCard = nil } }
        .navigationDestination(isPresented: Binding(get: { s.open == "profile" && !isDecoy },
                                                    set: { if !$0, s.open == "profile" { s.open = nil } })) {
            ProfilePageView(navigationState: navigationState, s: s)
        }
    }

    private func binding(_ id: String) -> Binding<Bool> { Binding(get: { s.open == id }, set: { s.open = $0 ? id : nil }) }

    /// Each language named in ITSELF (Settings.jsx LANGUAGE_LABELS), so a reader who cannot read the current
    /// interface still finds hers; the list stays open after a switch so a stray tap is undone in one.
    @ViewBuilder private var languageBody: some View {
        let current = I18n.baseLanguage(navigationState.locale)
        let catalog = navigationState.catalog
        VStack(spacing: 0) { // .settings-lang-list: options touch, no gap between them
            ForEach(I18n.shipped, id: \.self) { l in
                let on = l == current
                LangOption(nativeName: SettingsModel.nativeName(catalog, l), localName: SettingsModel.localName(catalog, l), on: on) {
                    if !on { navigationState.setDisplayPrefs(locale: l) }
                }
            }
        }
    }

    private var tabsCard: some View {
        let chosen = navigationState.enabledOptionalTabs
        // Settings.jsx capBinds (2026-11-03): the count line shows only while the pool is larger than the cap.
        let capBinds = EnabledTabs.optional.count > EnabledTabs.max
        let atLimit = capBinds && chosen.count >= EnabledTabs.max
        return SettingsCard {
            SettingsRowHead(icon: nil, label: tr("settings.tabs.label"))
            SettingsHint(text: tr("settings.tabs.desc", ["max": EnabledTabs.max]))
            if capBinds {
                Text(atLimit ? tr("settings.tabs.countFull", ["max": EnabledTabs.max]) : tr("settings.tabs.count", ["n": chosen.count, "max": EnabledTabs.max]))
                    .font(.dashtan(DashtanDimens.fsSm, .bold)).foregroundStyle(c.text)
            }
            ForEach(EnabledTabs.optional, id: \.self) { id in
                let on = chosen.contains(id)
                let blocked = !on && atLimit
                HStack(alignment: .center) {
                    VStack(alignment: .leading, spacing: 4) {
                        HStack(spacing: 6) {
                            Text(SettingsModel.tabLabel(id)).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(blocked ? c.textDim : c.text)
                            DIcon(name: SettingsModel.tabIcons[id] ?? "game", size: 17).foregroundStyle(c.text)
                        }
                        SettingsHint(text: SettingsModel.tabDesc(id))
                    }
                    Spacer()
                    CssToggle(on: on, label: SettingsModel.tabLabel(id), colors: .settingsPage(c), enabled: !blocked) { _ in navigationState.toggleOptionalTab(id) }
                }
                .padding(.top, 4)
            }
        }
    }

    @ViewBuilder private var deviceBody: some View {
        let a = analysis
        SettingsKV(k: tr("dataTab.overview.loggedDaysLabel"), v: tr("dataTab.overview.loggedDaysValue", ["count": a.loggedCount]))
        SettingsKV(k: tr("dataTab.overview.periodsLabel"), v: LocaleDigits.toLocaleDigits(a.hasData ? a.periodsCount : 0, locale: I18n.locale))
        SettingsKV(k: tr("dataTab.overview.cycleLengthLabel"), v: tr("dataTab.overview.cycleLengthValue", ["count": a.cycleLength]))
        SettingsKV(k: tr("dataTab.overview.regularityLabel"), v: a.hasData ? SettingsModel.regularityLabel(a.regularity) : "—")
        SettingsHint(text: tr("dataTab.overview.footer"))
    }
}

// MARK: - «پروفایل من» (ProfileSettings.jsx: life stage, intents, goal, DRSP)

/// ProfileSettings.jsx as a page (D2, 2026-12-04; Android's `ProfileScreen`): the head (title and ×), then the body in
/// one card, on the page palette.
private struct ProfilePageView: View {
    @ObservedObject var navigationState: AppNavigationState
    @ObservedObject var s: SettingsViewState
    @Environment(\.dashtanColors) private var c
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                HStack(spacing: 8) {
                    Text(tr("profileSettings.header.title")).font(.dashtan(DashtanDimens.fsLg, .heavy)).foregroundStyle(c.text)
                        .accessibilityAddTraits(.isHeader)
                    Spacer(minLength: 8)
                    Button { dismiss() } label: { Text(verbatim: "×").font(.dashtan(22)).foregroundStyle(c.text).frame(width: 44, height: 44) }
                        .buttonStyle(.plain).accessibilityLabel(tr("profileSettings.header.closeAriaLabel"))
                }
                .padding(.top, 8)
                SettingsCard { SettingsProfileBody(navigationState: navigationState, s: s) }
                Color.clear.frame(height: navClearance)
            }
            .padding(.horizontal, DashtanDimens.gutter)
        }
        .background(c.cream)
        #if os(iOS)
        .toolbar(.hidden, for: .navigationBar)
        #endif
    }
}

private struct SettingsProfileBody: View {
    @ObservedObject var navigationState: AppNavigationState
    @ObservedObject var s: SettingsViewState
    @Environment(\.dashtanColors) private var c

    private var v: CoercionSafeStore.VaultState { navigationState.vaultState }
    private func apply(_ r: ProfileEditModel.Result) {
        navigationState.updateVaultState(r.state)
        if let k = r.pingKey { navigationState.ping(k) }
    }

    var body: some View {
        let today = DateCore.todayISO()
        let intents = v.profile?.intents ?? []
        SettingsHint(text: tr("profileSettings.header.intro"))
        SettingsRowHead(icon: nil, label: tr("profileSettings.lifeStage.label"))
        SettingsHint(text: tr("profileSettings.lifeStage.desc"))
        ForEach(ForecastAndProfile.LIFE_STAGE_OPTIONS, id: \.id) { o in
            let on = v.profile?.lifeStage == o.id
            Button { if !on { apply(ProfileEditModel.setLifeStage(v, o.id, today: today)) } } label: {
                HStack {
                    Text(tr(o.labelKey)).font(.dashtan(DashtanDimens.fsBase)).foregroundStyle(c.text)
                    Spacer()
                    if on { DIcon(name: "check", size: 18).foregroundStyle(c.signalText) }
                }
                .padding(.horizontal, 16).frame(minHeight: 48)
                .overlay(RoundedRectangle(cornerRadius: 14).stroke(on ? c.signal : c.line, lineWidth: 1))
            }
            .buttonStyle(.plain)
        }
        // ProfileSettings.jsx: the first-period row, read-only, only for the menarche stage. The year is shown
        // as a number so it takes her digits (menarcheApprox is 'YYYY-MM').
        if v.profile?.lifeStage == "menarche" {
            VStack(alignment: .leading, spacing: 4) {
                Text(tr("profileSettings.menarche.label")).font(.dashtan(DashtanDimens.fsBase, .medium)).foregroundStyle(c.text)
                SettingsHint(text: ProfileEditModel.menarcheRowText(v.profile))
            }
            .padding(.vertical, 14)
        }
        SettingsPostpartumBlock(navigationState: navigationState)
        if MrsArchive.rowVisible(perimenopauseFlag: v.perimenopauseFlag, MrsArchive.read(v.backupPassthroughJson)) {
            NavigationLink { MrsScreenView(navigationState: navigationState) } label: {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(tr("profileSettings.mrs.label")).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text)
                        SettingsHint(text: tr("profileSettings.mrs.desc"))
                    }
                    Spacer()
                    DIcon(name: "chevron_left", size: 20).foregroundStyle(c.text).pointing(.end)
                }
                .frame(minHeight: 44).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
        }
        SettingsContraceptionBlock(navigationState: navigationState)
        SettingsRowHead(icon: nil, label: tr("profileSettings.intents.label"))
        SettingsHint(text: tr("profileSettings.intents.desc"))
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 8), GridItem(.flexible(), spacing: 8)], spacing: 8) {
            ForEach(ForecastAndProfile.INTENT_OPTIONS, id: \.id) { o in
                let on = intents.contains(o.id)
                Button { apply(ProfileEditModel.setIntents(v, ForecastAndProfile.toggleIntent(intents, o.id), today: today)) } label: {
                    Text(tr(o.labelKey)).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(on ? .white : c.text)
                        .multilineTextAlignment(.center).padding(.horizontal, 10).padding(.vertical, 10).frame(maxWidth: .infinity, minHeight: 44)
                        .background(on ? c.signal : c.surface2, in: RoundedRectangle(cornerRadius: 22))
                }
                .buttonStyle(.plain)
            }
        }
        if ProfileEditModel.showAvoidHint(intents, trackingGoal: v.trackingGoal) {
            SettingsHint(text: tr("profileSettings.intents.avoidFamHint"), color: c.text)
        }
        SettingsRowHead(icon: nil, label: tr("profileSettings.goal.label"))
        SettingsHint(text: tr("profileSettings.goal.desc"))
        FullWidthSegmented(ids: ProfileEditModel.goals, selected: v.trackingGoal, label: { SettingsModel.goalLabel($0) }) { g in
            if ProfileEditModel.needsPreventConfirm(current: v.trackingGoal, next: g) { s.confirmPrevent = true }
            else { apply(ProfileEditModel.setGoal(v, g, today: today)) }
        }
        // §11.5: the FAM warning survives into the profile editor, in the same reviewed words as onboarding.
        .pwaDrawer(isPresented: $s.confirmPrevent) {
            ConfirmDrawer(question: ConfirmQuestion(message: "\(tr("onboarding.preventGate.famWarning")) \(tr("profileSettings.goal.preventConfirmQuestion"))",
                                                    confirmLabel: tr("profileSettings.goal.prevent"), cancelLabel: tr("lockSettings.panel.cancelButton"),
                                                    destructive: false),
                          onConfirm: { s.confirmPrevent = false; apply(ProfileEditModel.setGoal(v, "prevent", today: today)) },
                          onCancel: { s.confirmPrevent = false })
        }
        SettingsSymptomBlock(navigationState: navigationState)
        SettingsRowHead(icon: nil, label: tr("profileSettings.drsp.label"))
        let drspOn = v.drspEnabled == true
        SettingsHint(text: tr(drspOn ? "profileSettings.drsp.active" : "profileSettings.drsp.inactive"))
        SettingsPill(label: tr(drspOn ? "profileSettings.drsp.disableAction" : "profileSettings.drsp.enableAction"), primary: !drspOn) {
            var next = v; next.drspEnabled = !drspOn
            navigationState.updateVaultState(next)
            navigationState.ping(drspOn ? "profileSettings.drsp.disabledPing" : "profileSettings.drsp.enabledPing")
        }
    }
}

// MARK: - «بارداری و زایمان» in place (PostpartumSettings.jsx inline)

@MainActor final class PostpartumBlockState: ObservableObject {
    @Published var open = false
    @Published var pendingDate: String? = nil
    @Published var confirmEnd = false
}

/// The pregnancy switch and its explicit end, then a delivery date with breastfeeding and the LAM line.
/// The writes are ProfileEditModel's.
private struct SettingsPostpartumBlock: View {
    @ObservedObject var navigationState: AppNavigationState
    @StateObject private var st = PostpartumBlockState()
    @Environment(\.dashtanColors) private var c

    private var v: CoercionSafeStore.VaultState { navigationState.vaultState }
    private func date(_ iso: String) -> String { DateText.format(iso, calSystem: v.displayPrefs.calSystem, withYear: true) }
    private func label(_ text: String) -> some View { Text(text).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text) }

    var body: some View {
        let today = DateCore.todayISO()
        let since = v.postpartum?.since
        let desc = since.map { tr("profileSettings.postpartum.deliveryDate", ["date": date($0)]) }
            ?? (v.pregnantSince != nil ? tr("profileSettings.postpartum.pregnantStatus") : tr("profileSettings.postpartum.unrecorded"))
        Button { st.open.toggle(); st.pendingDate = since } label: {
            HStack {
                VStack(alignment: .leading, spacing: 2) { label(tr("profileSettings.postpartum.label")); SettingsHint(text: desc) }
                Spacer()
                DIcon(name: "chevron_down", size: 18).foregroundStyle(c.text).rotationEffect(.degrees(st.open ? 180 : 0))
            }
            .frame(minHeight: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        if st.open {
            if since == nil {
                SettingsNotifRow(label: tr("postpartumSettings.currentlyPregnant.label"), desc: tr("postpartumSettings.currentlyPregnant.desc"),
                                 on: v.pregnantSince != nil) { on in
                    navigationState.updateVaultState(on ? ProfileEditModel.startPregnancy(v, today: today) : ProfileEditModel.pregnancyOff(v, today: today))
                }
                if let since = v.pregnantSince {
                    label(tr("postpartumSettings.fromDate.label")); SettingsHint(text: date(since))
                    SettingsHint(text: tr("postpartumSettings.pregnancyEnd.desc"))
                    if !st.confirmEnd {
                        SettingsPill(label: tr("postpartumSettings.pregnancyEnd.button"), primary: false) { st.confirmEnd = true }
                    } else {
                        HStack(spacing: 8) {
                            SettingsPill(label: tr("postpartumSettings.pregnancyEnd.confirm"), primary: true) {
                                st.confirmEnd = false; navigationState.updateVaultState(ProfileEditModel.pregnancyEnded(v, today: today))
                            }
                            SettingsPill(label: tr("postpartumSettings.pregnancyEnd.cancel"), primary: false) { st.confirmEnd = false }
                        }
                    }
                }
            }
            SettingsHint(text: tr("postpartumSettings.delivery.intro"))
            if let since {
                label(tr("postpartumSettings.delivery.recordedDate")); SettingsHint(text: date(since))
                SettingsNotifRow(label: tr("postpartumSettings.breastfeeding.label"), desc: tr("postpartumSettings.breastfeeding.desc"),
                                 on: v.postpartum?.breastfeeding == true) { navigationState.updateVaultState(ProfileEditModel.setBreastfeeding(v, $0)) }
                // LAM's three published conditions, stated plainly — never phrased as "you're protected".
                if let lam = navigationState.analysis.lamLikelyEffective {
                    label(tr("postpartumSettings.lam.label"))
                    SettingsHint(text: tr(lam ? "postpartumSettings.lam.active" : "postpartumSettings.lam.inactive"))
                }
                SettingsPill(label: tr("postpartumSettings.delivery.clearDate"), primary: false) {
                    st.pendingDate = nil; navigationState.updateVaultState(ProfileEditModel.clearDelivery(v))
                }
            } else {
                DatePickerView(valueIso: st.pendingDate, cal: v.displayPrefs.calSystem) { st.pendingDate = $0 }
                SettingsPill(label: tr("postpartumSettings.delivery.saveDate"), primary: false) {
                    if let d = st.pendingDate { navigationState.updateVaultState(ProfileEditModel.setDelivery(v, date: d)) }
                }
            }
        }
    }
}

// MARK: - «پرسشنامهٔ علائم یائسگی» (MrsSettings.jsx)

@MainActor final class MrsScreenState: ObservableObject {
    @Published var draft: [Int: Int] = [:]
    @Published var showForm: Bool? = nil
}

/// The MRS page: the eleven items by domain, each a 0–4 severity row, submitted only when complete; then
/// her history newest first with each total's change. Reached only from «پروفایل من», absent under decoy;
/// the writes also refuse under decoy, where the archive shown is empty.
struct MrsScreenView: View {
    @ObservedObject var navigationState: AppNavigationState
    @StateObject private var st = MrsScreenState()
    @Environment(\.dismiss) private var dismiss
    @Environment(\.dashtanColors) private var c

    private var list: [MrsArchive.Assessment] { MrsArchive.visible(navigationState.vaultState.backupPassthroughJson, isDecoy: navigationState.isDecoyMode) }
    private func digits(_ n: Int) -> String { LocaleDigits.toLocaleDigits(String(n), locale: I18n.locale) }
    private func save(_ next: [MrsArchive.Assessment]) {
        guard !navigationState.isDecoyMode else { return }
        var v = navigationState.vaultState
        v.backupPassthroughJson = MrsArchive.write(v.backupPassthroughJson, next)
        navigationState.updateVaultState(v)
    }

    var body: some View {
        let showForm = st.showForm ?? MrsArchive.formOpensFirst(list)
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                // A .notif-page (Android 99fb433): the `.notif-page-head` with its ×, the top, the intro.
                SubPageHead(title: tr("mrsSettings.header.title"), intro: tr("mrsSettings.header.intro"),
                            closeLabel: tr("mrsSettings.header.closeAriaLabel")) { dismiss() }
                    .padding(.bottom, -12)
                if !showForm {
                    SettingsPill(label: tr("mrsSettings.form.newAssessment"), primary: true) { st.draft = [:]; st.showForm = true }
                } else {
                    form
                }
                history
            }
            .padding(.horizontal, DashtanDimens.gutter).padding(.bottom, 120)
        }
        // `.notif-page`: the cream page palette; the page draws its own head, so no navigation bar.
        .background(c.cream)
        #if os(iOS)
        .toolbar(.hidden, for: .navigationBar)
        #endif
    }

    private var form: some View {
        VStack(alignment: .leading, spacing: 10) {
            ForEach(MrsArchive.domains, id: \.id) { domain in
                Text(tr(domain.labelKey)).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text)
                ForEach(DrspAndMrsEngine.MRS_ITEMS.filter { $0.domain == domain.id }, id: \.n) { item in
                    Text(tr(item.labelKey)).font(.dashtan(DashtanDimens.fsSm, .medium)).foregroundStyle(c.text)
                    SettingsHint(text: tr(item.descKey))
                    HStack(spacing: 4) {
                        ForEach(MrsArchive.severity, id: \.v) { sev in
                            let on = st.draft[item.n] == sev.v
                            Button { st.draft[item.n] = sev.v } label: {
                                VStack(spacing: 2) {
                                    Text(digits(sev.v)).font(.dashtan(DashtanDimens.fsBase, .bold))
                                    Text(tr(sev.labelKey)).font(.dashtan(10)).lineLimit(1).minimumScaleFactor(0.7)
                                }
                                .foregroundStyle(on ? Color.white : c.text)
                                .frame(maxWidth: .infinity, minHeight: 52)
                                .background(on ? c.signal : c.surface2, in: RoundedRectangle(cornerRadius: 10))
                            }
                            .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
                        }
                    }
                }
            }
            SettingsHint(text: tr("mrsSettings.form.answeredCount", ["answered": digits(st.draft.count), "total": digits(DrspAndMrsEngine.MRS_ITEMS.count)]))
            let complete = MrsArchive.isComplete(st.draft)
            SettingsPill(label: tr("mrsSettings.form.submit"), primary: complete, enabled: complete) {
                let now = Int64(Date().timeIntervalSince1970 * 1000)
                save(MrsArchive.added(list, .init(draft: st.draft, today: DateCore.todayISO(), id: MrsArchive.newId(now: now), now: now)))
                st.draft = [:]; st.showForm = false
            }
        }
        .padding(16).overlay(RoundedRectangle(cornerRadius: 17).stroke(c.line, lineWidth: 1))
    }

    @ViewBuilder private var history: some View {
        let rows = MrsArchive.history(list)
        if !rows.isEmpty {
            Text(tr("mrsSettings.history.title")).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text)
        }
        ForEach(rows, id: \.assessment.id) { row in
            let s = row.assessment.score
            let delta = row.delta.map { d in d == 0 ? tr("mrsSettings.delta.noChange")
                : d > 0 ? tr("mrsSettings.delta.increase", ["delta": digits(d)]) : tr("mrsSettings.delta.decrease", ["delta": digits(d)]) } ?? ""
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(tr("mrsSettings.history.totalScore", ["date": DateText.format(row.assessment.date, calSystem: navigationState.vaultState.displayPrefs.calSystem, withYear: true),
                                                               "score": digits(s.total)]))
                        .font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text)
                    SettingsHint(text: tr("mrsSettings.history.scoreBreakdown", ["somatic": digits(s.somatic), "psychological": digits(s.psychological), "urogenital": digits(s.urogenital)]) + delta)
                }
                Spacer()
                Button { save(MrsArchive.removed(list, id: row.assessment.id)) } label: {
                    Text("×").font(.dashtan(18)).foregroundStyle(c.text).frame(width: 44, height: 44)
                }
                .buttonStyle(.plain).accessibilityLabel(tr("mrsSettings.history.deleteAriaLabel"))
            }
        }
    }
}

// MARK: - The contraception card (components.jsx ContraceptionControl + ProfileSettings.jsx's footnote)

/// Tapping a method means using / renewing it as of today and never clears by re-tap; stopping is its own
/// button. The missed-dose chip shows only for a dosed method (hasMissableDose is a WHITELIST) and keys its
/// pressed state off the MANUAL flag, so an auto-derived late injectable cannot render as a dead button.
private struct SettingsContraceptionBlock: View {
    @ObservedObject var navigationState: AppNavigationState
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let v = navigationState.vaultState
        let a = navigationState.analysis
        let today = DateCore.todayISO()
        let active = ProfileEditModel.activeMethod(v)
        HStack {
            Text(tr("contraception.card.sectionTitle")).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text)
            Spacer()
            DIcon(name: "pill", size: 15).foregroundStyle(c.text)
        }
        LazyVGrid(columns: [GridItem(.flexible(), spacing: 6), GridItem(.flexible(), spacing: 6)], spacing: 6) {
            ForEach(navigationState.catalog?.contraceptionMethods ?? [], id: \.id) { m in
                let on = m.id == active
                Button { navigationState.updateVaultState(ProfileEditModel.setContraception(v, m.id, today: today)) } label: {
                    Text(tr(m.labelKey)).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(on ? Color.white : c.text)
                        .multilineTextAlignment(.center).padding(.horizontal, 10)
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .background(on ? c.signal : c.surface2, in: Capsule())
                }
                .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        .accessibilityElement(children: .contain).accessibilityLabel(tr("contraception.card.groupAriaLabel"))
        SettingsHint(text: tr(ProfileEditModel.contraceptionStatusKey(v)))
        // Between the status line and «قطعش کردم», as ContraceptionControl places it; keyed like its React `key`.
        if let m = active, let since = v.contraceptionState?.since, !navigationState.isDecoyMode {
            ContraceptionSinceEditor(navigationState: navigationState, since: since).id(m + since)
        }
        if active != nil {
            SettingsPill(label: tr("contraception.card.stopButton"), primary: false) {
                navigationState.updateVaultState(ProfileEditModel.stopContraception(v, today: today))
            }
        }
        if a.justStoppedContraception { SettingsHint(text: tr("contraception.card.justStoppedNote"), color: c.text) }
        if let m = active, CycleEngine.hasMissableDose(m) {
            SettingsPill(label: tr(a.missedDoseManuallyActive ? "contraception.missedDose.cancelButton" : "contraception.missedDose.toggleButton"),
                         primary: a.missedDoseManuallyActive) { navigationState.toggleMissedDose() }
            if a.missedDoseActive { SettingsHint(text: tr("contraception.missedDose.activeNote"), color: c.text) }
            // Which rule applies depends on WHICH pill, which the app does not know: the answer is the article
            // that asks, not a sentence here that would be wrong for some women (ContraceptionControl, 2026-11-01).
            if let open = navigationState.wikiOpener, WikiMoments.showsMissedPillLink(missedDoseActive: a.missedDoseActive, isDecoy: navigationState.isDecoyMode) {
                SettingsPill(label: tr("wikiMoment.missedPill.link"), primary: false) { open(.article("missed-pill")) }
            }
            if a.missedDoseActive && !a.missedDoseManuallyActive { SettingsHint(text: tr("contraception.missedDose.autoOnlyNote"), color: c.text) }
        }
        SettingsHint(text: tr("profileSettings.contraception.crossRefNote"))
    }
}

/// View-local state for the start-date editor (no `@State`: see ios-native/AGENTS.md).
@MainActor private final class ContraceptionSinceState: ObservableObject {
    @Published var editing = false
    @Published var pending: String? = nil
}

/// ContraceptionSinceEditor (components.jsx, PWA 2026-11-18; Android 2026-11-24): «از {date}» and «تاریخش رو عوض کن»
/// on one line until she asks, so nobody who started today meets a date picker; then the hint, the picker,
/// the two refusals stated while she picks, and «ذخیره» / «انصراف». The write is
/// ProfileEditModel.setContraceptionSince, which refuses again under decoy.
private struct ContraceptionSinceEditor: View {
    @ObservedObject var navigationState: AppNavigationState
    let since: String
    @StateObject private var s = ContraceptionSinceState()
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let v = navigationState.vaultState
        let cal = v.displayPrefs.calSystem
        let today = DateCore.todayISO()
        if !s.editing {
            HStack(spacing: 8) {
                Text(tr("contraception.since.label", ["date": DateText.format(since, calSystem: cal, withYear: true)]))
                    .font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
                Spacer()
                SettingsPill(label: tr("contraception.since.editButton"), primary: false) { s.pending = since; s.editing = true }
            }
        } else {
            let bounds = ContraceptionDates.bounds(v.contraceptionState?.history ?? [], today: today)
            let chosen = s.pending
            let tooLate = chosen.map { $0 > bounds.max } ?? false
            let tooEarly = chosen.map { d in bounds.min.map { d < $0 } ?? false } ?? false
            VStack(alignment: .leading, spacing: 8) {
                SettingsHint(text: tr("contraception.since.editHint"))
                DatePickerView(valueIso: chosen, cal: cal == "gregorian" ? "gregorian" : "jalali") { s.pending = $0 }
                if tooLate { SettingsHint(text: tr("contraception.since.errorFuture"), color: c.text) }
                if tooEarly { SettingsHint(text: tr("contraception.since.errorBeforePrevious"), color: c.text) }
                HStack(spacing: 8) {
                    SettingsPill(label: tr("contraception.since.saveButton"), primary: true, enabled: chosen != nil && !tooLate && !tooEarly) {
                        guard let iso = chosen, let next = ProfileEditModel.setContraceptionSince(v, iso, today: today,
                                                                                                    isDecoy: navigationState.isDecoyMode) else { return }
                        navigationState.updateVaultState(next)
                        s.editing = false
                    }
                    SettingsPill(label: tr("contraception.since.cancelButton"), primary: false) { s.editing = false }
                }
            }
        }
    }
}

// MARK: - «انتخاب علائم قابل ثبت» (SymptomSettings.jsx), in place

@MainActor final class SymptomBlockState: ObservableObject { @Published var open = false }

private struct SettingsSymptomBlock: View {
    @ObservedObject var navigationState: AppNavigationState
    @StateObject private var st = SymptomBlockState()
    @Environment(\.dashtanColors) private var c

    var body: some View {
        if let catalog = navigationState.catalog {
            let enabled = navigationState.vaultState.enabledSymptoms
            let all = catalog.symptoms.all.map(\.id)
            Button { st.open.toggle() } label: {
                HStack {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(tr("profileSettings.symptomSettings.label")).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text)
                        SettingsHint(text: tr("profileSettings.symptomSettings.desc"))
                    }
                    Spacer()
                    DIcon(name: "chevron_down", size: 18).foregroundStyle(c.text).rotationEffect(.degrees(st.open ? 180 : 0))
                }
                .frame(minHeight: 44).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if st.open {
                SettingsHint(text: tr("symptomSettings.header.intro"))
                HStack(spacing: 8) {
                    SettingsPill(label: tr("symptomSettings.action.defaultBtn"), primary: false) { set(Set(catalog.symptoms.defaultEnabled)) }
                    SettingsPill(label: tr("symptomSettings.action.allBtn"), primary: false) { set(nil) }
                }
                LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 6) {
                    ForEach(catalog.symptoms.all, id: \.id) { s in
                        let on = SymptomSettingsModel.isOn(enabled, s.id)
                        Button { set(SymptomSettingsModel.toggled(enabled, s.id, allIds: all)) } label: {
                            Text(tr(s.labelKey)).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(on ? Color.white : c.text)
                                .frame(maxWidth: .infinity, minHeight: 44)
                                .background(on ? c.signal : Color.clear, in: Capsule())
                                .overlay(Capsule().stroke(on ? c.signal : c.line, lineWidth: 1))
                        }
                        .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
                    }
                }
            }
        }
    }

    private func set(_ e: Set<String>?) {
        var next = navigationState.vaultState
        next.enabledSymptoms = e
        navigationState.updateVaultState(next)
    }
}

// MARK: - «قفل برنامه» (LockSettings.jsx)

private struct SettingsLockBody: View {
    @ObservedObject var navigationState: AppNavigationState
    @ObservedObject var s: SettingsViewState
    @Environment(\.dashtanColors) private var c

    private var v: CoercionSafeStore.VaultState { navigationState.vaultState }

    /// PBKDF2 at 600k rounds takes seconds on an old phone: off the main thread, buttons disabled meanwhile.
    private func run(_ work: @escaping @Sendable () -> LockModel.Outcome) {
        guard !s.busy else { return }
        s.busy = true
        Task {
            let o = await Task.detached(operation: work).value
            s.busy = false
            switch o {
            case .done(let next, let key): navigationState.updateVaultState(next); navigationState.ping(key); s.resetLock()
            case .refused(let key): navigationState.ping(key)
            }
        }
    }

    private func pinField(_ text: Binding<String>, _ placeholderKey: String) -> some View {
        PinField(text: Binding(get: { text.wrappedValue }, set: { text.wrappedValue = LockModel.normalizePin($0) }), placeholder: tr(placeholderKey))
    }

    /// LockSettings.jsx inline: the intro, the status line with its one action, then the fields for the open mode,
    /// on the panel's start-edge rule (LockControls.swift).
    var body: some View {
        let on = LockModel.isLockOn(v)
        SettingsDisclosurePanel {
            LockIntro(text: tr("lockSettings.panel.desc"))
            LockStatus(on: on, text: tr(on ? "lockSettings.panel.activeStatus" : "settings.lockRow.inactive")) {
                if !on && s.lockMode != "set" {
                    PwaButton(label: tr("lockSettings.panel.enableButton"), icon: nil, kind: .signal, fill: false) { s.lockMode = "set" }
                } else if on && s.lockMode != "off" {
                    PwaButton(label: tr("lockSettings.panel.turnOffButton"), icon: nil, kind: .ghost, fill: false) { s.lockMode = "off"; s.p1 = "" }
                }
            }
            if !on && s.lockMode == "set" {
                LockFields {
                    LockWarn { SettingsBoldTemplate(key: "lockSettings.panel.warningBox", boldKey: "lockSettings.panel.warningBox.bold", color: c.text) }
                    // The PIN is the key to her data here (PinVault): a longer one is much harder to try exhaustively.
                    SettingsHint(text: tr("lockSettings.panel.pinLengthHint"))
                    pinField($s.p1, "lockSettings.panel.newPinPlaceholder")
                    pinField($s.p2, "lockSettings.panel.repeatPinPlaceholder")
                    LockActions {
                        PwaButton(label: tr("lockSettings.panel.saveButton"), icon: nil, kind: .signal, enabled: !s.busy) {
                            // The length/mismatch checks first, as in the PWA; the confirm only for a PIN that would be saved.
                            if s.p1.count < LockModel.pinMin { navigationState.ping("lockSettings.ping.pinTooShort") }
                            else if s.p1 != s.p2 { navigationState.ping("lockSettings.ping.pinMismatch") }
                            else { s.confirmEnable = true }
                        }
                        PwaButton(label: tr("lockSettings.panel.cancelButton"), icon: nil, kind: .ghost) { s.resetLock() }
                    }
                }
            }
            if on && s.lockMode == "off" {
                LockFields {
                    pinField($s.p1, "lockSettings.panel.currentPinPlaceholder")
                    LockActions {
                        // `.btn.lock-danger-text`: a bare .btn with the warning colour for its label.
                        PwaButton(label: tr("lockSettings.panel.confirmTurnOffButton"), icon: nil, kind: .plain, enabled: !s.busy, ink: c.signal) {
                            let state = v, cur = s.p1
                            // The PIN layer comes off (the vault first, then the header) before the screen saves.
                            run {
                                let o = LockModel.disable(state, currentPin: cur)
                                if case .done(let next, _) = o, !NativeVaultPersistence.disablePin(state: next) { return .refused(pingKey: "app.alert.saveFailed") }
                                return o
                            }
                        }
                        PwaButton(label: tr("lockSettings.panel.cancelButton"), icon: nil, kind: .ghost) { s.resetLock() }
                    }
                }
            }
            if on { decoySection }
        }
        Color.clear.frame(height: 0)
            // The PWA asks both with confirm(); like Android (9af49f2) iOS asks in the drawer.
            .pwaDrawer(isPresented: $s.confirmEnable) {
                ConfirmDrawer(question: ConfirmQuestion(message: tr("lockSettings.confirm.enable"), confirmLabel: tr("lockSettings.panel.saveButton"),
                                                        cancelLabel: tr("lockSettings.panel.cancelButton"), destructive: false),
                              onConfirm: {
                    s.confirmEnable = false
                    let state = v, a = s.p1, b = s.p2
                    // The PIN layer goes on with the PIN in hand (header first; PinVault), before the screen saves.
                    run {
                        let o = LockModel.enable(state, pin: a, repeat: b)
                        if case .done(let next, _) = o, !NativeVaultPersistence.enablePin(a, state: next) { return .refused(pingKey: "app.alert.saveFailed") }
                        return o
                    }
                }, onCancel: { s.confirmEnable = false })
            }
            .pwaDrawer(isPresented: $s.confirmRemoveDecoy) {
                ConfirmDrawer(question: ConfirmQuestion(message: tr("lockSettings.decoy.confirmRemove"), confirmLabel: tr("lockSettings.decoy.removeButton"),
                                                        cancelLabel: tr("lockSettings.panel.cancelButton"), destructive: true),
                              onConfirm: {
                    s.confirmRemoveDecoy = false
                    let r = LockModel.removeDecoy(v); navigationState.updateVaultState(r.state); navigationState.ping(r.pingKey)
                }, onCancel: { s.confirmRemoveDecoy = false })
            }
    }

    private var decoySection: some View {
        LockDecoyCard(heading: tr("lockSettings.decoy.heading")) {
            SettingsBoldTemplate(key: "lockSettings.decoy.desc", boldKey: "lockSettings.decoy.desc.bold", color: c.textDim)
        } content: {
            // What the PIN does not protect, said where she sets it (2026-12-23, P10; Security/DecoyCopy.swift).
            SettingsHint(text: tr("lockSettings.decoy.deviceCopyNote"))
            if v.decoyHash != nil {
                LockDecoyActive(label: tr("lockSettings.decoy.activeLabel")) {
                    PwaButton(label: tr("lockSettings.decoy.removeButton"), icon: nil, kind: .danger, small: true) { s.confirmRemoveDecoy = true }
                }
            } else if s.lockMode == "decoySet" {
                LockFields {
                    pinField($s.p1, "lockSettings.decoy.newPinPlaceholder")
                    pinField($s.p2, "lockSettings.decoy.repeatPinPlaceholder")
                    LockActions {
                        PwaButton(label: tr("lockSettings.panel.saveButton"), icon: nil, kind: .signal, enabled: !s.busy) {
                            let state = v, a = s.p1, b = s.p2
                            run { LockModel.setDecoy(state, pin: a, repeat: b) }
                        }
                        PwaButton(label: tr("lockSettings.panel.cancelButton"), icon: nil, kind: .ghost) { s.resetLock() }
                    }
                }
            } else {
                PwaButton(label: tr("lockSettings.decoy.setButton"), icon: nil, kind: .quiet, small: true) { s.lockMode = "decoySet"; s.p1 = ""; s.p2 = "" }
            }
        }
    }
}

// MARK: - «تنظیم اعلان‌ها» (NotificationSettings.jsx)

private struct SettingsNotifBody: View {
    @ObservedObject var navigationState: AppNavigationState
    @Environment(\.dashtanColors) private var c
    private var settings: NotificationsAndWidgets.NotificationSettings { navigationState.vaultState.notifSettings }

    var body: some View {
        SettingsHint(text: tr("notifSettings.header.intro"))
        row(tr("notifSettings.hideContent.label"), tr("notifSettings.hideContent.desc"), "hideContent")
        ForEach(NotifSettingsModel.toggles, id: \.key) { tg in
            row(tr(tg.labelKey), desc(tg), tg.key)
        }
        // Her hours (2026-10-29): start, the daily-log time while that reminder is on, and end.
        Text(tr("notifSettings.hours.title")).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text).padding(.top, 8)
        hourRow(tr("notifSettings.hours.from.label"), tr("notifSettings.hours.from.desc"), "reminderFrom", hours.from,
                NotificationsAndWidgets.REMINDER_FROM_OPTIONS)
        if settings.dailyLog {
            hourRow(tr("notifSettings.hours.dailyLog.label"), nil, "dailyLogHour", hours.dailyLog, NotifSettingsModel.dailyLogOptions(hours))
        }
        hourRow(tr("notifSettings.hours.until.label"), tr("notifSettings.hours.until.desc"), "reminderUntil", hours.until,
                NotificationsAndWidgets.REMINDER_UNTIL_OPTIONS)
        // Switched ON only from the breast-check page (which explains it); here only the way to turn it off.
        // Off: a link to the page, so she knows the reminder exists (NotificationSettings.jsx .notif-row-breastCheck-link).
        if !settings.breastCheck {
            NotifLinkRow(label: tr("notifSettings.toggles.breastCheck.label"), desc: tr("notifSettings.toggles.breastCheck.offDesc")) {
                navigationState.openTab("breastcheck")
            }
        }
        if settings.breastCheck {
            SettingsNotifRow(label: tr("notifSettings.toggles.breastCheck.label"), desc: tr("notifSettings.toggles.breastCheck.desc"),
                             on: true) { navigationState.setBreastCheckReminder($0) }
        }
    }

    private func row(_ label: String, _ desc: String, _ key: String) -> some View {
        // A reminder shows on only while iOS lets it through (NotifPermissionPrompt.shownOn, 2026-12-25): after «فعلاً نه»
        // on Calendar's ask, or a refusal, no switch here shows on and delivers nothing.
        SettingsNotifRow(label: label, desc: desc, on: NotifPermissionPrompt.shownOn(NotifSettingsModel.isOn(settings, key), key: key,
                                                                                    permitted: navigationState.notificationsAllowed)) { navigationState.setNotifSetting(key, $0) }
    }

    private var hours: NotificationsAndWidgets.ReminderHours { NotificationsAndWidgets.reminderHours(settings) }

    private func desc(_ tg: NotifSettingsModel.Toggle) -> String {
        switch tg.key {
        case "dailyLog": return tr(tg.descKey, ["time": NotifSettingsModel.hourLabel(hours.dailyLog)])
        default: return tr(tg.descKey)
        }
    }

    /// One hour picker (NotificationSettings.jsx HourRow).
    private func hourRow(_ label: String, _ desc: String?, _ key: String, _ value: Int, _ options: [Int]) -> some View {
        HStack(alignment: .center, spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                Text(label).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text)
                if let desc { SettingsHint(text: desc) }
            }
            Spacer()
            HourSelectField(shown: NotifSettingsModel.hourLabel(value), aria: label,
                            options: options.map { ($0, NotifSettingsModel.hourLabel($0)) }) { navigationState.setNotifHour(key, $0) }
        }
        .frame(minHeight: 44)
    }
}

/// A .notif-row: the whole row toggles, not only the switch.
private struct SettingsNotifRow: View {
    let label: String
    let desc: String
    let on: Bool
    let onChange: (Bool) -> Void
    @Environment(\.dashtanColors) private var c
    var body: some View {
        Button { onChange(!on) } label: {
            HStack(alignment: .center) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(label).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text)
                    SettingsHint(text: desc)
                }
                Spacer()
                CssToggle(on: on, label: label, colors: .settingsPage(c), onChange: onChange)
            }
            .frame(minHeight: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain).accessibilityLabel(label)
    }
}

// MARK: - «حریم خصوصی» (components.jsx PrivacyPolicy, what is true natively — PrivacyModel)

struct PrivacyScreenView: View {
    @Environment(\.dashtanColors) private var c
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                // The page's own head with its × (S19, 2026-12-04), as the MRS page has: the system bar's floating back
                // button sat over the text as it scrolled, and in English pointed the RTL way.
                HStack(spacing: 8) {
                    Text(tr("privacyPolicy.dialog.title")).font(.dashtan(DashtanDimens.fsMd, .bold)).foregroundStyle(c.text)
                        .accessibilityAddTraits(.isHeader)
                    Spacer(minLength: 8)
                    Button { dismiss() } label: { Text(verbatim: "×").font(.dashtan(22)).foregroundStyle(c.text).frame(width: 44, height: 44) }
                        .buttonStyle(.plain).accessibilityLabel(tr("privacyPolicy.dialog.closeButton"))
                }
                .padding(.top, 8)
                // components.jsx PrivacyPolicy's body: 13pt at line-height 2; the intro (600) 10pt over the list, the
                // list's items 8pt apart (disc, bold lead) and 14pt over the paragraphs, each 10pt over the next.
                VStack(alignment: .leading, spacing: 0) {
                    Text(tr("privacyPolicy.dialog.introNative")).font(.dashtan(13, .semibold)).foregroundStyle(c.text).cssLine(13, 2)
                        .fixedSize(horizontal: false, vertical: true).padding(.bottom, 10)
                    // iOS always hides the app in the switcher (NativeAppPrivacyShield's curtain).
                    BulletList(items: PrivacyModel.items(hidesAppInSwitcher: true).map { BulletItem(lead: tr($0.labelKey), text: tr($0.textKey)) },
                               size: 13, line: 2, gap: 8)
                    ForEach(Array(PrivacyModel.paragraphs.enumerated()), id: \.offset) { i, key in
                        Text(tr(key)).font(.dashtan(13)).foregroundStyle(c.text).cssLine(13, 2).fixedSize(horizontal: false, vertical: true)
                            .padding(.top, i == 0 ? 14 : 10)
                    }
                }
                .readingText() // prose: her whole text size, past the app's ceiling (ReadingText.swift)
                if let n = PrivacyModel.safetyNote(I18n.locale) {
                    VStack(alignment: .leading, spacing: 6) {
                        if let t = n["title"] { Text(t).font(.dashtan(DashtanDimens.fsSm, .medium)).foregroundStyle(c.text) }
                        ForEach(["text", "appFeatures"], id: \.self) { k in if let t = n[k] { SettingsHint(text: t) } }
                        if let t = n["closing"] { Text(t).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text) }
                    }
                    .padding(12).frame(maxWidth: .infinity, alignment: .leading)
                    .background(c.surface2, in: RoundedRectangle(cornerRadius: 8))
                    .overlay(RoundedRectangle(cornerRadius: 8).stroke(c.line, lineWidth: 1))
                }
                // The Iranian help lines under the safety note (components.jsx, 2026-11-15).
                CrisisLinesView()
                SettingsHint(text: tr("privacyPolicy.dialog.footer"))
                // The PWA's privacy page keeps its close button at the foot (components.jsx PrivacyPolicy).
                SettingsPill(label: tr("privacyPolicy.dialog.closeButton"), primary: false) { dismiss() }
                Color.clear.frame(height: navClearance)
            }
            .padding(.horizontal, DashtanDimens.gutter)
        }
        // The privacy page is a `.notif-page`: the cream page palette, as on Android (PageSurface.Cream).
        .background(c.cream)
        #if os(iOS)
        .toolbar(.hidden, for: .navigationBar)
        #endif
    }
}

// MARK: - Building blocks (.notif-row inside an outlined card, .seg-toggle)

/// The app icon (LauncherIconModel.swift; Android's LauncherIconRow): the mascot, the «د», or the disguised
/// icon. The options are the icons themselves, not names: iOS changes the picture but keeps «دشتان» under it, and the description
/// says so (Android's options are names because its launcher shows a different one).
private struct LauncherIconRow: View {
    @StateObject private var state = LauncherIconRowState()
    @Environment(\.dashtanColors) private var c
    var body: some View {
        SettingsCard {
            SettingsRowHead(icon: nil, label: tr("settings.launcherIcon.label"))
            SettingsHint(text: tr("settings.launcherIcon.descIos"))
            HStack(spacing: 12) {
                ForEach(LauncherIconModel.choices, id: \.self) { id in
                    let on = id == state.choice
                    Button { state.select(id) } label: {
                        Image(LauncherIconModel.previewAsset(id)).resizable().frame(width: 44, height: 44)
                            .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                            .padding(4)
                            .overlay(RoundedRectangle(cornerRadius: 13, style: .continuous).stroke(on ? c.signal : Color.clear, lineWidth: 2))
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(tr(LauncherIconModel.ariaKey(id)))
                    .accessibilityAddTraits(on ? .isSelected : [])
                }
            }
        }
    }
}

/// iOS's alternate-icon state IS the setting (no vault field). On failure the choice snaps back to
/// what iOS reports, so the row never shows an icon the home screen does not.
@MainActor
private final class LauncherIconRowState: ObservableObject {
    @Published var choice: String

    init() {
        #if canImport(UIKit)
        choice = LauncherIconModel.choice(alternateIconName: UIApplication.shared.alternateIconName)
        #else
        choice = LauncherIconModel.mascot
        #endif
    }

    func select(_ next: String) {
        guard next != choice else { return }
        #if canImport(UIKit)
        guard UIApplication.shared.supportsAlternateIcons else { return }
        choice = next
        Task { @MainActor in
            do { try await UIApplication.shared.setAlternateIconName(LauncherIconModel.alternateIconName(for: next)) }
            catch { choice = LauncherIconModel.choice(alternateIconName: UIApplication.shared.alternateIconName) }
        }
        #endif
    }
}

/// `fill`: the card's own colour (the open language card's black); its border then takes the same colour.
private struct SettingsCard<Content: View>: View {
    var fill: Color? = nil
    @ViewBuilder let content: Content
    @Environment(\.dashtanColors) private var c
    var body: some View {
        // index.css "Settings, 2026-10-11 redesign": 1px in the text colour (currentColor), 17 corners, 20 inline,
        // at least 68 tall with the content centred (Android's OutlinedCard).
        VStack(alignment: .leading, spacing: 12) { content }
            .padding(.horizontal, 20).padding(.vertical, 12).frame(maxWidth: .infinity, minHeight: 68, alignment: .leading)
            .background(fill ?? .clear, in: RoundedRectangle(cornerRadius: 17))
            .overlay(RoundedRectangle(cornerRadius: 17).stroke(fill ?? c.text, lineWidth: 1))
    }
}

/// `ink`: the open language card's white; nil is the page's text colour.
private struct SettingsRowHead: View {
    let icon: String?
    let label: String
    var value: String? = nil
    var ink: Color? = nil
    @Environment(\.dashtanColors) private var c
    var body: some View {
        HStack(spacing: 14) {
            if let i = icon { DIcon(name: i, size: 24).foregroundStyle(ink ?? c.text) }
            VStack(alignment: .leading, spacing: 2) {
                // .notif-label is weight 500; an inked (open, black) card bolds it (`.settings-row-language.is-open`).
                Text(label).font(.dashtan(DashtanDimens.fsBase, ink != nil ? .bold : .medium)).foregroundStyle(ink ?? c.text)
                if let v = value { Text(v).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim) }
            }
        }
    }
}

/// `blackWhenOpen`: the language card's open state (index.css "Language, open"): black, white ink, no value line.
private struct SettingsDisclosure<Content: View>: View {
    let icon: String?
    let label: String
    let value: String?
    @Binding var open: Bool
    var blackWhenOpen = false
    @ViewBuilder let content: Content
    @Environment(\.dashtanColors) private var c
    var body: some View {
        let black = blackWhenOpen && open
        SettingsCard(fill: black ? LangPanelInk.fill : nil) {
            Button { open.toggle() } label: {
                HStack {
                    SettingsRowHead(icon: icon, label: label, value: black ? nil : value, ink: black ? LangPanelInk.text : nil)
                    Spacer()
                    DIcon(name: "chevron_down", size: 18).foregroundStyle(black ? LangPanelInk.text : c.text).rotationEffect(.degrees(open ? 180 : 0))
                }
                .frame(minHeight: 44).contentShape(Rectangle())
            }
            .buttonStyle(.plain).accessibilityLabel(label)
            if open { content }
        }
    }
}

/// .seg-toggle at full width, as Android's `FullWidthSegmented` (SettingsScreen.kt) draws the profile page's goal:
/// one pill in `surface2` outlined in `line`, equal segments split by 1pt `line` dividers, each at least 44pt tall
/// with 8×11 padding, the chosen one filled with the signal colour (white, weight 500), the others `textDim`.
/// When the labels no longer fit side by side (the largest text sizes), the same options stack, each whole, in one
/// rounded box: row S3 of the iOS parity audit, where squeezed labels stood one letter under another.
private struct FullWidthSegmented: View {
    let ids: [String]
    let selected: String
    let label: (String) -> String
    let onSelect: (String) -> Void
    @Environment(\.dashtanColors) private var c

    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 0) { options(fixed: true, divider: { Rectangle().fill(c.line).frame(width: 1) }) }
                .fixedSize(horizontal: false, vertical: true)
                .background(c.surface2).clipShape(Capsule())
                .overlay(Capsule().stroke(c.line, lineWidth: 1))
            VStack(spacing: 0) { options(fixed: false, divider: { Rectangle().fill(c.line).frame(height: 1) }) }
                .background(c.surface2).clipShape(RoundedRectangle(cornerRadius: 22))
                .overlay(RoundedRectangle(cornerRadius: 22).stroke(c.line, lineWidth: 1))
        }
    }

    @ViewBuilder private func options<D: View>(fixed: Bool, divider: @escaping () -> D) -> some View {
        ForEach(Array(ids.enumerated()), id: \.element) { i, id in
            if i > 0 { divider() }
            let on = id == selected
            Button { onSelect(id) } label: {
                Text(label(id)).font(.dashtan(DashtanDimens.fsSm, on ? .medium : .regular))
                    .foregroundStyle(on ? .white : c.textDim).multilineTextAlignment(.center)
                    .lineLimit(fixed ? 1 : nil).fixedSize(horizontal: fixed, vertical: true)
                    .padding(.horizontal, 8).padding(.vertical, 11)
                    .frame(maxWidth: .infinity, minHeight: 44)
                    .background(on ? c.signal : Color.clear)
                    .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityAddTraits(on ? .isSelected : [])
        }
    }
}

/// .settings-cal-toggle: plain words, the chosen one in a signal pill (5×12, white, weight 500), each a 44pt target
/// (Android's Segmented). One line when it fits; otherwise the options stack, each whole (row S3).
private struct SettingsCalToggle: View {
    let ids: [String]
    let selected: String
    let label: (String) -> String
    let onSelect: (String) -> Void
    @Environment(\.dashtanColors) private var c
    var body: some View {
        ViewThatFits(in: .horizontal) {
            HStack(spacing: 4) { options(fixed: true) }
            VStack(alignment: .leading, spacing: 4) { options(fixed: false) }
        }
    }
    @ViewBuilder private func options(fixed: Bool) -> some View {
        ForEach(ids, id: \.self) { id in
            let on = id == selected
            Button { onSelect(id) } label: {
                Text(label(id)).font(.dashtan(DashtanDimens.fsXs, .medium)).fixedSize(horizontal: fixed, vertical: true)
                    .foregroundStyle(on ? .white : c.text)
                    .padding(.horizontal, 12).padding(.vertical, 5)
                    .background(on ? c.signal : Color.clear, in: Capsule())
                    .padding(.horizontal, 2).frame(minHeight: 44).contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityLabel(label(id))
            .accessibilityAddTraits(on ? [.isSelected, .isButton] : .isButton)
        }
    }
}

/// .settings-theme-toggle: two bare 44pt glyphs, 6 apart, the active one in the signal colour, no fill (Android's GlyphToggle).
private struct SettingsGlyphToggle: View {
    let ids: [String]
    let selected: String
    let icon: (String) -> String
    let aria: (String) -> String
    let onSelect: (String) -> Void
    @Environment(\.dashtanColors) private var c
    var body: some View {
        HStack(spacing: 6) {
            ForEach(ids, id: \.self) { id in
                let on = id == selected
                Button { onSelect(id) } label: {
                    DIcon(name: icon(id), size: 26).foregroundStyle(on ? c.signal : c.text).frame(width: 44, height: 44).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(aria(id))
                .accessibilityAddTraits(on ? [.isSelected, .isButton] : .isButton)
            }
        }
    }
}

/// A settings row: its head, then its control at the far end; at the accessibility text sizes the control goes under
/// the head (row S3), since the two side by side leave the control no room.
private struct SettingsChoiceRow<Head: View, Control: View>: View {
    @ViewBuilder let head: () -> Head
    @ViewBuilder let control: () -> Control
    @Environment(\.dynamicTypeSize) private var typeSize
    var body: some View {
        if typeSize.isAccessibilitySize {
            VStack(alignment: .leading, spacing: 8) { head(); control() }.frame(maxWidth: .infinity, alignment: .leading)
        } else {
            // .settings-row-calendar{flex-wrap:wrap} .settings-cal-toggle{margin-inline-start:auto}: one line when the
            // label and the options fit, otherwise the options on their own line at the end. The label is never
            // squeezed (Android broke the Armenian «Օրացույց» one letter per line that way, 2026-12-26).
            ViewThatFits(in: .horizontal) {
                HStack { head().fixedSize(); Spacer(minLength: 12); control().fixedSize() }
                VStack(spacing: 4) {
                    head().frame(maxWidth: .infinity, alignment: .leading)
                    control().frame(maxWidth: .infinity, alignment: .trailing)
                }
            }
        }
    }
}

/// «پشتیبان خودکار ماهانه» (monthly backup). Off: her choice of encrypted (the
/// passphrase asked twice, the export rule) or plain (after a warning), then the system folder picker. On: the folder,
/// «الان پشتیبان بگیر», a change of folder, and turning it off. The file is written by
/// AppNavigationState.runAutoBackupIfDue. Twin of android-native's AutoBackupBody (SettingsScreen.kt).
@MainActor private final class AutoBackupUIState: ObservableObject {
    @Published var encryptedChoice = true
    @Published var askPass = false
    @Published var askPlain = false
    @Published var picking = false
    var pendingPass: String? = nil

    /// The folder picker after a drawer: a moment later, so the drawer is down before UIKit presents the picker.
    func pickAfterDrawer() { DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) { [weak self] in self?.picking = true } }
}

private struct AutoBackupSettingsBody: View {
    @ObservedObject var navigationState: AppNavigationState
    @StateObject private var pass = BackupState()
    @StateObject private var ui = AutoBackupUIState()

    private var c: AutoBackupConfig { navigationState.vaultState.autoBackup }

    private func save(_ next: AutoBackupConfig) {
        var v = navigationState.vaultState; v.autoBackup = next; navigationState.updateVaultState(v)
        navigationState.runAutoBackupIfDue()
    }

    private func picked(_ result: Result<URL, Error>) {
        let p = ui.pendingPass; ui.pendingPass = nil
        guard case .success(let url) = result else { return }
        guard let folder = NativeAutoBackup.takeFolder(url) else { navigationState.ping("settings.autoBackup.folderRefused"); return }
        var next = c
        let encrypted = c.enabled ? c.encrypted : ui.encryptedChoice
        next.enabled = true; next.encrypted = encrypted; next.folder = folder.bookmark; next.folderName = folder.name
        next.passphrase = encrypted ? (p ?? c.passphrase) : nil
        save(AutoBackup.runNow(next))
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            SettingsHint(text: tr("settings.autoBackup.desc"))
            if !c.enabled {
                FullWidthSegmented(ids: ["encrypted", "plain"], selected: ui.encryptedChoice ? "encrypted" : "plain",
                                   label: { tr($0 == "encrypted" ? "settings.autoBackup.formatEncrypted" : "settings.autoBackup.formatPlain") }) {
                    ui.encryptedChoice = $0 == "encrypted"
                }
                if ui.encryptedChoice { SettingsHint(text: tr("settings.autoBackup.passphraseNote")) }
                PwaButton(label: tr("settings.autoBackup.chooseFolder"), icon: nil, kind: .signal) {
                    if ui.encryptedChoice { pass.pass1 = ""; pass.pass2 = ""; pass.errKey = nil; ui.askPass = true } else { ui.askPlain = true }
                }
            } else {
                if let name = c.folderName { SettingsHint(text: name) }
                PwaButton(label: tr("settings.autoBackup.runNow"), icon: nil, kind: .signal) { save(AutoBackup.runNow(c)) }
                PwaButton(label: tr("settings.autoBackup.changeFolder"), icon: nil, kind: .ghost) { ui.picking = true }
                PwaButton(label: tr("settings.autoBackup.turnOff"), icon: nil, kind: .ghost) { save(AutoBackupConfig()) }
            }
        }
        .fileImporter(isPresented: $ui.picking, allowedContentTypes: [.folder]) { picked($0) }
        .pwaDrawer(isPresented: Binding(get: { ui.askPass || ui.askPlain }, set: { if !$0 { ui.askPass = false; ui.askPlain = false } })) {
            if ui.askPass {
                PassphraseDrawer(s: pass, export: true, onCancel: { ui.askPass = false }) { p in
                    ui.askPass = false; ui.pendingPass = p; ui.pickAfterDrawer()
                }
            } else {
                ConfirmDrawer(question: ConfirmQuestion(message: tr("settings.autoBackup.plainWarning"), confirmLabel: tr("confirmDialog.button.confirm"),
                                                        cancelLabel: tr("confirmDialog.button.cancel"), destructive: false),
                              onConfirm: { ui.askPlain = false; ui.pickAfterDrawer() }, onCancel: { ui.askPlain = false })
            }
        }
    }
}

private struct SettingsHint: View {
    let text: String
    var color: Color? = nil
    @Environment(\.dashtanColors) private var c
    var body: some View { Text(text).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(color ?? c.textDim) }
}

private struct SettingsKV: View {
    let k: String
    let v: String
    @Environment(\.dashtanColors) private var c
    var body: some View {
        HStack {
            Text(k).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
            Spacer()
            Text(v).font(.dashtan(DashtanDimens.fsSm, .bold)).foregroundStyle(c.text)
        }
    }
}

private struct SettingsPill: View {
    let label: String
    let primary: Bool
    var enabled = true
    let action: () -> Void
    @Environment(\.dashtanColors) private var c
    var body: some View {
        Button(action: action) {
            Text(label).font(.dashtan(DashtanDimens.fsBase, .medium)).foregroundStyle(primary ? .white : enabled ? c.text : c.textDim)
                .frame(maxWidth: .infinity, minHeight: 46)
                .background(primary ? c.signal : Color.clear, in: Capsule())
                .overlay(Capsule().stroke(primary ? Color.clear : c.line, lineWidth: 1))
        }
        .buttonStyle(.plain).disabled(!enabled)
    }
}

/// A bundle string with a `{bold}` slot filled by another key, drawn bold (the PWA's `<T values={{bold}}>`).
private struct SettingsBoldTemplate: View {
    let key: String
    let boldKey: String
    let color: Color
    var body: some View {
        let parts = tr(key).components(separatedBy: "{bold}")
        let head = Text(parts.first ?? "")
        let bold = Text(tr(boldKey)).bold()
        let tail = Text(parts.count > 1 ? parts[1] : "")
        return (head + bold + tail).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(color)
    }
}
