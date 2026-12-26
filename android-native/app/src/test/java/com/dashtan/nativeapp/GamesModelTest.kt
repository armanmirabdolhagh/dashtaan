package com.dashtan.nativeapp

import com.dashtan.nativeapp.ui.model.GamesModel
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import kotlin.random.Random

/** The Rest tab's rules. Expected sanitizer values were taken from running src/engine.js sanitizeGames. Swift twin: GamesModelTests.swift. */
class GamesModelTest {
    @Test fun sanitizerMatchesThePwa() {
        val raw = """{"ticTacToe":{"difficulty":"insane","wins":3.7,"losses":-1,"draws":"x"},"memory":{"best":20,"pairs":12},"simon":{"best":9},
            "ambient":{"lastTrack":"disco","volume":2,"favorites":["piano","x","rain"]},"breathing":{"pattern":"478"},"dots":{"wins":2}}"""
        val s = GamesModel.read(raw)
        assertEquals("hard", s.tttDifficulty)
        assertEquals(GamesModel.Record(3, 0, 0), s.ttt)
        assertEquals(20, s.memoryBest)
        assertEquals(9, s.simonBest)
        assertNull(s.lastTrack)
        assertEquals(0.6, s.volume, 0.0)
        assertEquals(listOf("rain", "piano"), s.favorites)
        assertEquals("478", s.breathingPattern)
        assertEquals(GamesModel.Record(2, 0, 0), s.dots)
        // A record set on the old 6-pair board, or below the 12-move minimum, is dropped.
        assertNull(GamesModel.read("""{"memory":{"best":7,"pairs":6}}""").memoryBest)
        assertNull(GamesModel.read("""{"memory":{"best":11,"pairs":12}}""").memoryBest)
        assertEquals(GamesModel.State(), GamesModel.read(null))
        assertEquals(GamesModel.State(), GamesModel.read("not json"))
    }

    @Test fun writeThenReadRoundTrips() {
        val s = GamesModel.State(tttDifficulty = "normal", ttt = GamesModel.Record(1, 2, 3), memoryBest = 30, simonBest = 4,
            lastTrack = "waves", volume = 0.3, favorites = listOf("noise"), breathingPattern = "478", dots = GamesModel.Record(5, 0, 1))
        assertEquals(s, GamesModel.read(GamesModel.write(s)))
    }

    @Test fun resetClearsScoresOnly() {
        val s = GamesModel.State(tttDifficulty = "normal", ttt = GamesModel.Record(1, 0, 0), simonBest = 3, volume = 0.2)
        assertTrue(GamesModel.hasScores(s))
        val r = GamesModel.resetScores(s)
        assertFalse(GamesModel.hasScores(r))
        assertEquals("normal", r.tttDifficulty); assertEquals(0.2, r.volume, 0.0)
    }

    /** Every line of play she can choose: hard Dashtan never loses. */
    @Test fun hardTicTacToeNeverLoses() {
        var games = 0
        fun play(b: MutableList<String?>) {
            if (GamesModel.winnerOf(b) != null) { games++; assertTrue("she won: $b", GamesModel.winnerOf(b) != "X"); return }
            for (i in 0 until 9) if (b[i] == null) {
                val next = b.toMutableList(); next[i] = "X"
                if (GamesModel.winnerOf(next) == null) next[GamesModel.bestMove(next, "hard")] = "O"
                play(next)
            }
        }
        play(MutableList(9) { null })
        assertTrue(games > 100)
    }

    @Test fun normalSometimesPlaysAtRandom() {
        val b = listOf<String?>("X", "X", null, "O", null, null, null, null, null) // the block is square 2
        val moves = (0 until 200).map { GamesModel.bestMove(b, "normal", Random(it)) }.toSet()
        assertTrue(2 in moves); assertTrue(moves.size > 1)
        assertEquals(2, GamesModel.bestMove(b, "hard"))
    }

    @Test fun memoryDeckIsTwelveDistinctPairs() {
        val deck = GamesModel.memoryDeck(Random(7))
        assertEquals(24, deck.size)
        assertEquals(12, deck.toSet().size)
        assertTrue(deck.groupingBy { it }.eachCount().values.all { it == 2 })
        assertTrue(GamesModel.isNewMemoryBest(null, 40)); assertTrue(GamesModel.isNewMemoryBest(30, 29)); assertFalse(GamesModel.isNewMemoryBest(30, 30))
    }

    @Test fun favouritesListFirst() {
        assertEquals(listOf("piano", "rain", "waves", "noise"), GamesModel.orderTracks(listOf("rain", "waves", "noise", "piano"), listOf("piano")))
        val s = GamesModel.toggleFavorite(GamesModel.State(), "waves")
        assertEquals(listOf("waves"), s.favorites); assertEquals(emptyList<String>(), GamesModel.toggleFavorite(s, "waves").favorites)
    }

    @Test fun everyLocaleContentParsesWithItsOrder() {
        for (l in listOf("fa", "ar", "ur", "ps", "en", "es", "fr", "hy")) {
            val c = GamesModel.parseContent(File("src/main/assets/content/games.$l.json").readText())
            assertEquals(l, listOf("478", "box"), c.breath.map { it.id })
            assertEquals(5, c.poses.size); assertEquals(5, c.grounding.size); assertEquals(4, c.tracks.size)
            assertTrue(c.orgs.isNotEmpty() && c.orgs.all { it.donate.startsWith("https://") })
        }
    }
}
