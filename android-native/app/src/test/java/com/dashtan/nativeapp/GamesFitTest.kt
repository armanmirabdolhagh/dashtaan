package com.dashtan.nativeapp

import androidx.compose.ui.test.getBoundsInRoot
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.unit.dp
import androidx.test.core.app.ApplicationProvider
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.AppContent
import com.dashtan.nativeapp.ui.DashtanDarkRtlTheme
import com.dashtan.nativeapp.ui.NavClearance
import com.dashtan.nativeapp.ui.RestScreen
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * GamesHub.jsx useFitBoard, Android twin (2026-11-16, : the boards needed a scroll on small phones).
 * On a 360×640dp screen each board must end above the space kept for the bottom nav. Negative control:
 * making LocalBoardFit always report Dp.Infinity puts the memory grid's bottom past the limit.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], qualifiers = "w360dp-h640dp-xhdpi")
class GamesFitTest {
    @get:Rule val compose = createComposeRule()

    @Before fun setUp() {
        AppContent.init(ApplicationProvider.getApplicationContext())
        I18n.setLocale("fa")
    }

    private fun boardBottomFor(tile: String, toggle: String? = null, board: String): Float {
        compose.setContent { DashtanDarkRtlTheme { RestScreen(null) {} } }
        compose.onNodeWithText(I18n.t(tile)).performClick()
        toggle?.let { compose.onNodeWithText(I18n.t(it)).performClick() }
        compose.waitForIdle()
        return compose.onNodeWithContentDescription(I18n.t(board)).getBoundsInRoot().bottom.value
    }

    private val limit = 640f - NavClearance.value

    @Test fun theMemoryGridFitsAboveTheNav() {
        val bottom = boardBottomFor("gamesHub.titles.memory", board = "memoryMatch.grid.ariaLabel")
        assertTrue("memory grid ends at $bottom dp, the nav starts at $limit", bottom <= limit)
    }

    @Test fun theTicTacToeBoardFitsAboveTheNav() {
        val bottom = boardBottomFor("gamesHub.titles.versus", "versus.mode.ttt", "ticTacToe.board.ariaLabel")
        assertTrue("tic-tac-toe ends at $bottom dp, the nav starts at $limit", bottom <= limit)
    }

    @Test fun theDotsBoardFitsAboveTheNav() {
        val bottom = boardBottomFor("gamesHub.titles.versus", board = "dotsGame.board.ariaLabel")
        assertTrue("dots board ends at $bottom dp, the nav starts at $limit", bottom <= limit)
    }
}
