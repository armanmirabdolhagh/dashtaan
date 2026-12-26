package com.dashtan.nativeapp.security

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.BreastCheckRecord
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.ContraceptionEpoch
import com.dashtan.nativeapp.engine.CycleEngine.ContraceptionEvents
import com.dashtan.nativeapp.engine.CycleEngine.ContraceptionState
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.engine.CycleEngine.DischargeEntry
import com.dashtan.nativeapp.engine.CycleEngine.EmergencyContraceptionEvent
import com.dashtan.nativeapp.engine.CycleEngine.MissedDoseEvent
import com.dashtan.nativeapp.engine.CycleEngine.PainEntry
import com.dashtan.nativeapp.engine.CycleEngine.PbacClots
import com.dashtan.nativeapp.engine.CycleEngine.PbacCounts
import com.dashtan.nativeapp.engine.CycleEngine.PbacEntry
import com.dashtan.nativeapp.engine.CycleEngine.PostpartumEpoch
import com.dashtan.nativeapp.engine.CycleEngine.PostpartumState
import com.dashtan.nativeapp.engine.CycleEngine.PregnancyEpisode
import com.dashtan.nativeapp.engine.CycleEngine.SexEntry
import com.dashtan.nativeapp.notifications.NotificationsAndWidgets
import com.dashtan.nativeapp.security.CoercionSafeStore.UserProfile
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.buildJsonArray
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.longOrNull
import kotlinx.serialization.json.put
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

/**
 * The PWA's backup file format, read and written natively, and used as the on-device vault format.
 *
 * ONE codec for three jobs, so they cannot drift apart:
 *  - importing a PWA backup (plaintext JSON or the encrypted base64 blob),
 *  - exporting a backup the PWA can restore,
 *  - persisting the vault on this device (`NativeVaultPersistence`), which writes the same document
 *    plus a `native` section the export never carries (PIN hashes, display prefs).
 *
 * Every sanitizer here is a line-by-line port of `src/engine.js` (`migrateBackup`, `sanitizeEntry`,
 * `sanitizeDays`, `sanitizeDeleted`, `sanitizeVisits`, the contraception/postpartum/pregnancy/profile
 * sanitizers), `src/breastCheck/breastCheck.js` (`sanitizeBreastChecks`) and `src/backupProfile.js`
 * (`extractProfileFields`). `PwaBackupCodecGoldenTest` holds them to the PWA's own output on
 * `test/fixtures/native-parity/pwa-codec-golden.json`; JS `typeof` semantics are kept deliberately,
 * including arrays counting as objects.
 *
 * Keys this app has no model for yet ([PASSTHROUGH_KEYS], `attachments`) are kept verbatim and
 * written back unchanged, so PWA -> native -> PWA loses nothing. Native never interprets them.
 */
object PwaBackupCodec {

    const val SCHEMA_VERSION = 4
    const val PBKDF2_ITERATIONS = 600_000
    private const val SALT_BYTES = 16
    private const val IV_BYTES = 12
    private const val GCM_TAG_BITS = 128

    val PASSTHROUGH_KEYS = listOf("twin", "profileName", "tests", "doctors", "visitRecords", "mrsAssessments", "breastCheckReminder", "enabledTabs")

    /** engine.js sanitizeProfileName: a string cut to 60 UTF-16 units, then trimmed; anything else is "". */
    const val PROFILE_NAME_MAX = 60
    fun sanitizeProfileName(raw: JsonElement?): String =
        (raw as? JsonPrimitive)?.takeIf { it.isString }?.content?.take(PROFILE_NAME_MAX)?.trim().orEmpty()
    private const val ATTACHMENTS = "attachments"

    private val FLOWS = setOf("spotting", "light", "medium", "heavy")
    private val LHS = setOf("negative", "positive", "peak")
    // engine.js _MUCUS_SET. A value missing here is DROPPED on restore: "moist" (2026-12-05) came in the same release.
    private val MUCUS = setOf("dry", "moist", "sticky", "creamy", "eggwhite")
    private val DISCHARGE_CONSISTENCY = setOf("thick_curd_white", "thin_gray", "frothy_yellow_green", "normal")
    private val DISCHARGE_ODOR = setOf("fishy", "yeasty_sweet", "none")
    private val DISTURBANCES = setOf("illness", "alcohol", "poor_sleep", "late_wake", "travel", "stress", "fasting")
    private val PAIN_SIDES = listOf("left", "right", "center", "unsure")
    private val PAIN_LOCATIONS = listOf("upper_abdomen", "lower_abdomen", "pelvic", "lower_back")
    private val PAIN_DURATIONS = listOf("brief", "hours", "all_day")
    private val PAIN_RELIEF = listOf("not_taken", "helped", "not_helped")
    private val PAIN_IMPACT = listOf("none", "limited", "stopped")
    private val CONTRACEPTION_METHODS = listOf("shortActing", "larc", "injectable", "copperIud")
    private val LIFE_STAGES = listOf("menarche", "reproductive", "perimenopause", "pregnant", "postpartum", "undisclosed")
    private val INTENTS = listOf("literacy", "avoid", "conceive", "symptoms", "patterns", "bleeding", "clinical", "undecided")
    private val EFFORTS = listOf("minimal", "moderate", "full")
    private val BREAST_RESULTS = listOf("usual", "changed")
    private val BREAST_SIDES = listOf("right", "left", "both")
    private val BREAST_SIGNS = listOf("lump", "armpit", "shape", "skin", "redness", "nipple", "discharge", "pain", "other")
    private const val BREAST_NOTE_MAX = 280
    private const val MAX_ARCHIVE_RECORDS = 1000
    private const val HISTORY_CAP = 24
    private const val MENARCHE_MAX_YEARS_AGO = 50
    private val ISO_DATE = Regex("^\\d{4}-\\d{2}-\\d{2}$")
    private val ISO_MONTH = Regex("^\\d{4}-(0[1-9]|1[0-2])$")
    private val BASE64_TEXT = Regex("^[A-Za-z0-9+/=\\s]+$")

    private val json = Json { prettyPrint = false }

    // ---------------------------------------------------------------------------------------------
    // JS `typeof` helpers over kotlinx JsonElement.

