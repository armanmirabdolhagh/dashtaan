import Foundation

/// One record form's save at a time (DoctorPage.jsx addVisit / TestsPage.jsx addTest). A second tap while a
/// save is running is ignored, as the PWA's `if (saving) return` does, and a save that throws becomes
/// `onFailure` (the PWA's catch: «file too large») instead of a silent nothing. `onBusy` reports the state so
/// the form can show «در حال ذخیره…». Main actor only, like the taps. Twin of `SaveGate.kt` (788a48a).
@MainActor
public final class SaveGate {
    public private(set) var busy = false
    private let onBusy: (Bool) -> Void

    public init(onBusy: @escaping (Bool) -> Void = { _ in }) { self.onBusy = onBusy }

    /// Runs `block` unless a save is already running; false when the tap was ignored.
    @discardableResult
    public func run(onFailure: (Error) -> Void, _ block: () async throws -> Void) async -> Bool {
        guard !busy else { return false }
        busy = true
        onBusy(true)
        defer { busy = false; onBusy(false) }
        do {
            try await block()
        } catch is CancellationError {
            // The screen went away; nothing to report.
        } catch {
            onFailure(error)
        }
        return true
    }
}
