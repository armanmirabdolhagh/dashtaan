import CoreGraphics

/// The ONE guard for a view that measures itself and stores what it measured.
///
/// Such a write redraws the view, the redraw can move the measured frame, and the new frame is written again. Twice
/// that loop never settled and froze the app with the main thread stuck in layout: at launch on an iPhone SE at the
/// largest text size (the root's width came back 375.997, 375.94, 375.75 …, 2026-12-02) and in Rest › Versus on an
/// iPhone 17 (row S4 of the iOS parity audit: the panel's top moved by a fraction of a point on every redraw).
/// Each was fixed on its own (whole-point rounding; a half-point tolerance). This replaces both with one rule for
/// every `onGeometryChange` in the app: a measurement is stored only when it differs from the STORED value by half a
/// point or more.
///
/// A tolerance against the stored value, not rounding: rounding alone still loops on a value that wobbles across a
/// half (375.49 ↔ 375.51 rounds to 375 ↔ 376, a whole point each time). With the tolerance, a sub-half-point wobble
/// writes nothing and a real change (rotation, a game opening, a text-size change) is written at once.
/// Guarded by `MeasuredWriteTests`: the rule itself, and a scan that fails on an `onGeometryChange` in `UI/` that
/// writes anything without it.
enum MeasuredWrite {
    static let tolerance: CGFloat = 0.5

    /// Writes `value` into `root[keyPath:]` only when it differs from what is stored there by `tolerance` or more.
    /// Returns whether it wrote.
    @MainActor @discardableResult
    static func store<Root: AnyObject, Value: MeasuredValue>(_ value: Value, _ root: Root, _ keyPath: ReferenceWritableKeyPath<Root, Value>) -> Bool {
        let stored = root[keyPath: keyPath]
        guard value.differs(from: stored) else {
            #if DEBUG && os(iOS)
            // A held wobble: the evidence a loop would have needed (the background freeze).
            UnlockTrace.mark("layout.held \(keyPath) \(stored) -> \(value)")
            #endif
            return false
        }
        #if DEBUG && os(iOS)
        UnlockTrace.mark("layout.write \(keyPath) \(stored) -> \(value)")
        #endif
        root[keyPath: keyPath] = value
        return true
    }
}

/// A measurement `MeasuredWrite` can compare.
protocol MeasuredValue {
    func differs(from stored: Self) -> Bool
}

extension CGFloat: MeasuredValue {
    func differs(from stored: CGFloat) -> Bool { abs(self - stored) >= MeasuredWrite.tolerance }
}

extension Double: MeasuredValue {
    func differs(from stored: Double) -> Bool { abs(self - stored) >= Double(MeasuredWrite.tolerance) }
}

extension CGSize: MeasuredValue {
    func differs(from stored: CGSize) -> Bool { width.differs(from: stored.width) || height.differs(from: stored.height) }
}
