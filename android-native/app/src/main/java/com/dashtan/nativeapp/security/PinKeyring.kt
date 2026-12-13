package com.dashtan.nativeapp.security

import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonObject
import java.util.Base64
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.SecretKeySpec

/**
 * The PIN as the key to her data (2026-11-12). Until then the PIN only covered the screen: anyone who
 * could run code as the app on the phone could read the vault without it.
 *
 *   data key   a random AES-256 key that seals the vault and attachments (DataKeyCipher, `DVP1`)
 *   PIN key    PBKDF2-SHA256(PIN, keySalt, 600k), used only to wrap the data key (`DVK1`)
 *   header     `vault/lock.json`, sealed with the device key: the wrapped data key, its salt, and the
 *              SHELL — the few settings the app needs before she unlocks (see [shellOf])
 *
 * The decoy PIN never derives anything: decoy opens a separate, already-stripped copy (DecoyCopy).
 * A forgotten PIN loses the data, as it effectively did before (there is no reset): backups are the way
 * back. A 4-digit PIN can be tried exhaustively by someone with code running as the app on her phone
 * (each try costs the 600k rounds); the Settings text recommends 6 or more digits.
 */
object PinKeyring {
    /** The wrapped data key's own magic, so a header's key cannot be mistaken for a vault body. */
    private val WRAP_MAGIC = byteArrayOf('D'.code.toByte(), 'V'.code.toByte(), 'K'.code.toByte(), '1'.code.toByte())
    const val HEADER_VERSION = 1

    data class Header(val keySalt: String, val wrappedKey: String, val shell: VaultState)

    fun newDataKey(): SecretKey = KeyGenerator.getInstance("AES").apply { init(256) }.generateKey()

    private fun pinKey(pin: String, keySalt: String, iterations: Int): SecretKey {
        require(pin.isNotEmpty()) { "an empty PIN wraps nothing" }
        val bytes = CoercionSafeStore.derivePbkdf2KeyBytes(pin, Base64.getDecoder().decode(keySalt), iterations, CoercionSafeStore.KEY_LENGTH_BITS)
        return SecretKeySpec(bytes, "AES")
    }

    private class WrapCipher(private val k: SecretKey) : AesGcmVaultCipher(WRAP_MAGIC) {
        override fun key() = k
        override fun destroyKey() = Unit
    }

    fun wrap(dataKey: SecretKey, pin: String, keySalt: String, iterations: Int = CoercionSafeStore.PBKDF2_ITERATIONS): String =
        Base64.getEncoder().encodeToString(WrapCipher(pinKey(pin, keySalt, iterations)).seal(dataKey.encoded))

    /** Throws on a wrong PIN (the GCM tag fails). */
    fun unwrap(wrappedKey: String, pin: String, keySalt: String, iterations: Int = CoercionSafeStore.PBKDF2_ITERATIONS): SecretKey =
        SecretKeySpec(WrapCipher(pinKey(pin, keySalt, iterations)).open(Base64.getDecoder().decode(wrappedKey)), "AES")

    /**
     * What the app may know before she unlocks: the screen's settings, the notification hours, the lock's own
     * hashes (the lock screen checks the PIN against them), the widget choice and when she last opened it.
     * Nothing about her cycle or health.
     */
    fun shellOf(state: VaultState): VaultState = VaultState(
        displayPrefs = state.displayPrefs,
        notifSettings = state.notifSettings,
        pinHash = state.pinHash, pinSalt = state.pinSalt,
        decoyHash = state.decoyHash, decoySalt = state.decoySalt,
        widgetDetail = state.widgetDetail,
        lastOpenedAtMillis = state.lastOpenedAtMillis,
    )

    fun encodeHeader(h: Header): JsonObject = buildJsonObject {
        put("v", JsonPrimitive(HEADER_VERSION))
        put("keySalt", JsonPrimitive(h.keySalt))
        put("wrappedKey", JsonPrimitive(h.wrappedKey))
        put("shell", PwaBackupCodec.toDocument(shellOf(h.shell), PwaBackupCodec.DocumentOptions(includeNativeSection = true)))
    }

    /** Null for anything that is not a version-1 header (the caller then treats the vault as having no PIN layer). */
    fun decodeHeader(o: JsonObject): Header? {
        if ((o["v"] as? JsonPrimitive)?.intOrNull != HEADER_VERSION) return null
        val salt = (o["keySalt"] as? JsonPrimitive)?.contentOrNull ?: return null
        val wrapped = (o["wrappedKey"] as? JsonPrimitive)?.contentOrNull ?: return null
        val shell = runCatching { PwaBackupCodec.fromVaultDocument(o["shell"]!!.jsonObject) }.getOrNull() ?: return null
        return Header(salt, wrapped, shellOf(shell))
    }
}
