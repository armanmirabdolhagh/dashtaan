import Foundation

/// The day sheet's write rules, ported from the PWA so the SwiftUI screen stays a thin renderer.
/// Swift twin of `DayLog.kt`; see that file for the PWA sources of each rule. Every function takes
/// the DISPLAY entry and returns the next; the caller stamps `modifiedAt` and re-attaches what decoy
/// hides (`CoercionSafeStore.preserveDecoyHiddenNested`).
public enum DayLog {
    public static func sectionLogged(_ id: String, _ e: DayEntry?) -> Bool {
        guard let e = e else { return false }
        switch id {
        case "clinical": return e.bbt != nil || !(e.lh ?? "").isEmpty || !e.disturbances.isEmpty
        case "bleed": return !(e.flow ?? "").isEmpty || CycleEngine.pbacDayScore(e.pbac) > 0 || e.notPeriod
        case "discharge": return !(e.mucus ?? "").isEmpty || (e.discharge.map { !($0.consistency ?? "").isEmpty || !($0.odor ?? "").isEmpty } ?? false)
        case "energy": return e.energy != nil || e.drsp.values.contains { $0 > 0 }
        case "symptoms": return !e.symptoms.isEmpty || !e.pmsSymptoms.isEmpty || !e.postSymptoms.isEmpty || e.sympLevels.values.contains { $0 > 0 } || (e.pain != nil && e.pain != PainEntry())
        case "sex": return e.sex?.happened == true || e.sex?.protection != nil
        default: return false
        }
    }

    public struct Pool: Equatable, Sendable { public let selected: [String]; public let levels: [String: Int] }

    public static func poolSymptoms(_ e: DayEntry?, _ catalog: Catalog) -> Pool {
        guard let e = e else { return Pool(selected: [], levels: [:]) }
        var sel: [String] = []
        func add(_ id: String) { if !sel.contains(id) { sel.append(id) } }
        (e.symptoms + e.pmsSymptoms + e.postSymptoms).forEach { add(catalog.canonSym($0)) }
        var levels: [String: Int] = [:]
        for (k, v) in e.sympLevels.sorted(by: { $0.key < $1.key }) { let c = catalog.canonSym(k); if levels[c] == nil { levels[c] = v } }
        for (sid, n) in catalog.symptoms.drspIdToN.sorted(by: { $0.key < $1.key }) where (e.drsp[n] ?? 0) >= 2 { add(sid) }
        return Pool(selected: sel, levels: levels)
    }

    public static func setSymptomLevel(_ e: DayEntry, _ sid: String, _ level: Int, _ catalog: Catalog) -> DayEntry {
        let ids = Set(catalog.symAliases(sid))
        var next = e
        next.symptoms = e.symptoms.filter { !ids.contains($0) }
        next.pmsSymptoms = e.pmsSymptoms.filter { !ids.contains($0) }
        next.postSymptoms = e.postSymptoms.filter { !ids.contains($0) }
        next.sympLevels = e.sympLevels.filter { !ids.contains($0.key) }
        if level != 0 { next.symptoms.append(sid); next.sympLevels[sid] = level }
        return next
    }

    public static func symptomBlocks(_ catalog: Catalog, enabled: Set<String>?, selected: [String]) -> [[Catalog.Item]] {
        let items = catalog.symptoms.all.filter { enabled == nil || enabled!.contains($0.id) || selected.contains($0.id) }
        let named = Set(catalog.symptoms.sheetGroups.flatMap { $0 })
        let blocks = catalog.symptoms.sheetGroups.map { ids in ids.compactMap { id in items.first { $0.id == id } } } + [items.filter { !named.contains($0.id) }]
        return blocks.filter { !$0.isEmpty }
    }

    /// GranularSymptomGrid's context card (components.jsx `contextSid`): the last tapped symptom if it has
    /// context AND is still logged (a deleted chip must not leave its card up), else the most recently
    /// logged one with context, else none. Twin of DayLog.kt `contextSymptomId`.
    public static func contextSymptomId(lastTapped: String?, selected: [String], catalog: Catalog) -> String? {
        let ctx = catalog.symptomContext ?? [:]
        if let id = lastTapped, ctx[id] != nil, selected.contains(id) { return id }
        return selected.last { ctx[$0] != nil }
    }

    /// LhPicker's status line under the strip, for the chosen result (none: the prompt).
    public static func lhStatusKey(_ lh: String?) -> String {
        switch lh {
        case "negative": return "lhPicker.status.negative"
        case "positive": return "lhPicker.status.positive"
        case "peak": return "lhPicker.status.peak"
        default: return "lhPicker.status.empty"
        }
    }

    public static func vaginalMirror(_ catalog: Catalog, trackingGoal: String, entry: DayEntry?, enabled: Set<String>?, selected: [String]) -> [Catalog.Item] {
        if trackingGoal != "conceive" && trackingGoal != "prevent" && entry?.mucus == nil { return [] }
        return catalog.symptoms.all.filter { catalog.symptoms.vaginalIds.contains($0.id) && (enabled == nil || enabled!.contains($0.id) || selected.contains($0.id)) }
    }

