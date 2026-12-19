package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.i18n.I18n
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.longOrNull

/**
 * The doctor and lab archives (tabs/DoctorPage.jsx, tabs/TestsPage.jsx, engine.js sanitizeDoctors /
 * sanitizeVisitRecords / sanitizeTests, defaultDoctors.js, digital-twin.js computeOvarianHorizon),
 * stored where the PWA backup keeps them (`doctors`, `visitRecords`, `tests`, `twin` in the vault's
 * passthrough JSON), so a backup round-trips them either way. analyze() never reads them.
 *
 * Under decoy every list shown is EMPTY ([visible]); writes always build on the RAW lists, so a
 * filtered view can never be spread back over her real records. Swift twin: ArchiveModel.swift.
 */
object ArchiveModel {
    /** engine.js MAX_ARCHIVE_RECORDS. */
    const val MAX_RECORDS = 1000
    /** DoctorPage.jsx DEFAULT_PHONE_PREFIX: the phone field starts with it. */
    const val DEFAULT_PHONE_PREFIX = "+98"
    /** DoctorPage.jsx: a visit note longer than this is cut, with «بیشتر». */
    const val NOTE_PREVIEW_CHARS = 140
    /** defaultDoctors.js: the pre-seeded suggestions' ids start with this (derived, never stored). */
    private const val SUGGESTED_ID_PREFIX = "safe-doc-"

    data class Doctor(val id: String, val name: String, val phone: String, val address: String, val createdAt: Long)
    data class Visit(val id: String, val date: String, val doctorId: String?, val notes: String, val attachmentId: String?, val createdAt: Long)
    data class LabTest(val id: String, val date: String, val category: String, val label: String, val attachmentId: String?, val createdAt: Long)

    // ── Reading (the sanitizers, per record: a bad record is dropped, never the archive) ──

    private fun str(o: JsonObject, k: String): String? = (o[k] as? JsonPrimitive)?.takeIf { it.isString }?.content
    private fun num(o: JsonObject, k: String): Long? = (o[k] as? JsonPrimitive)?.takeIf { !it.isString }?.let { it.longOrNull ?: it.doubleOrNull?.toLong() }
    private fun attachmentId(o: JsonObject): String? = str(o, "attachmentId")?.takeIf { it.isNotEmpty() && it.length < 200 }
    private fun objects(raw: JsonElement?): List<Pair<Int, JsonObject>> =
        (raw as? JsonArray).orEmpty().mapIndexedNotNull { i, el -> (el as? JsonObject)?.let { i to it } }
    private fun idOf(o: JsonObject, fallback: String) = str(o, "id")?.takeIf { it.isNotEmpty() } ?: fallback

    fun doctors(passthroughJson: String?): List<Doctor> = objects(Passthrough.get(passthroughJson, "doctors")).mapNotNull { (i, o) ->
        val name = str(o, "name")?.takeIf { it.isNotBlank() } ?: return@mapNotNull null
        Doctor(idOf(o, "doc-$i"), name.take(120), str(o, "phone").orEmpty().take(40), str(o, "address").orEmpty().take(300), num(o, "createdAt") ?: 0L)
    }.takeLast(MAX_RECORDS)

    fun visits(passthroughJson: String?): List<Visit> = objects(Passthrough.get(passthroughJson, "visitRecords")).mapNotNull { (i, o) ->
        val date = str(o, "date")?.takeIf(DateCore::isValidIsoDate) ?: return@mapNotNull null
        Visit(idOf(o, "visit-$date-$i"), date, str(o, "doctorId")?.takeIf { it.isNotEmpty() }, str(o, "notes").orEmpty().take(4000), attachmentId(o), num(o, "createdAt") ?: 0L)
    }.takeLast(MAX_RECORDS)

    fun tests(passthroughJson: String?): List<LabTest> = objects(Passthrough.get(passthroughJson, "tests")).mapNotNull { (i, o) ->
        val date = str(o, "date")?.takeIf(DateCore::isValidIsoDate) ?: return@mapNotNull null
        LabTest(idOf(o, "test-$date-$i"), date, str(o, "category").orEmpty().take(60), str(o, "label").orEmpty().take(120), attachmentId(o), num(o, "createdAt") ?: 0L)
    }.takeLast(MAX_RECORDS)

    // ── Writing ──

    private fun opt(v: String?): JsonElement = v?.let(::JsonPrimitive) ?: JsonNull