    private fun JsonElement?.isNum(): Boolean = this is JsonPrimitive && !isString && this !is JsonNull && booleanOrNull == null && doubleOrNull != null
    private fun JsonElement?.isStr(): Boolean = this is JsonPrimitive && isString
    private fun JsonElement?.isBool(): Boolean = this is JsonPrimitive && !isString && booleanOrNull != null
    private fun JsonElement?.str(): String? = if (isStr()) (this as JsonPrimitive).content else null
    private fun JsonElement?.num(): Double? = if (isNum()) (this as JsonPrimitive).doubleOrNull else null
    private fun JsonElement?.isTrue(): Boolean = isBool() && (this as JsonPrimitive).booleanOrNull == true
    private fun JsonElement?.isIso(): Boolean = str()?.let { ISO_DATE.matches(it) } == true
    /** `x && typeof x === 'object'`: objects AND arrays. */
    private fun JsonElement?.isObjectLike(): Boolean = this is JsonObject || this is JsonArray
    /** `for (k in x)` over an object, or over an array's indices, as JS does. */
    private fun JsonElement?.entriesJs(): List<Pair<String, JsonElement>> = when (this) {
        is JsonObject -> entries.map { it.key to it.value }
        is JsonArray -> mapIndexed { i, v -> i.toString() to v }
        else -> emptyList()
    }
    /** `x[k]` for a JS object-like value; arrays only answer index keys, never named ones. */
    private fun JsonElement?.prop(key: String): JsonElement? = when (this) {
        is JsonObject -> this[key]
        else -> null
    }
    private fun Double.isJsInteger(): Boolean = !isNaN() && !isInfinite() && this == Math.floor(this)
    private fun JsonElement?.int(range: IntRange): Int? = num()?.takeIf { it.isJsInteger() && it >= range.first && it <= range.last }?.toInt()

    // ---------------------------------------------------------------------------------------------
    // Ports of src/engine.js.

    /** A backup from a newer app version: data this one does not know would be lost silently (PWA 2026-12-23, E12). */
    fun isFromNewerVersion(backup: JsonObject): Boolean = (backup["schemaVersion"].num() ?: 0.0) > SCHEMA_VERSION

    /** `migrateBackup`: schema 1 stored a numeric `cramp`; it becomes the `cramps` symptom. */
    fun migrateDays(backup: JsonObject): JsonObject {
        val sv = backup["schemaVersion"].num()?.toInt() ?: if (backup["v"].num() == 2.0) 2 else 1
        val days = backup["days"] as? JsonObject ?: return JsonObject(emptyMap())
        if (sv >= 2) return days
        return JsonObject(days.mapValues { (_, raw) ->
            val e = raw as? JsonObject ?: return@mapValues raw
            val cramp = e["cramp"].num()
            val out = e.toMutableMap()
            out.remove("cramp")
            if (cramp != null && cramp > 0) {
                val sym = (e["symptoms"] as? JsonArray)?.toMutableList() ?: mutableListOf()
                if (sym.none { it.str() == "cramps" }) sym.add(JsonPrimitive("cramps"))
                out["symptoms"] = JsonArray(sym)
            }
            JsonObject(out)
        })
    }

    /** Result of `sanitizeEntry`: the typed entry, or null where JS returns null. */
    fun sanitizeEntry(e: JsonElement?): DayEntry? {
        if (!e.isObjectLike()) return null
        var any = false
        fun <T> keep(v: T?): T? { if (v != null) any = true; return v }
        val flow = keep(e.prop("flow").str()?.takeIf { it in FLOWS })
        val energy = keep(e.prop("energy").int(1..5))
        fun strList(key: String): List<String>? = (e.prop(key) as? JsonArray)?.mapNotNull { it.str() }?.take(60)
        val symptoms = keep(strList("symptoms"))
        val pms = keep(strList("pmsSymptoms"))
        val post = keep(strList("postSymptoms"))
        val sympLevels = keep(e.prop("sympLevels").takeIf { it.isObjectLike() }?.entriesJs()
            ?.mapNotNull { (k, v) -> v.int(1..3)?.let { k to it } }?.toMap())
        val bbt = keep(e.prop("bbt").num()?.takeIf { it in 30.0..45.0 })
        val lh = keep(e.prop("lh").str()?.takeIf { it in LHS })
        val mucus = keep(e.prop("mucus").str()?.takeIf { it in MUCUS })
        val discharge = keep(e.prop("discharge").takeIf { it.isObjectLike() }?.let { d ->
            val c = d.prop("consistency").str()?.takeIf { it in DISCHARGE_CONSISTENCY }
            val o = d.prop("odor").str()?.takeIf { it in DISCHARGE_ODOR }
            if (c == null && o == null) null else DischargeEntry(consistency = c, odor = o)
        })
        val disturbances = keep((e.prop("disturbances") as? JsonArray)?.mapNotNull { it.str()?.takeIf { s -> s in DISTURBANCES } })
        val hormonal = keep(if (e.prop("hormonalContraception").isTrue()) true else null)
        val notPeriod = keep(if (e.prop("notPeriod").isTrue()) true else null)
        val isPeriod = keep(if (e.prop("isPeriod").isTrue() && notPeriod != true) true else null)
        val noMissedPeriod = keep(if (e.prop("noMissedPeriod").isTrue()) true else null)
        val sex = keep(e.prop("sex").takeIf { it.isObjectLike() && it.prop("happened").isBool() }?.let { s ->
            val happened = s.prop("happened").isTrue()
            val prot = s.prop("protected")
            SexEntry(happened = happened, protection = if (happened && prot.isBool()) (if (prot.isTrue()) "protected" else "unprotected") else null)
        })
        val notes = keep(e.prop("notes").str()?.take(2000))
        val modifiedAt = keep(e.prop("_m").num()?.toLong())
        val pain = keep(e.prop("pain").takeIf { it.isObjectLike() }?.let { p ->
            val side = p.prop("side").str()?.takeIf { it in PAIN_SIDES }
            val location = p.prop("location").str()?.takeIf { it in PAIN_LOCATIONS }
            val severity = p.prop("severity").int(1..3)
            val duration = p.prop("duration").str()?.takeIf { it in PAIN_DURATIONS }
            val relief = p.prop("relief").str()?.takeIf { it in PAIN_RELIEF }
            val impact = p.prop("impact").str()?.takeIf { it in PAIN_IMPACT }
            val note = p.prop("note").str()?.takeIf { it.isNotEmpty() }?.take(80)
            val radiatesToLeg = if (p.prop("radiatesToLeg").isTrue()) true else null
            if (listOf(side, location, severity, duration, relief, impact, note, radiatesToLeg).all { it == null }) null
            else PainEntry(severity = severity, location = location, side = side, duration = duration, impact = impact, relief = relief, note = note, radiatesToLeg = radiatesToLeg)
        })
        val drsp = keep(e.prop("drsp").takeIf { it.isObjectLike() }?.let { d ->
            val out = LinkedHashMap<Int, Int>()
            for ((k, v) in d.entriesJs()) {
                if (out.size >= 24) break
                val n = k.toDoubleOrNull()?.takeIf { it.isJsInteger() && it in 1.0..24.0 }?.toInt() ?: continue
                val score = v.int(1..6) ?: continue
                out[n] = score
            }
            out.takeIf { it.isNotEmpty() }
        })
        val pbac = keep(sanitizePbac(e))
        if (!any) return null
        return DayEntry(
            flow = flow, notPeriod = notPeriod == true, isPeriod = isPeriod == true, noMissedPeriod = noMissedPeriod == true, bbt = bbt, lh = lh, mucus = mucus, energy = energy,
            symptoms = symptoms ?: emptyList(), pmsSymptoms = pms ?: emptyList(), postSymptoms = post ?: emptyList(),
            sympLevels = sympLevels ?: emptyMap(), disturbances = disturbances ?: emptyList(),
            hormonalContraception = hormonal == true, pbac = pbac, pain = pain, discharge = discharge, sex = sex,
            drsp = drsp ?: emptyMap(), notes = notes, modifiedAt = modifiedAt
        )
    }

