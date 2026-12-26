package com.dashtan.nativeapp.ui.model

/**
 * The two phase-keyed blocks under the Calendar (content-core.js MICRO_INSIGHTS / microInsight and
 * SHARE_MESSAGES): which bundle keys each phase uses. The note's key is `phaseCardKey(a, today)` ("fertile" is a
 * card, not a phase), the share card's is `claimablePhase(a)`, as Calendar.jsx passes them; no phase, no block. Keys are written out so a missing one fails NativeKeysExistTest.
 * Swift twin: CalendarNotes.swift.
 */
object CalendarNotes {
    data class PhaseNote(val titleKey: String, val lineKey: String)
    data class Share(val partnerKey: String, val friendKey: String)

    private val LINES = mapOf(
        "menstrual" to ("insight.micro.menstrual.title" to listOf("insight.micro.menstrual.line1", "insight.micro.menstrual.line2", "insight.micro.menstrual.line3")),
        "follicular" to ("insight.micro.follicular.title" to listOf("insight.micro.follicular.line1", "insight.micro.follicular.line2", "insight.micro.follicular.line3")),
        "fertile" to ("insight.micro.fertile.title" to listOf("insight.micro.fertile.line1", "insight.micro.fertile.line2", "insight.micro.fertile.line3")),
        "luteal" to ("insight.micro.luteal.title" to listOf("insight.micro.luteal.line1", "insight.micro.luteal.line2", "insight.micro.luteal.line3")),
        "pms" to ("insight.micro.pms.title" to listOf("insight.micro.pms.line1", "insight.micro.pms.line2", "insight.micro.pms.line3")),
    )

    private val SHARES = mapOf(
        "menstrual" to Share("share.menstrual.partner", "share.menstrual.friend"),
        "follicular" to Share("share.follicular.partner", "share.follicular.friend"),
        "luteal" to Share("share.luteal.partner", "share.luteal.friend"),
        "pms" to Share("share.pms.partner", "share.pms.friend"),
    )

    /** microInsight: the line rotates with the day of the month (Gregorian, as `new Date().getDate()`). */
    fun phaseNote(cardKey: String?, dayOfMonth: Int): PhaseNote? {
        val (title, lines) = LINES[cardKey] ?: return null
        return PhaseNote(title, lines[dayOfMonth % lines.size])
    }

    fun share(phase: String?): Share? = SHARES[phase]

    /** Calendar.jsx showUnconfirmedNote's dismissal: kept per cycle start, under this note id. */
    const val FERTILE_NOTE_ID = "fertileOpen"
}
