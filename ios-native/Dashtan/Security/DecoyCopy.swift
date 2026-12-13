import Foundation

/// What decoy mode opens once the PIN is the key to her data (iOS 2026-11-30; Android's `DecoyCopy.kt`,
/// 2026-11-12). The decoy PIN must not be able to open the real vault, so decoy opens a separate copy of
/// exactly what the decoy view shows (`projection`: displayVaultState under decoy), written at every real
/// save and never under the PIN layer.
///
/// Edits under decoy go into that copy (`current`), beside the copy as it was written (`base`). The next
/// real unlock merges the difference into the real vault through preserveDecoyHiddenNested, as an edit under
/// decoy always did. What merges: days (and their tombstones), the screen settings, the notification settings
/// and the widget choice. Anything else changed under decoy is not carried over; the decoy view leaves little
/// else editable.
public enum DecoyCopy {
    public typealias VaultState = CoercionSafeStore.VaultState

    public struct Copy: Equatable, Sendable {
        public var base: VaultState
        public var current: VaultState
    }

    public static func projection(_ state: VaultState) -> VaultState {
        CoercionSafeStore.displayVaultState(rawState: state, isDecoy: true, forExport: false)
    }

    public static func fresh(_ state: VaultState) -> Copy { let p = projection(state); return Copy(base: p, current: p) }

    public static func hasEdits(_ copy: Copy) -> Bool { copy.base != copy.current }

    public static func merge(_ raw: VaultState, _ copy: Copy, nowMillis: Int64) -> VaultState {
        guard hasEdits(copy) else { return raw }
        var out = raw
        for iso in Set(copy.base.days.keys).union(copy.current.days.keys) {
            let before = copy.base.days[iso], after = copy.current.days[iso]
            if before == after { continue }
            // A day cleared under decoy is an edit to an empty display entry: what the decoy view could not see
            // (sex, notes, DRSP) survives it, exactly as saveDay does under decoy.
            let edited = after ?? DayEntry(modifiedAt: copy.current.deleted[iso] ?? nowMillis)
            let merged = CoercionSafeStore.preserveDecoyHiddenNested(rawExisting: out.days[iso], editedFromDisplay: edited, isDecoy: true)
            if CycleEngine.hasLoggedDay(merged) {
                out.days[iso] = merged
                out.deleted[iso] = nil
            } else if out.days.removeValue(forKey: iso) != nil {
                out.deleted[iso] = edited.modifiedAt ?? nowMillis
            }
        }
        if copy.current.displayPrefs != copy.base.displayPrefs { out.displayPrefs = copy.current.displayPrefs }
        if copy.current.notifSettings != copy.base.notifSettings { out.notifSettings = copy.current.notifSettings }
        if copy.current.widgetDetail != copy.base.widgetDetail { out.widgetDetail = copy.current.widgetDetail }
        return out
    }

    private static func doc(_ s: VaultState) -> JSONValue {
        .object(PwaBackupCodec.toDocument(s, PwaBackupCodec.DocumentOptions(includeNativeSection: true)))
    }

    public static func encode(_ copy: Copy) -> JSONValue { .object(["base": doc(copy.base), "current": doc(copy.current)]) }

    public static func decode(_ v: JSONValue) -> Copy? {
        guard let o = v.object, let b = o["base"]?.object, let c = o["current"]?.object else { return nil }
        return Copy(base: PwaBackupCodec.fromVaultDocument(b), current: PwaBackupCodec.fromVaultDocument(c))
    }
}
