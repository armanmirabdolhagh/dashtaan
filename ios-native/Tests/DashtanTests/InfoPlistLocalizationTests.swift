import Foundation
import Testing

/// The Apple Health permission sheet's reason in every app language (2026-12-16). iOS shows it in the phone's
/// language, and silently falls back to the Persian in Info.plist when a language's `<l>.lproj/InfoPlist.strings`
/// is missing or the language is not listed in `CFBundleLocalizations`. A Persian sheet on an English phone looks
/// broken at the moment the app asks for her trust.
@Suite("Info.plist: the Health permission reason in all eight languages")
struct InfoPlistLocalizationTests {
    static let languages = ["fa", "ar", "en", "ur", "ps", "es", "fr", "hy"]
    static let app = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
        .deletingLastPathComponent().appendingPathComponent("Dashtan")
    static let key = "NSHealthShareUsageDescription"

    @Test("every language has a non-empty reason, and Info.plist lists every language")
    func everyLanguage() throws {
        let plistData = try Data(contentsOf: Self.app.appendingPathComponent("Info.plist"))
        let plist = try #require(try PropertyListSerialization.propertyList(from: plistData, format: nil) as? [String: Any])
        let listed = plist["CFBundleLocalizations"] as? [String] ?? []
        #expect((plist[Self.key] as? String)?.isEmpty == false, "Info.plist's own (Persian) fallback is missing")
        for lang in Self.languages {
            #expect(listed.contains(lang), "\(lang) is not in CFBundleLocalizations: iOS would show the Persian sheet")
            let file = Self.app.appendingPathComponent("\(lang).lproj/InfoPlist.strings")
            let data = try? Data(contentsOf: file)
            let strings = data.flatMap { try? PropertyListSerialization.propertyList(from: $0, format: nil) as? [String: String] }
            let reason = strings?[Self.key]?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            #expect(!reason.isEmpty, "\(lang).lproj/InfoPlist.strings has no \(Self.key)")
        }
    }

    /// Where the reason starts inside each language's `dataTab.healthKit.desc`: the reason is that text from here on.
    static let reviewedTailStart = ["fa": "فقط «", "ar": "تُقرأ «", "en": "Only \"", "ur": "صرف «", "ps": "یوازې «",
                                    "es": "Solo se lee", "fr": "Seule la «", "hy": "Կարդացվում է միայն «"]

    @Test("each reason is the Data tab's own sentences: only basal temperature is read, nothing is written")
    func matchesDataTab() throws {
        let bundles = Self.app.appendingPathComponent("Resources/i18n")
        for lang in Self.languages {
            let json = try JSONSerialization.jsonObject(with: Data(contentsOf: bundles.appendingPathComponent("\(lang).json")))
            let desc = try #require((json as? [String: Any])?["dataTab.healthKit.desc"] as? String)
            let marker = try #require(Self.reviewedTailStart[lang])
            let range = try #require(desc.range(of: marker), "\(lang): the Data tab text no longer has the read-only sentence")
            let strings = try PropertyListSerialization.propertyList(
                from: Data(contentsOf: Self.app.appendingPathComponent("\(lang).lproj/InfoPlist.strings")), format: nil) as? [String: String]
            #expect(strings?[Self.key] == String(desc[range.lowerBound...]),
                    "\(lang): the permission reason drifted from the Data tab's reviewed sentences")
        }
    }

    @Test("the reason asks to read only: no write reason in any language")
    func readOnly() throws {
        for lang in Self.languages {
            let data = try Data(contentsOf: Self.app.appendingPathComponent("\(lang).lproj/InfoPlist.strings"))
            let keys = Set((try PropertyListSerialization.propertyList(from: data, format: nil) as? [String: String] ?? [:]).keys)
            #expect(keys == [Self.key, Self.nameKey], "\(lang) carries keys beyond the read reason and the app name: \(keys.sorted())")
            #expect(!keys.contains("NSHealthUpdateUsageDescription"), "\(lang) asks to write to Health")
        }
    }

    static let nameKey = "CFBundleDisplayName"

    /// The name under the icon is Android's launcher name for the same language (`widget_neutral_title`;
    /// Persian is Android's default `values/`): «دشتان» in fa/ar/ur/ps, "Dashtaan" in en/es/fr/hy. The English
    /// copy tells her to find "Dashtaan" in Health › Apps, so a Persian-only name sent her looking for nothing.
    @Test("each language's app name matches Android's for that language")
    func displayNameMatchesAndroid() throws {
        let res = Self.app.deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("android-native/app/src/main/res")
        for lang in Self.languages {
            let xml = try String(contentsOf: res.appendingPathComponent(lang == "fa" ? "values/strings.xml" : "values-\(lang)/strings.xml"), encoding: .utf8)
            let open = "<string name=\"widget_neutral_title\">"
            let start = try #require(xml.range(of: open), "\(lang): Android has no widget_neutral_title")
            let end = try #require(xml.range(of: "</string>", range: start.upperBound..<xml.endIndex))
            let android = String(xml[start.upperBound..<end.lowerBound])
            let strings = try PropertyListSerialization.propertyList(
                from: Data(contentsOf: Self.app.appendingPathComponent("\(lang).lproj/InfoPlist.strings")), format: nil) as? [String: String]
            #expect(strings?[Self.nameKey] == android, "\(lang): the iOS app name differs from Android's (\(android))")
        }
    }
}
