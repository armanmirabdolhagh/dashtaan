package com.dashtan.nativeapp.ui.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject

/**
 * The vault's passthrough JSON (the PWA backup keys this app keeps in the backup's own shape:
 * tests, doctors, visitRecords, mrsAssessments, twin, attachments, ...): one reader and one writer,
 * so each archive model only says WHICH key it owns. Swift twin: Passthrough.swift.
 */
object Passthrough {
    private val json = Json { ignoreUnknownKeys = true }

    fun parse(passthroughJson: String?): JsonObject =
        passthroughJson?.let { runCatching { json.parseToJsonElement(it) as? JsonObject }.getOrNull() } ?: JsonObject(emptyMap())

    fun get(passthroughJson: String?, key: String): JsonElement? = parse(passthroughJson)[key]

    /** The passthrough with [key] replaced; every other key is kept as it was. */
    fun with(passthroughJson: String?, key: String, value: JsonElement): String =
        json.encodeToString(JsonObject.serializer(), JsonObject(parse(passthroughJson) + (key to value)))
}
