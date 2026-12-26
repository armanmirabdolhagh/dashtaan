package com.dashtan.nativeapp.security

import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import kotlinx.serialization.json.JsonObject
import java.io.File
import javax.crypto.SecretKey

/**
 * Her vault with the PIN as its key (2026-11-12): who may read what, and in which order changes reach disk.
 * Plain Kotlin (no Android), so every state and every crash point can be tested on the JVM; the app reaches
 * it through NativeVaultPersistence.
 *
 * Four states:
 *   NO PIN LAYER  no header: the vault is sealed with the device key only, as before
 *   REAL          the data key is open: the whole vault, sealed device-key-outside, data-key-inside
 *   DECOY         the decoy copy (DecoyCopy), never the real vault
 *   LOCKED        the header's shell only. A save while locked writes the shell and nothing else, so no
 *                 screen that runs before she unlocks can ever overwrite her data.
 *
 * 🔴 Order of every change is chosen so a crash at any point leaves a vault that opens:
 *   enable   header (with the wrapped key) FIRST, then the vault under the PIN layer (a vault without
 *            the layer still reads: LayeredCipher passes it through)
 *   disable  the vault WITHOUT the layer first, then the header goes
 *   migrate  a PIN set before 2026-11-12 has no header; the first real unlock (the only moment the PIN
 *            is at hand) runs enable
 */
class PinVault(private val dir: File, private val device: VaultCipher, private val attachmentsDir: File? = null) {
    private val docs = SealedDocs(dir, device)
    private var dataKey: SecretKey? = null
    private var decoyOpen = false

    enum class Mode { NO_PIN_LAYER, REAL, DECOY, LOCKED }

    @Synchronized
    fun mode(): Mode = when {
        header() == null -> Mode.NO_PIN_LAYER
        dataKey != null -> Mode.REAL
        decoyOpen -> Mode.DECOY
        else -> Mode.LOCKED
    }

    private fun header(): PinKeyring.Header? = docs.read(SealedDocs.LOCK)?.let(PinKeyring::decodeHeader)

    private fun deviceStore() = VaultFileStore(dir, device)
    private fun layeredCipher(key: SecretKey): VaultCipher = LayeredCipher(device, DataKeyCipher(key))
    private fun realStore(key: SecretKey) = VaultFileStore(dir, layeredCipher(key))

    /** The cipher attachments are written with now: the PIN layer while it is open, else the device key alone. */
    @Synchronized
    fun attachmentCipher(): VaultCipher = dataKey?.let(::layeredCipher) ?: device

    /** What the app sees in each state; null when there is nothing yet (a first run). */
    @Synchronized
    fun load(): VaultState? {
        val h = header() ?: return deviceStore().load()
        dataKey?.let { return realStore(it).load() }
        if (decoyOpen) return decoyCopy()?.current ?: DecoyCopy.projection(h.shell)
        return h.shell
    }

    @Synchronized
    fun save(state: VaultState, revision: Long) {
        val h = header()
        val key = dataKey
        when {
            h == null -> deviceStore().save(state, revision)
            key != null -> {
                realStore(key).save(state, revision)
                writeHeader(h.copy(shell = state))
                docs.write(SealedDocs.DECOY, DecoyCopy.encode(DecoyCopy.fresh(state)))
            }
            decoyOpen -> {
                val copy = decoyCopy() ?: DecoyCopy.fresh(h.shell)
                docs.write(SealedDocs.DECOY, DecoyCopy.encode(copy.copy(current = state)))
                // The screen settings follow her in decoy too (the app's look must not jump on the next start);
                // the lock's own fields always come from the header, never from what the decoy view holds.
                writeHeader(h.copy(shell = shellUpdate(h.shell, state)))
            }
            else -> writeHeader(h.copy(shell = shellUpdate(h.shell, state)))
        }
    }

    /** The shell fields a screen may change while the data is closed; the lock's hashes are not among them. */
    private fun shellUpdate(shell: VaultState, from: VaultState): VaultState = shell.copy(
        displayPrefs = from.displayPrefs, notifSettings = from.notifSettings, widgetDetail = from.widgetDetail,
        lastOpenedAtMillis = maxOf(shell.lastOpenedAtMillis ?: 0L, from.lastOpenedAtMillis ?: 0L).takeIf { it > 0 },
    )

    private fun writeHeader(h: PinKeyring.Header) = docs.write(SealedDocs.LOCK, PinKeyring.encodeHeader(h))

    private fun decoyCopy(): DecoyCopy.Copy? = docs.read(SealedDocs.DECOY)?.let(DecoyCopy::decode)

    /**
     * The real PIN was accepted by the lock screen. Opens the data key and returns the whole vault, with
     * anything edited under decoy merged in. A vault locked before 2026-11-12 gets its PIN layer here.
     * Throws if the PIN does not open the key (it always should, after the lock screen's own check).
     */
    @Synchronized
    fun openReal(pin: String, nowMillis: Long, revision: Long, iterations: Int = CoercionSafeStore.PBKDF2_ITERATIONS): VaultState? {
        decoyOpen = false
        val h = header()
        if (h == null) {
            val legacy = deviceStore().load() ?: return null
            if (legacy.pinHash != null) enable(pin, legacy, revision, iterations)
            return legacy
        }
        return installReal(Unwrapped(PinKeyring.unwrap(h.wrappedKey, pin, h.keySalt, iterations), h.wrappedKey), nowMillis, revision)
    }

