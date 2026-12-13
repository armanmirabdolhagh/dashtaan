import SwiftUI

#if !TESTING && !SWIFT_PACKAGE
@main
#endif
struct DashtanApp: App {
    @Environment(\.scenePhase) private var scenePhase

    init() {
        #if canImport(BackgroundTasks) && os(iOS)
        NativeBackgroundRefreshCoordinator.registerBackgroundRefresh()
        #endif
        #if DEBUG
        // Before ContentView's state reads the vault and today (AppNavigationState.launchVault).
        UITestLaunchHooks.apply()
        #endif
    }

    var body: some Scene {
        WindowGroup {
            ZStack {
                // Direction and colour scheme follow her language and theme, set inside ContentView.
                ContentView()
                    .privacySensitive()

                if scenePhase != .active {
                    Color.black
                        .ignoresSafeArea()
                        .overlay(
                            Text("دشتان")
                                .font(.title2)
                                .fontWeight(.semibold)
                                .foregroundColor(.white.opacity(0.6))
                        )
                }
            }
        }
    }
}
