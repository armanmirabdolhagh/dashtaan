package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.engine.CycleEngine.DischargeEntry
import com.dashtan.nativeapp.engine.CycleEngine.SexEntry

/**
 * The day sheet's write rules, ported from the PWA so the Compose screen stays a thin renderer.
 * Every function takes the DISPLAY entry and returns the next one; the caller stamps `modifiedAt`
 * and re-attaches what decoy hides (`CoercionSafeStore.preserveDecoyHiddenNested`), exactly as the
 * PWA's `toggleDay` does. Sources: App.jsx `setSymptomLevel`, components.jsx `DayEditor`,
 * `SexPanel`, `DischargeCharacterCard`, `GranularSymptomGrid`, symptoms.jsx `poolSymptoms`,
 * profileControls.js `daySectionLogged`.
 */
object DayLog {

    /** profileControls.js DAY_SECTION_FIELDS, as predicates over the typed entry. */
    fun sectionLogged(id: String, e: DayEntry?): Boolean {
        if (e == null) return false
        return when (id) {
            "clinical" -> e.bbt != null || !e.lh.isNullOrEmpty() || e.disturbances.isNotEmpty()
            "bleed" -> !e.flow.isNullOrEmpty() || pbacLogged(e.pbac) || e.notPeriod || e.isPeriod
            "discharge" -> !e.mucus.isNullOrEmpty() || e.discharge?.let { !it.consistency.isNullOrEmpty() || !it.odor.isNullOrEmpty() } == true
            "energy" -> e.energy != null || e.drsp.values.any { it > 0 }
            "symptoms" -> e.symptoms.isNotEmpty() || e.pmsSymptoms.isNotEmpty() || e.postSymptoms.isNotEmpty() ||
                e.sympLevels.values.any { it > 0 } || painLogged(e.pain)
            "sex" -> e.sex?.happened == true || e.sex?.protection != null
            else -> false
        }
    }

    private fun pbacLogged(p: CycleEngine.PbacEntry?): Boolean = p != null && CycleEngine.pbacDayScore(p) > 0
    private fun painLogged(p: CycleEngine.PainEntry?): Boolean = p != null && p != CycleEngine.PainEntry()

    /**
     * symptoms.jsx `poolSymptoms`: selected canonical ids (+ DRSP-derived highlights) and levels.
     * [fromDrsp]: every chip the day's DRSP rating lights (≥2), tapped too or not. [tapped]: the ids
     * she logged from the chips herself (symptoms/pmsSymptoms/postSymptoms), before the derivation.
     */
    data class Pool(
        val selected: List<String>, val levels: Map<String, Int>,
        val fromDrsp: List<String> = emptyList(), val tapped: List<String> = emptyList(),
    )

    fun poolSymptoms(e: DayEntry?, catalog: Catalog): Pool {
        if (e == null) return Pool(emptyList(), emptyMap())
        val sel = LinkedHashSet<String>()
        (e.symptoms + e.pmsSymptoms + e.postSymptoms).forEach { sel.add(catalog.canonSym(it)) }
        val tapped = sel.toList()
        val levels = LinkedHashMap<String, Int>()
        for ((k, v) in e.sympLevels) { val c = catalog.canonSym(k); if (levels[c] == null) levels[c] = v }
        // Derived DRSP→chip highlight (DRSP_ITEM_LEVEL_SPEC §7.3): only adds to `sel`, never writes the entry.
        val fromDrsp = ArrayList<String>()
        for ((sid, n) in catalog.symptoms.drspIdToN) { if ((e.drsp[n] ?: 0) >= 2) { sel.add(sid); fromDrsp.add(sid) } }
        return Pool(sel.toList(), levels, fromDrsp, tapped)
    }

    /**
     * Which sheet a SELECTED chip opens (GranularSymptomGrid, PWA 072111db, 2026-12-16). A chip lit only
     * by her DRSP rating is not in `symptoms`, so the level sheet's delete removed nothing and the chip
     * stayed on (user report). Such a chip names the form instead: [DRSP_LINK] with a button to the rating
     * while the form is on, [DRSP_OFF] (no button) while it is off. A chip both tapped and rated keeps the
     * level sheet plus a note ([LEVELS_DRSP_NOTE]). No variant ever edits `drsp` from here: §7.3 is one-way.
     */
    enum class SymptomSheet { LEVELS, LEVELS_DRSP_NOTE, DRSP_LINK, DRSP_OFF }

