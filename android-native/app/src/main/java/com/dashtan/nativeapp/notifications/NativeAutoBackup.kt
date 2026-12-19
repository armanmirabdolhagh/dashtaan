package com.dashtan.nativeapp.notifications

import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import com.dashtan.nativeapp.security.PwaBackupCodec
import com.dashtan.nativeapp.ui.model.AttachmentModel
import com.dashtan.nativeapp.ui.model.AutoBackup
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * «پشتیبان خودکار ماهانه» on Android: writes the backup into the folder she picked through the Storage Access
 * Framework. The provider (Google Drive, a local folder, ...) does any upload; this app opens no connection.
 * Rules and the write order: [AutoBackup].
 */
object NativeAutoBackup {
    private const val TREE_FLAGS = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION

    /** The file's text: the same document as the manual export (never the decoy view's: the runner refuses decoy). */
    fun content(ctx: Context, state: VaultState, exportedIso: String): String {
        val withFiles = state.copy(backupPassthroughJson = AttachmentModel.forExport(state.backupPassthroughJson, NativeAttachmentStore.files(ctx)))
        val doc = PwaBackupCodec.toDocument(withFiles, PwaBackupCodec.DocumentOptions(isDecoy = false, exportedIso = exportedIso))
        val c = state.autoBackup
        return if (c.encrypted) PwaBackupCodec.encryptedExport(doc, requireNotNull(c.passphrase) { "no passphrase" }) else PwaBackupCodec.encode(doc)
    }

    /** Writes the file; true when it is in place. Off the main thread (600k PBKDF2 rounds when encrypted). */
    suspend fun run(ctx: Context, state: VaultState): Boolean = withContext(Dispatchers.Default) {
        runCatching {
            val c = state.autoBackup
            val text = content(ctx, state, java.time.Instant.now().toString())
            val folder = SafFolder(ctx.contentResolver, Uri.parse(requireNotNull(c.folder)))
            withContext(Dispatchers.IO) { AutoBackup.writeKeepingOld(folder, AutoBackup.fileName(c.encrypted), AutoBackup.mimeType(c.encrypted), text) }
        }.isSuccess
    }

    /** After she picks a folder: keep the permission across restarts; null when the provider refuses it. */
    fun takeFolder(ctx: Context, tree: Uri): String? = runCatching {
        ctx.contentResolver.takePersistableUriPermission(tree, TREE_FLAGS)
        SafFolder(ctx.contentResolver, tree).displayName()
    }.getOrNull()

    /** Turning it off, changing folder, or a wipe: give the permission back. */
    fun releaseFolder(ctx: Context, folder: String?) {
        folder ?: return
        runCatching { ctx.contentResolver.releasePersistableUriPermission(Uri.parse(folder), TREE_FLAGS) }
    }

    private class SafFolder(private val cr: ContentResolver, private val tree: Uri) : AutoBackup.Folder {
        private val parent: Uri = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree))

        fun displayName(): String? = cr.query(parent, arrayOf(DocumentsContract.Document.COLUMN_DISPLAY_NAME), null, null, null)?.use {
            if (it.moveToFirst()) it.getString(0) else null
        }

        override fun find(name: String): String? {
            val children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getDocumentId(parent))
            cr.query(children, arrayOf(DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME), null, null, null)?.use {
                while (it.moveToNext()) if (it.getString(1) == name) return it.getString(0)
            }
            return null
        }

        private fun uri(id: String) = DocumentsContract.buildDocumentUriUsingTree(tree, id)

        override fun create(name: String, mime: String): String? =
            DocumentsContract.createDocument(cr, parent, mime, name)?.let(DocumentsContract::getDocumentId)

        override fun write(id: String, text: String) {
            requireNotNull(cr.openOutputStream(uri(id), "wt")) { "no stream" }.use { it.write(text.toByteArray()) }
        }

        override fun delete(id: String) { DocumentsContract.deleteDocument(cr, uri(id)) }

        override fun rename(id: String, name: String): Boolean =
            runCatching { DocumentsContract.renameDocument(cr, uri(id), name) != null }.getOrDefault(false)
    }
}