    fun withDoctors(passthroughJson: String?, list: List<Doctor>): String = Passthrough.with(passthroughJson, "doctors", JsonArray(list.takeLast(MAX_RECORDS).map {
        JsonObject(mapOf("id" to JsonPrimitive(it.id), "name" to JsonPrimitive(it.name), "phone" to JsonPrimitive(it.phone),
            "address" to JsonPrimitive(it.address), "createdAt" to JsonPrimitive(it.createdAt)))
    }))

    fun withVisits(passthroughJson: String?, list: List<Visit>): String = Passthrough.with(passthroughJson, "visitRecords", JsonArray(list.takeLast(MAX_RECORDS).map {
        JsonObject(mapOf("id" to JsonPrimitive(it.id), "date" to JsonPrimitive(it.date), "doctorId" to opt(it.doctorId),
            "notes" to JsonPrimitive(it.notes), "attachmentId" to opt(it.attachmentId), "createdAt" to JsonPrimitive(it.createdAt)))
    }))

    fun withTests(passthroughJson: String?, list: List<LabTest>): String = Passthrough.with(passthroughJson, "tests", JsonArray(list.takeLast(MAX_RECORDS).map {
        JsonObject(mapOf("id" to JsonPrimitive(it.id), "date" to JsonPrimitive(it.date), "category" to JsonPrimitive(it.category),
            "label" to JsonPrimitive(it.label), "attachmentId" to opt(it.attachmentId), "createdAt" to JsonPrimitive(it.createdAt)))
    }))

    data class NewDoctor(val name: String, val phone: String, val address: String, val id: String, val now: Long)

    /** addDoctor: a name is required; every field is trimmed. Null when the name is blank (the form pings). */
    fun addedDoctor(list: List<Doctor>, d: NewDoctor): List<Doctor>? {
        val name = d.name.trim().takeIf { it.isNotEmpty() } ?: return null
        return list + Doctor(d.id, name.take(120), d.phone.trim().take(40), d.address.trim().take(300), d.now)
    }

    data class NewVisit(val date: String, val doctorId: String?, val notes: String, val attachmentId: String?, val id: String, val now: Long)

    fun addedVisit(list: List<Visit>, v: NewVisit): List<Visit>? {
        if (!DateCore.isValidIsoDate(v.date)) return null
        return list + Visit(v.id, v.date, v.doctorId?.takeIf { it.isNotEmpty() }, v.notes.trim().take(4000), v.attachmentId, v.now)
    }

    data class NewTest(val date: String, val label: String, val attachmentId: String?, val id: String, val now: Long)

    /** TestsPage.jsx addTest: every new record is category 'other'; the label is optional. */
    fun addedTest(list: List<LabTest>, t: NewTest): List<LabTest>? {
        if (!DateCore.isValidIsoDate(t.date)) return null
        return list + LabTest(t.id, t.date, "other", t.label.trim().take(120), t.attachmentId, t.now)
    }

    // ── What the pages show ──

    fun isSuggested(d: Doctor): Boolean = d.id.startsWith(SUGGESTED_ID_PREFIX)

    /** defaultDoctors.js shouldShowSuggestedDoctors: the suggestions are Iran-specific, so Persian only. */
    fun showsSuggested(locale: String): Boolean = I18n.baseLanguage(locale) == "fa"

    data class View(val isDecoy: Boolean, val locale: String)

    /** visibleDoctorList: nothing under decoy; outside Persian, only HER doctors. Filters the render, never the store. */
    fun visibleDoctors(list: List<Doctor>, view: View): List<Doctor> = when {
        view.isDecoy -> emptyList()
        showsSuggested(view.locale) -> list
        else -> list.filterNot(::isSuggested)
    }

    /** The search: name, address or phone, case- and digit-script-insensitive. */
    fun search(list: List<Doctor>, query: String): List<Doctor> {
        val q = LocaleDigits.toLatinDigits(query.trim().lowercase())
        if (q.isEmpty()) return list
        fun matches(f: String) = f.isNotEmpty() && LocaleDigits.toLatinDigits(f.lowercase()).contains(q)
        return list.filter { matches(it.name) || matches(it.address) || matches(it.phone) }
    }

    /** renderPhoneLinks: each " / "-separated number, dialable (Latin digits, + and digits only). */
    fun dialable(phone: String): List<Pair<String, String>> =
        phone.split(" / ").map { part -> part to LocaleDigits.toLatinDigits(part).filter { it.isDigit() || it == '+' } }