    /** A data key unwrapped by [unwrapReal] and not yet in use: holding one changes nothing. */
    class Unwrapped internal constructor(internal val key: SecretKey, internal val wrappedKey: String)

    /**
     * The slow half of [openReal] (PBKDF2), safe on any thread because it changes NOTHING: the vault stays
     * locked until [installReal]. Null without a PIN layer. Throws if the PIN does not open the key.
     *
     * 🔴 Why the split (2026-12-26, reproduced on an emulator): the lock screen ran the whole of [openReal] on a
     * background thread. When the phone rotated during the PIN check, Android rebuilt the screen, which held only the
     * shell, while the old check carried on and opened the data key. The next save from the new screen (the open stamp
     * on her return) then wrote the shell, with no days and no profile, as her real vault. Now the key is put in place
     * only by [installReal], on the main thread, and only if the screen that asked for it is still there.
     */
    fun unwrapReal(pin: String, iterations: Int = CoercionSafeStore.PBKDF2_ITERATIONS): Unwrapped? {
        val h = synchronized(this) { header() } ?: return null
        return Unwrapped(PinKeyring.unwrap(h.wrappedKey, pin, h.keySalt, iterations), h.wrappedKey)
    }

    /**
     * Opens the vault with a key from [unwrapReal]: her whole vault, with anything edited under decoy merged in.
     * Null when the PIN layer changed since the key was unwrapped (the key would no longer be hers to use).
     */
    @Synchronized
    fun installReal(u: Unwrapped, nowMillis: Long, revision: Long): VaultState? {
        val h = header() ?: return null
        if (h.wrappedKey != u.wrappedKey) return null
        decoyOpen = false
        val key = u.key
        dataKey = key
        val stored = realStore(key).load() ?: h.shell
        val merged = decoyCopy()?.let { DecoyCopy.merge(stored, it, nowMillis) } ?: stored
        // What only the shell knew while locked (her latest open stamp, a setting changed under decoy) is kept.
        val withShell = merged.copy(lastOpenedAtMillis = listOfNotNull(merged.lastOpenedAtMillis, h.shell.lastOpenedAtMillis).maxOrNull())
        save(withShell, revision)
        return withShell
    }

    /** The decoy PIN was accepted: the decoy copy, never the real vault. Without a PIN layer, the old behaviour. */
    @Synchronized
    fun openDecoy(): VaultState? {
        val h = header() ?: return deviceStore().load()
        dataKey = null
        decoyOpen = true
        return decoyCopy()?.current ?: DecoyCopy.projection(h.shell)
    }

    /** Closes the data key. Returns what a locked app may hold (the shell), or null without a PIN layer. */
    @Synchronized
    fun lock(): VaultState? {
        val h = header() ?: return null
        dataKey = null
        decoyOpen = false
        return h.shell
    }

    /**
     * A PIN was just set (or a pre-2026-11-12 one met for the first time). [state] already carries its hash.
     * Header first, then the vault and attachments under the layer.
     */
    @Synchronized
    fun enable(pin: String, state: VaultState, revision: Long, iterations: Int = CoercionSafeStore.PBKDF2_ITERATIONS) {
        require(state.pinHash != null) { "enable needs the state with its PIN hash" }
        val key = dataKey ?: PinKeyring.newDataKey()
        val salt = CoercionSafeStore.generateSalt()
        writeHeader(PinKeyring.Header(salt, PinKeyring.wrap(key, pin, salt, iterations), state))
        dataKey = key
        decoyOpen = false
        rekeyAttachments(from = device, to = layeredCipher(key))
        save(state, revision)
    }

    /** The PIN was turned off, from the unlocked real vault. The vault without the layer first, then the header. */
    @Synchronized
    fun disable(state: VaultState, revision: Long) {
        val key = checkNotNull(dataKey) { "turning the PIN off needs the real vault open" }
        deviceStore().save(state, revision)
        rekeyAttachments(from = layeredCipher(key), to = device)
        SealedDocs.ALL.forEach(docs::delete)
        dataKey = null
        decoyOpen = false
    }

    /**
     * Re-seals every attachment file. Each one is read with [from] (which also reads a file without the PIN
     * layer) and written back with [to]; a file neither opens is left as it is.
     */
    private fun rekeyAttachments(from: VaultCipher, to: VaultCipher) {
        val files = attachmentsDir?.listFiles { f -> f.isFile && !f.name.endsWith(".tmp") } ?: return
        for (f in files) {
            val bytes = f.readBytes()
            // A file stored before 2026-11-12 is plain: it is sealed now too.
            val plain = if (VaultCipher.isSealed(bytes)) runCatching { from.open(bytes) }.getOrNull() ?: continue else bytes
            if (VaultCipher.isSealedWith(plain, DataKeyCipher.MAGIC)) continue
            AtomicFile.write(f, to.seal(plain))
        }
    }

    /** The notification plan (NotificationPlan's document), beside the header. */
    @Synchronized
    fun readPlan(): JsonObject? = docs.read(SealedDocs.PLAN)

    @Synchronized
    fun writePlan(doc: JsonObject) = docs.write(SealedDocs.PLAN, doc)

    /** Part of the wipe: the files go with VaultFileStore.wipe; the open keys are forgotten here. */
    @Synchronized
    fun forget() {
        dataKey = null
        decoyOpen = false
    }
}