    fun drspOnly(pool: Pool, id: String): Boolean = id in pool.fromDrsp && id !in pool.tapped

    fun symptomSheet(pool: Pool, id: String, drspEnabled: Boolean): SymptomSheet = when {
        drspOnly(pool, id) -> if (drspEnabled) SymptomSheet.DRSP_LINK else SymptomSheet.DRSP_OFF
        id in pool.fromDrsp -> SymptomSheet.LEVELS_DRSP_NOTE
        else -> SymptomSheet.LEVELS
    }

    /** DrspCard `focusN`: the screen the card opens on for DRSP item [n] (null = the first, as always). */
    fun drspFocusScreen(catalog: Catalog, n: Int?): Int = n?.let { k -> catalog.drspItems.firstOrNull { it.n == k }?.screen } ?: 1

    /** App.jsx `setSymptomLevel`: level 0 removes the symptom and every legacy alias; 1..3 sets it. */
    fun setSymptomLevel(e: DayEntry, sid: String, level: Int, catalog: Catalog): DayEntry {
        val ids = catalog.symAliases(sid)
        var symptoms = e.symptoms.filterNot { it in ids }
        val levels = e.sympLevels.filterKeys { it !in ids }.toMutableMap()
        if (level != 0) { symptoms = symptoms + sid; levels[sid] = level }
        return e.copy(
            symptoms = symptoms,
            pmsSymptoms = e.pmsSymptoms.filterNot { it in ids },
            postSymptoms = e.postSymptoms.filterNot { it in ids },
            sympLevels = levels,
        )
    }

    /**
     * GranularSymptomGrid with `groups`: the frame's fixed blocks, then any catalog id the groups do
     * not name as one last block (a symptom added later is never unreachable). [enabled] null = all.
     */
    fun symptomBlocks(catalog: Catalog, enabled: Set<String>?, selected: List<String>): List<List<Catalog.Item>> {
        val items = catalog.symptoms.all.filter { enabled == null || it.id in enabled || it.id in selected }
        val named = catalog.symptoms.sheetGroups.flatten().toSet()
        val blocks = catalog.symptoms.sheetGroups.map { ids -> ids.mapNotNull { id -> items.firstOrNull { it.id == id } } } +
            listOf(items.filter { it.id !in named })
        return blocks.filter { it.isNotEmpty() }
    }

    /** The discharge row's vaginal-symptom mirror: only for a fertility goal or a day with mucus logged. */
    /**
     * GranularSymptomGrid's contextSid: which symptom the context card speaks about. The last tapped
     * one if it has context AND is still logged (a deleted chip must not leave its card up), else
     * the most recently logged one with context, else none.
     */
    fun contextSymptomId(lastTapped: String?, selected: List<String>, catalog: Catalog): String? {
        if (lastTapped != null && lastTapped in catalog.symptomContext && lastTapped in selected) return lastTapped
        return selected.lastOrNull { it in catalog.symptomContext }
    }

    fun vaginalMirror(catalog: Catalog, trackingGoal: String, e: DayEntry?, enabled: Set<String>?, selected: List<String>): List<Catalog.Item> {
        if (trackingGoal != "conceive" && trackingGoal != "prevent" && e?.mucus == null) return emptyList()
        return catalog.symptoms.all.filter { it.id in catalog.symptoms.vaginalIds && (enabled == null || it.id in enabled || it.id in selected) }
    }

    fun toggleFlow(e: DayEntry, v: String) = e.copy(flow = if (e.flow == v) null else v)
    fun toggleEnergy(e: DayEntry, v: Int) = e.copy(energy = if (e.energy == v) null else v)
    fun toggleMucus(e: DayEntry, v: String) = e.copy(mucus = if (e.mucus == v) null else v)
    fun toggleLh(e: DayEntry, v: String) = e.copy(lh = if (e.lh == v) null else v)
    fun toggleDisturbance(e: DayEntry, id: String) =
        e.copy(disturbances = if (id in e.disturbances) e.disturbances - id else e.disturbances + id)

