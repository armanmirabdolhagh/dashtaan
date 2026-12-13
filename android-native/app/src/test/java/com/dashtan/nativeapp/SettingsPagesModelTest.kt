package com.dashtan.nativeapp

import com.dashtan.nativeapp.notifications.NotificationsAndWidgets.NotificationSettings
import com.dashtan.nativeapp.ui.model.NotifSettingsModel
import com.dashtan.nativeapp.ui.model.PrivacyModel
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** Notification settings, the privacy page and the restart row (NotificationSettings.jsx, PrivacyPolicy, Settings.jsx). */
class SettingsPagesModelTest {
    private val fa by lazy { Json.parseToJsonElement(File("src/main/assets/i18n/fa.json").readText()).jsonObject }

    @Test fun `the toggles are NotificationSettings jsx's, in its order, and every key exists`() {
        assertEquals(listOf("period", "pms", "ovulation", "dailyLog", "doctorVisit", "backupNudge", "dailyQuote", "coOccurrence", "habitNudge"),
            NotifSettingsModel.TOGGLES.map { it.key })
        val keys = NotifSettingsModel.TOGGLES.flatMap { listOf(it.labelKey, it.descKey) } +
            PrivacyModel.ITEMS.flatMap { listOf(it.labelKey, it.textKey) } + PrivacyModel.PARAGRAPHS + PrivacyModel.INTRO
        keys.forEach { assertTrue("missing $it", it in fa) }
    }

    @Test fun `every toggle reads and writes its own field and nothing else`() {
        val base = NotificationSettings()
        (NotifSettingsModel.TOGGLES.map { it.key } + "hideContent").forEach { k ->
            val flipped = NotifSettingsModel.with(base, k, !NotifSettingsModel.isOn(base, k))
            assertEquals(k, !NotifSettingsModel.isOn(base, k), NotifSettingsModel.isOn(flipped, k))
            (NotifSettingsModel.TOGGLES.map { it.key } + "hideContent" - k).forEach { o ->
                assertEquals("$k touched $o", NotifSettingsModel.isOn(base, o), NotifSettingsModel.isOn(flipped, o))
            }
        }
    }

    @Test fun `the breast-check reminder keeps its anchor while on and clears it when off`() {
        val on = NotifSettingsModel.withBreastCheckReminder(NotificationSettings(), true, "2026-10-01")
        assertEquals("2026-10-01", on.breastCheckSince)
        assertEquals("2026-10-01", NotifSettingsModel.withBreastCheckReminder(on, true, "2026-11-01").breastCheckSince)
        val off = NotifSettingsModel.withBreastCheckReminder(on, false, "2026-11-01")
        assertFalse(off.breastCheck); assertNull(off.breastCheckSince)
    }

    @Test fun `turning a reminder on asks for permission, hiding content and turning off never do`() {
        assertTrue(NotifSettingsModel.needsPermission("period", true))
        assertFalse(NotifSettingsModel.needsPermission("period", false))
        assertFalse(NotifSettingsModel.needsPermission("hideContent", true))
    }

    @Test fun `the privacy page never promises what the native app does not do`() {
        // No push relay natively, so nothing from that section, and an intro that does not mention one.
        val all = PrivacyModel.ITEMS.map { it.labelKey } + PrivacyModel.PARAGRAPHS + PrivacyModel.INTRO
        assertTrue(all.none { it.contains("pushRelay") })
        val intro = fa[PrivacyModel.INTRO]!!.jsonPrimitive.content
        assertTrue(intro, "سرور" !in intro)
        // The Persian source of these two describes this app too (local storage; lock-screen hiding of notification text).
        assertTrue("privacyPolicy.item.deviceOnly.label" in all && "privacyPolicy.item.lockScreenHiding.label" in all)
    }

