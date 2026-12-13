import Testing
import Foundation
@testable import Dashtan

/// `I18n.t()` must render exactly what the PWA's `t()` renders
/// (`test/fixtures/native-parity/i18n-golden.json`, written by `node scripts/native-i18n.mjs`).
extension DashtanTests {
@Suite("I18n golden parity with src/i18n.js", .serialized)
struct I18nGoldenTests {
    static let iosRoot = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
    static let repoRoot = iosRoot.deletingLastPathComponent()

    struct Golden: Decodable { let plural: [String: [String: String]]; let cases: [Case] }
    struct Case: Decodable { let locale: String; let key: String; let values: [String: Value]; let expected: String }
    enum Value: Decodable {
        case num(Double), str(String)
        init(from d: Decoder) throws {
            let c = try d.singleValueContainer()
            if let n = try? c.decode(Double.self) { self = .num(n) } else { self = .str(try c.decode(String.self)) }
        }
        var any: Any { switch self { case .num(let n): return n; case .str(let s): return s } }
    }

    static func golden() throws -> Golden {
        try JSONDecoder().decode(Golden.self, from: Data(contentsOf: repoRoot.appendingPathComponent("test/fixtures/native-parity/i18n-golden.json")))
    }

    static func installRepoBundles() {
        let dir = iosRoot.appendingPathComponent("Dashtan/Resources/i18n")
        I18n.install { l in try? Data(contentsOf: dir.appendingPathComponent("\(l).json")) }
    }

    @Test("plural categories match Intl.PluralRules for every shipped locale")
    func pluralCategories() throws {
        var bad: [String] = []
        for (l, table) in try Self.golden().plural {
            for (n, cat) in table where I18n.pluralCategory(l, Int64(n)!) != cat { bad.append("\(l) \(n): js=\(cat)") }
        }
        #expect(bad.isEmpty, "\(bad.prefix(20))")
    }

    @Test("every placeholder key renders like the PWA in every locale")
    func rendering() throws {
        Self.installRepoBundles()
        defer { I18n.setLocale("fa") }
        var bad: [String] = []
        for c in try Self.golden().cases {
            I18n.setLocale(c.locale)
            let got = I18n.t(c.key, c.values.mapValues { $0.any })
            if got != c.expected { bad.append("\(c.locale) \(c.key) \(c.values):\n  js=\(c.expected)\n  swift=\(got)") }
        }
        #expect(bad.isEmpty, "\(bad.count) mismatches:\n\(bad.prefix(10).joined(separator: "\n"))")
    }

    @Test("the shipped bundle loads from the package or app resources, not only from the repo")
    func defaultSourceLoads() {
        I18n.install(I18n.defaultSource)
        defer { Self.installRepoBundles(); I18n.setLocale("fa") }
        I18n.setLocale("fa")
        #expect(I18n.t("dataTab.encrypted.exportButton") != "dataTab.encrypted.exportButton")
        I18n.setLocale("en")
        #expect(I18n.t("dataTab.encrypted.exportButton") != I18n.t("no.such.key.anywhere"))
    }

    @Test("an unknown locale falls back to Persian")
    func fallback() {
        I18n.setLocale("de-DE")
        #expect(I18n.locale == "fa")
        I18n.setLocale("fa")
    }
}
}
