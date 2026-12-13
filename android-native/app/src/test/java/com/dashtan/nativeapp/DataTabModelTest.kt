package com.dashtan.nativeapp

import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import com.dashtan.nativeapp.ui.model.BackupFlow
import com.dashtan.nativeapp.ui.model.DataTabModel
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.File

/** DataTab.jsx's rules as DataTabModel ports them. Swift twin: DataTabModelTests.swift. */
class DataTabModelTest {
    @Before fun bundles() {
        I18n.install { l -> File("src/main/assets/i18n/$l.json").takeIf { it.exists() }?.readText() }
        I18n.setLocale("fa")
    }

    @Test fun wipeIsNeverOfferedUnderDecoy() {
        assertFalse(DataTabModel.canWipe(isDecoy = true))
        assertTrue(DataTabModel.canWipe(isDecoy = false))
    }

    @Test fun profileNameRoundTripsThroughThePassthroughKeysAndKeepsTheOthers() {
        val withTabs = """{"enabledTabs":["games"]}"""
        val next = DataTabModel.withProfileName(withTabs, "  مهرو ")
        assertEquals("مهرو", DataTabModel.profileName(next))
        assertTrue(next.contains("enabledTabs"))
        assertEquals("", DataTabModel.profileName(null))
    }

    @Test fun profileNameIsCutTo60ThenTrimmedAsSanitizeProfileNameDoes() {
        val long = "a".repeat(59) + " bcd"
        assertEquals("a".repeat(59), DataTabModel.profileName(DataTabModel.withProfileName(null, long)))
        assertEquals("a".repeat(59), DataTabModel.profileName("""{"profileName":"$long"}"""))
        assertEquals("", DataTabModel.profileName("""{"profileName":42}"""))
    }

    @Test fun visitsAreKeptSortedOnceEachAndListedNewestFirst() {
        val v = DataTabModel.addVisit(DataTabModel.addVisit(listOf("2026-01-10"), "2025-05-01"), "2026-01-10")
        assertEquals(listOf("2025-05-01", "2026-01-10"), v)
        assertEquals(listOf("2026-01-10", "2025-05-01"), DataTabModel.visitsNewestFirst(v))
        assertEquals(listOf("2026-01-10"), DataTabModel.removeVisit(v, "2025-05-01"))
        assertEquals(I18n.t("dataTab.visitReminder.subtitleEmpty"), DataTabModel.visitSubtitle(emptyList(), "jalali"))
    }

    @Test(expected = IllegalArgumentException::class)
    fun aVisitMustBeADate() { DataTabModel.addVisit(emptyList(), "soon") }

    @Test fun backupAgeIsStaleFromFourteenDaysAndAbsentBeforeTheFirstExport() {
        val day = 86_400_000L
        val now = 100 * day
        assertNull(DataTabModel.backupAge(null, now))
        assertEquals(I18n.t("dataTab.backup.today"), DataTabModel.backupAge(now - 1000, now)!!.text)
        assertFalse(DataTabModel.backupAge(now - 13 * day, now)!!.stale)
        val stale = DataTabModel.backupAge(now - 14 * day, now)!!
        assertTrue(stale.stale)
        assertTrue(stale.text.endsWith(I18n.t("dataTab.backup.staleSuffix")))
    }

    /** Expected values are what src/importers.js parseMyCalendar returns for this text (5 days, 1 period, 1 weight). */
    @Test fun aMyCalendarFileReachesTheImportDrawerWithItsReport() {
        val text = "Jan 3, 2026\tPeriod Starts\nJan 7, 2026\tPeriod Ends\nJan 5, 2026\tWeight: 60 kg\n"
        val p = BackupFlow.classifyForeign(text, "My Calendar", VaultState()) as BackupFlow.Picked.Plain
        assertEquals(5, p.fileDays)
        assertEquals(5, p.newDays)
        assertEquals(I18n.t("dataTab.importDrawer.fromForeign", mapOf("label" to "My Calendar")), p.foreign!!.first)
        assertEquals(listOf(
            I18n.t("dataTab.importDrawer.periodsDetected", mapOf("count" to 1)),
            I18n.t("dataTab.importDrawer.weightSkipped", mapOf("count" to 1)),
        ), p.foreign!!.second)
    }