    @Test fun `restarting onboarding is refused under decoy and never shows there`() {
        assertFalse(PrivacyModel.canRestartOnboarding(isDecoy = true))
        assertTrue(PrivacyModel.canRestartOnboarding(isDecoy = false))
        assertTrue(PrivacyModel.showsOnboarding(needsProfileSetup = false, onboardingPending = true, isDecoy = false))
        assertFalse(PrivacyModel.showsOnboarding(needsProfileSetup = false, onboardingPending = true, isDecoy = true))
        assertTrue(PrivacyModel.showsOnboarding(needsProfileSetup = true, onboardingPending = false, isDecoy = false))
    }

    @Test fun `the tour - every HELP_SCREENS key exists, tabs map as App jsx, the Calendar tour opens by itself once`() {
        val cat = com.dashtan.nativeapp.ui.model.Catalog.parse(File("src/main/assets/catalogs.json").readText())
        val tm = com.dashtan.nativeapp.ui.model.TourModel
        assertEquals("calendar", cat.helpScreens.first().id)
        cat.helpScreens.flatMap { it.steps }.flatMap { listOfNotNull(it.titleKey, it.descKey, it.tipKey) }.forEach { assertTrue("missing $it", it in fa) }
        assertEquals("insights", tm.tabToScreen("insights")); assertEquals("calendar", tm.tabToScreen("wiki"))
        val base = com.dashtan.nativeapp.ui.model.TourModel.AutoOpen(firstTourPending = true, isDecoy = false, isLocked = false, tab = "calendar", seenTours = emptySet())
        assertTrue(tm.shouldAutoOpenCalendar(base))
        assertFalse(tm.shouldAutoOpenCalendar(base.copy(isDecoy = true)))
        assertFalse(tm.shouldAutoOpenCalendar(base.copy(isLocked = true)))
        assertFalse(tm.shouldAutoOpenCalendar(base.copy(tab = "insights")))
        assertFalse(tm.shouldAutoOpenCalendar(base.copy(seenTours = setOf("calendar"))))
        assertFalse(tm.shouldAutoOpenCalendar(base.copy(firstTourPending = false)))
        assertNull(tm.next(2, 3)); assertEquals(1, tm.next(0, 3))
        val v = com.dashtan.nativeapp.security.CoercionSafeStore.VaultState(seenTours = setOf("calendar"))
        assertEquals(setOf("calendar"), com.dashtan.nativeapp.security.PwaBackupCodec.fromVaultDocument(
            com.dashtan.nativeapp.security.PwaBackupCodec.toDocument(v, com.dashtan.nativeapp.security.PwaBackupCodec.DocumentOptions(includeNativeSection = true))).seenTours)
    }

    @Test fun `symptom settings - null is all, a full list folds back to null, and the vault keeps it`() {
        val m = com.dashtan.nativeapp.ui.model.SymptomSettingsModel
        val all = listOf("a", "b", "c")
        assertTrue(m.isOn(null, "a"))
        assertEquals(setOf("b", "c"), m.toggled(null, "a", all))
        assertNull(m.toggled(setOf("b", "c"), "a", all))
        assertFalse(m.isOn(setOf("b"), "a"))
        val v = com.dashtan.nativeapp.security.CoercionSafeStore.VaultState(enabledSymptoms = setOf("cramps"))
        val doc = com.dashtan.nativeapp.security.PwaBackupCodec.toDocument(v, com.dashtan.nativeapp.security.PwaBackupCodec.DocumentOptions(includeNativeSection = true))
        assertEquals(setOf("cramps"), com.dashtan.nativeapp.security.PwaBackupCodec.fromVaultDocument(doc).enabledSymptoms)
        assertNull(com.dashtan.nativeapp.security.PwaBackupCodec.fromVaultDocument(
            com.dashtan.nativeapp.security.PwaBackupCodec.toDocument(com.dashtan.nativeapp.security.CoercionSafeStore.VaultState(),
                com.dashtan.nativeapp.security.PwaBackupCodec.DocumentOptions(includeNativeSection = true))).enabledSymptoms)
    }
}
