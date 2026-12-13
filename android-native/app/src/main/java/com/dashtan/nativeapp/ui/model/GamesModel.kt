package com.dashtan.nativeapp.ui.model

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put
import kotlin.random.Random

/**
 * The Rest tab's rules (src/games/ pages, engine.js DEFAULT_GAMES / sanitizeGames), free of Android so
 * they are unit-tested (GamesModelTest). Swift twin: Model/GamesModel.swift. Words come from the PWA
 * bundle (t()) and from content/games.<locale>.json (scripts/native-games.mjs).
 */
object GamesModel {
    /** Hub order = grid order (GamesHub.jsx HUB_TILES). No tile is tangerine by default: the pressed
     *  tile and the one chosen last are (RestScreen.kt HubTile). */
    val HUB = listOf("breathing", "yoga", "grounding", "listen", "versus", "simon", "memory", "care")
    const val MEMORY_PAIRS = 12
    const val BREATH_ROUNDS = 5
    val AMBIENT_TRACK_IDS = listOf("rain", "waves", "noise", "piano")

    // ── Persisted state (DEFAULT_GAMES; sanitizeGames is TOTAL: garbage falls back to defaults) ──

    data class Record(val wins: Int = 0, val losses: Int = 0, val draws: Int = 0) {
        fun counted(result: String) = when (result) { "win" -> copy(wins = wins + 1); "loss" -> copy(losses = losses + 1); else -> copy(draws = draws + 1) }
    }

    data class State(
        val tttDifficulty: String = "hard",
        val ttt: Record = Record(),
        val memoryBest: Int? = null,
        val simonBest: Int = 0,
        val lastTrack: String? = null,
        val volume: Double = 0.6,
        val favorites: List<String> = emptyList(),
        val breathingPattern: String = "box",
        val dots: Record = Record(),
    )

    private val json = Json { ignoreUnknownKeys = true }
    private const val COUNT_MAX = 100_000

    private fun count(o: JsonObject?, k: String): Int? = (o?.get(k) as? JsonPrimitive)?.doubleOrNull?.takeIf { it >= 0 && it < COUNT_MAX }?.toInt()
    private fun record(o: JsonObject?) = Record(count(o, "wins") ?: 0, count(o, "losses") ?: 0, count(o, "draws") ?: 0)
    private fun str(o: JsonObject?, k: String) = (o?.get(k) as? JsonPrimitive)?.takeIf { it.isString }?.content

    fun read(raw: String?): State {
        val o = raw?.let { runCatching { json.parseToJsonElement(it) as? JsonObject }.getOrNull() } ?: return State()
        val t = o["ticTacToe"] as? JsonObject
        val m = o["memory"] as? JsonObject
        val a = o["ambient"] as? JsonObject
        val b = o["breathing"] as? JsonObject
        val vol = (a?.get("volume") as? JsonPrimitive)?.doubleOrNull?.takeIf { it in 0.0..1.0 }
        val favs = (a?.get("favorites") as? JsonArray)?.mapNotNull { (it as? JsonPrimitive)?.content }.orEmpty()
        return State(
            tttDifficulty = str(t, "difficulty")?.takeIf { it == "hard" || it == "normal" } ?: "hard",
            ttt = record(t),
            // A record counts only when it was set on today's 12-pair board.
            memoryBest = if ((m?.get("pairs") as? JsonPrimitive)?.intOrNull == MEMORY_PAIRS) count(m, "best")?.takeIf { it >= MEMORY_PAIRS } else null,
            simonBest = count(o["simon"] as? JsonObject, "best") ?: 0,
            lastTrack = str(a, "lastTrack")?.takeIf { it in AMBIENT_TRACK_IDS },
            volume = vol ?: 0.6,
            favorites = AMBIENT_TRACK_IDS.filter { it in favs },
            breathingPattern = str(b, "pattern")?.takeIf { it == "box" || it == "478" } ?: "box",
            dots = record(o["dots"] as? JsonObject),
        )
    }

    fun write(s: State): String {
        fun rec(r: Record) = buildJsonObject { put("wins", r.wins); put("losses", r.losses); put("draws", r.draws) }
        return buildJsonObject {
            put("ticTacToe", buildJsonObject { put("difficulty", s.tttDifficulty); put("wins", s.ttt.wins); put("losses", s.ttt.losses); put("draws", s.ttt.draws) })
            put("memory", buildJsonObject { put("best", s.memoryBest?.let(::JsonPrimitive) ?: JsonNull); put("pairs", MEMORY_PAIRS) })
            put("simon", buildJsonObject { put("best", s.simonBest) })
            put("ambient", buildJsonObject {
                put("lastTrack", s.lastTrack?.let(::JsonPrimitive) ?: JsonNull); put("volume", s.volume)
                put("favorites", JsonArray(s.favorites.map(::JsonPrimitive)))
            })
            put("breathing", buildJsonObject { put("pattern", s.breathingPattern) })
            put("dots", rec(s.dots))
        }.toString()
    }

    /** The reset control shows only when a score exists (dots, tic-tac-toe, memory, simon). */
    fun hasScores(s: State) = s.ttt != Record() || s.dots != Record() || s.memoryBest != null || s.simonBest > 0

    /** Clears scores only; difficulty, sound and breathing choices stay (GamesHub.jsx resetScores). */
    fun resetScores(s: State) = s.copy(ttt = Record(), dots = Record(), memoryBest = null, simonBest = 0)

