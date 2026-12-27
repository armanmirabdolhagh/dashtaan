import SwiftUI
#if canImport(UserNotifications)
import UserNotifications
#endif

@MainActor
public final class AppNavigationState: ObservableObject {
    @Published public var selectedTab: TabItem = .calendar
    /// The vault as it is on disk at launch, read once for both properties below.
    private nonisolated static let launchVault: VaultState = NativeVaultPersistence.loadVaultState(
        // A first run has NO profile: that is what sends her through onboarding (needsProfileSetup).
        // Until 2026-10-23 this default carried a made-up "reproductive" profile, so onboarding never ran.
        default: VaultState(lastOpenedAtMillis: Int64(Date().timeIntervalSince1970 * 1000))
    )
    @Published public var vaultState: VaultState = AppNavigationState.launchVault
    @Published public var isDecoyMode: Bool = false {
        didSet { if isDecoyMode { closeEverythingOpen() } }
    }

    /// Batch Y7–Y9 (D1's condition, 2026-12-01): a lock, a quick-conceal and the way into decoy take down every
    /// sheet and overlay. Locking only swaps the root view; a presented sheet is not part of it, so until this the
    /// Settings sheet stayed drawn OVER the lock screen, and every sheet came back after the unlock — into the decoy
    /// view too, built from her real data. DashtanUITests' Y1/Y7/Y9 fail without it.
    private func closeEverythingOpen() {
        wikiTarget = nil
        headerPage = nil
        settingsOpenCard = nil
        selectedDateISO = nil
        helpGuideScreen = nil
        tourScreen = nil
        #if canImport(UIKit) && os(iOS)
        PresentedSheets.dismissAll()
        #endif
    }
    /// The wiki as a page over everything (WikiPage.jsx): an article, the search, or the danger-sign check.
    /// Closed when she locks or the decoy view comes up: what the decoy view cannot reach, it must not find open.
    @Published public var wikiTarget: WikiTarget? = nil
    /// Starts LOCKED whenever a PIN is set, as Android does. Until 2026-10-23 this was `false`, so a
    /// cold start opened straight into her data with the lock on.
    @Published public var isLocked: Bool = AppNavigationState.launchVault.pinHash != nil {
        didSet {
            // Row E1: unlocked (her data or the decoy's is now on screen), the widget gets what it may show;
            // locked, its App Group file is deleted FIRST, before anything else here runs.
            // The widgets' queued log taps reach her days only here and on return to the app, never while locked or
            // in the decoy view (drainPendingWidgetLogsIfSafe; Android drains on the same two keys).
            guard isLocked else { shareWidget(); drainPendingWidgetLogsIfSafe(); runAutoBackupIfDue(); return }
            NativeWidgetStore.clearShared()
            visitTicks = []; closeEverythingOpen()
            // A ping does not outlive a lock: the banner is not on screen while locked, so it would replay after the
            // unlock (Android e4d5bc7 D5; the PWA's toast runs out behind its lock screen).
            pingMessage = nil
            // Locking closes her data (PinVault, 2026-11-30): from here until she unlocks the screen holds only
            // the shell, and any save writes nothing but the shell. Without a PIN layer this is nil: nothing changes.
            if let shell = NativeVaultPersistence.lock(live: vaultState) { vaultState = shell }
        }
    }
    /// DataTab.jsx visitTicks: the questions she has asked at the visit. Memory only; cleared on lock.
    @Published public var visitTicks: Set<String> = []
    /// The screen the app is drawn on (within the safe area), for index.css's vw/vh insets (ShellInsets).
    @Published public var screenSize: CGSize = .zero
    /// The top safe-area inset, for `.notif-page`'s top (`\.notifPageTop`).
    @Published public var safeAreaTop: CGFloat = 0
    /// The day being logged; opening one always starts half-open, as the PWA's sheet does.
    @Published public var selectedDateISO: String? = nil { didSet { if selectedDateISO != oldValue { daySheetDetent = .medium } } }
    /// The day sheet's height: half open (the PWA's peek) or full. Bound to the sheet, so a drag and the handle agree.
    @Published var daySheetDetent: PresentationDetent = .medium
    /// "notifications" | "settings": reached from the header, as in the PWA, not from the tab bar.
    @Published public var headerPage: String? = nil
    /// A Settings card to open on arrival (the fast log's «تکمیل پروفایل من»); Settings clears it on use.
    @Published public var settingsOpenCard: String? = nil
    /// The ping banner's text, already in her language.
    @Published public var pingMessage: String? = nil
    /// The guided tour on show (a HELP_SCREENS id), or nil.
    @Published public var tourScreen: String? = nil
    /// The guides drawer (HelpGuideModal.jsx), opened from the tour card on that tour's screen.
    @Published public var helpGuideScreen: String? = nil
    /// Set only by finishing onboarding in this session (App.jsx firstTourPending).
    @Published public var firstTourPending = false

    /// calendarMonth.js's cursor: a Jalali year/month for all three calendars (CalendarMonth).
    @Published public var calendarCursor = CalendarMonth.Cursor(vy: JalaliCalendar.g2jFromISO(DateCore.todayISO()).year,
                                                                vm: JalaliCalendar.g2jFromISO(DateCore.todayISO()).month)

    public let catalog: Catalog? = Catalog.loadShipped()
    /// wikiAudience.js's adolescent allowlist (the long-cycle card's article link).
    let wikiAudience = WikiModel.parseAudience(WikiModel.shippedData("wiki.audience"))

    /// Every way into the wiki, or nil under decoy (App.jsx wikiOpeners): the screens show an entry only when this exists.
    var wikiOpener: ((WikiTarget) -> Void)? {
        guard !isDecoyMode else { return nil }
        return { [weak self] t in self?.headerPage = nil; self?.wikiTarget = t }
    }

    public enum TabItem: String, CaseIterable, Identifiable, Sendable {
        case calendar, insights, data, games, screening

        public var id: String { rawValue }
        public var title: String { tr("app.tabs.\(rawValue)") }
        /// The PWA's own nav icons (Resources/Icons.xcassets).
        public var iconName: String {
            switch self {
            case .calendar: return "cal"
            case .insights: return "insight"
            case .data: return "data"
            case .games: return "game"
            case .screening: return "checklist"
            }
        }
    }

    /// A cold start with a PIN starts locked (`isLocked`'s initial value runs no didSet): the widget's file from the
    /// last session is deleted here, before anything is drawn (row E1).
    public nonisolated init() {
        if Self.launchVault.pinHash != nil { NativeWidgetStore.clearShared() }
    }

    public var locale: String { vaultState.displayPrefs.locale }
    public var theme: String { vaultState.displayPrefs.theme }
    public var calSystem: String { vaultState.displayPrefs.calSystem }

    /// Kept in the vault (backupPassthroughJson), so the choice survives restarts and backups.
    public var enabledOptionalTabs: [String] { EnabledTabs.read(vaultState.backupPassthroughJson) }

    public func toggleOptionalTab(_ id: String) {
        var next = vaultState
        next.backupPassthroughJson = EnabledTabs.write(vaultState.backupPassthroughJson, EnabledTabs.toggle(enabledOptionalTabs, id))
        updateVaultState(next)
    }

    public func setDisplayPrefs(locale: String? = nil, theme: String? = nil, calSystem: String? = nil) {
        var next = vaultState
        if let l = locale { next.displayPrefs.locale = l; I18n.setLocale(l) }
        if let t = theme { next.displayPrefs.theme = t }
        if let cal = calSystem { next.displayPrefs.calSystem = cal }
        updateVaultState(next)
        if locale != nil { seedSuggestedDoctorsIfDue() }
    }

    public var displayVault: VaultState {
        CoercionSafeStore.displayVaultState(rawState: vaultState, isDecoy: isDecoyMode, forExport: false)
    }

