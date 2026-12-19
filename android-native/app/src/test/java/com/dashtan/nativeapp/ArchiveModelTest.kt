package com.dashtan.nativeapp

import com.dashtan.nativeapp.ui.model.ArchiveModel
import com.dashtan.nativeapp.ui.model.AttachmentModel
import com.dashtan.nativeapp.ui.model.DirectoryAttachmentFiles
import com.dashtan.nativeapp.ui.model.EnabledTabs
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.nio.file.Files

/**
 * DoctorPage.jsx / TestsPage.jsx / engine.js's archive sanitizers / defaultDoctors.js / attachments.js /
 * digital-twin.js computeOvarianHorizon, as ArchiveModel and AttachmentModel port them.
 * Swift twin: ArchiveModelTests.swift.
 */
class ArchiveModelTest {
    private val doc = ArchiveModel.Doctor("a", "دکتر الف", "+98 912", "تهران", 1)
    private val suggested = ArchiveModel.Doctor("safe-doc-01", "دکتر پیشنهادی", "۰۲۱-۵۵۵۵۰۱۰۱ / ۰۲۱-۱۱۱", "", 2)

    @Test fun archivesRoundTripThroughThePassthroughAndKeepItsOtherKeys() {
        val base = EnabledTabs.write(null, listOf("screening"))
        var p = ArchiveModel.withDoctors(base, listOf(doc, suggested))
        p = ArchiveModel.withVisits(p, listOf(ArchiveModel.Visit("v", "2026-10-01", "a", "note", "att1", 3)))
        p = ArchiveModel.withTests(p, listOf(ArchiveModel.LabTest("t", "2026-09-01", "other", "HPV", null, 4)))
        assertEquals(listOf(doc, suggested), ArchiveModel.doctors(p))
        assertEquals("att1", ArchiveModel.visits(p).single().attachmentId)
        assertEquals("HPV", ArchiveModel.tests(p).single().label)
        assertEquals(listOf("screening"), EnabledTabs.read(p))
    }

    @Test fun theSanitizersDropBadRecordsOneAtATime() {
        val raw = """{"doctors":[{"id":"x","name":"  "},{"name":"ب","phone":5}],
            "visitRecords":[{"date":"bad"},{"date":"2026-01-01","doctorId":"","attachmentId":""}],
            "tests":[{"date":"2026-01-02","category":7}]}"""
        assertEquals(listOf("ب"), ArchiveModel.doctors(raw).map { it.name })
        assertEquals("", ArchiveModel.doctors(raw).single().phone)
        val v = ArchiveModel.visits(raw).single()
        assertNull(v.doctorId); assertNull(v.attachmentId)
        assertEquals("", ArchiveModel.tests(raw).single().category)
    }

    @Test fun addingNeedsANameOrAValidDateAndTrims() {
        assertNull(ArchiveModel.addedDoctor(emptyList(), ArchiveModel.NewDoctor("  ", "", "", "i", 1)))
        assertEquals("ج", ArchiveModel.addedDoctor(emptyList(), ArchiveModel.NewDoctor(" ج ", "+98", "", "i", 1))!!.single().name)
        assertNull(ArchiveModel.addedVisit(emptyList(), ArchiveModel.NewVisit("2026-1-1", null, "", null, "i", 1)))
        assertEquals("other", ArchiveModel.addedTest(emptyList(), ArchiveModel.NewTest("2026-10-01", " x ", null, "i", 1))!!.single().category)
    }

    @Test fun decoyShowsNothingAndOtherLanguagesHideOnlyTheSuggestions() {
        val list = listOf(doc, suggested)
        assertTrue(ArchiveModel.visibleDoctors(list, ArchiveModel.View(isDecoy = true, locale = "fa")).isEmpty())
        assertEquals(list, ArchiveModel.visibleDoctors(list, ArchiveModel.View(false, "fa-IR")))
        assertEquals(listOf(doc), ArchiveModel.visibleDoctors(list, ArchiveModel.View(false, "ar")))
        assertTrue(ArchiveModel.visible(listOf(1), isDecoy = true).isEmpty())
    }

    @Test fun searchIgnoresCaseAndDigitScriptAndPhonesAreDialable() {
        assertEquals(listOf(suggested), ArchiveModel.search(listOf(doc, suggested), "021-5555"))
        assertEquals(listOf(doc), ArchiveModel.search(listOf(doc, suggested), "تهران"))
        assertEquals(listOf("02155550101", "021111"), ArchiveModel.dialable(suggested.phone).map { it.second })
    }

    @Test fun seedingSkipsNamesSheAlreadyHasAndTheShippedListParses() {
        val seeded = ArchiveModel.seeded(listOf(doc), listOf(doc.copy(id = "safe-doc-09"), suggested))
        assertEquals(listOf("a", "safe-doc-01"), seeded.map { it.id })
        // The published source ships an empty list; it must still parse.
        val shipped = ArchiveModel.parseSuggested(File("src/main/assets/content/defaultDoctors.json").readText())
        assertTrue(shipped.all(ArchiveModel::isSuggested))
        val parsed = ArchiveModel.parseSuggested("""[{"id":"safe-doc-01","name":"دکتر نمونه","phone":"","address":"","createdAt":1}]""")
        assertEquals(listOf("safe-doc-01"), parsed.map { it.id })
        assertFalse(ArchiveModel.showsSuggested("en"))
    }