    /** The PBAC tally: a malformed group drops the WHOLE field; an absent group counts as zeros. */
    private fun sanitizePbac(e: JsonElement?): PbacEntry? {
        val raw = e.prop("pbac") ?: return null
        if (!raw.isObjectLike()) return null
        fun count(v: JsonElement?): Int? = v.int(0..20)
        fun group(g: JsonElement?, keys: List<String>): List<Int>? {
            if (g == null) return keys.map { 0 }
            if (!g.isObjectLike()) return null
            return keys.map { k -> val v = g.prop(k); if (v == null) 0 else count(v) ?: return null }
        }
        val pads = group(raw.prop("pads"), listOf("light", "moderate", "soaked")) ?: return null
        val tampons = group(raw.prop("tampons"), listOf("light", "moderate", "soaked")) ?: return null
        val clots = group(raw.prop("clots"), listOf("small", "large")) ?: return null
        val floodRaw = raw.prop("flooding")
        val flooding = if (floodRaw == null) 0 else count(floodRaw) ?: return null
        if ((pads + tampons + clots).all { it == 0 } && flooding == 0) return null
        return PbacEntry(
            pads = PbacCounts(pads[0], pads[1], pads[2]), tampons = PbacCounts(tampons[0], tampons[1], tampons[2]),
            clots = PbacClots(clots[0], clots[1]), flooding = flooding
        )
    }

    fun sanitizeDays(raw: JsonElement?): Map<String, DayEntry> =
        raw.takeIf { it.isObjectLike() }?.entriesJs().orEmpty()
            .filter { ISO_DATE.matches(it.first) }
            .mapNotNull { (k, v) -> sanitizeEntry(v)?.let { k to it } }
            .toMap()

    fun sanitizeDeleted(raw: JsonElement?): Map<String, Long> =
        raw.takeIf { it.isObjectLike() }?.entriesJs().orEmpty()
            .filter { (k, v) -> ISO_DATE.matches(k) && v.num()?.let { !it.isNaN() && !it.isInfinite() } == true }
            .associate { (k, v) -> k to v.num()!!.toLong() }

    fun sanitizeVisits(raw: JsonElement?): List<String> =
        (raw as? JsonArray)?.mapNotNull { it.str()?.takeIf { s -> ISO_DATE.matches(s) } }?.distinct()?.sorted() ?: emptyList()

    private data class Episode(val method: String, val since: String, val stoppedAt: String?)

    private fun sanitizeContraceptionEpisode(raw: JsonElement?): Episode? {
        if (!raw.isObjectLike()) return null
        val method = raw.prop("method").str()?.takeIf { it in CONTRACEPTION_METHODS } ?: return null
        val since = raw.prop("since").takeIf { it.isIso() }?.str() ?: return null
        val stopped = raw.prop("stoppedAt")
        if (stopped != null && stopped !is JsonNull && !stopped.isIso()) return null
        return Episode(method, since, stopped.str())
    }

    private fun sanitizeContraceptionHistory(raw: JsonElement?): List<ContraceptionEpoch> =
        (raw as? JsonArray)?.mapNotNull { sanitizeContraceptionEpisode(it) }
            ?.filter { it.stoppedAt != null }?.takeLast(HISTORY_CAP)
            ?.map { ContraceptionEpoch(it.method, it.since, it.stoppedAt!!) } ?: emptyList()

    private fun sanitizeEmergency(raw: JsonElement?): EmergencyContraceptionEvent? {
        if (!raw.isObjectLike()) return null
        val takenOn = raw.prop("takenOn").takeIf { it.isIso() }?.str() ?: return null
        val type = raw.prop("type").str()?.takeIf { it == "lng" || it == "upa" } ?: return null
        return EmergencyContraceptionEvent(takenOn = takenOn, type = type)
    }

    private fun sanitizeMissedDose(raw: JsonElement?): MissedDoseEvent? {
        if (!raw.isObjectLike()) return null
        return raw.prop("loggedOn").takeIf { it.isIso() }?.str()?.let { MissedDoseEvent(loggedOn = it) }
    }

