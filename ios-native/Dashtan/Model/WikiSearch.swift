import Foundation

/// Swift twin of the PWA's `src/wiki/wikiSearch.js` and of `WikiSearch.kt` (2026-11-01): the same
/// normalisation, word-start matching, ranking and synonym expansion, so all three apps return the same
/// articles in the same order. Synonyms come from `Resources/content/wiki.synonyms.<lang>.json`, written by
/// `node scripts/native-content.mjs` from `src/wiki/wiki.synonyms.<lang>.js` — never copied by hand.
///
/// Parity: `test/fixtures/native-parity/wiki-search-golden.json`, replayed by WikiSearchGoldenTests.swift,
/// WikiSearchGoldenTest.kt and test/wiki-search.test.js. Lengths are UTF-16 counts, as in JavaScript.
public enum WikiSearch {
    static let minTokenLength = 3
    static let headlineWeight = 3

    /// wikiSearch.js `normalizeForSearch`: space-padded, so a word start is always `" " + phrase`.
    public static func normalize(_ text: String) -> String {
        var scalars = String.UnicodeScalarView()
        for u in text.unicodeScalars {
            switch u.value {
            case 0x064A, 0x0649: scalars.append("\u{06CC}")                 // ي ى → ی
            case 0x0643: scalars.append("\u{06A9}")                         // ك → ک
            case 0x0623, 0x0625, 0x0622, 0x0671: scalars.append("\u{0627}") // أ إ آ ٱ → ا
            case 0x0624: scalars.append("\u{0648}")                         // ؤ → و
            case 0x0629, 0x06C0: scalars.append("\u{0647}")                 // ة ۀ → ه
            case 0x064B...0x065F, 0x0670, 0x0640: continue                  // diacritics, tatweel
            case 0x200C, 0x200D, 0x00A0: scalars.append(" ")                // joiners become a space
            default: scalars.append(u)
            }
        }
        let lowered = String(scalars).lowercased()
        // [^\p{L}\p{N}]+ → one space; runs collapse, ends trimmed.
        var out = String.UnicodeScalarView()
        var pendingSpace = false
        for u in lowered.unicodeScalars {
            if isLetterOrNumber(u) {
                if pendingSpace && !out.isEmpty { out.append(" ") }
                pendingSpace = false
                out.append(u)
            } else {
                pendingSpace = true
            }
        }
        return " " + String(out) + " "
    }

    private static func isLetterOrNumber(_ u: Unicode.Scalar) -> Bool {
        switch u.properties.generalCategory {
        case .uppercaseLetter, .lowercaseLetter, .titlecaseLetter, .modifierLetter, .otherLetter,
             .decimalNumber, .letterNumber, .otherNumber: return true
        default: return false
        }
    }

    public struct Entry: Sendable { public let article: WikiModel.Article; let title: String; let headline: String; let all: String }

    /// wikiSearch.js `buildSearchIndex`. Build once per article list, not per keystroke.
    public static func buildIndex(_ articles: [WikiModel.Article]) -> [Entry] {
        articles.map { a in
            let headline = ([a.title, a.lead ?? ""] + a.items.map { $0.q }).joined(separator: " ")
            var body: [String] = []
            for item in a.items { for block in item.a { for line in block.lines { for run in line { body.append(run.t) } } } }
            return Entry(article: a, title: normalize(a.title), headline: normalize(headline),
                         all: normalize(headline + " " + body.joined(separator: " ")))
        }
    }

    public static func parseSynonyms(_ data: Data?) -> [[String]] {
        guard let data, let groups = try? JSONDecoder().decode([[String]].self, from: data) else { return [] }
        return groups
    }

    private static func has(_ haystack: String, _ needle: String) -> Bool { haystack.range(of: needle, options: .literal) != nil }

    private static func occurrences(_ haystack: String, _ needle: String) -> Int {
        var n = 0
        var from = haystack.startIndex
        while let r = haystack.range(of: needle, options: .literal, range: from..<haystack.endIndex) { n += 1; from = r.upperBound }
        return n
    }

    /// wikiSearch.js `parseQuery`: each term is a list of alternatives; longest synonym phrases first
    /// (ties keep list order, as JavaScript's stable sort does).
    public static func parseQuery(_ query: String, _ synonymGroups: [[String]]) -> [[String]] {
        var rest = normalize(query)
        var terms: [[String]] = []
        var termGroups: [Int] = []
        let groups = synonymGroups.map { g in g.map { normalize($0).trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty } }
        var phrases: [(phrase: String, group: Int, order: Int)] = []
        for (gi, g) in groups.enumerated() { for p in g { phrases.append((p, gi, phrases.count)) } }
        phrases.sort { ($0.phrase.utf16.count, $1.order) > ($1.phrase.utf16.count, $0.order) }
        for p in phrases {
            let padded = " " + p.phrase + " "
            if !has(rest, padded) { continue }
            rest = rest.components(separatedBy: padded).joined(separator: " ")
            if !termGroups.contains(p.group) { termGroups.append(p.group); terms.append(groups[p.group]) }
        }
        for token in rest.trimmingCharacters(in: .whitespaces).components(separatedBy: " ") where token.utf16.count >= minTokenLength {
            terms.append([token])
        }
        return terms
    }

    private static func matches(_ haystack: String, _ term: [String]) -> Bool { term.contains { has(haystack, " " + $0) } }
    private static func count(_ haystack: String, _ term: [String]) -> Int { term.reduce(0) { $0 + occurrences(haystack, " " + $1) } }

    /// wikiSearch.js `searchWiki`: ranked best-first, or nil when the query has no searchable word (the
    /// browse view stays). Only the articles matching the most terms are returned.
    public static func search(_ index: [Entry], _ query: String, _ synonymGroups: [[String]] = []) -> [WikiModel.Article]? {
        let terms = parseQuery(query, synonymGroups)
        if terms.isEmpty { return nil }
        struct Scored { let order: Int; let article: WikiModel.Article; let matched, title, headline, relevance: Int }
        let scored = index.enumerated().map { (i, e) in
            Scored(order: i, article: e.article,
                   matched: terms.filter { matches(e.all, $0) }.count,
                   title: terms.filter { matches(e.title, $0) }.count,
                   headline: terms.filter { matches(e.headline, $0) }.count,
                   relevance: terms.reduce(0) { $0 + headlineWeight * count(e.headline, $1) + count(e.all, $1) })
        }
        let best = scored.map(\.matched).max() ?? 0
        if best == 0 { return [] }
        return scored.filter { $0.matched == best }
            .sorted { ($0.title, $0.headline, $0.relevance, $1.order) > ($1.title, $1.headline, $1.relevance, $0.order) }
            .map(\.article)
    }
}
