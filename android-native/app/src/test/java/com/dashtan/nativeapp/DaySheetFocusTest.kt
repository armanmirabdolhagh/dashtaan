package com.dashtan.nativeapp

import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.clickable
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.assertIsNotFocused
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.Modifier
import androidx.test.core.app.ActivityScenario
import com.dashtan.nativeapp.ui.DaySheetChrome
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/**
 * Gaps row F6: the day sheet opens in its own window, which hands first focus to the first focusable node.
 * The note's text field must not get it (the PWA focuses nothing on open).
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34])
class DaySheetFocusTest {
    @get:Rule val compose = createEmptyComposeRule()

    @OptIn(ExperimentalMaterial3Api::class)
    @Test fun aTextFieldInTheSheetIsNotFocusedOnOpen() {
        ActivityScenario.launch(ComponentActivity::class.java).onActivity {
            it.setContent {
                var open by remember { mutableStateOf(false) }
                Text("open", Modifier.clickable { open = true })
                if (open) ModalBottomSheet(onDismissRequest = {}) {
                    DaySheetChrome("2026-10-03", "jalali", onClose = {}) {
                        BasicTextField("", {}, Modifier.testTag(NOTE))
                    }
                }
            }
        }
        compose.onNodeWithText("open").performClick()
        compose.waitForIdle()
        compose.onNodeWithTag(NOTE, useUnmergedTree = true).assert(hasSetTextAction()).assertIsNotFocused()
    }

    private companion object { const val NOTE = "note" }
}