    private fun sanitizePostpartum(raw: JsonElement?): Pair<String, Boolean>? {
        if (!raw.isObjectLike()) return null
        val since = raw.prop("since").takeIf { it.isIso() }?.str() ?: return null
        return since to raw.prop("breastfeeding").isTrue()
    }

    private fun sanitizePostpartumHistory(raw: JsonElement?): List<PostpartumEpoch> =
        (raw as? JsonArray)?.mapNotNull { ep -> if (ep.isObjectLike()) ep.prop("since").takeIf { it.isIso() }?.str()?.let { PostpartumEpoch(it) } else null }
            ?.takeLast(HISTORY_CAP) ?: emptyList()

    private fun sanitizePregnancyHistory(raw: JsonElement?): List<PregnancyEpisode> =
        (raw as? JsonArray)?.mapNotNull { ep ->
            if (!ep.isObjectLike()) return@mapNotNull null
            val s = ep.prop("since").takeIf { it.isIso() }?.str() ?: return@mapNotNull null
            val end = ep.prop("endedOn").takeIf { it.isIso() }?.str() ?: return@mapNotNull null
            if (end >= s) PregnancyEpisode(s, end) else null
        }?.takeLast(HISTORY_CAP) ?: emptyList()

    private fun sanitizeMenarcheApprox(raw: JsonElement?): String? {
        val m = raw.str()?.takeIf { ISO_MONTH.matches(it) } ?: return null
        val today = DateCore.todayISO()
        if (m > today.substring(0, 7)) return null
        if (DateCore.diff("$m-01", today) > MENARCHE_MAX_YEARS_AGO * 366) return null
        return m
    }

    /** `sanitizeProfile`: total for any object, null for anything else (arrays included). */
    fun sanitizeProfile(raw: JsonElement?): UserProfile? {
        if (raw !is JsonObject) return null
        fun isoOrNull(k: String) = raw[k].takeIf { it.isIso() }?.str()
        return UserProfile(
            lifeStage = raw["lifeStage"].str()?.takeIf { it in LIFE_STAGES } ?: "undisclosed",
            menarcheApprox = sanitizeMenarcheApprox(raw["menarcheApprox"]),
            intents = (raw["intents"] as? JsonArray)?.mapNotNull { it.str()?.takeIf { i -> i in INTENTS } }?.distinct() ?: emptyList(),
            effort = raw["effort"].str()?.takeIf { it in EFFORTS } ?: "minimal",
            version = 1,
            completedAt = isoOrNull("completedAt"),
            lastReviewedAt = isoOrNull("lastReviewedAt"),
            drspPromptSince = isoOrNull("drspPromptSince"),
            conceiveSince = isoOrNull("conceiveSince"),
        )
    }

    /** `sanitizeBreastChecks` (src/breastCheck/breastCheck.js): drops per record, never the archive. */
    fun sanitizeBreastChecks(raw: JsonElement?, nowMillis: Long = System.currentTimeMillis()): List<BreastCheckRecord> =
        (raw as? JsonArray).orEmpty().mapNotNull { r ->
            if (!r.isObjectLike()) return@mapNotNull null
            val date = r.prop("date").takeIf { it.isIso() }?.str() ?: return@mapNotNull null
            val result = r.prop("result").str()?.takeIf { it in BREAST_RESULTS } ?: return@mapNotNull null
            val changed = result == "changed"
            val signsRaw = (r.prop("signs") as? JsonArray)?.mapNotNull { it.str() }.orEmpty()
            BreastCheckRecord(
                id = r.prop("id").str()?.takeIf { it.isNotEmpty() } ?: "bc_${nowMillis.toString(36)}${(0..99999).random()}",
                date = date,
                result = result,
                signs = if (changed) BREAST_SIGNS.filter { it in signsRaw } else emptyList(),
                side = if (changed) r.prop("side").str()?.takeIf { it in BREAST_SIDES } else null,
                note = if (changed) r.prop("note").str()?.trim()?.take(BREAST_NOTE_MAX) ?: "" else "",
                followedUp = changed && r.prop("followedUp").isTrue(),
                createdAt = r.prop("createdAt").num()?.takeIf { !it.isNaN() && !it.isInfinite() }?.toLong() ?: nowMillis,
            )
        }.takeLast(MAX_ARCHIVE_RECORDS)

    // ---------------------------------------------------------------------------------------------
    // Document <-> VaultState.

