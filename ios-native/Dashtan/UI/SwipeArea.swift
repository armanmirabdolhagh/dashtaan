import SwiftUI
// Guarded like Haptics.swift: `swift test` builds this package for macOS, which has no UIKit (7e26bb7b broke it).
#if os(iOS)
import UIKit
#endif

/// Which way a finished horizontal drag steps: SwipeArea.jsx's rule and `locale-core.js`'s `swipeStep` (batch B1/B2
/// of the iOS parity audit, 2026-12-04). A drag counts only past 48 pt and when it is more across than down, so a
/// diagonal drag stays a scroll and a tap stays a tap. The next item sits on the reading-forward side and is pulled
/// in from it: in RTL a RIGHTWARD drag is next, in LTR a leftward one. `dx`/`dy` are SCREEN points (right and down
/// are positive), whatever the layout direction.
public enum SwipeStep: Sendable, Equatable {
    case next, prev

    public static let minDistance: Double = 48
    /// How far the content follows the finger, as a fraction of its width.
    public static let maxFollow: Double = 0.45
    /// Where the incoming item starts, same units.
    public static let enter: Double = 0.32

    public static func decide(dx: Double, dy: Double, rtl: Bool) -> SwipeStep? {
        guard abs(dx) >= minDistance, abs(dx) > abs(dy) else { return nil }
        return (dx > 0) == rtl ? .next : .prev
    }

    /// The content's offset while the finger is down: nothing until the drag is more across than down (a scroll's
    /// sideways wobble must not move it), then the finger's movement up to `maxFollow` of the width.
    public static func follow(dx: Double, dy: Double, width: Double) -> Double {
        guard abs(dx) > abs(dy) else { return 0 }
        let cap = width * maxFollow
        return min(cap, max(-cap, dx))
    }
}

@MainActor final class SwipeAreaState: ObservableObject {
    @Published var x: CGFloat = 0
    var width: CGFloat = 320
    /// From the moment the drag reads as a swipe until just after the finger lifts.
    var swiping = false
    var lifted = 0
}

/// Whether the touch now ending was a swipe. The content follows the finger, so the button it started on is still
/// under it when it lifts and would take the swipe as a tap: the calendar opened the day the swipe began on
/// (seen on the SE, 2026-12-04). A browser drops that click itself; here each button inside asks.
private struct SwipeSuppressesTapKey: EnvironmentKey {
    static let defaultValue: @MainActor @Sendable () -> Bool = { false }
}

extension EnvironmentValues {
    var swipeSuppressesTap: @MainActor @Sendable () -> Bool {
        get { self[SwipeSuppressesTapKey.self] }
        set { self[SwipeSuppressesTapKey.self] = newValue }
    }
}

/// A Button inside a swipe area: its action does not run for the touch that ended a swipe.
struct SwipeSafeButton<Label: View>: View {
    let action: () -> Void
    @ViewBuilder let label: () -> Label
    @Environment(\.swipeSuppressesTap) private var suppressed
    var body: some View { Button { if !suppressed() { action() } } label: { label() } }
}

/// SwipeArea.jsx on iOS: the whole surface the gesture belongs to (the calendar's title, legend and grid, not only
/// the grid; the yoga pose and its dots). The buttons stay; this only adds the swipe.
///
/// The page's vertical scroll is never taken from her, and buttons inside still take taps. On iOS 17 a simultaneous
/// SwiftUI `DragGesture` does that. From iOS 18 SwiftUI's gestures join UIKit's, and that same drag held the touch
/// whatever its direction: a vertical drag begun on the month scrolled nothing (L7, seen on iOS 27, 2026-12-16).
/// There a UIKit pan (`HorizontalPan`) declines to begin unless the drag is more across than down, so a vertical one
/// goes to the scroll view. `onPrev`/`onNext` return false for "nothing that way" (the first or last pose): the
/// content eases back.
/// With Reduce Motion nothing follows the finger and nothing slides in; the step still happens.
private struct SwipeAreaModifier: ViewModifier {
    let onPrev: () -> Bool
    let onNext: () -> Bool
    @StateObject private var s = SwipeAreaState()
    @Environment(\.layoutDirection) private var direction
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    /// `.offset` is mirrored under RTL, like the rest of the layout; the finger moves in screen space.
    private func layoutX(_ screenX: CGFloat) -> CGFloat { direction == .rightToLeft ? -screenX : screenX }