    public var displayDays: [String: DayEntry] { displayVault.days }

    public var displayProfile: UserProfile? { displayVault.profile }

    public var analysis: AnalyzeResult {
        let masked = displayVault
        return CycleEngine.analyze(
            days: masked.days,
            trackingGoal: masked.trackingGoal,
            cycleStage: masked.cycleStage,
            perimenopauseFlag: masked.perimenopauseFlag,
            postpartum: masked.postpartum,
            pregnantSince: masked.pregnantSince,
            contraceptionState: masked.contraceptionState,
            contraceptionEvents: masked.contraceptionEvents,
            menarcheApprox: masked.profile?.menarcheApprox,
            pregnancyHistory: masked.pregnancyHistory,
            intents: masked.profile?.intents
        )
    }

    public func updateVaultState(_ next: VaultState) {
        // The notification check is the only writer of the push cadence, and it writes the stored
        // vault: carry that value forward so a save from the screen never rolls it back (which would
        // restart the co-occurrence and backup reminders at day 0). A wipe does not come through here.
        var next = next
        next.notifCadence = NativeVaultPersistence.loadVaultState(default: next).notifCadence
        let hadPin = vaultState.pinHash != nil
        vaultState = next
        // Said out loud since 2026-12-23 (P12): a failed save was reported in test builds only, and she kept logging into nothing.
        if !NativeVaultPersistence.saveVaultState(next) { ping("app.alert.saveFailed") }
        let currentAnalysis = analysis
        let snap = NotificationsAndWidgets.buildAndSaveWidgetSnapshot(
            a: currentAnalysis,
            days: CoercionSafeStore.applyDecoyStrip(days: next.days, isDecoy: isDecoyMode),
            today: DateCore.todayISO(),
            isDecoy: isDecoyMode,
            widgetDetail: next.widgetDetail
        )
        NativeWidgetStore.writeSnapshot(snap)
        shareWidget(snap)
        // A PIN set just now locks at once (RelockPolicy.locksOnPinSet; App.jsx), AFTER the save, so the vault is
        // written before the lock closes its key. Keyed on the vault, not on the Settings button, so every way a
        // PIN arrives behaves the same.
        if RelockPolicy.locksOnPinSet(hadPin: hadPin, hasPin: next.pinHash != nil) { isLocked = true }
    }

    /// Row E1 (2026-12-04): hands the home-screen widget what it may show now (SharedWidgetSnapshot.forApp):
    /// nothing while locked, the decoy view's generic line under decoy, no cycle line while «hide content» is on.
    public func shareWidget(_ snap: NotificationsAndWidgets.WidgetSnapshot? = nil) {
        let s = snap ?? NotificationsAndWidgets.buildAndSaveWidgetSnapshot(
            a: analysis, days: CoercionSafeStore.applyDecoyStrip(days: vaultState.days, isDecoy: isDecoyMode),
            today: DateCore.todayISO(), isDecoy: isDecoyMode, widgetDetail: vaultState.widgetDetail)
        NativeWidgetStore.share(.init(snapshot: s, isLocked: isLocked, isDecoy: isDecoyMode,
                                      hideContent: vaultState.notifSettings.hideContent))
    }

    /// App.jsx saveScreeningResult (2026-12-16). Saved ONLY from the result screen's save tap; reads the decoy
    /// flag at the moment of the tap and refuses under decoy, writing nothing. Returns the record's id, for undo.
    public func saveScreeningResult(toolId: String, summary: ScreeningResults.Summary) -> String? {
        if isDecoyMode { return nil }
        let req = ScreeningArchive.SaveRequest(toolId: toolId, summary: summary, today: DateCore.todayISO(),
                                               id: MrsArchive.newId(now: Int64(Date().timeIntervalSince1970 * 1000)), isDecoy: isDecoyMode)
        guard let saved = ScreeningArchive.save(vaultState, req) else { return nil }
        updateVaultState(saved.state)
        return saved.id
    }

    /// What the last screening delete removed, for the page's undo (App.jsx lastDeletedScreeningRef).
    private var lastDeletedScreening: ScreeningArchive.Removed? = nil

    /// App.jsx deleteScreeningResult: refused under decoy (a result she cannot see must not be destroyed from
    /// there). No ping: the page shows the deleted line with its undo (2026-12-16).
    @discardableResult public func deleteScreeningResult(id: String) -> Bool {
        guard !isDecoyMode, let d = ScreeningArchive.delete(vaultState, id: id, isDecoy: isDecoyMode) else { return false }
        lastDeletedScreening = d.removed
        updateVaultState(d.state)
        return true
    }

    /// App.jsx restoreScreeningResult: the undo of a delete; only the record just deleted, once; refused under decoy.
    @discardableResult public func restoreScreeningResult(id: String) -> Bool {
        if isDecoyMode { return false }
        guard let last = lastDeletedScreening, last.record.id == id else { return false }
        lastDeletedScreening = nil
        guard let next = ScreeningArchive.restore(vaultState, .init(last: last, id: id, isDecoy: isDecoyMode)) else { return false }
        updateVaultState(next)
        return true
    }

    public func ping(_ key: String) { ping(key, values: [:]) }
    /// Dropped while locked: nothing but the lock screen is on show, and a ping kept for after the unlock would
    /// replay a message she did not see the cause of (a newly set PIN locks first, then reports).
    public func ping(_ key: String, values: [String: Any?]) {
        guard !isLocked else { return }
        pingMessage = tr(key, values)
    }

    /// App.jsx's load-time seeding of the suggested doctors: once ever, Persian only (until then the flag
    /// stays off, so switching to Persian later seeds them). Names she already has are skipped.
    public func seedSuggestedDoctorsIfDue() {
        guard !vaultState.defaultDoctorsSeeded, ArchiveModel.showsSuggested(vaultState.displayPrefs.locale) else { return }
        let suggested = WikiModel.shippedData("defaultDoctors").map(ArchiveModel.parseSuggested) ?? []
        var next = vaultState
        next.defaultDoctorsSeeded = true
        next.backupPassthroughJson = ArchiveModel.withDoctors(next.backupPassthroughJson,
                                                              ArchiveModel.seeded(ArchiveModel.doctors(next.backupPassthroughJson), suggested))
        updateVaultState(next)
    }

    /// App.jsx's first-run effect: the Calendar tour opens by itself once, right after onboarding.
    public func maybeOpenFirstTour() {
        guard TourModel.shouldAutoOpenCalendar(.init(firstTourPending: firstTourPending, isDecoy: isDecoyMode, isLocked: isLocked,
                                                      tab: headerPage ?? selectedTab.rawValue, seenTours: vaultState.seenTours)) else { return }
        var next = vaultState
        next.seenTours.insert("calendar")
        updateVaultState(next)
        firstTourPending = false
        tourScreen = "calendar"
    }

    /// One list for the notification centre and the bell's unread dot, as App.jsx's notifItems.
    public func centreCards(analysis: AnalyzeResult, displayDays: [String: DayEntry]) -> [FeedModel.Card] {
        FeedModel.centreCards(a: analysis, days: displayDays, vault: vaultState, isDecoy: isDecoyMode,
                              quotes: NativeBackgroundRefreshCoordinator.quotes(for: locale))
    }