    /**
     * A REPLACE import of [backup] applied over [base]: days and tombstones become the file's;
     * every other field the file carries replaces the device's, and a field it does not carry
     * leaves the device's value alone (DataTab.applyImport + extractProfileFields).
     */
    fun applyDocument(base: VaultState, backup: JsonObject): VaultState {
        val days = sanitizeDays(migrateDays(backup))
        val deleted = sanitizeDeleted(backup["deleted"]).filterKeys { it !in days }
        var s = base.copy(days = days, deleted = deleted)
        if (backup["doctorVisits"] is JsonArray) s = s.copy(doctorVisits = sanitizeVisits(backup["doctorVisits"]))

        val c = base.contraceptionState
        var method = c?.method; var since = c?.since; var stopped = c?.stoppedAt; var history = c?.history ?: emptyList()
        if ("contraception" in backup) sanitizeContraceptionEpisode(backup["contraception"]).let { method = it?.method; since = it?.since; stopped = it?.stoppedAt }
        if ("contraceptionHistory" in backup) history = sanitizeContraceptionHistory(backup["contraceptionHistory"])
        s = s.copy(contraceptionState = if (method == null && history.isEmpty()) null else ContraceptionState(method, since, stopped, history))

        var events = base.contraceptionEvents ?: ContraceptionEvents()
        if ("emergencyContraception" in backup) events = events.copy(emergencyContraception = sanitizeEmergency(backup["emergencyContraception"]))
        if ("missedContraceptionDose" in backup) events = events.copy(missedDose = sanitizeMissedDose(backup["missedContraceptionDose"]))
        s = s.copy(contraceptionEvents = events.takeIf { it.emergencyContraception != null || it.missedDose != null })

        val pp = base.postpartum
        var ppSince = pp?.since; var ppBf = pp?.breastfeeding ?: false; var ppHistory = pp?.history ?: emptyList()
        if ("postpartum" in backup) sanitizePostpartum(backup["postpartum"]).let { ppSince = it?.first; ppBf = it?.second ?: false }
        if ("postpartumHistory" in backup) ppHistory = sanitizePostpartumHistory(backup["postpartumHistory"])
        s = s.copy(postpartum = if (ppSince == null && ppHistory.isEmpty()) null else PostpartumState(ppSince, ppBf, ppHistory))

        if ("pregnantSince" in backup) s = s.copy(pregnantSince = backup["pregnantSince"].takeIf { it.isIso() }?.str())
        if ("pregnancyHistory" in backup) s = s.copy(pregnancyHistory = sanitizePregnancyHistory(backup["pregnancyHistory"]))
        if ("breastChecks" in backup) s = s.copy(breastChecks = sanitizeBreastChecks(backup["breastChecks"]))
        // screeningResults (2026-12-16): replace-only like every archive. A file without the key (any
        // backup before that date) leaves hers alone; a merge never reaches this function.
        if ("screeningResults" in backup) s = s.copy(screeningResults = com.dashtan.nativeapp.engine.ScreeningResults.sanitize(backup["screeningResults"]))
        if ("profile" in backup) {
            // trackingGoal is NOT in the PWA's profile (it is a top-level field the backup never
            // carries); keep this device's.
            s = s.copy(profile = sanitizeProfile(backup["profile"])?.copy(trackingGoal = base.profile?.trackingGoal ?: base.trackingGoal))
        }
        val keep = parsePassthrough(base.backupPassthroughJson).toMutableMap()
        for (k in PASSTHROUGH_KEYS + ATTACHMENTS) backup[k]?.let { keep[k] = it }
        // backupProfile.js: a carried profileName goes through sanitizeProfileName, as on the PWA.
        if ("profileName" in backup) keep["profileName"] = JsonPrimitive(sanitizeProfileName(backup["profileName"]))
        return s.copy(backupPassthroughJson = if (keep.isEmpty()) null else json.encodeToString(JsonObject.serializer(), JsonObject(keep)))
    }

    private fun parsePassthrough(raw: String?): Map<String, JsonElement> =
        raw?.let { runCatching { json.parseToJsonElement(it) as? JsonObject }.getOrNull() } ?: emptyMap()

    /** Days in the backup file's shape (for a parsed foreign file offered through the import drawer). */
    fun daysToJson(days: Map<String, DayEntry>): JsonObject = JsonObject(days.mapValues { dayToJson(it.value) })

    private fun dayToJson(e: DayEntry): JsonObject = buildJsonObject {
        e.flow?.let { put("flow", it) }
        e.energy?.let { put("energy", it) }
        if (e.symptoms.isNotEmpty()) put("symptoms", JsonArray(e.symptoms.map(::JsonPrimitive)))
        if (e.pmsSymptoms.isNotEmpty()) put("pmsSymptoms", JsonArray(e.pmsSymptoms.map(::JsonPrimitive)))
        if (e.postSymptoms.isNotEmpty()) put("postSymptoms", JsonArray(e.postSymptoms.map(::JsonPrimitive)))
        if (e.sympLevels.isNotEmpty()) put("sympLevels", JsonObject(e.sympLevels.mapValues { JsonPrimitive(it.value) }))
        e.bbt?.let { put("bbt", it) }
        e.lh?.let { put("lh", it) }
        e.mucus?.let { put("mucus", it) }
        e.discharge?.let { d -> put("discharge", buildJsonObject { d.consistency?.let { put("consistency", it) }; d.odor?.let { put("odor", it) } }) }
        if (e.disturbances.isNotEmpty()) put("disturbances", JsonArray(e.disturbances.map(::JsonPrimitive)))
        if (e.hormonalContraception) put("hormonalContraception", true)
        if (e.notPeriod) put("notPeriod", true)
        if (e.isPeriod) put("isPeriod", true)
        if (e.noMissedPeriod) put("noMissedPeriod", true)
        e.sex?.let { sx ->
            val happened = sx.happened ?: return@let
            put("sex", buildJsonObject {
                put("happened", happened)
                put("protected", if (happened) when (sx.protection) { "protected" -> JsonPrimitive(true); "unprotected" -> JsonPrimitive(false); else -> JsonNull } else JsonNull)
            })
        }
        e.notes?.let { put("notes", it) }
        e.modifiedAt?.let { put("_m", it) }
        e.pain?.let { p ->
            put("pain", buildJsonObject {
                p.side?.let { put("side", it) }; p.location?.let { put("location", it) }; p.severity?.let { put("severity", it) }
                p.duration?.let { put("duration", it) }; p.relief?.let { put("relief", it) }; p.impact?.let { put("impact", it) }
                p.note?.let { put("note", it) }
                if (p.radiatesToLeg == true) put("radiatesToLeg", true)
            })
        }
        if (e.drsp.isNotEmpty()) put("drsp", JsonObject(e.drsp.entries.sortedBy { it.key }.associate { it.key.toString() to JsonPrimitive(it.value) }))
        e.pbac?.let { b ->
            put("pbac", buildJsonObject {
                put("pads", buildJsonObject { put("light", b.pads.light); put("moderate", b.pads.moderate); put("soaked", b.pads.soaked) })
                put("tampons", buildJsonObject { put("light", b.tampons.light); put("moderate", b.tampons.moderate); put("soaked", b.tampons.soaked) })
                put("clots", buildJsonObject { put("small", b.clots.small); put("large", b.clots.large) })
                put("flooding", b.flooding)
            })
        }
    }

    private fun profileToJson(p: UserProfile): JsonObject = buildJsonObject {
        put("lifeStage", p.lifeStage)
        put("menarcheApprox", p.menarcheApprox?.let(::JsonPrimitive) ?: JsonNull)
        put("intents", JsonArray(p.intents.map(::JsonPrimitive)))
        put("effort", p.effort)
        put("version", p.version)
        put("completedAt", p.completedAt?.let(::JsonPrimitive) ?: JsonNull)
        put("lastReviewedAt", p.lastReviewedAt?.let(::JsonPrimitive) ?: JsonNull)
        put("drspPromptSince", p.drspPromptSince?.let(::JsonPrimitive) ?: JsonNull)
        put("conceiveSince", p.conceiveSince?.let(::JsonPrimitive) ?: JsonNull)
    }

