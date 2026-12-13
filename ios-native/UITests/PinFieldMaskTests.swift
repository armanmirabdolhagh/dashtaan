import XCTest

/// iOS gaps V9 (2026-12-05): in the visual-parity frame `settings-lock-confirm` the two PIN fields were EMPTY on iOS
/// (no dots, no placeholder) under the enable confirm, where the PWA and Android show one dot per digit. Read from the
/// fields themselves, both still held the PIN ("••••••"): a SecureField stops drawing its dots once a drawer is
/// presented over it, so she saw two empty fields. `PinField` now always draws the mask as text, over a SecureField
/// whose own glyphs are clear.
///
/// What a screenshot shows IS what she sees here, so the drawn check is on pixels: inside a field (its edge left
/// out) an empty field is one flat colour; six dots are not. Negative control: with `PinField`'s text mask removed,
/// `testTheMaskStaysDrawnUnderTheConfirmDrawer` fails.
final class PinFieldMaskTests: DashtanUITestCase {
    private func openPinPanel() {
        launch()
        openSettingsLock()
        let enable = button("lockSettings.panel.enableButton")
        XCTAssertTrue(enable.waitForExistence(timeout: 10)); enable.tap()
    }

    func testEachTypedDigitIsMasked() {
        openPinPanel()
        for i in 0..<2 {
            let field = app.secureTextFields.element(boundBy: i)
            type(Self.realPin, into: field)
            let value = field.value as? String ?? ""
            XCTAssertEqual(value.count, Self.realPin.count, "field \(i) holds «\(value)» after \(Self.realPin.count) digits")
            XCTAssertTrue(value.allSatisfy { $0 == "•" }, "field \(i) is not masked: «\(value)»")
        }
    }

    func testTheMaskStaysDrawnUnderTheConfirmDrawer() {
        openPinPanel()
        type(Self.realPin, into: app.secureTextFields.element(boundBy: 0))
        type(Self.realPin, into: app.secureTextFields.element(boundBy: 1))
        app.buttons.matching(NSPredicate(format: "label == %@", L("lockSettings.panel.saveButton"))).firstMatch.tap()
        XCTAssertTrue(labelled(L("lockSettings.confirm.enable")).waitForExistence(timeout: 10), "the enable confirm did not appear")
        sleep(1)  // the drawer's own rise
        let shot = XCUIScreen.main.screenshot().image.cgImage!
        let scale = CGFloat(shot.width) / app.windows.firstMatch.frame.width
        for i in 0..<2 {
            let field = app.secureTextFields.element(boundBy: i)
            XCTAssertEqual((field.value as? String)?.count, Self.realPin.count, "field \(i) lost the PIN under the drawer")
            let colours = Self.distinctColours(shot, in: field.frame.insetBy(dx: 12, dy: 6), scale: scale)
            XCTAssertGreaterThan(colours, 3, "field \(i) is drawn empty under the confirm drawer (\(colours) colours inside it)")
        }
    }

    static func distinctColours(_ cg: CGImage, in rect: CGRect, scale: CGFloat) -> Int {
        let r = CGRect(x: rect.minX * scale, y: rect.minY * scale, width: rect.width * scale, height: rect.height * scale).integral
        guard let crop = cg.cropping(to: r) else { return -1 }
        let w = crop.width, h = crop.height
        var buf = [UInt32](repeating: 0, count: w * h)
        let ctx = CGContext(data: &buf, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
                            space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        ctx.draw(crop, in: CGRect(x: 0, y: 0, width: w, height: h))
        return Set(buf).count
    }
}