    public static func toggleFlow(_ e: DayEntry, _ v: String) -> DayEntry { var n = e; n.flow = e.flow == v ? nil : v; return n }
    public static func toggleEnergy(_ e: DayEntry, _ v: Int) -> DayEntry { var n = e; n.energy = e.energy == v ? nil : v; return n }
    public static func toggleMucus(_ e: DayEntry, _ v: String) -> DayEntry { var n = e; n.mucus = e.mucus == v ? nil : v; return n }
    public static func toggleLh(_ e: DayEntry, _ v: String) -> DayEntry { var n = e; n.lh = e.lh == v ? nil : v; return n }
    public static func toggleDisturbance(_ e: DayEntry, _ id: String) -> DayEntry {
        var n = e
        if let i = n.disturbances.firstIndex(of: id) { n.disturbances.remove(at: i) } else { n.disturbances.append(id) }
        return n
    }

    public static func toggleDischarge(_ e: DayEntry, field: String, id: String) -> DayEntry {
        var cur = e.discharge ?? DischargeEntry()
        switch field {
        case "consistency": cur.consistency = cur.consistency == id ? nil : id
        case "odor": cur.odor = cur.odor == id ? nil : id
        default: preconditionFailure("unknown discharge field \(field)")
        }
        var n = e
        n.discharge = (cur.consistency == nil && cur.odor == nil) ? nil : cur
        return n
    }

    public enum Feel: Sendable { case pain, dry, good }
    public struct FeelOption: Sendable { public let feel: Feel; public let on: Bool; public let labelKey: String }

    private static func happened(_ e: DayEntry) -> Bool { e.sex?.happened == true }
    private static func markHappened(_ e: DayEntry) -> DayEntry {
        if happened(e) { return e }
        var n = e; n.sex = SexEntry(happened: true, protection: nil); return n
    }

    public static func feelOptions(_ e: DayEntry, _ pool: Pool, enabled: Set<String>?) -> [FeelOption] {
        func shown(_ id: String) -> Bool { enabled == nil || enabled!.contains(id) || pool.selected.contains(id) }
        let painOn = pool.selected.contains("dyspareunia"), dryOn = pool.selected.contains("vaginal_dryness")
        var out: [FeelOption] = []
        if shown("dyspareunia") { out.append(FeelOption(feel: .pain, on: painOn, labelKey: "dayEditor.sex.feel.pain")) }
        if shown("vaginal_dryness") { out.append(FeelOption(feel: .dry, on: dryOn, labelKey: "dayEditor.sex.feel.dry")) }
        out.append(FeelOption(feel: .good, on: happened(e) && !painOn && !dryOn, labelKey: "dayEditor.sex.feel.good"))
        return out
    }

    public static func tapFeel(_ e: DayEntry, _ feel: Feel, _ pool: Pool, _ catalog: Catalog) -> DayEntry {
        let painOn = pool.selected.contains("dyspareunia"), dryOn = pool.selected.contains("vaginal_dryness")
        switch feel {
        case .pain: return painOn ? setSymptomLevel(e, "dyspareunia", 0, catalog) : markHappened(setSymptomLevel(e, "dyspareunia", 2, catalog))
        case .dry: return dryOn ? setSymptomLevel(e, "vaginal_dryness", 0, catalog) : markHappened(setSymptomLevel(e, "vaginal_dryness", 2, catalog))
        case .good:
            if happened(e) && !painOn && !dryOn { var n = e; n.sex = SexEntry(happened: false, protection: nil); return n }
            var n = e
            if painOn { n = setSymptomLevel(n, "dyspareunia", 0, catalog) }
            if dryOn { n = setSymptomLevel(n, "vaginal_dryness", 0, catalog) }
            return markHappened(n)
        }
    }

    /// The fast log's «رابطه‌ی جنسی داشتم» (components.jsx SexControl): on, or off with the protection cleared.
    public static func toggleHappened(_ e: DayEntry) -> DayEntry {
        var n = e
        n.sex = happened(e) ? SexEntry(happened: false, protection: nil) : SexEntry(happened: true, protection: nil)
        return n
    }

    /// SexControl's protection buttons SET (a second tap does not clear, unlike the day sheet's toggleProtection).
    public static func setProtection(_ e: DayEntry, _ protection: String) -> DayEntry {
        precondition(protection == "protected" || protection == "unprotected", "protection must be protected|unprotected")
        var n = e
        n.sex = SexEntry(happened: true, protection: protection)
        return n
    }

    public static func toggleProtection(_ e: DayEntry, _ protection: String) -> DayEntry {
        precondition(protection == "protected" || protection == "unprotected", "protection must be protected|unprotected")
        var n = e
        n.sex = SexEntry(happened: true, protection: e.sex?.protection == protection ? nil : protection)
        return n
    }
}
