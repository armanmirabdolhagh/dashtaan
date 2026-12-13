import SwiftUI

/// The PWA's small motions (batch C of the iOS parity audit, 2026-12-04), in ONE place. Every one of them reads
/// `accessibilityReduceMotion` itself (C6, the PWA's `prefers-reduced-motion` rules): under reduced motion nothing
/// moves and the end state shows at once. A call site never animates on its own, so it cannot forget the check.
///
/// - `motionPop(trigger:)`: index.css `habit-pop` (.28 s, .8 → 1.12 → 1), C1.
/// - `riseIn(index:…)`: `ghub-in` (the Rest hub, 40 ms apart, 8 pt, .35 s) and `yr-card-in` (the year cards,
///   70 ms apart, 10 pt, .4 s), C3 and C4: fade and rise once, when the view first appears.
/// - `EqualiserBars`: `.ambient-eq.on` (`eq-bounce`, 1 s, delays 0 / .2 / .4 s), C3.
/// - `motionAnimation(_:value:)`: an implicit animation that is nil under reduced motion (the ping's `slideDown`, C5).
enum Motion {
    /// habit-pop's keyframes: scale .8 at 0, 1.12 at 60%, 1 at the end of .28 s.
    static let popDuration = 0.28
}

private struct PopOnChange<T: Equatable>: ViewModifier {
    let trigger: T
    @Environment(\.accessibilityReduceMotion) private var reduce

    func body(content: Content) -> some View {
        if reduce {
            content
        } else {
            content.keyframeAnimator(initialValue: 1.0, trigger: trigger) { view, scale in
                view.scaleEffect(scale)
            } keyframes: { _ in
                KeyframeTrack {
                    LinearKeyframe(0.8, duration: 0.001)
                    CubicKeyframe(1.12, duration: Motion.popDuration * 0.6)
                    CubicKeyframe(1.0, duration: Motion.popDuration * 0.4)
                }
            }
        }
    }
}

/// View-local state (no `@State`: see ios-native/AGENTS.md).
@MainActor final class MotionAppearFlag: ObservableObject { @Published var shown = false }

private struct RiseIn: ViewModifier {
    let index: Int
    let stepMs: Double
    let distance: CGFloat
    let duration: Double
    @Environment(\.accessibilityReduceMotion) private var reduce
    @StateObject private var flag = MotionAppearFlag()

    func body(content: Content) -> some View {
        let shown = reduce || flag.shown
        content
            .opacity(shown ? 1 : 0)
            .offset(y: shown ? 0 : distance)
            .onAppear {
                guard !reduce, !flag.shown else { return }
                withAnimation(.easeOut(duration: duration).delay(Double(index) * stepMs / 1000)) { flag.shown = true }
            }
    }
}

private struct MotionAnimation<V: Equatable>: ViewModifier {
    let animation: Animation
    let value: V
    @Environment(\.accessibilityReduceMotion) private var reduce
    func body(content: Content) -> some View { content.animation(reduce ? nil : animation, value: value) }
}

extension View {
    /// Pops the view (habit-pop) each time `trigger` changes; still under reduced motion.
    func motionPop<T: Equatable>(trigger: T) -> some View { modifier(PopOnChange(trigger: trigger)) }

    /// Fades and rises the view in once, `index` steps of `stepMs` after it appears; in place under reduced motion.
    func riseIn(index: Int, stepMs: Double, distance: CGFloat, duration: Double) -> some View {
        modifier(RiseIn(index: index, stepMs: stepMs, distance: distance, duration: duration))
    }

    /// The Rest hub's `ghub-in`.
    func hubRiseIn(_ index: Int) -> some View { riseIn(index: index, stepMs: 40, distance: 8, duration: 0.35) }

    /// The year cards' `yr-card-in`.
    func yearCardRiseIn(_ index: Int) -> some View { riseIn(index: index, stepMs: 70, distance: 10, duration: 0.4) }

    /// `animation(_:value:)`, but none under reduced motion.
    func motionAnimation<V: Equatable>(_ animation: Animation, value: V) -> some View {
        modifier(MotionAnimation(animation: animation, value: value))
    }
}

/// `.ambient-eq`: three bars that bounce (scaleY .4 ↔ 1, 1 s, ease-in-out) while a sound plays; still and full
/// height under reduced motion. Driven by the clock (TimelineView), so it holds no state of its own.
struct EqualiserBars: View {
    let color: Color
    /// .ambient-eq span heights: 10, 14, 8 (nth-child 2 and 3), with the PWA's delays.
    private static let bars: [(height: CGFloat, delay: Double)] = [(10, 0), (14, 0.2), (8, 0.4)]
    @Environment(\.accessibilityReduceMotion) private var reduce

    /// eq-bounce at time `t` (seconds): .4 at 0 and 1 s, 1 at .5 s, eased.
    static func scale(at t: Double, delay: Double) -> Double {
        let phase = (t - delay).truncatingRemainder(dividingBy: 1)
        let p = phase < 0 ? phase + 1 : phase
        return 0.4 + 0.6 * (0.5 - 0.5 * cos(2 * .pi * p))
    }

    var body: some View {
        if reduce {
            bars { _ in 1 }
        } else {
            TimelineView(.animation) { context in
                let t = context.date.timeIntervalSinceReferenceDate
                bars { Self.scale(at: t, delay: $0) }
            }
        }
    }

    private func bars(_ scale: @escaping (Double) -> Double) -> some View {
        HStack(alignment: .bottom, spacing: 2) {
            ForEach(Self.bars.indices, id: \.self) { i in
                RoundedRectangle(cornerRadius: 2).fill(color)
                    .frame(width: 3, height: Self.bars[i].height)
                    .scaleEffect(x: 1, y: scale(Self.bars[i].delay), anchor: .bottom)
            }
        }
        .frame(height: 14, alignment: .bottom)
        .accessibilityHidden(true)
    }
}
