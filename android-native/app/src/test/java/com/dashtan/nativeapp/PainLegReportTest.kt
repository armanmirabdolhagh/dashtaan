package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.PwaBackupCodec
import com.dashtan.nativeapp.ui.model.Catalog
import com.dashtan.nativeapp.ui.model.ReportModel
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Before
import org.junit.Test
import java.io.File

/**
 * «به پا تیر می‌کشه» (pain.radiatesToLeg) in the doctor report, as components.jsx MedicalReport
 * shows it: under the location in the same cell, and a day with ONLY that field is still a pain
 * day (the PWA keeps any day whose pain object has a key). Ported 2026-11-24; the report golden's
 * fixture predates the field, which is why it never caught the gap.
 */
class PainLegReportTest {
    @Before fun bundles() {
        I18n.install { l -> File("src/main/assets/i18n/$l.json").takeIf { it.exists() }?.readText() }
        I18n.setLocale("fa")
    }

    private fun painRows(daysJson: String, today: String): List<List<String>> {
        val days = PwaBackupCodec.sanitizeDays(Json.parseToJsonElement(daysJson))
        val prev = DateCore._getRawToday()
        DateCore.setToday(today)
        try {
            val a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(days = days))
            val blocks = ReportModel.build(ReportModel.Request(a, days, today, "gregorian", ReportModel.Include(), false, emptyList(),
                Catalog.parse(File("src/main/assets/catalogs.json").readText())))
            val i = blocks.indexOfFirst { it is ReportModel.Block.Heading && it.text == I18n.t("medicalReport.pain.heading") }
            if (i < 0) return emptyList()
            return (blocks[i + 1] as ReportModel.Block.Table).rows
        } finally { DateCore.setToday(prev) }
    }

    @Test fun legPainSitsUnderTheLocationAndALegOnlyDayIsKept() {
        val rows = painRows("""{
            "2026-10-01": {"flow": "medium"}, "2026-10-02": {"flow": "medium"},
            "2026-10-03": {"pain": {"location": "pelvic", "radiatesToLeg": true}},
            "2026-10-04": {"pain": {"radiatesToLeg": true}},
            "2026-10-05": {"pain": {"location": "pelvic"}}
        }""", "2026-10-10")
        val loc = I18n.t("pain.location.pelvic")
        val leg = I18n.t("painCard.radiatesToLeg.label")
        assertEquals(3, rows.size) // newest first; the leg-only day is not dropped
        assertEquals(loc, rows[0][3])
        assertEquals("-\n$leg", rows[1][3])
        assertEquals("$loc\n$leg", rows[2][3])
        assertNotNull(leg.takeIf { it != "painCard.radiatesToLeg.label" })
    }
}