    private fun String?.orNull(): JsonElement = this?.let(::JsonPrimitive) ?: JsonNull

    /** Options for [toDocument]: what the document is for. */
    data class DocumentOptions(val isDecoy: Boolean = false, val exportedIso: String = "", val includeNativeSection: Boolean = false)

    /**
     * The vault as a PWA backup document (DataTab.exportBackup's keys, in its order). Under decoy
     * the caller's state is first passed through `CoercionSafeStore.displayVaultState(forExport)`,
     * and the archives the decoy view empties (twin, tests, doctors, visitRecords, mrsAssessments,
     * attachments, breastCheckReminder) are written empty, exactly as the PWA's decoy export does.
     */
    fun toDocument(state: VaultState, options: DocumentOptions = DocumentOptions()): JsonObject {
        val view = if (options.isDecoy) CoercionSafeStore.displayVaultState(state, isDecoy = true, forExport = true) else state
        val pass = if (options.isDecoy) emptyMap() else parsePassthrough(view.backupPassthroughJson)
        val c = view.contraceptionState
        return buildJsonObject {
            put("app", "dashtan")
            put("schemaVersion", SCHEMA_VERSION)
            put("v", 2)
            put("exported", options.exportedIso)
            // Storage keeps passthrough keys exactly as they came (absent stays absent); an export
            // fills the PWA's defaults so the file has every key DataTab.exportBackup writes.
            fun passKey(k: String, default: JsonElement) { (pass[k] ?: default.takeUnless { options.includeNativeSection })?.let { put(k, it) } }
            passKey("twin", JsonNull)
            put("days", JsonObject(view.days.toSortedMap().mapValues { dayToJson(it.value) }))
            put("deleted", JsonObject(view.deleted.toSortedMap().mapValues { JsonPrimitive(it.value) }))
            put("doctorVisits", JsonArray(view.doctorVisits.map(::JsonPrimitive)))
            put("contraception", if (c?.method != null && c.since != null) buildJsonObject { put("method", c.method); put("since", c.since); put("stoppedAt", c.stoppedAt.orNull()) } else JsonNull)
            put("contraceptionHistory", buildJsonArray { c?.history.orEmpty().forEach { h -> add(buildJsonObject { put("method", h.method); put("since", h.since); put("stoppedAt", h.stoppedAt) }) } })
            put("emergencyContraception", view.contraceptionEvents?.emergencyContraception?.let { ec -> buildJsonObject { put("takenOn", ec.takenOn.orNull()); put("type", ec.type.orNull()) } } ?: JsonNull)
            put("missedContraceptionDose", view.contraceptionEvents?.missedDose?.let { md -> buildJsonObject { put("loggedOn", md.loggedOn.orNull()) } } ?: JsonNull)
            put("postpartum", view.postpartum?.since?.let { s -> buildJsonObject { put("since", s); put("breastfeeding", view.postpartum.breastfeeding) } } ?: JsonNull)
            put("postpartumHistory", buildJsonArray { view.postpartum?.history.orEmpty().forEach { h -> add(buildJsonObject { put("since", h.since) }) } })
            put("pregnantSince", view.pregnantSince.orNull())
            put("pregnancyHistory", buildJsonArray { view.pregnancyHistory.forEach { h -> add(buildJsonObject { put("since", h.since); put("endedOn", h.endedOn) }) } })
            // profileName and enabledTabs are not hidden by decoy in the PWA either.
            val real = parsePassthrough(state.backupPassthroughJson)
            (real["profileName"] ?: JsonPrimitive("").takeUnless { options.includeNativeSection })?.let { put("profileName", it) }
            for (k in listOf("tests", "doctors", "visitRecords", "mrsAssessments")) passKey(k, JsonArray(emptyList()))
            put("breastChecks", buildJsonArray {
                view.breastChecks.forEach { r ->
                    add(buildJsonObject {
                        put("id", r.id); put("date", r.date); put("result", r.result); put("signs", JsonArray(r.signs.map(::JsonPrimitive)))
                        put("side", r.side.orNull()); put("note", r.note); put("followedUp", r.followedUp); put("createdAt", r.createdAt)
                    })
                }
            })
            // [] under decoy: view is displayVaultState(forExport), which empties it.
            put("screeningResults", com.dashtan.nativeapp.engine.ScreeningResults.toJson(view.screeningResults))
            passKey("breastCheckReminder", JsonNull)
            put("profile", view.profile?.let(::profileToJson) ?: JsonNull)
            (real["enabledTabs"] ?: JsonArray(listOf(JsonPrimitive("games"))).takeUnless { options.includeNativeSection })?.let { put("enabledTabs", it) }
            passKey(ATTACHMENTS, JsonObject(emptyMap()))
            if (options.includeNativeSection) put("native", nativeSection(state))
        }
    }

