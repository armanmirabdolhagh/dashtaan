package com.dashtan.nativeapp.security

import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Encryption at rest for everything the app writes about her (the vault files and the archive's
 * attachments). The PWA cannot do this: a browser has no hardware-backed key store, so IndexedDB is
 * plain on disk. On Android the key lives in the Android Keystore (the phone's secure hardware where
 * it has one) and never leaves it, so a copy of the files taken OFF the phone (a forensic image, a
 * file browser on a rooted phone, a backup tool) cannot be read. It does NOT protect against someone
 * who can run code as this app on the phone, and it does not replace the PIN: the key needs no PIN,
 * because the background notification check must read the vault while the phone is locked.
 * Decided 2026-11-12; a PIN-derived key is a separate, open design question (decoy PIN).
 *
 * Sealed layout: MAGIC (4 bytes) · IV (12) · AES-256-GCM ciphertext + 128-bit tag. MAGIC is the AAD,
 * so the header cannot be swapped without failing the tag.
 */
interface VaultCipher {
    fun seal(plain: ByteArray): ByteArray

    /** Throws when the bytes were not sealed with this key or were altered. */
    fun open(sealed: ByteArray): ByteArray

    /** Crypto-shredding on wipe: whatever of the old files survives on flash becomes unreadable. */
    fun destroyKey()

    companion object {
        val MAGIC = byteArrayOf('D'.code.toByte(), 'V'.code.toByte(), 'E'.code.toByte(), '1'.code.toByte())

        fun isSealed(bytes: ByteArray): Boolean = isSealedWith(bytes, MAGIC)

        fun isSealedWith(bytes: ByteArray, magic: ByteArray): Boolean =
            bytes.size > magic.size && magic.indices.all { bytes[it] == magic[it] }
    }
}

/** The shared AES-GCM framing; subclasses only say where the key comes from, and may name their own [magic]. */
abstract class AesGcmVaultCipher(private val magic: ByteArray = VaultCipher.MAGIC) : VaultCipher {
    init { require(magic.size == VaultCipher.MAGIC.size) { "magic must be ${VaultCipher.MAGIC.size} bytes" } }

    protected abstract fun key(): SecretKey

    override fun seal(plain: ByteArray): ByteArray {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, key()) // the provider picks a fresh random IV
        cipher.updateAAD(magic)
        val body = cipher.doFinal(plain)
        val iv = cipher.iv
        check(iv.size == IV_BYTES) { "unexpected IV length ${iv.size}" }
        return magic + iv + body
    }

    override fun open(sealed: ByteArray): ByteArray {
        require(VaultCipher.isSealedWith(sealed, magic) && sealed.size > HEADER_BYTES) { "not sealed with this cipher" }
        val iv = sealed.copyOfRange(magic.size, HEADER_BYTES)
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(TAG_BITS, iv))
        cipher.updateAAD(magic)
        return cipher.doFinal(sealed, HEADER_BYTES, sealed.size - HEADER_BYTES)
    }

    companion object {
        const val TRANSFORMATION = "AES/GCM/NoPadding"
        const val IV_BYTES = 12
        const val TAG_BITS = 128
        val HEADER_BYTES = 4 + IV_BYTES
    }
}

/** A software key held in memory: JVM tests and Robolectric, which have no Android Keystore. */
class InMemoryVaultCipher : AesGcmVaultCipher() {
    private var current: SecretKey? = null

    @Synchronized
    override fun key(): SecretKey =
        current ?: KeyGenerator.getInstance("AES").apply { init(256) }.generateKey().also { current = it }

    @Synchronized
    override fun destroyKey() { current = null }
}

/**
 * The PIN layer (2026-11-12): AES-256-GCM under the vault's random DATA key, which exists on disk only
 * wrapped by a key derived from her PIN (PinKeyring). Its own magic, `DVP1`, so a reader can tell a
 * PIN-sealed body from plain JSON after the device layer is opened.
 */
class DataKeyCipher(private val dataKey: SecretKey) : AesGcmVaultCipher(MAGIC) {
    override fun key(): SecretKey = dataKey

    /** The data key is destroyed by forgetting it (and by wiping its wrapped copy), not here. */
    override fun destroyKey() = Unit

    companion object {
        val MAGIC = byteArrayOf('D'.code.toByte(), 'V'.code.toByte(), 'P'.code.toByte(), '1'.code.toByte())
    }
}

/**
 * The device key outside, the PIN layer inside: seal = outer(inner(plain)). Opening a body sealed by the
 * device layer alone (written before a PIN was set) returns it as it is, so a vault part-way through a
 * change of protection always reads.
 */
class LayeredCipher(private val outer: VaultCipher, private val inner: VaultCipher) : VaultCipher {
    override fun seal(plain: ByteArray): ByteArray = outer.seal(inner.seal(plain))

    override fun open(sealed: ByteArray): ByteArray {
        val middle = outer.open(sealed)
        return if (VaultCipher.isSealedWith(middle, DataKeyCipher.MAGIC)) inner.open(middle) else middle
    }

    override fun destroyKey() = outer.destroyKey()
}

/** A vault body that needs the PIN layer was read without its key: the vault is LOCKED, not damaged. */
class VaultLockedException : IllegalStateException("the vault is sealed with the PIN layer and no key is open")

