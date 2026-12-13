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
            exclude: ["Info.plist", "Dashtan.entitlements"],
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
