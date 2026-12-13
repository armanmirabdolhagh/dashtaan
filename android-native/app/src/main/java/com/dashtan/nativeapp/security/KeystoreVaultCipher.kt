package com.dashtan.nativeapp.security

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import java.security.KeyStore
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey

/**
 * [VaultCipher] whose AES-256 key is generated inside the Android Keystore and never leaves it.
 *
 * No user authentication is required on the key, on purpose: the notification receiver reads the
 * vault in the background, with the phone locked. A key is created ONLY when the alias is absent.
 * If the alias exists but cannot be read, this throws instead of making a new key: a new key under
 * the same alias would make every existing file unreadable for good.
 */
class KeystoreVaultCipher(private val alias: String = DEFAULT_ALIAS) : AesGcmVaultCipher() {

    private fun keyStore(): KeyStore = KeyStore.getInstance(PROVIDER).apply { load(null) }

    @Synchronized
    override fun key(): SecretKey {
        val ks = keyStore()
        if (ks.containsAlias(alias)) {
            return ks.getKey(alias, null) as? SecretKey
                ?: error("Keystore alias $alias exists but holds no secret key")
        }
        val spec = KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, PROVIDER).apply { init(spec) }.generateKey()
    }

    @Synchronized
    override fun destroyKey() {
        val ks = keyStore()
        if (ks.containsAlias(alias)) ks.deleteEntry(alias)
    }

    companion object {
        const val PROVIDER = "AndroidKeyStore"
        const val DEFAULT_ALIAS = "dashtan_vault_v1"
    }
}
