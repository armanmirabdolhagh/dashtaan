import Foundation

/// The website's encyclopedia (`Resources/content/wiki.<locale>.json` + `wiki.groups.json`).
/// Swift twin of `WikiModel.kt`. Search lives in WikiSearch.swift (the twin of wikiSearch.js). Illustrations are the PWA's own, drawn to images per label language and
/// theme (scripts/native-wiki-illustrations.mjs, Resources/wiki), and absent under decoy.
public enum WikiModel {
    public struct Run: Decodable, Sendable { public let t: String; public let b: Int?; public let i: Int?; public let href: String?
        public var bold: Bool { (b ?? 0) != 0 }; public var italic: Bool { (i ?? 0) != 0 } }
    public struct Block: Decodable, Sendable { public let lines: [[Run]] }
    public struct Source: Decodable, Sendable { public let t: String; public let href: String? }
    public struct Item: Decodable, Sendable { public let q: String; public let a: [Block]; public let sources: [Source]?
        public var sourceList: [Source] { sources ?? [] } }
    public struct Article: Decodable, Sendable, Identifiable { public let id: String; public let title: String; public let lead: String?; public let items: [Item]
        /// Wiki.jsx's article-level references: citations the extractor could not tie to one answer (scripts/extract-wiki.cjs).
        public let sources: [Source]?
        public var sourceList: [Source] { sources ?? [] } }
    public struct Group: Decodable, Sendable { public let ids: [String]; public let title: [String: String] }

    public static func parseArticles(_ data: Data) throws -> [Article] { try JSONDecoder().decode([Article].self, from: data) }
    public static func parseGroups(_ data: Data) throws -> [Group] { try JSONDecoder().decode([Group].self, from: data) }

    /// wikiAudience.js, as `Resources/content/wiki.audience.json`: the adolescent allowlist.
    public struct Audience: Decodable, Sendable {
        public var adolescentLifeStages: [String] = ["menarche"]
        public var teenVisible: [String] = []
        public init() {}
    }
    public static func parseAudience(_ data: Data?) -> Audience {
        guard let data, let a = try? JSONDecoder().decode(Audience.self, from: data) else { return Audience() }
        return a
    }
    /// translationReview.js, as `Resources/content/translationReview.json`: the locales whose wiki articles and
    /// clinical guides carry the «آزمایشی» badge, and the articles reviewed out of it. Fails closed: an unreadable
    /// file keeps the badge on Urdu, Pashto and Armenian rather than dropping it.
    public struct TranslationReview: Decodable, Sendable {
        public var locales: [String] = ["ur", "ps", "hy"]
        public var reviewedArticles: [String] = []
        public init() {}
        public init(locales: [String], reviewedArticles: [String]) { self.locales = locales; self.reviewedArticles = reviewedArticles }
    }
    public static func parseTranslationReview(_ data: Data?) -> TranslationReview {
        guard let data, let r = try? JSONDecoder().decode(TranslationReview.self, from: data) else { return TranslationReview() }
        return r
    }
    /// translationReview.js `showsTranslationBadge`: never on the danger check or the warning cards (not called there).
    public static func showsTranslationBadge(_ r: TranslationReview, locale: String, articleId: String? = nil) -> Bool {
        guard r.locales.contains(I18n.baseLanguage(locale)) else { return false }
        guard let articleId else { return true }
        return !r.reviewedArticles.contains(articleId)
    }

    /// wikiAudience.js `articlesForReader`: an adolescent sees only the allowlist, everyone else sees
    /// everything. Fails closed: an unreadable list hides everything from her rather than nothing.
    public static func forReader(_ articles: [Article], audience: Audience, lifeStage: String?) -> [Article] {
        guard let lifeStage, audience.adolescentLifeStages.contains(lifeStage) else { return articles }
        let allowed = Set(audience.teenVisible)
        return articles.filter { allowed.contains($0.id) }
    }

    public static func readMinutes(_ a: Article) -> Int {
        var parts = [a.title, a.lead ?? ""]
        for it in a.items { parts.append(it.q); for b in it.a { for line in b.lines { parts.append(line.map { $0.t }.joined()) } } }
        let words = parts.joined(separator: " ").split(whereSeparator: { $0.isWhitespace }).count
        return max(1, Int((Double(words) / 180.0).rounded()))
    }

    // MARK: Illustrations (scripts/native-wiki-illustrations.mjs: wikiIllustrations.jsx drawn per label language and theme)

    public struct Illustrations: Decodable, Sendable {
        /// articleId -> question index (as a string) -> illustration name.
        public let questions: [String: [String: String]]
        /// name -> language -> the spoken label.
        public let captions: [String: [String: String]]
    }

    public static func parseIllustrations(_ data: Data) -> Illustrations? { try? JSONDecoder().decode(Illustrations.self, from: data) }

    public struct Picture: Equatable, Sendable { public let file: String; public let caption: String }

    /// The illustration for one question, or nil. Absent under decoy (Wiki.jsx gates it at its one call site:
    /// a labelled anatomical drawing is the loudest tell on a screen someone else may be holding). A
    /// language the labels do not cover reads them in Persian, as `LABELS[lang] || LABELS.fa` does.
    public static func picture(_ m: Illustrations, articleId: String, index: Int, view: PictureView) -> Picture? {
        guard !view.isDecoy, let name = m.questions[articleId]?[String(index)] else { return nil }
        let base = I18n.baseLanguage(view.locale)
        let lang = m.captions[name]?[base] != nil ? base : "fa"
        return Picture(file: "\(name)-\(lang)-\(view.dark ? "dark" : "light")", caption: m.captions[name]?[lang] ?? "")
    }

    public struct PictureView: Sendable {
        public let isDecoy: Bool; public let locale: String; public let dark: Bool
        public init(isDecoy: Bool, locale: String, dark: Bool) { self.isDecoy = isDecoy; self.locale = locale; self.dark = dark }
    }

    /// Loads one shipped content file (app bundle first, then package resources).
    public static func shippedData(_ name: String) -> Data? {
        if let url = Bundle.main.url(forResource: name, withExtension: "json", subdirectory: "content"), let d = try? Data(contentsOf: url) { return d }
        #if SWIFT_PACKAGE
        if let url = Bundle.module.url(forResource: name, withExtension: "json", subdirectory: "Resources/content"), let d = try? Data(contentsOf: url) { return d }
        #endif
        return nil
    }
}