    /// Turning a reminder on asks iOS for permission first, as the PWA asks the browser; a refusal
    /// leaves the switch off and says so (the PWA's own words).
    public func setNotifSetting(_ key: String, _ on: Bool) {
        guard NotifSettingsModel.needsPermission(key, turningOn: on) else { return applyNotifSetting(key, on) }
        #if canImport(UserNotifications) && os(iOS)
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
            Task { @MainActor in
                if granted { self.applyNotifSetting(key, on) } else { self.ping("notifSettings.pushRelay.permissionDenied") }
                self.refreshNotificationPermission()
            }
        }
        #else
        applyNotifSetting(key, on)
        #endif
    }

    /// Her notification hours (2026-10-29). No permission involved: a time changes nothing on its own.
    public func setNotifHour(_ key: String, _ hour: Int) {
        var next = vaultState
        next.notifSettings = NotifSettingsModel.withHour(next.notifSettings, key, hour)
        updateVaultState(next)
    }

    private func applyNotifSetting(_ key: String, _ on: Bool) {
        var next = vaultState
        next.notifSettings = NotifSettingsModel.with(next.notifSettings, key, on)
        updateVaultState(next)
    }

    /// The breast-check reminder (App.jsx setBreastCheckReminder): turning it ON asks for permission first.
    public func setBreastCheckReminder(_ on: Bool) {
        #if canImport(UserNotifications) && os(iOS)
        if on {
            UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
                Task { @MainActor in if granted { self.applyBreastCheckReminder(true) } else { self.ping("notifSettings.pushRelay.permissionDenied") } }
            }
            return
        }
        #endif
        applyBreastCheckReminder(on)
    }

    /// BreastCheckPage.jsx `.bc-permission`: the reminder is on, but notifications are off for the app
    /// (turned off in Settings after she switched it on), so it would never arrive. Refreshed when the page
    /// appears and after she answers. Twin of Android's `hasNotificationPermission` check.
    @Published public var notificationsBlocked = false
    /// iOS has not decided (`.notDetermined`): the Calendar ask may show (NotifPermissionPrompt). Refreshed on
    /// every open and return.
    @Published public var notifPermissionUndecided = false
    /// iOS lets notifications through: Settings shows a reminder on only then (NotifPermissionPrompt.shownOn).
    @Published public var notificationsAllowed = true

    public func refreshNotificationPermission() {
        #if canImport(UserNotifications) && os(iOS)
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            let status = settings.authorizationStatus
            let blocked = status == .denied
            let undecided = status == .notDetermined
            let allowed = status == .authorized || status == .provisional || status == .ephemeral
            Task { @MainActor in
                self.notificationsBlocked = blocked
                self.notifPermissionUndecided = undecided
                self.notificationsAllowed = allowed
            }
        }
        #endif
    }

    /// The Calendar card that explains reminders before iOS's own dialog (NotifPermissionCard.jsx, 2026-12-25).
    public var notifAskDue: Bool {
        NotifPermissionPrompt.isDue(.init(
            isLocked: isLocked, isDecoy: isDecoyMode,
            setupDone: !CoercionSafeStore.needsProfileSetup(profile: vaultState.profile) && !vaultState.onboardingPending,
            seen: vaultState.seenTours, settings: vaultState.notifSettings,
            permissionUndecided: notifPermissionUndecided, tab: headerPage ?? selectedTab.rawValue))
    }

    private func markNotifAsked() {
        var next = vaultState
        next.seenTours.insert(NotifPermissionPrompt.asked)
        updateVaultState(next)
    }

    /// «روشن کن»: her tap is what opens iOS's dialog. A refusal says so in the PWA's own words.
    public func allowNotificationsFromAsk() {
        markNotifAsked()
        #if canImport(UserNotifications) && os(iOS)
        Task { @MainActor in
            let granted = (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) ?? false
            if !granted { self.ping("notifSettings.pushRelay.permissionDenied") }
            self.refreshNotificationPermission()
        }
        #endif
    }

    /// «فعلاً نه»: nothing is switched off; Settings shows each reminder off while iOS has given no permission.
    public func declineNotificationsFromAsk() { markNotifAsked() }

    /// «اجازه بده»: ask again where iOS still can; once she has refused, iOS never asks twice, so the
    /// only way back is the app's own page in Settings.
    public func askNotificationPermissionAgain() {
        #if canImport(UserNotifications) && os(iOS)
        Task { @MainActor in
            let center = UNUserNotificationCenter.current()
            if await center.notificationSettings().authorizationStatus == .denied {
                #if canImport(UIKit)
                if let url = URL(string: UIApplication.openSettingsURLString) { _ = await UIApplication.shared.open(url) }
                #endif
                return
            }
            // A thrown error reads as "not granted", as the callback version's ignored error did.
            let granted = (try? await center.requestAuthorization(options: [.alert, .sound, .badge])) ?? false
            if !granted { self.ping("notifSettings.pushRelay.permissionDenied") }
            self.refreshNotificationPermission()
        }
        #endif
    }

    private func applyBreastCheckReminder(_ on: Bool) {
        var next = vaultState
        next.notifSettings = NotifSettingsModel.withBreastCheckReminder(next.notifSettings, on, today: DateCore.todayISO())
        updateVaultState(next)
    }

    /// Settings «شروع دوباره»: refused under decoy (PrivacyModel.canRestartOnboarding).
    public func restartOnboarding() {
        guard PrivacyModel.canRestartOnboarding(isDecoy: isDecoyMode) else { return }
        var next = vaultState
        next.onboardingPending = true
        updateVaultState(next)
        headerPage = nil
    }

    /// When she last left for the background; 0 once she is back (RelockPolicy).
    private var hiddenAtMillis: Int64 = 0
    private var launched = false

    /// App.jsx's re-lock: more than a minute in the background with a PIN set locks the app again.
    public func scenePhaseChanged(_ phase: ScenePhase) {
        let now = Int64(Date().timeIntervalSince1970 * 1000)
        switch phase {
        case .background:
            UnlockTrace.mark("scene.background locked=\(isLocked)")
            hiddenAtMillis = now
            // Row E1: with a PIN set she is locked from here on as far as the home screen is concerned (the app
            // re-locks after a minute, but only once it is opened again, and iOS may end it before then).
            if vaultState.pinHash != nil { NativeWidgetStore.clearShared() }
            // Leaving with her data open: refresh the notification plan, which the background check needs once
            // the app is locked (the PIN layer closes her data to it). A no-op without a PIN layer.
            if !isLocked && !isDecoyMode { NativeVaultPersistence.refreshPlanInBackground(live: vaultState) }
        case .active:
            UnlockTrace.mark("scene.active")
            #if DEBUG
            let relockLimit = UITestLaunchHooks.relockLimitMs ?? RelockPolicy.hiddenLimitMs
            #else
            let relockLimit = RelockPolicy.hiddenLimitMs
            #endif
            if RelockPolicy.shouldRelock(hasPin: vaultState.pinHash != nil, hiddenAtMillis: hiddenAtMillis, nowMillis: now, limitMs: relockLimit) {
                UnlockTrace.mark("scene.relock WRITE")
                isLocked = true
                UnlockTrace.mark("scene.relock.done")
            }
            hiddenAtMillis = 0
            if !isLocked && vaultState.pinHash != nil { shareWidget() } // back within the minute: unlocked still
            drainPendingWidgetLogsIfSafe() // a widget tap made while she was away (guarded: not locked, not decoy)
            refreshNotificationPermission() // the Calendar ask and Settings' switches follow what iOS allows now
            runAutoBackupIfDue()
            // App.jsx's lastOpenedAt stamp (the stale-app warning's clock), on the open and on return.
            if let stamp = NotificationsAndWidgets.openStamp(lastOpenedAtMillis: vaultState.lastOpenedAtMillis, nowMillis: now, isLaunch: !launched) {
                var next = vaultState
                next.lastOpenedAtMillis = stamp
                updateVaultState(next)
            }
            launched = true
            // App.jsx's heartbeat check, on open.
            if vaultState.profile != nil {
                var r = NativeBackgroundRefreshCoordinator.RefreshRequest(state: vaultState)
                r.isDecoy = isDecoyMode
                UnlockTrace.mark("scene.dailyCheck")
                let out = NativeBackgroundRefreshCoordinator.performOfflineDailyRefresh(r)
                UnlockTrace.mark("scene.dailyCheck.done")
                if out.nextCadence != vaultState.notifCadence {
                    var latest = NativeVaultPersistence.loadVaultState(default: vaultState)
                    latest.notifCadence = out.nextCadence
                    NativeVaultPersistence.saveVaultState(latest)
                    vaultState.notifCadence = out.nextCadence
                }
            }
            #if canImport(BackgroundTasks) && os(iOS)
            NativeBackgroundRefreshCoordinator.scheduleBackgroundRefresh()
            #endif
        default:
            break
        }
    }

    /// App.jsx onComplete: apply the answers (seeding her last period only into an empty history).
    public func completeOnboarding(_ draft: OnboardingFlow.Draft) {
        let hadDays = !vaultState.days.isEmpty
        var next = OnboardingFlow.apply(draft, to: vaultState, today: DateCore.todayISO())
        next.onboardingPending = false
        updateVaultState(next)
        ping(OnboardingFlow.welcomePingKey(draft, today: DateCore.todayISO(), hadDays: hadDays))
        firstTourPending = true
        maybeOpenFirstTour()
    }

    public func openDaySheet(_ iso: String) { selectedDateISO = iso }

    /// The fast log's setup footer: close the day sheet, then open Settings on «پروفایل من». The second
    /// sheet waits for the first to finish leaving; SwiftUI drops a sheet presented mid-dismissal.
    public func openProfileFromDaySheet() {
        selectedDateISO = nil
        settingsOpenCard = "profile"
        Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: 450_000_000)
            // Not if she locked (or concealed) in the meantime: the sheet would open over the lock screen.
            guard let self, !self.isLocked else { return }
            self.headerPage = "settings"
        }
    }

    /// App.jsx `toggleDay`: the display entry she edited, made safe for decoy, stamped and saved at
    /// once. (Until 2026-10-22 edits waited in a draft for «ذخیره و بستن»; swiping the sheet away lost them.)
    public func saveDay(_ iso: String, _ editedDisplayEntry: DayEntry) {
        let rawExisting = vaultState.days[iso]
        var stamped = editedDisplayEntry
        let now = Int64(Date().timeIntervalSince1970 * 1000)
        stamped.modifiedAt = now
        let safeEntry = CoercionSafeStore.preserveDecoyHiddenNested(
            rawExisting: rawExisting,
            editedFromDisplay: stamped,
            isDecoy: isDecoyMode
        )
        var next = vaultState
        if CycleEngine.hasLoggedDay(safeEntry) {
            next.days[iso] = safeEntry
            next.deleted.removeValue(forKey: iso)
        } else {
            next.days.removeValue(forKey: iso)
            if rawExisting != nil { next.deleted[iso] = now }
        }
        updateVaultState(next)
        Haptics.dayWrite(old: rawExisting, new: next.days[iso])
    }

    /// Under decoy these would overwrite a real record the decoy view cannot see, so they do nothing.
    public func setEmergencyContraception(_ type: String?) {
        guard !isDecoyMode else { return }
        var next = vaultState
        var ev = next.contraceptionEvents ?? ContraceptionEvents()
        ev.emergencyContraception = type.map { EmergencyContraceptionEvent(takenOn: DateCore.todayISO(), type: $0) }
        next.contraceptionEvents = ev
        updateVaultState(next)
    }

    /// App.jsx markFastLogSetupSeen: her first log through the fast log retires its setup footer.
    public func markFastLogSetupSeen() {
        guard !vaultState.seenTours.contains(CoercionSafeStore.FAST_LOG_SETUP_SEEN) else { return }
        var next = vaultState
        next.seenTours.insert(CoercionSafeStore.FAST_LOG_SETUP_SEEN)
        updateVaultState(next)
    }

    public func toggleMissedDose() {
        guard !isDecoyMode else { return }
        var next = vaultState
        var ev = next.contraceptionEvents ?? ContraceptionEvents()
        ev.missedDose = analysis.missedDoseManuallyActive ? nil : MissedDoseEvent(loggedOn: DateCore.todayISO())
        next.contraceptionEvents = ev
        updateVaultState(next)
    }

    /// Insights.jsx's year trashcan (App.jsx deleteDays): the RAW days of that calendar year, tombstoned in one
    /// write. Refused under decoy here, in the action, not only by hiding the button: from the decoy view it
    /// would destroy sex, notes and DRSP she cannot see.
    public func deleteYear(_ year: Int) -> Int {
        guard !isDecoyMode else { return 0 }
        let isos = YearReportModel.datesInYear(vaultState.days, year: year, calSystem: calSystem)
        let r = YearReportModel.withDaysDeleted(vaultState, isos: isos, now: Int64(Date().timeIntervalSince1970 * 1000))
        if r.removed > 0 { updateVaultState(r.state); Haptics.pulse(HapticRule.tick) }
        return r.removed
    }

    /// The four-substrate wipe; refused under decoy (App.wipeAll), not only hidden from the decoy view.
    public func wipeAll() {
        guard DataTabModel.canWipe(isDecoy: isDecoyMode) else { return }
        // The monthly backup stops with the vault (its bookmark and passphrase live in it); the file in her folder
        // stays (2026-12-18), and the wipe question said so.
        // The wipe already cleared every store; saving the result would only rewrite it.
        vaultState = NativeVaultPersistence.performFourSubstrateWipe(current: vaultState)
    }

    /// A tab id from a card's button: a bottom-nav tab, or a header page (settings / notifications).
    public func openTab(_ id: String) {
        if let tab = TabItem(rawValue: id) { headerPage = nil; selectedTab = tab } else { headerPage = id }
    }

    public func dismissInsightNote(_ noteId: String) {
        var next = vaultState
        next.noteDismissals = BreastCheckTwinAndImporters.withNoteDismissed(vaultState.noteDismissals, noteId, analysis.lastStart)
        updateVaultState(next)
    }

    private var autoBackupRunning = false

    /// «پشتیبان خودکار ماهانه» (AutoBackup): at a real unlock once the month is up, on return to the app, after setup
    /// and after «الان پشتیبان بگیر». Never under decoy, never locked, never before onboarding. The result is recorded
    /// only if she is still in her real vault: a switch to decoy mid-write must not stamp the decoy copy.
    public func runAutoBackupIfDue() {
        let now = Int64(Date().timeIntervalSince1970 * 1000)
        let needsOnboarding = CoercionSafeStore.needsProfileSetup(profile: vaultState.profile) || vaultState.onboardingPending
        guard !autoBackupRunning,
              AutoBackup.mayRun(vaultState.autoBackup, nowMillis: now, isDecoy: isDecoyMode, isLocked: isLocked, needsOnboarding: needsOnboarding)
        else { return }
        autoBackupRunning = true
        let state = vaultState
        Task { @MainActor in
            let ok = await NativeAutoBackup.run(state)
            autoBackupRunning = false
            guard !isLocked, !isDecoyMode else { return }
            var next = vaultState
            next.autoBackup = ok ? AutoBackup.succeeded(next.autoBackup, nowMillis: now) : AutoBackup.failed(next.autoBackup, nowMillis: now)
            updateVaultState(next)
        }
    }

    public func drainPendingWidgetLogsIfSafe() {
        guard !isLocked && !isDecoyMode else { return }
        let pending = NativeWidgetStore.takePending()
        guard !pending.isEmpty else { return }
        let applicable = NotificationsAndWidgets.selectApplicablePendingLogs(
            logs: pending,
            days: vaultState.days,
            today: DateCore.todayISO(),
            isDecoy: false
        )
        guard !applicable.isEmpty else { return }
        var next = vaultState
        let now = Int64(Date().timeIntervalSince1970 * 1000)
        for iso in applicable { next.days[iso] = DayEntry(flow: "medium", modifiedAt: now) }
        updateVaultState(next)
    }
}