    fun <T> visible(list: List<T>, isDecoy: Boolean): List<T> = if (isDecoy) emptyList() else list

    fun visitsNewestFirst(list: List<Visit>) = list.sortedByDescending { it.date }
    fun testsNewestFirst(list: List<LabTest>) = list.sortedByDescending { it.date }

    /** TestsPage.jsx categoryLabel: the four categories, anything else is «سایر». */
    fun categoryLabelKey(category: String): String = when (category) {
        "pregnancy" -> "testsPage.category.pregnancy"
        "hormone" -> "testsPage.category.hormone"
        "sti" -> "testsPage.category.sti"
        else -> "testsPage.category.misc"
    }

    // ── The suggested doctors (defaultDoctors.js DEFAULT_FA_DOCTORS, assets/content/defaultDoctors.json) ──

    /**
     * App.jsx's load-time seeding: once ever. Suggestions whose name she already has are skipped, and a
     * deletion sticks because the flag, not the list, says it happened.
     */
    fun seeded(list: List<Doctor>, suggested: List<Doctor>): List<Doctor> {
        val have = list.map { it.name.trim() }.toSet()
        return list + suggested.filter { it.name.trim() !in have }
    }

    fun parseSuggested(text: String): List<Doctor> =
        runCatching { doctors(Passthrough.with(null, "doctors", kotlinx.serialization.json.Json.parseToJsonElement(text))) }.getOrDefault(emptyList())

    // ── The lab values and the ovarian horizon (TestsPage.jsx ClinicalLabsPanel, digital-twin.js) ──

    data class Labs(val amh: Double?, val fsh: Double?)

    fun labs(passthroughJson: String?): Labs {
        val l = (Passthrough.get(passthroughJson, "twin") as? JsonObject)?.get("clinicalLabs") as? JsonObject
        fun v(k: String) = (l?.get(k) as? JsonPrimitive)?.takeIf { !it.isString }?.doubleOrNull
        return Labs(v("amh"), v("fsh"))
    }

    /** updateLab: one value; empty clears it; anything not a number is ignored (null). Every other twin field is kept. */
    fun withLab(passthroughJson: String?, key: String, raw: String): String? {
        require(key == "amh" || key == "fsh") { "unknown lab $key" }
        // A Persian/Arabic keyboard types «۱٫۵» / «١٫٥»: the digits AND the Arabic decimal separator must be
        // normalised, as BbtEntry does, or toDoubleOrNull() fails and the edit is dropped while the field
        // still shows it (the PWA's type=number input is normalised by the browser; this one is not).
        val text = LocaleDigits.toLatinDigits(raw).replace('٫', '.').replace(',', '.').trim()
        val value: JsonElement = if (text.isEmpty()) JsonNull else JsonPrimitive(text.toDoubleOrNull() ?: return null)
        val twin = Passthrough.get(passthroughJson, "twin") as? JsonObject ?: JsonObject(emptyMap())
        val labs = twin["clinicalLabs"] as? JsonObject ?: JsonObject(emptyMap())
        return Passthrough.with(passthroughJson, "twin", JsonObject(twin + ("clinicalLabs" to JsonObject(labs + (key to value)))))
    }

    data class Horizon(val statusKey: String, val descKey: String, val isTransition: Boolean)

    /**
     * computeOvarianHorizon: counts independent signals (perimenopause stage 2, irregular 1, FSH > 25 1,
     * AMH < 1.0 1, both labs agreeing 1). Three or more: late transition; one or more: early shift.
     * A corroboration count, never a single-value cutoff — and it says "discuss", not "you are".
     */
    fun horizon(labs: Labs, regularity: String, cycleStage: String?): Horizon {
        var signals = 0
        if (cycleStage == "perimenopause") signals += 2
        if (regularity == "irregular") signals += 1
        val highFsh = labs.fsh != null && labs.fsh > 25
        val lowAmh = labs.amh != null && labs.amh < 1.0
        if (highFsh) signals += 1
        if (lowAmh) signals += 1
        if (highFsh && lowAmh) signals += 1
        return when {
            signals >= 3 -> Horizon("twin.horizon.status.late_transition", "twin.horizon.desc.late_transition", true)
            signals >= 1 -> Horizon("twin.horizon.status.early_shift", "twin.horizon.desc.early_shift", false)
            else -> Horizon("twin.horizon.status.optimal", "twin.horizon.desc.optimal", false)
        }
    }
}
