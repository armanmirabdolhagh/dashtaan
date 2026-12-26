// swift-tools-version: 6.0
import PackageDescription
import Foundation

// With only the Command Line Tools installed (no Xcode), swift-testing's macros are not found
// unless loaded by hand. With Xcode, or anywhere this file is absent, no flag is needed.
let testingMacrosPlugin = "/Library/Developer/CommandLineTools/usr/lib/swift/host/plugins/testing/libTestingMacros.dylib"
let commandLineToolsTestingFlags: [SwiftSetting] = FileManager.default.fileExists(atPath: testingMacrosPlugin)
    ? [.unsafeFlags(["-load-plugin-library", testingMacrosPlugin])]
    : []

let package = Package(
    name: "Dashtan",
    platforms: [
        .iOS(.v17),
        .macOS(.v14)
    ],
    products: [
        .library(
            name: "Dashtan",
            targets: ["Dashtan"]
        )
    ],
    dependencies: [],
    targets: [
        .target(
            name: "Dashtan",
            path: "Dashtan",
            // The <l>.lproj folders hold only the app's InfoPlist.strings (the Health permission reason), which the
            // Xcode project builds; as package resources they would need a defaultLocalization the engine does not use.
            exclude: ["Info.plist", "Dashtan.entitlements", "fa.lproj", "ar.lproj", "en.lproj", "ur.lproj", "ps.lproj",
                      "es.lproj", "fr.lproj", "hy.lproj"],
            // Generated copies of the PWA bundles (node scripts/native-i18n.mjs); never edit.
            resources: [.copy("Resources")]
        ),
        .testTarget(
            name: "DashtanTests",
            dependencies: ["Dashtan"],
            path: "Tests",
            swiftSettings: commandLineToolsTestingFlags
        )
    ]
)