public struct ContentView: View {
    @StateObject private var navigationState = AppNavigationState()
    /// Onboarding's answers, kept here rather than in OnboardingView because the body below is `.id(locale)`:
    /// the first question's language switch would otherwise reset them.
    @StateObject private var onboardingState = OnboardingState()
    @Environment(\.scenePhase) private var scenePhase

    public typealias TabItem = AppNavigationState.TabItem

    public init() {}

    private var colors: DashtanColors { DashtanColors.of(navigationState.theme) }

    /// The app's direction by her language. A sheet is presented outside the view tree that sets it, so each sheet
    /// sets it again (in English the Settings sheet came up right to left, 2026-12-01).
    private var layoutDirection: LayoutDirection { isRtlLocale(navigationState.locale) ? .rightToLeft : .leftToRight }

    /// The header pages' palettes (Android's PageSurface): the doctor report and the notification centre are cream
    /// (`.notif-page`, `.full-cream-theme`), Settings white / warm dark (`.settings-white`), the rest the app's.
    private var headerPageBackground: Color {
        switch navigationState.headerPage {
        case "report", "notifications": return colors.cream
        case "breastcheck", "doctor", "tests": return colors.bg
        default: return colors.settingsPage
        }
    }

    /// index.css's insets for the measured screen (an iPhone-sized default before the first measurement).
    private var shellInsets: ShellInsets {
        let size = navigationState.screenSize
        return size == .zero ? ShellInsets.forScreen(width: 393, height: 852) : ShellInsets.forScreen(width: size.width, height: size.height)
    }