    /**
     * src/importers.js parseMyCalendar labels what it could not map (2026-11-14). Android wrote the bare
     * item or medicine list into the day's note, and the bare reading as the unmapped token, so a note
     * read «Ibuprofen، Iron» with nothing saying where it came from. Expected = the PWA's output for this text.
     */
    @Test fun aMyCalendarImportLabelsWhatItCouldNotMapAsThePwaDoes() {
        val text = "Jan 3, 2026\tPeriod Starts\nJan 7, 2026\tPeriod Ends\nJan 5, 2026\tMedicine: Ibuprofen, Iron\n" +
            "Jan 6, 2026\tSymptoms: Zzunknown (Mild)\nJan 4, 2026\tTemperature: 99.9 ℃\n"
        val r = com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.parseMyCalendar(text)
        assertEquals(I18n.t("importers.myCalendar.medicineNote", mapOf("meds" to "Ibuprofen، Iron")), r.days["2026-01-05"]?.notes)
        assertEquals(I18n.t("importers.myCalendar.notImportedNote", mapOf("item" to "Zzunknown (Mild)")), r.days["2026-01-06"]?.notes)
        assertTrue(r.report.unmapped.map { it.token }.contains(
            I18n.t("importers.temperature.outOfRangeToken", mapOf("value" to "99.9", "unit" to "℃"))))
    }

    /** importers.js, 2026-11-29: the separators are the active language's, not Persian's. Twin of the Swift vector. */
    @Test fun aMyCalendarImportJoinsNotesWithTheActiveLanguagesPunctuation() {
        I18n.setLocale("en")
        try {
            val text = "Jan 5, 2026\tSymptoms: Zzone, Zztwo\nJan 5, 2026\tMedicine: Ibuprofen, Iron\n"
            val notes = com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.parseMyCalendar(text).days["2026-01-05"]?.notes.orEmpty()
            assertFalse(notes, notes.contains('؛') || notes.contains('،'))
            assertTrue(notes, notes.contains("Zzone; Zztwo; "))
            assertTrue(notes, notes.contains("Ibuprofen, Iron"))
        } finally {
            I18n.setLocale("fa")
        }
    }

    /** importers.js, 2026-11-14: an export taken mid-period keeps its start; «Feb 31» is malformed, not a day. */
    @Test fun aMyCalendarImportKeepsTheOpenStartAndRefusesImpossibleDates() {
        val text = "Jan 3, 2026\tPeriod Starts\nJan 7, 2026\tPeriod Ends\nMar 2, 2026\tPeriod Starts\n" +
            "Feb 31, 2026\tNote: x\nFeb 29, 2024\tNote: leap day\n"
        val r = com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.parseMyCalendar(text)
        assertEquals("medium", r.days["2026-03-02"]?.flow)
        assertEquals(2, r.report.periodsCount)
        assertEquals(1, r.report.malformedLines)
        assertTrue("2026-02-31" !in r.days)
        assertEquals("leap day", r.days["2024-02-29"]?.notes)
    }

    @Test fun aFileWithNothingRecognisableIsNotOffered() {
        assertTrue(BackupFlow.classifyForeign("hello", "My Calendar", VaultState()) is BackupFlow.Picked.NotDashtan)
    }

    /** DataTab.jsx syncHealthConnect: earliest reading of a day wins, out-of-range readings are reported, nothing read is a ping. */
    @Test fun healthConnectReadingsReachTheSameDrawer() {
        val r = com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.mapHealthConnectRecordsToDays(listOf(
            com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.HealthConnectBbtRecord("2026-10-01", "2026-10-01T06:10:00Z", 36.62),
            com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.HealthConnectBbtRecord("2026-10-01", "2026-10-01T05:40:00Z", 36.41),
            com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.HealthConnectBbtRecord("2026-10-02", "2026-10-02T05:40:00Z", 48.0),
        ))
        val p = BackupFlow.classifyHealthConnect(r, VaultState())!!
        assertEquals(1, p.fileDays)
        assertEquals(I18n.t("dataTab.importDrawer.fromForeign", mapOf("label" to "Health Connect")), p.foreign!!.first)
        assertEquals(listOf(
            I18n.t("dataTab.importDrawer.periodsDetected", mapOf("count" to 0)),
            I18n.t("dataTab.importDrawer.unmapped", mapOf("count" to 1, "tokens" to I18n.t("dataTab.healthConnect.outOfRangeToken", mapOf("count" to 1)))),
        ), p.foreign!!.second)
        assertEquals("36.41", p.backup["days"]!!.toString().substringAfter("\"bbt\":").substringBefore("}").substringBefore(","))
        assertEquals(null, BackupFlow.classifyHealthConnect(
            com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.mapHealthConnectRecordsToDays(emptyList()), VaultState()))
    }
}
