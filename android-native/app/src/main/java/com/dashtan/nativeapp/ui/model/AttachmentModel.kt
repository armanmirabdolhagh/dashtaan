package com.dashtan.nativeapp.ui.model

import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.longOrNull
import java.util.Base64

/**
 * Attachments for the doctor and lab archives (src/attachments.js). The metadata lives where the PWA
 * backup keeps it (`attachments` in the passthrough JSON, keyed by id); the BYTES of an attachment
 * added on this device live in a file of their own ([AttachmentFiles]), never as base64 inside the
 * vault document that is rewritten on every tap — the native counterpart of attachments.js's OPFS move.
 * An entry restored from a PWA backup keeps its `dataUrl` (base64-resident, as attachments.js leaves
 * pre-OPFS entries). An export turns every file-backed entry back into the backup's shape
 * `{name, mime, size, dataUrl, addedAt}` and drops one whose file is gone ([forExport]).
 * Swift twin: AttachmentModel.swift.
 */
object AttachmentModel {
    private const val KEY = "attachments"
    /** attachments.js MAX_ATTACHMENT_BYTES. */
    const val MAX_BYTES = 8_000_000L

    data class Meta(val id: String, val name: String, val mime: String, val size: Long, val addedAt: Long, val dataUrl: String?, val fileBacked: Boolean)

    data class NewAttachment(val id: String, val name: String, val mime: String, val size: Long, val addedAt: Long)

    fun tooLarge(size: Long): Boolean = size > MAX_BYTES

    private fun all(passthroughJson: String?): JsonObject = Passthrough.get(passthroughJson, KEY) as? JsonObject ?: JsonObject(emptyMap())

    private fun metaOf(id: String, o: JsonObject): Meta {
        fun s(k: String) = (o[k] as? JsonPrimitive)?.takeIf { it.isString }?.content
        fun n(k: String) = (o[k] as? JsonPrimitive)?.takeIf { !it.isString }?.longOrNull ?: 0L
        return Meta(id, s("name").orEmpty(), s("mime").orEmpty(), n("size"), n("addedAt"), s("dataUrl"),
            (o["file"] as? JsonPrimitive)?.booleanOrNull == true)
    }

    fun meta(passthroughJson: String?, id: String): Meta? = (all(passthroughJson)[id] as? JsonObject)?.let { metaOf(id, it) }

    /** Records the metadata of an attachment whose bytes were just written to [AttachmentFiles]. */
    fun withAdded(passthroughJson: String?, a: NewAttachment): String = Passthrough.with(passthroughJson, KEY, JsonObject(all(passthroughJson) + (a.id to JsonObject(mapOf(
        "name" to JsonPrimitive(a.name), "mime" to JsonPrimitive(a.mime), "size" to JsonPrimitive(a.size),
        "addedAt" to JsonPrimitive(a.addedAt), "file" to JsonPrimitive(true),
    )))))

    fun withRemoved(passthroughJson: String?, id: String): String = Passthrough.with(passthroughJson, KEY, JsonObject(all(passthroughJson) - id))

    /** The attachment's bytes: its file, or its restored base64. Null when neither is there. */
    fun bytes(meta: Meta, files: AttachmentFiles): ByteArray? =
        if (meta.fileBacked) files.read(meta.id) else meta.dataUrl?.substringAfter(",", "")?.takeIf { it.isNotEmpty() }
            ?.let { runCatching { Base64.getDecoder().decode(it) }.getOrNull() }

    /** loadAttachmentsForExport: every entry in the backup's shape, a file-backed one read back; a vanished one dropped. */
    fun forExport(passthroughJson: String?, files: AttachmentFiles): String {
        val out = all(passthroughJson).mapNotNull { (id, el) ->
            val o = el as? JsonObject ?: return@mapNotNull null
            val m = metaOf(id, o)
            if (!m.fileBacked) return@mapNotNull (if (m.dataUrl.isNullOrEmpty()) null else id to el)
            val data = files.read(id) ?: return@mapNotNull null
            id to JsonObject(mapOf(
                "name" to JsonPrimitive(m.name), "mime" to JsonPrimitive(m.mime), "size" to JsonPrimitive(m.size),
                "dataUrl" to JsonPrimitive("data:${m.mime};base64," + Base64.getEncoder().encodeToString(data)),
                "addedAt" to JsonPrimitive(m.addedAt),
            ))
        }.toMap<String, JsonElement>()
        return Passthrough.with(passthroughJson, KEY, JsonObject(out))
    }

    /**
     * The ids whose FILES a vault change leaves behind: file-backed before, not file-backed after. A
     * replace-import swaps the metadata for the backup's; without deleting these, the old bytes stay on
     * the device, unreachable, until a wipe (backupProfile.js mergeAttachmentsFromImport, 2026-11-14).
     */
    fun filesOrphanedBy(before: String?, after: String?): Set<String> {
        fun fileBacked(p: String?) = all(p).filter { (id, el) -> (el as? JsonObject)?.let { metaOf(id, it).fileBacked } == true }.keys
        return fileBacked(before) - fileBacked(after)
    }

    /** engine.js genRecordId, shared. */
    fun newId(now: Long): String = MrsArchive.newId(now)
}

/** Where an attachment's bytes live. One file per id; wiped with everything else. */
interface AttachmentFiles {
    fun write(id: String, bytes: ByteArray)
    fun read(id: String): ByteArray?
    fun delete(id: String)
    fun wipe()
}

/**
 * An [AttachmentFiles] in one directory (the app's private files on Android; a temp dir in tests).
 * Files are sealed with [cipher] (see VaultCipher). A file stored before 2026-11-12 is plain: it is
 * still read, and re-sealed on that read.
 */
class DirectoryAttachmentFiles(
    private val dir: java.io.File,
    private val cipher: com.dashtan.nativeapp.security.VaultCipher
) : AttachmentFiles {
    private fun file(id: String): java.io.File {
        require(id.isNotEmpty() && id.all { it.isLetterOrDigit() || it == '-' || it == '_' }) { "bad attachment id" }
        return java.io.File(dir, id)
    }
    override fun write(id: String, bytes: ByteArray) {
        dir.mkdirs()
        val tmp = java.io.File(dir, "$id.tmp")
        tmp.writeBytes(cipher.seal(bytes))
        check(tmp.renameTo(file(id))) { "could not store attachment" }
    }
    override fun read(id: String): ByteArray? {
        val stored = file(id).takeIf { it.isFile }?.readBytes() ?: return null
        // A sealed file that will not open (a lost key, damage) reads as missing, like a vanished file.
        // A file under the PIN layer read without its key (locked, decoy) reads as missing too, never as its sealed bytes.
        if (com.dashtan.nativeapp.security.VaultCipher.isSealed(stored)) return runCatching { cipher.open(stored) }.getOrNull()
            ?.takeUnless { com.dashtan.nativeapp.security.VaultCipher.isSealedWith(it, com.dashtan.nativeapp.security.DataKeyCipher.MAGIC) }
        write(id, stored)
        return stored
    }
    override fun delete(id: String) { file(id).delete() }
    override fun wipe() { dir.listFiles()?.forEach { it.delete() } }
}