    /// The largest text size the app draws (S5–S17, 2026-12-04): the second accessibility size, where body text is
    /// about twice its default, as Android's largest font scale (200%) is. Past it, at iOS's three larger sizes (body
    /// ×2.4 to ×3.1), an SE had room for a word or two a line: titles were cut to «د…», day numbers became «…» and
    /// labels broke inside words. Text keeps growing up to here; `Font.dashtan` gives large sizes the gentler curve.
    /// Long reading text (a wiki article, a guide, the privacy page) is exempt and grows with her whole setting
    /// (`readingText()`, ReadingText.swift).
    static let maxTypeSize = DynamicTypeSize.accessibility2

    public var body: some View {
        let locale = navigationState.locale
        // Before any tr() below runs, as Android's DashtanRootApp does alongside composition.
        let _ = I18n.setLocale(locale)
        withSheets(Group {
            if navigationState.isLocked {
                PinUnlockView(navigationState: navigationState)
            } else if PrivacyModel.showsOnboarding(needsProfileSetup: CoercionSafeStore.needsProfileSetup(profile: navigationState.displayProfile),
                                                   onboardingPending: navigationState.vaultState.onboardingPending,
                                                   isDecoy: navigationState.isDecoyMode) {
                // Settings «شروع دوباره» (onboardingPending) runs it again, never under decoy.
                // First run (App.jsx `!onboarded`). Keyed on the DISPLAY profile being nil, never on
                // `completedAt == nil`: under decoy displayProfile is DECOY_PROFILE, whose completedAt is
                // nil, and a completedAt test would walk someone under coercion into the profile questions.
                // The first question's language switch writes the same field as Settings' language row (App.jsx
                // passes setAppLocale), so the choice is hers at once and survives a closed app mid-onboarding.
                OnboardingView(s: onboardingState, locale: locale,
                               languageLabels: navigationState.catalog?.languageLabels ?? [:],
                               onLocaleChange: { l in
                                   // It also brings that language's calendar (calendarDefault.js); Settings' row does not.
                                   onboardingState.seedTypingCal(for: l, force: true)
                                   navigationState.setDisplayPrefs(locale: l, calSystem: SettingsModel.defaultCalSystem(for: l))
                               }) { draft in
                    navigationState.completeOnboarding(draft)
                    onboardingState.reset()
                }
            } else {
                mainTabsView
            }
        })
        .id(locale) // re-render every tr() when the language changes
        // The screen's size, which `shellInsets` turns into the tabs' widths. It must not depend on what those tabs
        // then draw: at the largest accessibility text size on an iPhone SE the content pushed the root's width back
        // (375.997, 375.94, 375.75 …), every new width re-made the insets, and the main thread never left layout:
        // the app froze at launch (2026-12-02). So the measured box takes the whole proposal, and the size is stored
        // through MeasuredWrite, so a sub-point wobble cannot re-trigger it.
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .onGeometryChange(for: CGSize.self) { $0.size } action: { MeasuredWrite.store($0, navigationState, \.screenSize) }
        .onGeometryChange(for: CGFloat.self) { $0.safeAreaInsets.top } action: { MeasuredWrite.store($0, navigationState, \.safeAreaTop) }
        .environment(\.shellInsets, shellInsets)
        .environment(\.notifPageTop, max(14, 56 - navigationState.safeAreaTop))
        // The PWA's design system (UI/DashtanTheme.swift): tokens, Vazirmatn as the default face.
        .environment(\.dashtanColors, colors)
        .font(.dashtan(DashtanDimens.fsBase))
        .foregroundColor(colors.text)
        .tint(colors.signal)
        .background(colors.bg.ignoresSafeArea())
        .environment(\.layoutDirection, layoutDirection)
        .environment(\.locale, Locale(identifier: I18n.baseLanguage(locale)))
        .typeSizeCeiling()
        .preferredColorScheme(navigationState.theme == "light" ? .light : .dark)
        .onAppear {
            if navigationState.vaultState.pinHash != nil {
                navigationState.isLocked = true
            }
            navigationState.drainPendingWidgetLogsIfSafe()
            navigationState.runAutoBackupIfDue()
            navigationState.seedSuggestedDoctorsIfDue()
            #if DEBUG
            // Simulator checks only: `-dashtanOpenDay` opens today's day sheet at launch (with `-dashtanOpenRow <id>`,
            // DaySheetScreen opens that row), so a screen can be captured without tapping. Never in a release build.
            // An ISO date after it opens that day instead (a past day has no fast log above the rows).
            let args = ProcessInfo.processInfo.arguments
            if let k = args.firstIndex(of: "-dashtanOpenDay"), !navigationState.isLocked {
                let next = k + 1 < args.count ? args[k + 1] : ""
                navigationState.selectedDateISO = next.hasPrefix("-") || next.isEmpty ? DateCore.todayISO() : next
                if args.contains("-dashtanSheetLarge") { navigationState.daySheetDetent = .large }
            }
            // `-dashtanOpenGame <id>`: the Rest tab with that game open (RestScreenView reads the id).
            if args.contains("-dashtanOpenGame"), !navigationState.isLocked { navigationState.selectedTab = .games }
            // `-dashtanOpenTab <calendar|insights|data|games|screening>`: start on that tab (the screen tour, ScreenTourTests).
            if let k = args.firstIndex(of: "-dashtanOpenTab"), k + 1 < args.count, let tab = AppNavigationState.TabItem(rawValue: args[k + 1]),
               !navigationState.isLocked { navigationState.selectedTab = tab }
            // `-dashtanOpenPage <settings|notifications|report|…>` opens a header page; `-dashtanOpenWiki` the wiki page.
            if let k = args.firstIndex(of: "-dashtanOpenPage"), k + 1 < args.count, !navigationState.isLocked { navigationState.headerPage = args[k + 1] }
            // `-dashtanSettingsCard <lock|profile|notif|device|language>`: Settings with that card open (with
            // `-dashtanOpenPage settings`). `-dashtanOpenPage privacy` opens the privacy page on its own.
            if let k = args.firstIndex(of: "-dashtanSettingsCard"), k + 1 < args.count, !navigationState.isLocked {
                navigationState.settingsOpenCard = args[k + 1]
            }
            // `-dashtanOpenWiki <article-id>` opens that article instead of the search page.
            if let k = args.firstIndex(of: "-dashtanOpenWiki"), !navigationState.isLocked {
                let next = k + 1 < args.count ? args[k + 1] : ""
                navigationState.wikiTarget = next.isEmpty || next.hasPrefix("-") ? .search : .article(next)
            }
            #endif
        }
        .onChange(of: scenePhase) { _, phase in navigationState.scenePhaseChanged(phase) }
    }

