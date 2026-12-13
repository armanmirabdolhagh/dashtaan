package com.dashtan.nativeapp

import android.content.Context
import android.content.Intent
import android.widget.FrameLayout
import android.widget.ImageView
import androidx.test.core.app.ApplicationProvider
import com.dashtan.nativeapp.notifications.MascotWidgetProvider
import com.dashtan.nativeapp.notifications.NativeWidgetStore
import com.dashtan.nativeapp.notifications.WidgetLogReceiver
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File

/** The mascot widget's Android half: it draws, a tap reaches the run, and a wipe forgets it. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class MascotWidgetProviderTest {
    private val ctx: Context get() = ApplicationProvider.getApplicationContext()

    @Test fun itDrawsTheMascotAndTheNeutralButton() {
        val root = MascotWidgetProvider().buildViews(ctx).apply(ctx, FrameLayout(ctx))
        assertNotNull(root.findViewById<ImageView>(R.id.widget_mascot).drawable)
        // Her APP language (the bundle key), not the resource: resources follow the PHONE's language.
        assertEquals(com.dashtan.nativeapp.i18n.I18n.t("widget.log.button"),
            root.findViewById<android.widget.TextView>(R.id.widget_button).text.toString())
    }

    @Test fun aTapOnTheMascotStartsARunAndAWipeForgetsIt() {
        NativeWidgetStore.wipe(ctx)
        assertNull(NativeWidgetStore.mascotRun(ctx))
        WidgetLogReceiver().onReceive(ctx, Intent(MascotWidgetProvider.ACTION_MASCOT_TAP))
        assertEquals(1, NativeWidgetStore.mascotRun(ctx)!!.count)
        WidgetLogReceiver().onReceive(ctx, Intent("com.dashtan.nativeapp.widget.ACTION_LOG"))
        assertNotNull(NativeWidgetStore.logTapAt(ctx))
        NativeWidgetStore.wipe(ctx)
        assertNull(NativeWidgetStore.mascotRun(ctx))
        assertNull(NativeWidgetStore.logTapAt(ctx))
    }

    /** Source guards: what the Robolectric checks above cannot see. */
    @Test fun theMascotIsListedRefreshedAndTappedOnlyThroughTheUnexportedReceiver() {
        val m = File("src/main/AndroidManifest.xml").readText()
        val provider = Regex("""<receiver\s+android:name="\.notifications\.MascotWidgetProvider"[\s\S]*?</receiver>""").find(m)!!.value
        assertTrue(provider.contains("@xml/widget_mascot_info"))
        assertTrue("the provider must not accept the tap itself", !provider.contains("ACTION_MASCOT_TAP"))
        val kt = File("src/main/java/com/dashtan/nativeapp/notifications/NativeAndroidCapabilities.kt").readText()
        assertTrue("refreshAll must reach the mascot widgets", kt.contains("broadcast(app, MascotWidgetProvider::class.java)"))
        assertTrue("the mascot tap must target the unexported receiver",
            Regex("""Intent\(context, WidgetLogReceiver::class\.java\)\.apply \{ action = ACTION_MASCOT_TAP \}""").containsMatchIn(kt))
    }
}
