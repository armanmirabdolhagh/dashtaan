package com.dashtan.nativeapp.ui

import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import com.dashtan.nativeapp.notifications.NativeAttachmentStore
import com.dashtan.nativeapp.ui.model.AttachmentModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** A file she picked for a record, read into memory (≤ 8 MB, checked before reading). */
class PickedFile(val name: String, val mime: String, val bytes: ByteArray)

/** Picking a photo or PDF for a record (the PWA's file input: images and PDFs). */
class AttachmentPicker(val picked: PickedFile?, val open: () -> Unit, val clear: () -> Unit)

@Composable
fun rememberAttachmentPicker(onTooLarge: () -> Unit): AttachmentPicker {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var picked by remember { mutableStateOf<PickedFile?>(null) }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) scope.launch {
            val file = withContext(Dispatchers.IO) { readPicked(ctx, uri) }
            if (file == null) onTooLarge() else picked = file
        }
    }
    return remember(picked) { AttachmentPicker(picked, { launcher.launch(arrayOf("image/*", "application/pdf")) }, { picked = null }) }
}

/** Null when it is too large or unreadable: the page says the file is too large, as the PWA's catch does. */
private fun readPicked(ctx: Context, uri: Uri): PickedFile? = runCatching {
    var name = "file"
    var size = -1L
    ctx.contentResolver.query(uri, null, null, null, null)?.use { c ->
        if (c.moveToFirst()) {
            c.getColumnIndex(OpenableColumns.DISPLAY_NAME).takeIf { it >= 0 }?.let { name = c.getString(it) ?: name }
            c.getColumnIndex(OpenableColumns.SIZE).takeIf { it >= 0 && !c.isNull(it) }?.let { size = c.getLong(it) }
        }
    }
    if (size >= 0 && AttachmentModel.tooLarge(size)) return null
    val bytes = ctx.contentResolver.openInputStream(uri)?.use { it.readBytes() } ?: return null
    if (AttachmentModel.tooLarge(bytes.size.toLong())) return null
    PickedFile(name.take(200), ctx.contentResolver.getType(uri) ?: "application/octet-stream", bytes)
}.getOrNull()

/**
 * Seals and writes a picked file's bytes OFF the main thread and returns its metadata (2026-11-24: until then
 * an 8 MB photo went through the keystore cipher inside the tap and froze the form). The caller records it
 * with [AttachmentModel.withAdded] against the vault as it is when this returns, not as it was at the tap.
 */
suspend fun writeAttachment(ctx: Context, file: PickedFile): AttachmentModel.NewAttachment = withContext(Dispatchers.IO) {
    val now = System.currentTimeMillis()
    val id = AttachmentModel.newId(now)
    NativeAttachmentStore.files(ctx).write(id, file.bytes)
    AttachmentModel.NewAttachment(id, file.name, file.mime, file.bytes.size.toLong(), now)
}

/** Deletes a file [writeAttachment] wrote whose record was then refused, so it is not left orphaned. */
suspend fun discardAttachment(ctx: Context, id: String) = withContext(Dispatchers.IO) { NativeAttachmentStore.files(ctx).delete(id) }

/** Deletes an attachment's file and its metadata; returns the passthrough without it. */
fun removeAttachment(ctx: Context, passthroughJson: String?, id: String?): String? {
    if (id == null) return passthroughJson
    NativeAttachmentStore.files(ctx).delete(id)
    return AttachmentModel.withRemoved(passthroughJson, id)
}

/**
 * «دانلود»: saves a copy where she chooses (the PWA's triggerDownload), never anywhere shared by itself.
 * Like triggerDownload it says nothing on success; the PWA has no failure copy either.
 */
@Composable
fun rememberAttachmentSaver(): (AttachmentModel.Meta) -> Unit {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var pending by remember { mutableStateOf<AttachmentModel.Meta?>(null) }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("*/*")) { uri ->
        val meta = pending
        pending = null
        if (uri != null && meta != null) scope.launch(Dispatchers.IO) {
            runCatching {
                val data = AttachmentModel.bytes(meta, NativeAttachmentStore.files(ctx)) ?: return@runCatching
                ctx.contentResolver.openOutputStream(uri)?.use { it.write(data) }
            }
        }
    }
    return { meta -> pending = meta; launcher.launch(meta.name.ifEmpty { "file" }) }
}