    private func header(_ a: AnalyzeResult, _ days: [String: DayEntry]) -> some View {
        let cards = navigationState.centreCards(analysis: a, displayDays: days)
        return AppHeaderView(
            onNotifications: { navigationState.headerPage = "notifications" },
            onSettings: { navigationState.headerPage = "settings" },
            onQuickLock: navigationState.vaultState.pinHash != nil ? { navigationState.isLocked = true } : nil,
            unreadNotifs: FeedModel.unreadCount(cards, today: DateCore.todayISO(), navigationState.vaultState.notifRead),
            onHelp: { navigationState.tourScreen = TourModel.tabToScreen(navigationState.selectedTab.rawValue) }
        )
    }

    /// Calendar / Insights / <optional, in pool order> / Data: Data stays last so its position never
    /// moves as optional tabs are toggled (App.jsx nav).
    private var navTabs: [TabItem] {
        let optional = navigationState.enabledOptionalTabs
        let middle: [TabItem] = [.games, .screening].filter { optional.contains($0.rawValue) }
        return [.calendar, .insights] + middle + [.data]
    }

    private func insightsRequest(_ a: AnalyzeResult, _ days: [String: DayEntry]) -> InsightsModel.Request {
        let display = navigationState.displayVault
        return InsightsModel.Request(
            a: a, days: days, today: DateCore.todayISO(), profile: display.profile, trackingGoal: display.trackingGoal,
            calSystem: navigationState.calSystem, enabledTabs: navigationState.enabledOptionalTabs,
            noteDismissals: navigationState.vaultState.noteDismissals,
            mrsAssessments: MrsArchive.visible(navigationState.vaultState.backupPassthroughJson, isDecoy: navigationState.isDecoyMode),
            drspEnabled: display.drspEnabled == true)
    }

    private func visitPrep(_ a: AnalyzeResult, _ days: [String: DayEntry]) -> VisitPrep? {
        guard let catalog = navigationState.catalog else { return nil }
        let vault = navigationState.vaultState
        let brief = VisitBriefModel.brief(.init(a: a, days: days, today: DateCore.todayISO(), calSystem: vault.displayPrefs.calSystem,
                                                includeSex: vault.reportInclude.contains("sex"), catalog: catalog))
        let nav = navigationState
        return VisitPrep(brief: brief, ticks: nav.visitTicks) { q in
            if nav.visitTicks.contains(q) { nav.visitTicks.remove(q) } else { nav.visitTicks.insert(q) }
        }
    }

    @ViewBuilder private func tabContent(_ currentAnalysis: AnalyzeResult, _ currentDisplayDays: [String: DayEntry]) -> some View {
        switch navigationState.selectedTab {
        case .calendar:
            CalendarScreenView(navigationState: navigationState, analysis: currentAnalysis, displayDays: currentDisplayDays)
        case .insights:
            NavigationStack {
                if let catalog = navigationState.catalog {
                    InsightsScreenView(request: insightsRequest(currentAnalysis, currentDisplayDays), catalog: catalog, actions: InsightsActions(
                        onDismissNote: navigationState.dismissInsightNote,
                        onOpenTab: navigationState.openTab,
                        onDeleteYear: navigationState.isDecoyMode ? nil : { navigationState.deleteYear($0) },
                        onPing: { navigationState.ping($0, values: $1) },
                        onNoMissedPeriod: { start, on in
                            var e = navigationState.displayDays[start] ?? DayEntry()
                            e.noMissedPeriod = on
                            navigationState.saveDay(start, e)
                        },
                        onOpenWikiSearch: insightsWikiSearch))
                }
            }
        case .data:
            DataScreenView(vault: navigationState.vaultState, isDecoy: navigationState.isDecoyMode, actions: DataScreenActions(
                onReplaceVault: navigationState.updateVaultState,
                onPing: navigationState.ping,
                onWipeAll: navigationState.wipeAll,
                onOpenTab: navigationState.openTab,
                visitPrep: visitPrep(currentAnalysis, currentDisplayDays)))
        case .games:
            RestScreenView(navigationState: navigationState)
        case .screening:
            ScreeningScreen(locale: navigationState.locale, saved: ScreeningSaving(
                // The display copy: empty under decoy, so no card line, no list and no count there.
                results: navigationState.displayVault.screeningResults,
                calSystem: navigationState.vaultState.displayPrefs.calSystem,
                // Absent under decoy (no button), and each action refuses under decoy too (ScreeningArchive).
                onSave: navigationState.isDecoyMode ? nil : { navigationState.saveScreeningResult(toolId: $0, summary: $1) },
                onDelete: navigationState.isDecoyMode ? nil : { navigationState.deleteScreeningResult(id: $0) },
                onRestore: navigationState.isDecoyMode ? nil : { navigationState.restoreScreeningResult(id: $0) }),
                onOpenBreastCheck: { navigationState.openTab("breastcheck") })
        }
    }

