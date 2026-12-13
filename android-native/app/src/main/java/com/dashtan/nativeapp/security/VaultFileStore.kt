package com.dashtan.nativeapp.security

import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.longOrNull
import java.io.File

/**
 * The vault on disk: the COMPLETE state, as the same document the PWA backup uses
 * ([PwaBackupCodec.toDocument] with the `native` section), in two files.
 *
 * Until 2026-10-21 the app persisted only flow/BBT/LH/mucus/energy per day plus a few flags; every
 * symptom, pain entry, note, DRSP rating, the profile, contraception, pregnancy and postpartum
 * state, tombstones and breast checks were lost on the next launch.
 *
 * `primary.json` holds everything. `mirror.json` holds everything except attachments (the PWA's
 * MIRROR_EXCLUDED_KEYS rule: large blobs must not crowd out the history the mirror protects).
 * Each file is `{"_rev": n, "doc": {...}}`; [load] takes the newest file that parses, so a
 * corrupted or deleted primary falls back to the mirror. Writes go to a temp file and are renamed
 * into place, so a crash mid-write never leaves a half file behind.
 *
 * Since 2026-11-12 both files are SEALED with [cipher] (AES-256-GCM, key in the Android Keystore;
 * see [VaultCipher]). A file written before then is plain JSON: [load] still reads it, and
 * [sealLegacyPlaintext] rewrites it sealed. When copies exist but none can be read (a lost key,
 * a damaged file), [load] moves them into `unreadable/` before returning null, so the first-run
 * save that follows can never overwrite the only copy of her history. [wipe] removes that folder too.
 */
class VaultFileStore(private val dir: File, private val cipher: VaultCipher) {

    private val json = Json { prettyPrint = false }
    private val primary get() = File(dir, PRIMARY)
    private val mirror get() = File(dir, MIRROR)
    private val unreadable get() = File(dir, UNREADABLE_DIR)

    fun save(state: VaultState, revision: Long) {
        dir.mkdirs()
        val doc = PwaBackupCodec.toDocument(state, PwaBackupCodec.DocumentOptions(includeNativeSection = true))
        writeAtomically(primary, cipher.seal(wrap(doc, revision).toByteArray(Charsets.UTF_8)))
        writeAtomically(mirror, cipher.seal(wrap(JsonObject(doc - "attachments"), revision).toByteArray(Charsets.UTF_8)))
    }

    /**
     * The newest readable copy, or null on a first run. Copies that exist but cannot be read are
     * moved aside first (see the class comment), so null never means "safe to overwrite her data".
     */
    fun load(): VaultState? {
        readPair(dir)?.let { return PwaBackupCodec.fromVaultDocument(it) }
        quarantineUnreadable()
        return recoverQuarantined()?.let { PwaBackupCodec.fromVaultDocument(it) }
    }

    /** The newest readable document among the two copies in [folder], or null. */
    private fun readPair(folder: File): JsonObject? {
        val p = read(File(folder, PRIMARY))
        val m = read(File(folder, MIRROR))
        val best = listOfNotNull(p, m).maxByOrNull { it.first } ?: return null
        // The mirror carries no attachments: when it wins, keep whatever the primary still has.
        val primaryAttachments = p?.second?.get("attachments")
        return if (best === m && primaryAttachments != null) JsonObject(m.second + ("attachments" to primaryAttachments)) else best.second
    }

    /**
     * A copy moved aside by an earlier launch may be readable now (a Keystore error that has since
     * cleared). Called only when no live copy exists or none could be read: the newest readable set
     * is moved back into place and becomes the live vault again.
     */
    private fun recoverQuarantined(): JsonObject? {
        val sets = unreadable.listFiles { f -> f.isDirectory }?.sortedByDescending { it.name } ?: return null
        for (set in sets) {
            // A set that needs the PIN layer is skipped here, not restored over a live copy.
            val doc = runCatching { readPair(set) }.getOrNull() ?: continue
            listOf(PRIMARY, MIRROR).forEach { name ->
                val from = File(set, name)
                if (from.exists()) check(from.renameTo(File(dir, name))) { "could not restore $name" }
            }
            set.deleteRecursively()
            return doc
        }
        return null
    }

    fun exists(): Boolean = primary.exists() || mirror.exists()

    /** True when either copy is still the pre-2026-11-12 plain JSON. */
    fun hasLegacyPlaintext(): Boolean = listOf(primary, mirror).any { it.isFile && !VaultCipher.isSealed(it.readBytes()) }