    fun toggleFavorite(s: State, id: String) = s.copy(favorites = AMBIENT_TRACK_IDS.filter { if (it == id) it !in s.favorites else it in s.favorites })

    /** ListenPlayer orderTracks: her favourites first, each group in catalogue order. */
    fun orderTracks(ids: List<String>, favorites: List<String>) = ids.filter { it in favorites } + ids.filter { it !in favorites }

    // ── Tic-tac-toe (TicTacToe.jsx): she is X and goes first; Dashtan is O ──

    private val LINES = listOf(
        listOf(0, 1, 2), listOf(3, 4, 5), listOf(6, 7, 8),
        listOf(0, 3, 6), listOf(1, 4, 7), listOf(2, 5, 8),
        listOf(0, 4, 8), listOf(2, 4, 6),
    )

    /** "X" | "O" | "draw" | null */
    fun winnerOf(b: List<String?>): String? {
        for ((a, c, d) in LINES) if (b[a] != null && b[a] == b[c] && b[a] == b[d]) return b[a]
        return if (b.all { it != null }) "draw" else null
    }

    private fun minimax(b: List<String?>, player: String): Int {
        when (winnerOf(b)) { "O" -> return 1; "X" -> return -1; "draw" -> return 0 }
        val scores = b.indices.filter { b[it] == null }.map { i ->
            minimax(b.toMutableList().also { it[i] = player }, if (player == "O") "X" else "O")
        }
        return if (player == "O") scores.max() else scores.min()
    }

    /** Hard never loses; normal plays a random square one move in five, as the PWA does. */
    fun bestMove(b: List<String?>, difficulty: String, random: Random = Random.Default): Int {
        val empty = b.indices.filter { b[it] == null }
        if (empty.isEmpty()) return -1
        if (difficulty == "normal" && random.nextDouble() < 0.2) return empty[random.nextInt(empty.size)]
        var best = -1; var bestScore = Int.MIN_VALUE
        for (i in empty) {
            val score = minimax(b.toMutableList().also { it[i] = "O" }, "X")
            if (score > bestScore) { best = i; bestScore = score }
        }
        return best
    }

    fun tttResult(winner: String) = when (winner) { "X" -> "win"; "O" -> "loss"; else -> "draw" }

    // ── Memory (MemoryMatch.jsx) ──

    val FACE_POOL = listOf("moon", "sun", "bell", "cloud", "lock", "phone", "heart", "leaf", "drop", "ring", "bolt", "check", "stop", "play", "cards", "wave", "note", "chat")

    /** 12 distinct faces from the pool, each twice, shuffled. */
    fun memoryDeck(random: Random = Random.Default): List<String> =
        FACE_POOL.shuffled(random).take(MEMORY_PAIRS).flatMap { listOf(it, it) }.shuffled(random)

    /** A lower move count is a better record; null means never finished. */
    fun isNewMemoryBest(best: Int?, moves: Int) = best == null || moves < best

    // ── Content (content/games.<locale>.json) ──

    data class Phase(val key: String, val label: String, val ms: Long)
    data class BreathPattern(val id: String, val label: String, val phases: List<Phase>)
    data class Pose(val id: String, val label: String, val cue: String, val holdSec: Int, val note: String?)
    data class Step(val n: Int, val prompt: String, val sense: String)
    data class Track(val id: String, val label: String, val tagline: String)
    data class Org(val id: String, val group: String, val name: String, val about: String, val donate: String, val handle: String?, val instagram: String?)
    data class Content(val breath: List<BreathPattern>, val poses: List<Pose>, val grounding: List<Step>, val tracks: List<Track>, val orgs: List<Org>)

    fun parseContent(text: String): Content {
        val o = json.parseToJsonElement(text).jsonObject
        fun s(e: JsonObject, k: String) = e[k]!!.jsonPrimitive.content
        fun sOrNull(e: JsonObject, k: String) = (e[k] as? JsonPrimitive)?.takeIf { it.isString }?.content
        val patterns = o["breathPatterns"]!!.jsonObject
        return Content(
            breath = o["breathOrder"]!!.jsonArray.map { id ->
                val p = patterns[id.jsonPrimitive.content]!!.jsonObject
                BreathPattern(id.jsonPrimitive.content, s(p, "label"), p["phases"]!!.jsonArray.map { ph ->
                    val x = ph.jsonObject; Phase(s(x, "key"), s(x, "label"), x["ms"]!!.jsonPrimitive.content.toLong())
                })
            },
            poses = o["yogaPoses"]!!.jsonArray.map { val x = it.jsonObject; Pose(s(x, "id"), s(x, "label"), s(x, "cue"), x["holdSec"]!!.jsonPrimitive.intOrNull ?: 0, sOrNull(x, "note")) },
            grounding = o["groundingSteps"]!!.jsonArray.map { val x = it.jsonObject; Step(x["n"]!!.jsonPrimitive.intOrNull ?: 0, s(x, "prompt"), s(x, "sense")) },
            tracks = o["ambientTracks"]!!.jsonArray.map { val x = it.jsonObject; Track(s(x, "id"), s(x, "label"), s(x, "tagline")) },
            orgs = o["careOrgs"]!!.jsonArray.map { val x = it.jsonObject; Org(s(x, "id"), s(x, "group"), s(x, "name"), s(x, "about"), s(x, "donate"), sOrNull(x, "handle"), sOrNull(x, "instagram")) },
        )
    }

    val CARE_ICONS = mapOf("animals" to "paw", "women" to "woman", "nature" to "tree", "children" to "kid")
}
