import Foundation

/// «انتخاب علائم قابل ثبت» (src/SymptomSettings.jsx): which symptom chips the day sheet offers. `nil`
/// means ALL (the PWA's own encoding); a chip already logged on a day is shown there whatever this
/// says. Device-only, like the PWA's `enabledSymptoms`. Twin of SymptomSettingsModel.kt.
public enum SymptomSettingsModel {
    public static func isOn(_ enabled: Set<String>?, _ id: String) -> Bool { enabled == nil || enabled!.contains(id) }

    /// SymptomSettings.jsx's chip tap: from "all" the list starts as every id; a full list is stored as nil.
    public static func toggled(_ enabled: Set<String>?, _ id: String, allIds: [String]) -> Set<String>? {
        var cur = enabled ?? Set(allIds)
        if cur.contains(id) { cur.remove(id) } else { cur.insert(id) }
        return cur.isSuperset(of: allIds) && cur.count == allIds.count ? nil : cur
    }
}