    /**
     * Seals any copy still written as plain JSON, keeping its own bytes and revision. Returns how
     * many files it rewrote. A copy that does not parse is left as it is (load() already ignores it).
     */
    fun sealLegacyPlaintext(): Int = listOf(primary, mirror).count { f ->
        if (!f.isFile) return@count false
        val bytes = f.readBytes()
        if (VaultCipher.isSealed(bytes) || parsePlain(bytes) == null) return@count false
        writeAtomically(f, cipher.seal(bytes))
        true
    }

    /** Deletes both copies, the PIN layer's documents and anything moved aside. Part of the wipe; see CoercionSafeStore.wipeAll. */
    fun wipe() {
        (listOf(PRIMARY, MIRROR) + SealedDocs.ALL).flatMap { listOf(File(dir, it), File(dir, "$it.tmp")) }.forEach { it.delete() }
        unreadable.deleteRecursively()
    }

    private fun quarantineUnreadable() {
        val present = listOf(primary, mirror).filter { it.exists() }
        if (present.isEmpty()) return
        var stamp = System.currentTimeMillis()
        while (File(unreadable, stamp.toString()).exists()) stamp++
        val target = File(unreadable, stamp.toString()).apply { mkdirs() }
        present.forEach { f -> check(f.renameTo(File(target, f.name))) { "could not move ${f.name} aside" } }
    }

    private fun wrap(doc: JsonObject, revision: Long): String =
        json.encodeToString(JsonObject.serializer(), buildJsonObject { put("_rev", JsonPrimitive(revision)); put("doc", doc) })

    /**
     * One copy, opened. A body that still carries the PIN layer (`DVP1`) after [cipher] opened it means the
     * vault is LOCKED, not damaged: that throws [VaultLockedException] out of [load], so a locked vault is
     * never moved aside as unreadable (PinVault never lets it get here; this is the backstop).
     */
    private fun read(f: File): Pair<Long, JsonObject>? {
        if (!f.exists()) return null
        val bytes = f.readBytes()
        val opened = runCatching { if (VaultCipher.isSealed(bytes)) cipher.open(bytes) else bytes }.getOrNull() ?: return null
        if (VaultCipher.isSealedWith(opened, DataKeyCipher.MAGIC)) throw VaultLockedException()
        return parsePlain(opened)
    }

    private fun parsePlain(bytes: ByteArray): Pair<Long, JsonObject>? = runCatching {
        val o = json.parseToJsonElement(bytes.toString(Charsets.UTF_8)).jsonObject
        val rev = (o["_rev"] as? JsonPrimitive)?.longOrNull ?: return null
        rev to o["doc"]!!.jsonObject
    }.getOrNull()

    private fun writeAtomically(target: File, bytes: ByteArray) = AtomicFile.write(target, bytes)

    companion object {
        const val PRIMARY = "primary.json"
        const val MIRROR = "mirror.json"
        const val UNREADABLE_DIR = "unreadable"
    }
}

/** Temp file, then rename: a crash mid-write never leaves a half file behind. */
object AtomicFile {
    fun write(target: File, bytes: ByteArray) {
        target.parentFile?.mkdirs()
        val tmp = File(target.parentFile, target.name + ".tmp")
        tmp.writeBytes(bytes)
        if (!tmp.renameTo(target)) {
            target.delete()
            check(tmp.renameTo(target)) { "could not move ${tmp.name} into place" }
        }
    }
}

/**
 * The PIN layer's small documents beside the vault, each sealed with the DEVICE key only (they must be
 * readable before she unlocks): the lock header, the decoy copy and the notification plan.
 */
class SealedDocs(private val dir: File, private val device: VaultCipher) {
    private val json = Json { prettyPrint = false }

    fun read(name: String): JsonObject? {
        val f = File(dir, name)
        if (!f.isFile) return null
        return runCatching { json.parseToJsonElement(device.open(f.readBytes()).toString(Charsets.UTF_8)).jsonObject }.getOrNull()
    }

    fun write(name: String, doc: JsonObject) =
        AtomicFile.write(File(dir, name), device.seal(json.encodeToString(JsonObject.serializer(), doc).toByteArray(Charsets.UTF_8)))

    fun delete(name: String) { File(dir, name).delete(); File(dir, "$name.tmp").delete() }

    fun exists(name: String): Boolean = File(dir, name).isFile

    companion object {
        const val LOCK = "lock.json"
        const val DECOY = "decoy.json"
        const val PLAN = "plan.json"
        val ALL = listOf(LOCK, DECOY, PLAN)
    }
}