    /** Device-only state the export never carries. */
    private fun nativeSection(s: VaultState): JsonObject = buildJsonObject {
        put("trackingGoal", s.trackingGoal)
        put("profileTrackingGoal", s.profile?.trackingGoal.orNull())
        put("cycleStage", s.cycleStage.orNull())
        put("perimenopauseFlag", s.perimenopauseFlag)
        put("drspEnabled", s.drspEnabled?.let(::JsonPrimitive) ?: JsonNull)
        put("theme", s.displayPrefs.theme); put("calSystem", s.displayPrefs.calSystem); put("locale", s.displayPrefs.locale)
        put("pinHash", s.pinHash.orNull()); put("pinSalt", s.pinSalt.orNull())
        put("decoyHash", s.decoyHash.orNull()); put("decoySalt", s.decoySalt.orNull())
        put("widgetDetail", s.widgetDetail)
        put("noteDismissals", JsonObject(s.noteDismissals.mapValues { JsonPrimitive(it.value) }))
        put("notifRead", JsonObject(s.notifRead.mapValues { (_, v) -> buildJsonObject { put("title", v.title); put("readAt", v.readAt.orNull()); put("text", v.text.orNull()) } }))
        put("lastExportMillis", s.lastExportMillis?.let(::JsonPrimitive) ?: JsonNull)
        put("lastOpenedAtMillis", s.lastOpenedAtMillis?.let(::JsonPrimitive) ?: JsonNull)
        put("games", s.gamesJson.orNull())
        put("notifSettings", Json.encodeToJsonElement(NotificationsAndWidgets.NotificationSettings.serializer(), s.notifSettings))
        put("notifCadence", Json.encodeToJsonElement(NotificationsAndWidgets.NotifCadence.serializer(), s.notifCadence))
        put("onboardingPending", s.onboardingPending)
        put("seenTours", JsonArray(s.seenTours.sorted().map(::JsonPrimitive)))
        put("enabledSymptoms", s.enabledSymptoms?.let { e -> JsonArray(e.sorted().map(::JsonPrimitive)) } ?: JsonNull)
        put("defaultDoctorsSeeded", s.defaultDoctorsSeeded)
        put("reportInclude", JsonArray(s.reportInclude.sorted().map(::JsonPrimitive)))
        put("autoBackup", Json.encodeToJsonElement(AutoBackupConfig.serializer(), s.autoBackup))
    }

    private val lenient = Json { ignoreUnknownKeys = true }

    /** A stored object back into [T]; anything unreadable falls back to [default] rather than failing the load. */
    private fun <T> decodeOr(e: JsonElement?, ser: kotlinx.serialization.KSerializer<T>, default: T): T =
        (e as? JsonObject)?.let { runCatching { lenient.decodeFromJsonElement(ser, it) }.getOrNull() } ?: default

    /** Reads a vault document written by [toDocument] with `includeNativeSection`. */
    fun fromVaultDocument(doc: JsonObject): VaultState {
        val n = doc["native"] as? JsonObject ?: JsonObject(emptyMap())
        val base = VaultState(
            trackingGoal = n["trackingGoal"].str() ?: "track",
            cycleStage = n["cycleStage"].str(),
            perimenopauseFlag = n["perimenopauseFlag"].isTrue(),
            drspEnabled = n["drspEnabled"].takeIf { it.isBool() }?.isTrue(),
            displayPrefs = CoercionSafeStore.DisplayPreferences(
                theme = n["theme"].str() ?: "dark", calSystem = n["calSystem"].str() ?: "jalali", locale = n["locale"].str() ?: "fa"
            ),
            pinHash = n["pinHash"].str(), pinSalt = n["pinSalt"].str(), decoyHash = n["decoyHash"].str(), decoySalt = n["decoySalt"].str(),
            widgetDetail = n["widgetDetail"].isTrue(),
            noteDismissals = (n["noteDismissals"] as? JsonObject)?.mapNotNull { (k, v) -> v.str()?.let { k to it } }?.toMap() ?: emptyMap(),
            notifRead = (n["notifRead"] as? JsonObject)?.mapNotNull { (k, v) ->
                v.prop("title").str()?.let { k to com.dashtan.nativeapp.notifications.NotificationsAndWidgets.NotifReadEntry(it, v.prop("readAt").str(), v.prop("text").str()) }
            }?.toMap() ?: emptyMap(),
            lastExportMillis = (n["lastExportMillis"] as? JsonPrimitive)?.longOrNull,
            lastOpenedAtMillis = (n["lastOpenedAtMillis"] as? JsonPrimitive)?.longOrNull,
            gamesJson = n["games"].str(),
            notifSettings = decodeOr(n["notifSettings"], NotificationsAndWidgets.NotificationSettings.serializer(), NotificationsAndWidgets.NotificationSettings()),
            notifCadence = decodeOr(n["notifCadence"], NotificationsAndWidgets.NotifCadence.serializer(), NotificationsAndWidgets.NotifCadence()),
            onboardingPending = n["onboardingPending"].isTrue(),
            seenTours = (n["seenTours"] as? JsonArray)?.mapNotNull { it.str() }?.toSet() ?: emptySet(),
            enabledSymptoms = (n["enabledSymptoms"] as? JsonArray)?.mapNotNull { it.str() }?.toSet(),
            defaultDoctorsSeeded = n["defaultDoctorsSeeded"].isTrue(),
            reportInclude = (n["reportInclude"] as? JsonArray)?.mapNotNull { it.str() }?.filter { it in setOf("sex", "drsp", "drspDetail") }?.toSet() ?: emptySet(),
            autoBackup = decodeOr(n["autoBackup"], AutoBackupConfig.serializer(), AutoBackupConfig()),
        )
        val s = applyDocument(base, doc)
        return s.copy(profile = s.profile?.copy(trackingGoal = n["profileTrackingGoal"].str() ?: s.trackingGoal))
    }

    fun encode(doc: JsonObject): String = json.encodeToString(JsonObject.serializer(), doc)

    // ---------------------------------------------------------------------------------------------
    // The encrypted file: base64( salt[16] | iv[12] | AES-256-GCM(ciphertext+tag) ), key =
    // PBKDF2-HMAC-SHA256(passphrase, salt, 600k) — deferredPanels.jsx encryptBackup/decryptBackup.

    sealed class BackupError(message: String) : Exception(message) {
        class WrongPassphraseOrCorrupt : BackupError("wrong passphrase or corrupt file")
        class NotDashtan : BackupError("not a Dashtan backup")
        class NeedsPassphrase : BackupError("encrypted backup: passphrase required")
    }

