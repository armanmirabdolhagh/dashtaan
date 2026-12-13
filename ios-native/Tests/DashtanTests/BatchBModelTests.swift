import Testing
import Foundation
@testable import Dashtan

/// Parity batch B's model rules: the language list names each language in itself (Settings.jsx
/// LANGUAGE_LABELS) with the interface's own name under it only when that differs; the breast-check guide
/// puts BreastCheckPage.jsx's figures under the right steps, each with a caption and a drawing for every
/// shipped locale and both themes.
extension DashtanTests {
@Suite("Batch B: language names, breast-check figures", .serialized)
struct BatchBModelTests {
    private static let resources = InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources")

    private static func withLocale(_ l: String, _ body: () throws -> Void) rethrows {
        let prev = I18n.locale
        I18n.install { l in try? Data(contentsOf: resources.appendingPathComponent("i18n/\(l).json")) }
        I18n.setLocale(l)
        defer { I18n.install(I18n.defaultSource); I18n.setLocale(prev) }
        try body()
    }

    @Test("each language is named in itself; the interface's name shows only when it differs")
    func languageNames() throws {
        let catalog = try Catalog.parse(Data(contentsOf: Self.resources.appendingPathComponent("catalogs.json")))
        try Self.withLocale("fa") {
            #expect(SettingsModel.nativeName(catalog, "en") == "English")
            #expect(SettingsModel.nativeName(catalog, "ar-SY") == "العربية", "a region subtag names its base language")
            #expect(SettingsModel.localName(catalog, "fa") == nil, "the current language never repeats its own name")
            let en = try #require(SettingsModel.localName(catalog, "en"))
            #expect(en != "English" && !en.hasPrefix("settings."), "Persian names English in Persian")
            for l in I18n.shipped { #expect(catalog.languageLabels?[l] != nil, "\(l) has a native name") }
        }
        try Self.withLocale("en") { #expect(SettingsModel.localName(catalog, "en") == nil) }
        #expect(SettingsModel.nativeName(nil, "fa") == "fa", "no catalog: the code, never a blank row")
    }

    @Test("the figures sit under steps one and two, each with a caption and a drawing per locale and theme")
    func breastCheckFigures() throws {
        #expect(BreastCheckModel.figuresForStep(0) == ["poses"])
        #expect(BreastCheckModel.figuresForStep(1) == ["coverage", "pressure"])
        #expect(BreastCheckModel.figuresForStep(2).isEmpty)
        let names = BreastCheckModel.stepFigures.flatMap { $0 }
        for l in I18n.shipped {
            let data = try Data(contentsOf: Self.resources.appendingPathComponent("content/breastGuide.\(l).json"))
            let guide = try #require(BreastCheckModel.parseGuide(data))
            for n in names {
                // Not `!(guide.figures?[n] ?? "").isEmpty`: swift-testing's #expect expansion evaluates that
                // shape to `()` and fails it whatever the data says (Swift 6.4.2), so the caption is bound first.
                let caption = guide.figures?[n] ?? ""
                #expect(caption.isEmpty == false, "\(l): a caption for \(n)")
                for dark in [false, true] {
                    let file = BreastCheckModel.illustrationName(n, locale: l, dark: dark)
                    #expect(FileManager.default.fileExists(atPath: Self.resources.appendingPathComponent("breastcheck/\(file).webp").path), "\(file).webp")
                }
            }
        }
    }
}
}
