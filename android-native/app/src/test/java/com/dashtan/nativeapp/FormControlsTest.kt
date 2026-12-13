package com.dashtan.nativeapp

import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.dashtan.nativeapp.ui.BulletItem
import com.dashtan.nativeapp.ui.ToggleInset
import com.dashtan.nativeapp.ui.ToggleThumb
import com.dashtan.nativeapp.ui.ToggleThumbOn
import com.dashtan.nativeapp.ui.ToggleTrackHeight
import com.dashtan.nativeapp.ui.ToggleTrackWidth
import com.dashtan.nativeapp.ui.bulletText
import org.junit.Assert.assertEquals
import org.junit.Test

/** index.css's .toggle geometry and the privacy list's `<li><b>…</b> — …</li>`, as FormControls ports them. */
class FormControlsTest {
    @Test
    fun theToggleIsThePwas44By26WithTheThumbFlushAtEitherEnd() {
        assertEquals(44.dp, ToggleTrackWidth)
        assertEquals(26.dp, ToggleTrackHeight)
        // Off: 3px from the start; on: 21px, so the thumb ends 3px from the far end as well.
        assertEquals(ToggleInset, ToggleTrackWidth - ToggleThumbOn - ToggleThumb)
        assertEquals(ToggleInset, (ToggleTrackHeight - ToggleThumb) / 2)
    }

    @Test
    fun aListItemIsItsLeadInBoldThenADashAndTheText() {
        val s = bulletText(BulletItem("بدون حساب", "نیازی نیست."))
        assertEquals("بدون حساب — نیازی نیست.", s.text)
        assertEquals(1, s.spanStyles.size)
        val bold = s.spanStyles.single()
        assertEquals(FontWeight.Bold, bold.item.fontWeight)
        assertEquals(0 to "بدون حساب".length, bold.start to bold.end)
    }
}
