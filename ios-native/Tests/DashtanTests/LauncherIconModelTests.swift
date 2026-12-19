import Testing
import Foundation
@testable import Dashtan

/// The disguised app icon (LauncherIconModel.swift). Twin of Android's `LauncherIconTest.kt` where the
/// platforms agree (fresh install shows the brand, swap and back, decoy gate); the wiring vectors check
/// what iOS needs instead of an activity-alias: the asset catalog and project.yml.
extension DashtanTests {
@Suite("Launcher icon")
struct LauncherIconModelTests {
    private static let ios = InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native")
    private static let assets = ios.appendingPathComponent("Dashtan/Resources/App.xcassets")

    @Test("a fresh install (no alternate icon) is the mascot")
    func freshInstall() {
        #expect(LauncherIconModel.choice(alternateIconName: nil) == LauncherIconModel.mascot)
    }

    @Test("each choice round-trips through the icon name iOS stores")
    func roundTrip() {
        for c in LauncherIconModel.choices {
            #expect(LauncherIconModel.choice(alternateIconName: LauncherIconModel.alternateIconName(for: c)) == c)
        }
        #expect(LauncherIconModel.alternateIconName(for: LauncherIconModel.mascot) == nil)
        #expect(LauncherIconModel.choice(alternateIconName: "SomethingElse") == LauncherIconModel.mascot)
        #expect(Set(LauncherIconModel.choices.compactMap(LauncherIconModel.alternateIconName(for:))) == Set(LauncherIconModel.alternateIconNames))
    }

    @Test("the row is absent under decoy")
    func decoyGate() {
        #expect(LauncherIconModel.isShown(isDecoy: false))
        #expect(!LauncherIconModel.isShown(isDecoy: true))
    }

    @Test("project.yml makes AppIcon (the mascot) primary and lists the «د» and the disguised icon as alternates")
    func projectWiring() throws {
        let yml = try String(contentsOf: Self.ios.appendingPathComponent("project.yml"), encoding: .utf8)
        #expect(yml.contains("ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon\n"))
        #expect(yml.contains("ASSETCATALOG_COMPILER_ALTERNATE_APP_ICON_NAMES: \(LauncherIconModel.alternateIconNames.joined(separator: " "))\n"))
    }

    @Test("every app icon exists as an opaque 1024 PNG, and each choice has its preview")
    func assetCatalog() throws {
        for set in ["AppIcon"] + LauncherIconModel.alternateIconNames {
            let png = try Data(contentsOf: Self.assets.appendingPathComponent("\(set).appiconset/icon-1024.png"))
            #expect(png.count > 26)
            // IHDR: width and height at bytes 16..23, colour type at byte 25 (2 = RGB, no alpha).
            let be = { (o: Int) in png[o..<o + 4].reduce(0) { $0 << 8 | Int($1) } }
            #expect(be(16) == 1024 && be(20) == 1024, "\(set) is not 1024×1024")
            #expect(png[25] == 2, "\(set) has an alpha channel; App Store Connect rejects it")
        }
        for c in LauncherIconModel.choices {
            let url = Self.assets.appendingPathComponent("\(LauncherIconModel.previewAsset(c)).imageset/preview@3x.png")
            #expect(FileManager.default.fileExists(atPath: url.path), "missing preview for \(c)")
        }
    }

    @Test("each option's spoken name is in the Persian bundle")
    func ariaKeys() throws {
        let fa = try JSONSerialization.jsonObject(with: Data(contentsOf: Self.ios.appendingPathComponent("Dashtan/Resources/i18n/fa.json"))) as? [String: Any] ?? [:]
        for c in LauncherIconModel.choices { #expect(fa[LauncherIconModel.ariaKey(c)] is String) }
        #expect(fa["settings.launcherIcon.descIos"] is String)
    }
}
}
