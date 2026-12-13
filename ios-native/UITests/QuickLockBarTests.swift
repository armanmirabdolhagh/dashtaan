import XCTest
import UIKit

/// iOS gaps V4 (2026-12-04): the sheets' quick-lock bar (`quickLockBar`, UI/AppShell.swift) is a `safeAreaInset`,
/// which only moves where the content starts; a ScrollView still scrolls up through it. With no fill, Settings'
/// toggles and text were drawn under and beside the lock. The bar is now filled with the page's background.
///
/// The check is on PIXELS, because XCUITest cannot see what is drawn: Settings is scrolled step by step, and at every
/// step the strip the bar occupies (the lock button's rows, the whole width but the button itself and the sheet's
/// rounded corners) must be one colour, the colour it has before anything scrolls. Content passing under an unfilled
/// bar breaks that at once. Negative control: removing `.background(background)` from `quickLockBar` fails this test
final class QuickLockBarTests: DashtanUITestCase {
    func testNothingIsDrawnInTheQuickLockBarWhileSettingsScrolls() {
        launchLocked()
        unlock(Self.realPin)
        headerButton("settings").tap()
        let lock = app.buttons["sheet.lock"].firstMatch
        XCTAssertTrue(lock.waitForExistence(timeout: 10), "Settings has no quick-lock")
        XCTAssertTrue(labelled(L("settings.lockRow.label")).waitForExistence(timeout: 10), "Settings did not open")
        sleep(1)  // the sheet finishes presenting

        let reference = BarStrip(app.screenshot().image, lock: lock.frame, window: app.windows.firstMatch.frame)
        guard let colour = reference.uniformColour() else {
            return XCTFail("the bar is not one colour before anything scrolls: \(reference.describe())")
        }
        for step in 1...8 {
            let from = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.75))
            from.press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.35)))
            sleep(1)
            XCTAssertTrue(lock.exists, "the quick-lock left the screen while scrolling")
            let strip = BarStrip(app.screenshot().image, lock: lock.frame, window: app.windows.firstMatch.frame)
            let off = strip.pixelsDiffering(from: colour)
            if off > 0 {
                keepScreenshot("quick-lock-bar-step-\(step)")
                XCTFail("scroll step \(step): \(off) pixels in the quick-lock bar are not the bar's colour, so content is drawn under it")
                return
            }
        }
    }
}

/// The bar's strip in a screenshot, in pixels: the lock button's rows across the window, leaving out the button (its
/// glyph) and 44 pt at each side (the sheet's rounded top corners).
private struct BarStrip {
    let pixels: [UInt32]
    let width: Int
    let rows: Range<Int>
    let columns: [Range<Int>]

    init(_ image: UIImage, lock: CGRect, window: CGRect) {
        let cg = image.cgImage!
        width = cg.width
        let height = cg.height
        let scale = CGFloat(width) / window.width
        var buffer = [UInt32](repeating: 0, count: width * height)
        let ctx = CGContext(data: &buffer, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width * 4,
                            space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        ctx.draw(cg, in: CGRect(x: 0, y: 0, width: width, height: height))
        pixels = buffer
        rows = Int((lock.minY + 4) * scale)..<Int((lock.maxY - 4) * scale)
        let edge = Int(44 * scale)
        let buttonFrom = Int((lock.minX - 4) * scale), buttonTo = Int((lock.maxX + 4) * scale)
        columns = [edge..<max(edge, buttonFrom), min(width - edge, buttonTo)..<(width - edge)]
    }

    private func at(_ x: Int, _ y: Int) -> UInt32 { pixels[y * width + x] }

    private var all: [UInt32] { rows.flatMap { y in columns.flatMap { $0.map { x in at(x, y) } } } }

    func uniformColour() -> UInt32? {
        let p = all
        guard let first = p.first, p.allSatisfy({ Self.close($0, first) }) else { return nil }
        return first
    }

    func pixelsDiffering(from colour: UInt32) -> Int { all.filter { !Self.close($0, colour) }.count }

    func describe() -> String { "\(Set(all).count) distinct colours in rows \(rows), columns \(columns)" }

    /// Within 6 per channel: screenshots of one flat colour differ by rounding, never by more.
    private static func close(_ a: UInt32, _ b: UInt32) -> Bool {
        (0..<4).allSatisfy { abs(Int((a >> ($0 * 8)) & 0xff) - Int((b >> ($0 * 8)) & 0xff)) <= 6 }
    }
}
