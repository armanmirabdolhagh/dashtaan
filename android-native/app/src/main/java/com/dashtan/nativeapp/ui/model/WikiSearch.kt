package com.dashtan.nativeapp.ui.model

import kotlinx.serialization.json.Json

/**
 * Kotlin twin of the PWA's `src/wiki/wikiSearch.js` (2026-11-01). Same normalisation, word-start
 * matching, ranking and synonym expansion, so all three apps return the same articles in the same
 * order. The synonym groups are not copied by hand: `node scripts/native-content.mjs` writes
 * `assets/content/wiki.synonyms.<lang>.json` from `src/wiki/wiki.synonyms.<lang>.js`.
 *
 * Parity is enforced by `test/fixtures/native-parity/wiki-search-golden.json` (same generator), which
 * WikiSearchGoldenTest.kt, WikiSearchGoldenTests.swift and test/wiki-search.test.js all replay.
 * A change here without the same change in wikiSearch.js fails that golden test — port, don't fork.
 */
object WikiSearch {
    // Two-letter typed words are almost always fillers; synonym phrases are exempt (wikiSearch.js).
    private const val MIN_TOKEN_LENGTH = 3
    private const val HEADLINE_WEIGHT = 3

    private val DIACRITICS = Regex("[ً-ٰٟـ]")
    private val JOINERS = Regex("[‌‍ ]")
    private val NON_WORD = Regex("[^\\p{L}\\p{N}]+")
    private val SPACES = Regex("\\s+")

    /** wikiSearch.js `normalizeForSearch`: space-padded, so a word start is always `' ' + phrase`. */
    fun normalize(text: String): String {
        val s = text
            .replace('ي', 'ی').replace('ى', 'ی')
            .replace('ك', 'ک')
            .replace('أ', 'ا').replace('إ', 'ا').replace('آ', 'ا').replace('ٱ', 'ا')
            .replace('ؤ', 'و')
            .replace('ة', 'ه').replace('ۀ', 'ه')
            .replace(DIACRITICS, "")
            .replace(JOINERS, " ")
            .lowercase()
            .replace(NON_WORD, " ")
            .replace(SPACES, " ")
            .trim()
        return " $s "
    }

    class Entry(val article: WikiModel.Article, val title: String, val headline: String, val all: String)

    /** wikiSearch.js `buildSearchIndex`. Build once per article list, not per keystroke. */
    fun buildIndex(articles: List<WikiModel.Article>): List<Entry> = articles.map { a ->
        val headline = (listOf(a.title, a.lead) + a.items.map { it.q }).joinToString(" ")
        val body = mutableListOf<String>()
        for (item in a.items) for (block in item.a) for (line in block.lines) for (run in line) body += run.t
        Entry(a, normalize(a.title), normalize(headline), normalize(headline + " " + body.joinToString(" ")))
    }

    private val json = Json { ignoreUnknownKeys = true }
    fun parseSynonyms(text: String?): List<List<String>> =
        text?.let { runCatching { json.decodeFromString<List<List<String>>>(it) }.getOrNull() } ?: emptyList()

    /** wikiSearch.js `parseQuery`: each term is a list of alternatives; longest synonym phrases first. */
    fun parseQuery(query: String, synonymGroups: List<List<String>>): List<List<String>> {
        var rest = normalize(query)
        val terms = mutableListOf<List<String>>()
        val groups = synonymGroups.map { g -> g.map { normalize(it).trim() }.filter { it.isNotEmpty() } }
        val phrases = groups.flatMap { g -> g.map { it to g } }.sortedByDescending { it.first.length }
        for ((phrase, group) in phrases) {
            val padded = " $phrase "
            if (!rest.contains(padded)) continue
            rest = rest.split(padded).joinToString(" ")
            if (terms.none { it === group }) terms += group
        }
        rest.trim().split(" ").filter { it.length >= MIN_TOKEN_LENGTH }.forEach { terms += listOf(it) }
        return terms
    }

    private fun matches(haystack: String, term: List<String>) = term.any { haystack.contains(" $it") }
    private fun occurrences(haystack: String, term: List<String>) = term.sumOf { haystack.split(" $it").size - 1 }

    private class Scored(val article: WikiModel.Article, val matched: Int, val titleMatched: Int, val headlineMatched: Int, val relevance: Int)

    /**
     * wikiSearch.js `searchWiki`: ranked best-first, or null when the query has no searchable word
     * (the browse view stays). Only the articles that match the most terms are returned.
     */
    fun search(index: List<Entry>, query: String, synonymGroups: List<List<String>> = emptyList()): List<WikiModel.Article>? {
        val terms = parseQuery(query, synonymGroups)
        if (terms.isEmpty()) return null
        val scored = index.map { e ->
            Scored(e.article,
                terms.count { matches(e.all, it) },
                terms.count { matches(e.title, it) },
                terms.count { matches(e.headline, it) },
                terms.sumOf { HEADLINE_WEIGHT * occurrences(e.headline, it) + occurrences(e.all, it) })
        }
        val best = scored.maxOfOrNull { it.matched } ?: 0
        if (best == 0) return emptyList()
        return scored.filter { it.matched == best }
            .sortedWith(compareByDescending<Scored> { it.titleMatched }.thenByDescending { it.headlineMatched }.thenByDescending { it.relevance })
            .map { it.article }
    }
}