    @ViewBuilder func body(content: Content) -> some View {
        let surface = content
            .offset(x: layoutX(s.x))
            .background(GeometryReader { g in Color.clear.onAppear { s.width = g.size.width }.onChange(of: g.size.width) { _, w in s.width = w } })
            .environment(\.swipeSuppressesTap, { [s] in s.swiping })
            .contentShape(Rectangle())
        #if os(iOS)
        if #available(iOS 18.0, *) {
            surface.gesture(HorizontalPan(onChanged: changed, onEnded: ended))
        } else {
            surface.simultaneousGesture(drag)
        }
        #else
        surface.simultaneousGesture(drag)
        #endif
    }

    /// iOS 17's swipe (and the macOS package build's, which only compiles it).
    private var drag: some Gesture {
        DragGesture(minimumDistance: 12, coordinateSpace: .global)
            .onChanged { v in changed(dx: v.translation.width, dy: v.translation.height) }
            .onEnded { v in ended(dx: v.translation.width, dy: v.translation.height, cancelled: false) }
    }

    private func changed(dx: CGFloat, dy: CGFloat) {
        if abs(dx) > abs(dy) { s.swiping = true }
        guard !reduceMotion else { return }
        s.x = CGFloat(SwipeStep.follow(dx: dx, dy: dy, width: s.width))
    }

    /// `cancelled`: the system took the touch (a call, the app leaving); the content eases back and nothing steps.
    private func ended(dx: CGFloat, dy: CGFloat, cancelled: Bool) {
        release(dx: cancelled ? 0 : dx, dy: cancelled ? 0 : dy)
        // A button's action may run just before or just after this: clear the flag a moment later.
        s.lifted += 1
        let mine = s.lifted
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { if s.lifted == mine { s.swiping = false } }
    }

    private func release(dx: CGFloat, dy: CGFloat) {
        let ease = Animation.timingCurve(0.22, 0.68, 0.3, 1, duration: 0.24)
        guard let step = SwipeStep.decide(dx: dx, dy: dy, rtl: direction == .rightToLeft) else {
            if reduceMotion { s.x = 0 } else { withAnimation(ease) { s.x = 0 } }
            return
        }
        let accepted = step == .next ? onNext() : onPrev()
        if reduceMotion { s.x = 0; return }
        guard accepted else { withAnimation(ease) { s.x = 0 }; return }
        // The new item is already drawn: place it on the side the finger came from and let it finish the movement.
        var t = Transaction(); t.disablesAnimations = true
        withTransaction(t) { s.x = -(dx > 0 ? 1 : -1) * s.width * CGFloat(SwipeStep.enter) }
        DispatchQueue.main.async { withAnimation(ease) { s.x = 0 } }
    }
}

/// The swipe's pan from iOS 18 on (see `SwipeAreaModifier`). It begins only when the drag is more across than down
/// (`SwipeStep.decide`'s own test), so a vertical drag fails it at once and the page's scroll view takes the touch;
/// it runs beside the scroll view rather than waiting for it. Translations are in window points, right and down
/// positive, whatever the layout direction, as `SwipeStep` expects.
#if os(iOS)
@available(iOS 18.0, *)
private struct HorizontalPan: UIGestureRecognizerRepresentable {
    let onChanged: @MainActor (CGFloat, CGFloat) -> Void
    let onEnded: @MainActor (CGFloat, CGFloat, Bool) -> Void

    func makeCoordinator(converter: CoordinateSpaceConverter) -> Coordinator { Coordinator() }

    func makeUIGestureRecognizer(context: Context) -> UIPanGestureRecognizer {
        let pan = UIPanGestureRecognizer()
        pan.delegate = context.coordinator
        pan.maximumNumberOfTouches = 1
        return pan
    }

    func handleUIGestureRecognizerAction(_ pan: UIPanGestureRecognizer, context: Context) {
        let t = pan.translation(in: nil)
        switch pan.state {
        case .changed: onChanged(t.x, t.y)
        case .ended: onEnded(t.x, t.y, false)
        case .cancelled, .failed: onEnded(t.x, t.y, true)
        default: break
        }
    }

    final class Coordinator: NSObject, UIGestureRecognizerDelegate {
        func gestureRecognizerShouldBegin(_ g: UIGestureRecognizer) -> Bool {
            guard let pan = g as? UIPanGestureRecognizer else { return true }
            let v = pan.velocity(in: nil), t = pan.translation(in: nil)
            let (x, y) = v == .zero ? (t.x, t.y) : (v.x, v.y)
            return abs(x) > abs(y)
        }

        func gestureRecognizer(_ g: UIGestureRecognizer,
                               shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool { true }
    }
}
#endif

extension View {
    /// A horizontal swipe between items, beside the buttons that already do it.
    func swipeArea(onPrev: @escaping () -> Bool, onNext: @escaping () -> Bool) -> some View {
        modifier(SwipeAreaModifier(onPrev: onPrev, onNext: onNext))
    }
}
