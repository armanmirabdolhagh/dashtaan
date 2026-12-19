package com.dashtan.nativeapp.security

import kotlinx.serialization.Serializable

/**
 * «پشتیبان خودکار ماهانه» (2026-12-18): the monthly backup
 * file written to a folder she chose. Device-only: it lives in the vault's native section, sealed with the vault
 * (the PIN-derived key once a PIN is set), never in a PWA export, never in the pre-unlock shell (PinKeyring.shellOf
 * is an allowlist), and stripped from the decoy view and the decoy copy (CoercionSafeStore.displayVaultState).
 * A wipe resets it with the rest of the vault.
 */
@Serializable
data class AutoBackupConfig(
    val enabled: Boolean = false,
    /** Her choice at setup: encrypted (recommended) or a plain JSON file, after a warning. */
    val encrypted: Boolean = true,
    /** The folder she picked: a Storage Access Framework tree URI with a persisted permission. */
    val folder: String? = null,
    /** The folder's name as the provider reports it, shown in Settings. */
    val folderName: String? = null,
    /** The encrypted file's passphrase, asked twice at setup. Only ever inside the sealed vault. */
    val passphrase: String? = null,
    val lastSuccessMillis: Long? = null,
    val lastFailedMillis: Long? = null,
)
