#if canImport(UIKit) && os(iOS)
import UIKit

/// The backstop under `AppNavigationState.closeEverythingOpen` (batch Y7–Y9, 2026-12-01). Clearing a sheet's state
/// dismisses it in the ordinary case, but a sheet that was up while the app sat in the background stayed drawn OVER
/// the 60 s re-lock screen: SwiftUI did not act on the cleared binding as the scene came back to the foreground
/// (DashtanUITests' Y7, seen on the simulator). So a lock and the way into decoy also dismiss, at the UIKit level and
/// without animation, whatever each window's root is presenting: nothing she had open may be on screen with the lock.
@MainActor enum PresentedSheets {
    static func dismissAll() {
        dismissNow()
        // Once more on the next turn of the run loop: a scene still becoming active can ignore the first request.
        DispatchQueue.main.async { dismissNow() }
    }

    private static func dismissNow() {
        for case let scene as UIWindowScene in UIApplication.shared.connectedScenes {
            for window in scene.windows {
                if let root = window.rootViewController, root.presentedViewController != nil {
                    root.dismiss(animated: false)
                }
            }
        }
    }
}
#endif