    @Test fun labsKeepTheRestOfTheTwinAndTheHorizonCountsCorroboratingSignals() {
        val twin = """{"twin":{"graceModeActive":true,"clinicalLabs":{"estradiol":40}}}"""
        val p = ArchiveModel.withLab(twin, "fsh", "۳۰")!!
        assertEquals(30.0, ArchiveModel.labs(p).fsh!!, 0.0)
        assertTrue(p.contains("\"graceModeActive\":true") && p.contains("\"estradiol\":40"))
        assertNull(ArchiveModel.withLab(twin, "amh", "abc"))
        // A decimal typed on a Persian or Arabic keyboard: digits AND «٫» (2026-12-13; was dropped silently).
        assertEquals(1.5, ArchiveModel.labs(ArchiveModel.withLab(twin, "amh", "۱٫۵")!!).amh!!, 0.0)
        assertEquals(2.25, ArchiveModel.labs(ArchiveModel.withLab(twin, "amh", "٢٫٢٥")!!).amh!!, 0.0)
        assertNull(ArchiveModel.labs(ArchiveModel.withLab(p, "fsh", "")).fsh)
        fun h(amh: Double?, fsh: Double?, reg: String, stage: String?) = ArchiveModel.horizon(ArchiveModel.Labs(amh, fsh), reg, stage).statusKey
        assertEquals("twin.horizon.status.optimal", h(null, null, "regular", null))
        assertEquals("twin.horizon.status.optimal", h(2.0, 25.0, "regular", null))            // > 25 and < 1.0 are strict
        assertEquals("twin.horizon.status.early_shift", h(null, 26.0, "regular", null))
        assertEquals("twin.horizon.status.late_transition", h(0.5, 26.0, "regular", null))    // 1 + 1 + agreement
        assertEquals("twin.horizon.status.late_transition", h(null, null, "irregular", "perimenopause"))
    }

    @Test fun attachmentsLiveInFilesAndExportAsTheBackupShape() {
        val dir = Files.createTempDirectory("att").toFile()
        val files = DirectoryAttachmentFiles(dir, com.dashtan.nativeapp.security.InMemoryVaultCipher())
        files.write("f1", byteArrayOf(1, 2, 3))
        val added = AttachmentModel.withAdded(null, AttachmentModel.NewAttachment("f1", "lab.pdf", "application/pdf", 3, 9))
        val p = added.dropLast(2) + ""","old":{"name":"x.png","mime":"image/png","size":1,"dataUrl":"data:image/png;base64,AQ==","addedAt":1},""" +
            """"gone":{"name":"g","mime":"a","size":1,"addedAt":1,"file":true}}}"""
        val meta = AttachmentModel.meta(p, "f1")!!
        assertTrue(meta.fileBacked && meta.dataUrl == null)
        assertTrue(AttachmentModel.bytes(meta, files)!!.contentEquals(byteArrayOf(1, 2, 3)))
        assertTrue(AttachmentModel.bytes(AttachmentModel.meta(p, "old")!!, files)!!.contentEquals(byteArrayOf(1)))
        val out = AttachmentModel.forExport(p, files)
        assertEquals("data:application/pdf;base64,AQID", AttachmentModel.meta(out, "f1")!!.dataUrl)
        assertFalse(AttachmentModel.meta(out, "f1")!!.fileBacked)
        assertNull(AttachmentModel.meta(out, "gone"))                    // its file vanished: not exported as a stub
        assertEquals("data:image/png;base64,AQ==", AttachmentModel.meta(out, "old")!!.dataUrl)
        assertNull(AttachmentModel.meta(AttachmentModel.withRemoved(p, "f1"), "f1"))
        files.wipe()
        assertNull(files.read("f1"))
        assertTrue(AttachmentModel.tooLarge(8_000_001) && !AttachmentModel.tooLarge(8_000_000))
        assertTrue(runCatching { files.read("../vault") }.isFailure)    // ids cannot walk out of the directory
    }

    @Test fun aReplaceImportOrphansTheFilesItNoLongerPointsAt() {
        // 2026-11-14: a replace swaps the metadata for the backup's (base64 entries), so the old files go.
        val before = AttachmentModel.withAdded(AttachmentModel.withAdded(null, AttachmentModel.NewAttachment("f1", "a.pdf", "application/pdf", 1, 1)),
            AttachmentModel.NewAttachment("f2", "b.pdf", "application/pdf", 1, 1))
        val afterReplace = """{"attachments":{"f2":{"name":"b.pdf","mime":"application/pdf","size":1,"dataUrl":"data:application/pdf;base64,AQ==","addedAt":1}}}"""
        assertEquals(setOf("f1", "f2"), AttachmentModel.filesOrphanedBy(before, afterReplace))
        assertEquals(emptySet<String>(), AttachmentModel.filesOrphanedBy(before, before))      // nothing changed: nothing to delete
        assertEquals(emptySet<String>(), AttachmentModel.filesOrphanedBy(null, afterReplace))
    }
}