    fun encryptBlob(plaintextJson: String, passphrase: String, iterations: Int = PBKDF2_ITERATIONS): String {
        require(passphrase.isNotEmpty()) { "passphrase must not be empty" }
        val rnd = SecureRandom()
        val salt = ByteArray(SALT_BYTES).also(rnd::nextBytes)
        val iv = ByteArray(IV_BYTES).also(rnd::nextBytes)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, aesKey(passphrase, salt, iterations), GCMParameterSpec(GCM_TAG_BITS, iv))
        val ct = cipher.doFinal(plaintextJson.toByteArray(Charsets.UTF_8))
        return Base64.getEncoder().encodeToString(salt + iv + ct)
    }

    fun decryptBlob(blob: String, passphrase: String, iterations: Int = PBKDF2_ITERATIONS): String {
        val bytes = runCatching { Base64.getDecoder().decode(blob.filterNot { it.isWhitespace() }) }.getOrNull()
        if (bytes == null || bytes.size <= SALT_BYTES + IV_BYTES) throw BackupError.WrongPassphraseOrCorrupt()
        val salt = bytes.copyOfRange(0, SALT_BYTES)
        val iv = bytes.copyOfRange(SALT_BYTES, SALT_BYTES + IV_BYTES)
        val ct = bytes.copyOfRange(SALT_BYTES + IV_BYTES, bytes.size)
        return try {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, aesKey(passphrase, salt, iterations), GCMParameterSpec(GCM_TAG_BITS, iv))
            String(cipher.doFinal(ct), Charsets.UTF_8)
        } catch (e: javax.crypto.AEADBadTagException) {
            throw BackupError.WrongPassphraseOrCorrupt()
        }
    }

    private fun aesKey(passphrase: String, salt: ByteArray, iterations: Int) =
        SecretKeySpec(CoercionSafeStore.derivePbkdf2KeyBytes(passphrase, salt, iterations, 256), "AES")

    /**
     * Reads a backup file's text. Plaintext JSON needs a `days` object; anything that looks like
     * base64 is the encrypted format and needs [passphrase]. Returns the inner backup object
     * (`data` of the encrypted envelope).
     */
    fun readBackupFile(text: String, passphrase: String? = null): JsonObject {
        // JSON.parse semantics: only a JSON document counts. kotlinx accepts a bare base64 token as a
        // primitive, so gate on the first character (base64 can never start with '{' or '[').
        val first = text.trimStart().firstOrNull()
        val parsed = if (first == '{' || first == '[') runCatching { json.parseToJsonElement(text) }.getOrNull() else null
        if (parsed != null) {
            val obj = parsed as? JsonObject ?: throw BackupError.NotDashtan()
            if (obj["days"] !is JsonObject) throw BackupError.NotDashtan()
            return obj
        }
        val trimmed = text.trim()
        if (trimmed.length <= 40 || !BASE64_TEXT.matches(trimmed)) throw BackupError.NotDashtan()
        if (passphrase == null) throw BackupError.NeedsPassphrase()
        val inner = runCatching { json.parseToJsonElement(decryptBlob(trimmed, passphrase)) as? JsonObject }.getOrNull()
            ?: throw BackupError.WrongPassphraseOrCorrupt()
        if (inner["app"].str() != "dashtan") throw BackupError.NotDashtan()
        val src = inner["data"] as? JsonObject ?: inner
        if (src["days"] !is JsonObject) throw BackupError.NotDashtan()
        return src
    }

    /** The encrypted export: the PWA's v3 envelope around the plaintext document's keys. */
    fun encryptedExport(doc: JsonObject, passphrase: String, iterations: Int = PBKDF2_ITERATIONS): String {
        val data = JsonObject(doc.filterKeys { it !in setOf("app", "schemaVersion", "v", "exported", "native") })
        val envelope = buildJsonObject {
            put("app", "dashtan"); put("schemaVersion", SCHEMA_VERSION); put("v", 3); put("encrypted", true)
            put("exported", doc["exported"] ?: JsonPrimitive("")); put("data", data)
        }
        return encryptBlob(encode(envelope), passphrase, iterations)
    }

    // ---------------------------------------------------------------------------------------------
    // Import into a live vault.

    enum class ImportMode { MERGE, REPLACE }

    data class ImportRequest(val state: VaultState, val backup: JsonObject, val mode: ImportMode, val isDecoy: Boolean, val nowMillis: Long)

    sealed class ImportOutcome {
        data class Applied(val state: VaultState) : ImportOutcome()
        /** A replace from the decoy view would destroy what decoy hides; refused, as in DataTab. */
        object RefusedUnderDecoy : ImportOutcome()
    }

    /**
     * DataTab.applyImport. Merge goes through `CycleEngine.mergeDays` with preferLocalOnConflict,
     * so importing an old backup never clobbers newer entries and never resurrects a deleted day;
     * entries without their own `_m` are stamped [ImportRequest.nowMillis]. Merge touches only days,
     * tombstones and doctor visits; every profile-shaped field is replace-only.
     */
    fun applyImport(request: ImportRequest): ImportOutcome {
        if (request.mode == ImportMode.REPLACE && request.isDecoy) return ImportOutcome.RefusedUnderDecoy
        val stamped = sanitizeDays(migrateDays(request.backup)).mapValues { (_, e) -> if (e.modifiedAt == null) e.copy(modifiedAt = request.nowMillis) else e }
        if (request.mode == ImportMode.REPLACE) {
            val replaced = applyDocument(request.state, request.backup)
            return ImportOutcome.Applied(replaced.copy(days = stamped))
        }
        val (days, deleted) = CycleEngine.mergeDays(
            CycleEngine.MergeDaysRequest(
                remoteDays = stamped, localDays = request.state.days,
                remoteDel = sanitizeDeleted(request.backup["deleted"]), localDel = request.state.deleted,
                preferLocalOnConflict = true
            )
        )
        val visits = if (request.backup["doctorVisits"] is JsonArray)
            (request.state.doctorVisits + sanitizeVisits(request.backup["doctorVisits"])).distinct().sorted() else request.state.doctorVisits
        // Saved screening results UNION on merge (PWA mergeScreeningResults, 2026-12-16), against the RAW
        // on-device list, so a merge under decoy keeps hers. Only when the file carries an array.
        val screening = if (request.backup["screeningResults"] is JsonArray)
            com.dashtan.nativeapp.engine.ScreeningResults.merge(com.dashtan.nativeapp.engine.ScreeningResults.MergeRequest(
                request.state.screeningResults, request.backup["screeningResults"]
            ) { com.dashtan.nativeapp.ui.model.MrsArchive.newId(request.nowMillis) })
        else request.state.screeningResults
        return ImportOutcome.Applied(request.state.copy(days = days, deleted = deleted, doctorVisits = visits, screeningResults = screening))
    }
}
