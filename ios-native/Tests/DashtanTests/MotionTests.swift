import Testing
import Foundation
@testable import Dashtan

/// Batch C of the iOS parity audit (2026-12-04): the PWA's small motions, and C6, the rule that all of them stop
/// under reduced motion (`index.css`'s global `prefers-reduced-motion` block cuts every animation AND transition).
extension DashtanTests {
@Suite("Motion (C1–C6)")
struct MotionTests {
    /// eq-bounce: .4 at the start and end of each second, full height at the half; each bar offset by its delay.
    @Test func equaliserFollowsEqBounce() {
        #expect(abs(EqualiserBars.scale(at: 0, delay: 0) - 0.4) < 1e-9)
        #expect(abs(EqualiserBars.scale(at: 0.5, delay: 0) - 1.0) < 1e-9)
        #expect(abs(EqualiserBars.scale(at: 1.0, delay: 0) - 0.4) < 1e-9)
        #expect(abs(EqualiserBars.scale(at: 0.7, delay: 0.2) - 1.0) < 1e-9)
        for i in 0..<200 {
            let v = EqualiserBars.scale(at: Double(i) * 0.037, delay: 0.4)
            #expect(v >= 0.4 - 1e-9 && v <= 1.0 + 1e-9)
        }
        // Control: the bars are not all in step (the delays are what make it read as an equaliser).
        #expect(EqualiserBars.scale(at: 0.2, delay: 0) != EqualiserBars.scale(at: 0.2, delay: 0.2))
    }

    /// C6: no view in Dashtan/ animates except through a helper that reads `accessibilityReduceMotion`. A bare
    /// `.animation(` or `withAnimation` outside Motion.swift must sit in a file that reads the setting itself.
    @Test func everyAnimationChecksReducedMotion() throws {
        let root = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
            .deletingLastPathComponent().appendingPathComponent("Dashtan")
        let files = FileManager.default.enumerator(at: root, includingPropertiesForKeys: nil)!
            .compactMap { $0 as? URL }.filter { $0.pathExtension == "swift" }
        #expect(files.count > 20)
        var offenders: [String] = []
        for f in files where f.lastPathComponent != "Motion.swift" {
            let s = try String(contentsOf: f, encoding: .utf8)
            let animates = s.contains(".animation(") || s.contains("withAnimation") || s.contains("keyframeAnimator")
                || s.contains("repeatForever")
            if animates && !s.contains("accessibilityReduceMotion") { offenders.append(f.lastPathComponent) }
        }
        #expect(offenders.isEmpty, "animates without reading accessibilityReduceMotion: \(offenders)")
        // Control: Motion.swift itself is the reference shape, and it does read the setting.
        let motion = try String(contentsOf: root.appendingPathComponent("UI/Motion.swift"), encoding: .utf8)
        #expect(motion.contains("accessibilityReduceMotion"))
    }
}
}