    private var mainTabsView: some View {
        let currentAnalysis = navigationState.analysis
        let currentDisplayDays = navigationState.displayDays
        let catalog = navigationState.catalog

        return ZStack(alignment: .bottom) {
            VStack(spacing: 0) {
                header(currentAnalysis, currentDisplayDays)
                tabContent(currentAnalysis, currentDisplayDays)
                    .environment(\.profileName, DataTabModel.profileName(navigationState.vaultState.backupPassthroughJson))
                    .environment(\.quickLockAction, quickLock)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
            // The floating pill nav (index.css .nav) replaces the system tab bar.
            FloatingNavView(tabs: navTabs, active: $navigationState.selectedTab)
            // The wiki page covers the header too: it carries the quick-lock.
            if let target = navigationState.wikiTarget { wikiPage(target, currentAnalysis).quickLockBar(quickLock, background: colors.cream) }
        }
        .overlay(alignment: .bottom) {
            // slideDown (index.css): the ping comes in from 10 pt above, fading; at once under reduced motion (C5).
            pingBanner.motionAnimation(.easeOut(duration: 0.3), value: navigationState.pingMessage)
        }
        .overlayPreferenceValue(TourTargetsKey.self) { anchors in
            if let id = navigationState.tourScreen, let screen = catalog?.helpScreens?.first(where: { $0.id == id }) {
                GeometryReader { proxy in
                    TourOverlayView(screen: screen, targets: id == "calendar" ? anchors.mapValues { proxy[$0] } : [:],
                                    onClose: { navigationState.tourScreen = nil },
                                    onOpenCatalog: { navigationState.tourScreen = nil; navigationState.helpGuideScreen = id })
                }
                // The scrim covers the header and its lock: the tour carries one of its own.
                .overlay(alignment: .topTrailing) {
                    if let lock = quickLock { SheetQuickLockButton(action: lock).padding(.horizontal, 12) }
                }
            }
        }
        .onChange(of: navigationState.selectedTab) { _, _ in navigationState.maybeOpenFirstTour() }
        .onChange(of: navigationState.isLocked) { _, _ in navigationState.maybeOpenFirstTour() }
    }

    /// Every sheet, presented from the ROOT (batch Y7–Y9, 2026-12-01). They hung on `mainTabsView`, which the lock
    /// screen replaces: the presenter left the tree in the same update that cleared the state, so SwiftUI never took
    /// the sheet down and Settings stayed drawn OVER the lock screen (and came back on unlock, into decoy too). The
    /// root is always there, and each sheet is also gated on `!isLocked`.
    /// The header's quick-lock, for the sheets that cover the header; nil without a PIN, exactly as the header's.
    private var quickLock: (() -> Void)? {
        navigationState.vaultState.pinHash != nil ? { navigationState.isLocked = true } : nil
    }

    private func withSheets<V: View>(_ content: V) -> some View {
        content
        .sheet(isPresented: Binding(get: { !navigationState.isLocked && navigationState.helpGuideScreen != nil }, set: { if !$0 { navigationState.helpGuideScreen = nil } })) {
            HelpGuideDrawerView(screens: navigationState.catalog?.helpScreens ?? [], initialScreen: navigationState.helpGuideScreen,
                                onClose: { navigationState.helpGuideScreen = nil })
                .environment(\.quickLockAction, quickLock)
                .quickLockBar(quickLock, background: colors.bg)
                .presentationDetents([.large])
        }
        .sheet(isPresented: Binding(
            get: { !navigationState.isLocked && navigationState.headerPage != nil },
            set: { if !$0 { navigationState.headerPage = nil } }
        )) {
            NavigationStack {
                if navigationState.headerPage == "notifications" {
                    NotificationsScreenView(navigationState: navigationState, analysis: navigationState.analysis, displayDays: navigationState.displayDays)
                } else if navigationState.headerPage == "breastcheck" {
                    BreastCheckScreenView(navigationState: navigationState, analysis: navigationState.analysis)
                } else if navigationState.headerPage == "doctor" {
                    DoctorScreenView(navigationState: navigationState)
                } else if navigationState.headerPage == "report" {
                    ReportScreenView(navigationState: navigationState, analysis: navigationState.analysis, displayDays: navigationState.displayDays)
                } else if navigationState.headerPage == "tests" {
                    TestsScreenView(navigationState: navigationState, analysis: navigationState.analysis)
                } else if navigationState.headerPage == "privacy" {
                    // Reached in the app through Settings; only the DEBUG `-dashtanOpenPage privacy` opens it here.
                    PrivacyScreenView()
                } else {
                    SettingsScreenView(navigationState: navigationState, analysis: navigationState.analysis)
                }
            }
            .environment(\.dashtanColors, colors)
            .environment(\.layoutDirection, layoutDirection)
            .typeSizeCeiling()
            .environment(\.locale, Locale(identifier: I18n.baseLanguage(navigationState.locale)))
            .environment(\.notifPageTop, 14)
            .environment(\.quickLockAction, quickLock)
            .font(.dashtan(DashtanDimens.fsBase))
            .quickLockBar(quickLock, background: headerPageBackground)
            .presentationBackground(headerPageBackground)
        }
        .sheet(isPresented: Binding(
            get: { !navigationState.isLocked && navigationState.selectedDateISO != nil },
            set: { if !$0 { navigationState.selectedDateISO = nil } }
        )) {
            if let iso = navigationState.selectedDateISO, let catalog = navigationState.catalog {
                VStack(spacing: 0) {
                    DaySheetHandle(full: navigationState.daySheetDetent == .large) {
                        navigationState.daySheetDetent = navigationState.daySheetDetent == .large ? .medium : .large
                    }
                    DaySheetHeaderView(iso: iso, calSystem: navigationState.calSystem, onClose: { navigationState.selectedDateISO = nil },
                                       onQuickLock: quickLock)
                    DaySheetScreen(
                        iso: iso,
                        entry: navigationState.displayDays[iso] ?? DayEntry(),
                        analysis: navigationState.analysis,
                        profile: navigationState.displayProfile,
                        trackingGoal: navigationState.displayVault.trackingGoal,
                        drspEnabled: navigationState.vaultState.drspEnabled == true,
                        calSystem: navigationState.calSystem,
                        catalog: catalog,
                        enabledSymptoms: navigationState.vaultState.enabledSymptoms,
                        onLog: { navigationState.saveDay(iso, $0) },
                        onEmergencyContraception: navigationState.setEmergencyContraception,
                        onMissedDoseToggle: navigationState.toggleMissedDose,
                        isDecoy: navigationState.isDecoyMode,
                        onBleedAnswer: { w in
                            navigationState.saveDay(w.start, w.action.applied(to: navigationState.displayDays[w.start] ?? DayEntry()))
                        },
                        onOpenProfile: navigationState.openProfileFromDaySheet,
                        seenTours: navigationState.vaultState.seenTours,
                        onFastLogUsed: navigationState.markFastLogSetupSeen
                    )
                }
                // index.css `.day-sheet` (a523d8e): black with the DARK tokens in both themes, 29pt top corners.
                .environment(\.dashtanColors, .daySheet)
                .environment(\.layoutDirection, layoutDirection)
                .typeSizeCeiling()
                .environment(\.locale, Locale(identifier: I18n.baseLanguage(navigationState.locale)))
                .environment(\.shellInsets, shellInsets)
                .environment(\.quickLockAction, quickLock)
                .font(.dashtan(DashtanDimens.fsBase))
                .foregroundColor(DashtanColors.daySheet.text)
                .presentationDetents([.medium, .large], selection: $navigationState.daySheetDetent)
                // The PWA's sheet has no grab bar; DaySheetHandle is its hidden `.day-sheet-handle` button (946b3f3).
                .presentationDragIndicator(.hidden)
                .presentationBackground(Color.black)
                .presentationCornerRadius(29)
            }
        }
    }

    /// Insights «سؤال داری؟»: never under decoy (WikiMoments' gate).
    private var insightsWikiSearch: (() -> Void)? {
        guard let open = navigationState.wikiOpener,
              WikiMoments.showsInsightsSearch(isDecoy: navigationState.isDecoyMode) else { return nil }
        return { open(.search) }
    }

    /// The wiki page over the tabs and the nav (.notif-page). The «آزمایشی» answers are built outside decoy only.
    private func wikiPage(_ target: WikiTarget, _ a: AnalyzeResult) -> some View {
        let nav = navigationState
        let notes = nav.isDecoyMode ? nil : ArticleNoteContext(.init(
            reader: .init(a: a, today: DateCore.todayISO(), lifeStage: nav.displayProfile?.lifeStage, audience: nav.wikiAudience),
            calSystem: nav.calSystem, drspEnabled: nav.displayVault.drspEnabled == true,
            onStartCheck: { nav.wikiTarget = .check($0) }))
        return WikiPageView(req: WikiPageRequest(target: target, locale: nav.locale, isDecoy: nav.isDecoyMode,
                                                 lifeStage: nav.displayProfile?.lifeStage, notes: notes, onClose: { nav.wikiTarget = nil }))
            .id(target.key)
    }

    @ViewBuilder private var pingBanner: some View {
        if let message = navigationState.pingMessage {
            Text(message)
                .font(.dashtan(14))
                .padding(12)
                .background(Capsule().fill(Color.secondary.opacity(0.9)))
                .padding(.bottom, 80)
                .transition(.opacity.combined(with: .offset(y: -10)))
                .task(id: message) {
                    try? await Task.sleep(nanoseconds: 3_000_000_000)
                    await MainActor.run { if navigationState.pingMessage == message { navigationState.pingMessage = nil } }
                }
        }
    }
}

// MARK: - Insights notes, Data, Settings & PIN views



@MainActor final class PinUnlockState: ObservableObject {
    @Published var pin = ""
    @Published var wrong = false
    @Published var busy = false
    /// The wait after too many wrong PINs, in milliseconds (PinDelay).
    @Published var waitLeft: Int64 = 0
    func refreshWait() { waitLeft = PinDelay.waitLeft(PinTriesStore.read(), nowMillis: Int64(Date().timeIntervalSince1970 * 1000)) }
    /// The column's measured height (it places the column; see PinUnlockView). 314 is its height at the default size.
    @Published var columnHeight: CGFloat = 314
}

/// components.jsx LockScreen: the PWA's words, digits only (Persian digits converted), real PIN checked
/// first, and the 600k-round check off the main thread.
struct PinUnlockView: View {
    @ObservedObject var navigationState: AppNavigationState
    @StateObject private var s = PinUnlockState()
    @Environment(\.dashtanColors) private var c
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        // components.jsx LockScreen's inline styles: a column, 18pt apart, 24pt from the edges, 180pt-wide controls;
        // the PIN field takes focus at once (`autoFocus`), so the keyboard is up.
        //
        // The column never moves (2026-12-02). Centred in the space above the keyboard, it jumped whenever that space
        // changed: as the keyboard rose, when a hardware keyboard minimized it (XCTest types through one, and the
        // stress test's tap then landed where the button had been), and when the wrong-PIN line was inserted above
        // the button. So the screen ignores the keyboard, the column hangs from the top at a fifth of the room left
        // over (which keeps it above the keyboard on a 4.7" phone), and the error line's space is always kept.
        //
        // At the largest text sizes the column was taller than the room above the keyboard on an iPhone SE, and the
        // unlock button sat under the keyboard (2026-12-02). So the screen's text stops growing at the third
        // accessibility size (still about twice the default), the decorative lock glyph goes at accessibility sizes,
        // and the column is placed by its measured height. That measurement only moves the padding above the
        // column, which cannot change the column's height, so it cannot loop.
        GeometryReader { g in
            VStack(spacing: 18) {
                if !typeSize.isAccessibilitySize { LockScreenGlyph() }
                Text(tr("lockScreen.dialog.title")).font(.dashtan(18)).foregroundStyle(c.text)
                Text(tr("lockScreen.dialog.subtitle")).font(.dashtan(12)).foregroundStyle(c.textDim)
                PinField(text: Binding(get: { s.pin }, set: { s.wrong = false; s.pin = LockModel.normalizePin($0) }), placeholder: nil,
                         style: .lockScreen, autoFocus: true, ariaLabel: tr("lockScreen.dialog.subtitle"), onDone: submit)
                    .frame(width: 180, height: 52)   // empty it measured 51, with dots 52: the button moved a point
                // The error line's height is always kept by a hidden space; the error itself exists only after a wrong
                // PIN. An always-present error at opacity 0 was still found by XCUITest, so a wrong-PIN check passed
                // with no PIN refused (caught by a negative control, 2026-12-02).
                Text(verbatim: " ").font(.dashtan(12)).hidden()
                    .overlay {
                        if s.waitLeft > 0 {
                            Text(tr("lockScreen.dialog.waitText", ["time": LocaleDigits.toLocaleDigits(PinDelay.format(s.waitLeft), locale: I18n.locale)]))
                                .font(.dashtan(12)).foregroundStyle(c.signal).fixedSize()
                        } else if s.wrong {
                            Text(tr("lockScreen.dialog.errorText")).font(.dashtan(12)).foregroundStyle(c.signal).fixedSize()
                        }
                    }
                PwaButton(label: tr("lockScreen.dialog.unlockButton"), icon: nil, kind: .plain, enabled: !s.busy && s.waitLeft == 0, action: submit)
                    // At accessibility sizes the label wrapped at 180pt and the taller button reached under the keyboard.
                    .frame(width: typeSize.isAccessibilitySize ? nil : 180)
                    .frame(maxWidth: typeSize.isAccessibilitySize ? 320 : nil)
            }
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { MeasuredWrite.store($0, s, \.columnHeight) }
            .padding(.horizontal, 24)
            .padding(.top, max(16, (g.size.height - s.columnHeight) * 0.2))
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        }
        .dynamicTypeSize(...DynamicTypeSize.accessibility3)
        .ignoresSafeArea(.keyboard)
        .background(c.bg)
        // The PWA's `role="dialog" aria-label`: ONE container carrying the name, its children keeping their own. A bare
        // .accessibilityLabel on the VStack relabelled every child, so VoiceOver read the title, the PIN field and the
        // unlock button all as «قفل برنامه» (found by DashtanUITests, 2026-12-01).
        .accessibilityElement(children: .contain)
        .accessibilityLabel(tr("lockScreen.dialog.ariaLabel"))
        .task(id: s.waitLeft > 0) {
            s.refreshWait()
            while s.waitLeft > 0 && !Task.isCancelled { try? await Task.sleep(nanoseconds: 1_000_000_000); s.refreshWait() }
        }
    }

