package com.dashtan.nativeapp.ui.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * The optional-tab choice, stored where the PWA backup keeps it (`enabledTabs`, carried in the
 * vault's passthrough JSON), so it survives a restart and round-trips through a backup. The
 * sanitizer is TOTAL like the PWA's: unknown ids are dropped, at most [MAX] are kept.
 */
object EnabledTabs {
    // "wiki" left the pool 2026-11-03 with the PWA (engine.js OPTIONAL_TAB_IDS): the wiki opens from the
    // Insights search box and the in-context links. A stored "wiki" is dropped by [sanitize].
    val OPTIONAL = listOf("games", "screening")
    const val MAX = 2
    val DEFAULT = listOf("games", "screening") // Screening on by default since 2026-11-19 (engine.js DEFAULT_ENABLED_TABS)
    private val json = Json { ignoreUnknownKeys = true }

    fun sanitize(ids: List<String>): List<String> = ids.filter { it in OPTIONAL }.distinct().take(MAX)

    fun read(passthroughJson: String?): List<String> {
        val obj = passthroughJson?.let { runCatching { json.parseToJsonElement(it) as? JsonObject }.getOrNull() } ?: return DEFAULT
        val arr = obj["enabledTabs"] as? JsonArray ?: return DEFAULT
        return sanitize(arr.mapNotNull { (it as? JsonPrimitive)?.takeIf { p -> p.isString }?.content })
    }

    fun write(passthroughJson: String?, ids: List<String>): String {
        val obj = passthroughJson?.let { runCatching { json.parseToJsonElement(it) as? JsonObject }.getOrNull() } ?: JsonObject(emptyMap())
        return json.encodeToString(JsonObject.serializer(), JsonObject(obj + ("enabledTabs" to JsonArray(sanitize(ids).map(::JsonPrimitive)))))
    }

    /** Settings toggle: on adds (dropping the oldest past [MAX]), off removes. */
    fun toggle(current: List<String>, id: String): List<String> =
        if (id in current) current - id else sanitize((current + id).takeLast(MAX))
}
