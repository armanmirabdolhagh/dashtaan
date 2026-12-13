import Testing
import Foundation
import CoreGraphics
@testable import Dashtan

/// The one guard against layout loops (`Dashtan/UI/MeasuredWrite.swift`): the SE launch freeze (2026-12-02) and
/// Rest › Versus (row S4, 2026-12-03) were both a view storing a measurement of itself that moved a fraction of a
/// point on every redraw.
extension DashtanTests {
@Suite("Measured writes", .serialized)
@MainActor
struct MeasuredWriteTests {
    final class Box { var d = 0.0; var f: CGFloat = 0; var size = CGSize.zero }

    @Test("a sub-half-point wobble writes nothing; a real change writes at once")
    func rule() {
        let b = Box()
        #expect(MeasuredWrite.store(375.997, b, \.d))
        // The SE launch freeze's sequence: each re-measure a little smaller. None may write.
        for w in [375.94, 375.75, 375.6] { #expect(!MeasuredWrite.store(w, b, \.d)) }
        #expect(b.d == 375.997)
        #expect(MeasuredWrite.store(320.0, b, \.d))
        #expect(MeasuredWrite.store(CGFloat(12.25), b, \.f))
        #expect(!MeasuredWrite.store(CGFloat(12.7), b, \.f))
        #expect(MeasuredWrite.store(CGFloat(12.75), b, \.f)) // exactly half a point is a change
        #expect(MeasuredWrite.store(CGSize(width: 375, height: 667), b, \.size))
        #expect(!MeasuredWrite.store(CGSize(width: 375.4, height: 666.6), b, \.size))
        #expect(MeasuredWrite.store(CGSize(width: 375, height: 600), b, \.size))
    }

    /// Why a tolerance and not rounding: a value wobbling across a half rounds to a different whole point each time.
    @Test("a wobble across a half settles, where rounding would flip every time")
    func acrossAHalf() {
        let b = Box()
        var writes = 0
        for i in 0..<100 { if MeasuredWrite.store(i % 2 == 0 ? 375.49 : 375.51, b, \.d) { writes += 1 } }
        #expect(writes == 1)
        let rounded = (0..<100).map { ($0 % 2 == 0 ? 375.49 : 375.51).rounded() }
        #expect(Set(rounded).count == 2) // the old guard would have written all hundred
    }

    /// Every `onGeometryChange` in the UI writes through MeasuredWrite (or the board's `fit.report`, whose closure
    /// does), so the next view that measures itself cannot reintroduce the loop with a bare assignment.
    @Test("every onGeometryChange in UI/ writes through MeasuredWrite")
    func sourceScan() throws {
        let ui = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Dashtan/UI")
        let files = try FileManager.default.contentsOfDirectory(at: ui, includingPropertiesForKeys: nil).filter { $0.pathExtension == "swift" }
        var sites = 0
        var bare: [String] = []
        for f in files {
            let lines = try String(contentsOf: f, encoding: .utf8).components(separatedBy: "\n")
            for (i, line) in lines.enumerated() where line.contains(".onGeometryChange(") {
                sites += 1
                // The action is on the same line or the next few (a multi-line closure); stop at the next modifier.
                let action = lines[i..<min(lines.count, i + 5)].joined(separator: "\n")
                guard let a = action.range(of: "action:") else { bare.append("\(f.lastPathComponent):\(i + 1) (no action)"); continue }
                let body = action[a.upperBound...]
                if !(body.contains("MeasuredWrite.store(") || body.contains("fit.report(")) { bare.append("\(f.lastPathComponent):\(i + 1)") }
            }
            for (i, line) in lines.enumerated() where line.contains("BoardFitRequest(maxH:") && !line.contains("MeasuredWrite.store(") {
                bare.append("\(f.lastPathComponent):\(i + 1) (board report)")
            }
        }
        #expect(sites >= 6, "the scan found too few sites: it is probably not reading the sources")
        #expect(bare.isEmpty, "measurements stored without MeasuredWrite: \(bare)")
    }
}
}