    private func submit() {
        s.refreshWait()
        guard !s.pin.isEmpty, !s.busy, s.waitLeft == 0 else { UnlockTrace.mark("submit.ignored empty=\(s.pin.isEmpty) busy=\(s.busy)"); return }
        UnlockTrace.begin()
        s.busy = true
        let candidate = s.pin, vault = navigationState.vaultState
        Task {
            // 600k PBKDF2 rounds, once or twice, and once more to open the data key: off the main thread. The real
            // PIN opens her data, the decoy PIN the decoy copy (PinVault); nil keeps what the screen holds.
            // UnlockTrace marks each step (DEBUG only), so a stall can be placed before or after the first write.
            let (outcome, unlocked) = await Task.detached { () -> (CoercionSafeStore.PinVerifyOutcome, VaultState?) in
                UnlockTrace.mark("verify.start")
                let o = CoercionSafeStore.verifyPin(candidatePin: candidate, state: vault)
                UnlockTrace.mark("verify.done")
                switch o {
                case .invalidPin: return (o, nil)
                case .decoyUnlock: return (o, NativeVaultPersistence.openDecoy())
                case .realUnlock, .noPinConfigured: return (o, NativeVaultPersistence.openReal(pin: candidate))
                }
            }.value
            let opened = await seedDecoyPinForUITests(outcome, unlocked)
            UnlockTrace.mark("main.resumed")
            s.busy = false
            if outcome == .invalidPin { PinTriesStore.recordWrong(nowMillis: Int64(Date().timeIntervalSince1970 * 1000)) } else { PinTriesStore.clear() }
            switch outcome {
            case .realUnlock, .noPinConfigured:
                if let opened { navigationState.vaultState = opened }
                navigationState.isDecoyMode = false
                navigationState.isLocked = false
            case .decoyUnlock:
                NativeNotificationDispatcher.cancelAllOnDecoyOrWipe()
                if let opened { navigationState.vaultState = opened }
                navigationState.isDecoyMode = true
                navigationState.isLocked = false
            case .invalidPin:
                s.wrong = true; s.pin = ""; s.refreshWait()
            }
        }
    }

    /// UITestLaunchHooks `-dashtanSeedDecoyPin` (DEBUG only; Release returns `unlocked` untouched): on a real unlock
    /// that finds no decoy PIN, run what Settings' decoy «ذخیره» runs, `LockModel.setDecoy` and then
    /// `updateVaultState` (whose save writes the decoy copy), before the lock screen goes.
    private func seedDecoyPinForUITests(_ outcome: CoercionSafeStore.PinVerifyOutcome, _ unlocked: VaultState?) async -> VaultState? {
        #if DEBUG
        guard outcome == .realUnlock, let decoyPin = UITestLaunchHooks.seedDecoyPin,
              let real = unlocked, real.decoyHash == nil else { return unlocked }
        navigationState.vaultState = real
        let seeded = await Task.detached { LockModel.setDecoy(real, pin: decoyPin, repeat: decoyPin) }.value
        guard case .done(let next, _) = seeded else { return unlocked }
        navigationState.updateVaultState(next)
        return navigationState.vaultState
        #else
        return unlocked
        #endif
    }
}
