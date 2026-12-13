package com.dashtan.nativeapp.ui.model

import kotlin.math.abs

/**
 * Which way a finished horizontal drag steps: SwipeArea.jsx's rule and `locale-core.js`'s `swipeStep` (G1/G2 of
 * the Android parity audit, 2026-12-04). A drag counts only past 48 dp and when it is more across than down, so a
 * diagonal drag stays a scroll and a tap stays a tap. The next item sits on the reading-forward side and is pulled in
 * from it: in RTL a RIGHTWARD drag is next, in LTR a leftward one. `dx`/`dy` are SCREEN units (right, down positive).
 */
enum class SwipeStep {
    NEXT, PREV;

    companion object {
        const val MIN_DISTANCE_DP = 48f
        /** How far the content follows the finger, as a fraction of its width. */
        const val MAX_FOLLOW = 0.45f
        /** Where the incoming item starts, same units. */
        const val ENTER = 0.32f

        fun decide(dx: Float, dy: Float, rtl: Boolean, minDistance: Float = MIN_DISTANCE_DP): SwipeStep? {
            if (abs(dx) < minDistance || abs(dx) <= abs(dy)) return null
            return if ((dx > 0) == rtl) NEXT else PREV
        }

        /** The content's offset while the finger is down: none until the drag is more across than down. */
        fun follow(dx: Float, dy: Float, width: Float): Float {
            if (abs(dx) <= abs(dy)) return 0f
            val cap = width * MAX_FOLLOW
            return dx.coerceIn(-cap, cap)
        }
    }
}