    /** DischargeCharacterCard: each row toggles independently; an empty pair clears the field. */
    fun toggleDischarge(e: DayEntry, field: String, id: String): DayEntry {
        val cur = e.discharge ?: DischargeEntry()
        val next = when (field) {
            "consistency" -> cur.copy(consistency = if (cur.consistency == id) null else id)
            "odor" -> cur.copy(odor = if (cur.odor == id) null else id)
            else -> throw IllegalArgumentException("unknown discharge field $field")
        }
        return e.copy(discharge = if (next.consistency == null && next.odor == null) null else next)
    }

    // ---- SexPanel ----------------------------------------------------------------------------

    enum class Feel { PAIN, DRY, GOOD }
    data class FeelOption(val feel: Feel, val on: Boolean, val labelKey: String)

    private fun happened(e: DayEntry) = e.sex?.happened == true

    /** «چطور بود؟»: pain = dyspareunia, dryness = vaginal_dryness, good = sex logged with neither. */
    fun feelOptions(e: DayEntry, pool: Pool, enabled: Set<String>?): List<FeelOption> {
        fun shown(id: String) = enabled == null || id in enabled || id in pool.selected
        val painOn = "dyspareunia" in pool.selected
        val dryOn = "vaginal_dryness" in pool.selected
        return listOfNotNull(
            if (shown("dyspareunia")) FeelOption(Feel.PAIN, painOn, "dayEditor.sex.feel.pain") else null,
            if (shown("vaginal_dryness")) FeelOption(Feel.DRY, dryOn, "dayEditor.sex.feel.dry") else null,
            FeelOption(Feel.GOOD, happened(e) && !painOn && !dryOn, "dayEditor.sex.feel.good"),
        )
    }

    private fun markHappened(e: DayEntry) = if (happened(e)) e else e.copy(sex = SexEntry(happened = true, protection = null))

    /** Pain or dryness also marks the day as one she had sex; good clears both, and again un-logs sex. */
    fun tapFeel(e: DayEntry, feel: Feel, pool: Pool, catalog: Catalog): DayEntry {
        val painOn = "dyspareunia" in pool.selected
        val dryOn = "vaginal_dryness" in pool.selected
        return when (feel) {
            Feel.PAIN -> if (painOn) setSymptomLevel(e, "dyspareunia", 0, catalog) else markHappened(setSymptomLevel(e, "dyspareunia", 2, catalog))
            Feel.DRY -> if (dryOn) setSymptomLevel(e, "vaginal_dryness", 0, catalog) else markHappened(setSymptomLevel(e, "vaginal_dryness", 2, catalog))
            Feel.GOOD -> {
                if (happened(e) && !painOn && !dryOn) return e.copy(sex = SexEntry(happened = false, protection = null))
                var next = e
                if (painOn) next = setSymptomLevel(next, "dyspareunia", 0, catalog)
                if (dryOn) next = setSymptomLevel(next, "vaginal_dryness", 0, catalog)
                markHappened(next)
            }
        }
    }

    /** Protected / unprotected pills; tapping the active one clears it. Only offered once sex is logged. */
    /** The fast log's «رابطه‌ی جنسی داشتم» (components.jsx SexControl): on, or off with the protection cleared. */
    fun toggleHappened(e: DayEntry): DayEntry =
        e.copy(sex = if (happened(e)) SexEntry(happened = false, protection = null) else SexEntry(happened = true, protection = null))

    /** SexControl's protection buttons SET (a second tap does not clear, unlike the day sheet's [toggleProtection]). */
    fun setProtection(e: DayEntry, protection: String): DayEntry {
        require(protection == "protected" || protection == "unprotected") { "protection must be protected|unprotected" }
        return e.copy(sex = SexEntry(happened = true, protection = protection))
    }

    fun toggleProtection(e: DayEntry, protection: String): DayEntry {
        require(protection == "protected" || protection == "unprotected") { "protection must be protected|unprotected" }
        val cur = e.sex?.protection
        return e.copy(sex = SexEntry(happened = true, protection = if (cur == protection) null else protection))
    }
}
