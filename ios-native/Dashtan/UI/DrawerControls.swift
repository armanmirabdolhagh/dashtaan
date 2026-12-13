import SwiftUI

/*
 * The PWA's bottom drawer (index.css .drawer-overlay / .drawer / .drawer-handle / .drawer-inner / .drawer-title /
 * .drawer-sub). Twin of android-native's DrawerControls.kt (9af49f2):
 *   PwaDrawer      the .6 black overlay (a tap on it dismisses), the --surface sheet at most 480 wide and 90% tall,
 *                  the 28pt top corners (--r-sheet), a --line edge, the 40×4 --line-strong handle 12 above and 20
 *                  below, and the 16/20/8 inner padding; it scrolls only when it is taller than that.
 *   DrawerTitle    16pt weight 500, 4 below
 *   DrawerSub      12pt --text-dim at 1.7, 18 below
 *   ConfirmDrawer  the drawer for a yes/no question. The PWA asks these with the browser's confirm(), which has
 *                  no design of its own to port, so iOS asks in this drawer instead of a system alert, as Android
 *                  does. Whether the PWA should stop using confirm() is open.
 * `.pwaDrawer(isPresented:)` presents one above everything, as the PWA's position:fixed overlay does.
 */

/// The entrance: index.css fades the overlay in over .18s and slides the sheet up 60pt, fading it in, over .22s.
/// The PWA has no exit animation (the drawer unmounts), so neither has this.
@MainActor final class DrawerEntrance: ObservableObject {
    @Published var shown = false
}

struct PwaDrawer<Content: View>: View {
    let ariaLabel: String?
    let onDismiss: () -> Void
    @ViewBuilder let content: () -> Content
    @StateObject private var entrance = DrawerEntrance()
    @Environment(\.dashtanColors) private var c

    var body: some View {
        GeometryReader { geo in
            ZStack(alignment: .bottom) {
                Color.black.opacity(0.6)
                    .ignoresSafeArea()
                    .opacity(entrance.shown ? 1 : 0)
                    .motionAnimation(.easeOut(duration: 0.18), value: entrance.shown)
                    .contentShape(Rectangle())
                    .onTapGesture(perform: onDismiss)
                    .accessibilityHidden(true)
                sheet
                    .frame(maxHeight: geo.size.height * 0.9, alignment: .bottom)
                    .offset(y: entrance.shown ? 0 : 60)
                    .opacity(entrance.shown ? 1 : 0)
                    .motionAnimation(.timingCurve(0.22, 0.61, 0.36, 1, duration: 0.22), value: entrance.shown)
            }
            .frame(width: geo.size.width, height: geo.size.height, alignment: .bottom)
        }
        .onAppear { entrance.shown = true }
    }

    /// The sheet hugs its content; past 90% of the screen the same content scrolls inside it.
    private var sheet: some View {
        ViewThatFits(in: .vertical) {
            sheetBody.modifier(DrawerSurface())
            ScrollView { sheetBody }.scrollBounceBehavior(.basedOnSize).modifier(DrawerSurface())
        }
        .frame(maxWidth: 480)
        .accessibilityElement(children: .contain)
        .accessibilityAddTraits(.isModal)
        .accessibilityLabel(ariaLabel ?? "")
        .accessibilityAction(.escape, onDismiss)
    }

    private var sheetBody: some View {
        VStack(spacing: 0) {
            Capsule().fill(c.lineStrong).frame(width: 40, height: 4)
                .padding(.top, 12).padding(.bottom, 20)
                .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 0, content: content)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.horizontal, 20).padding(.top, 16).padding(.bottom, 8)
        }
        // .drawer's own bottom padding (12 plus the safe area, which the surface extends into).
        .padding(.bottom, 12)
    }
}

/// .drawer's surface: --surface, the 28pt top corners, a --line edge on the top and both sides (border-inline,
/// border-top), carried down under the home indicator.
private struct DrawerSurface: ViewModifier {
    @Environment(\.dashtanColors) private var c

    func body(content: Content) -> some View {
        let shape = UnevenRoundedRectangle(topLeadingRadius: DashtanDimens.rSheet, topTrailingRadius: DashtanDimens.rSheet)
        content
            .background(alignment: .top) {
                shape.fill(c.surface)
                    // The bottom edge sits below the screen, so only the top and the sides show a line.
                    .overlay(shape.stroke(c.line, lineWidth: 1).padding(.bottom, -2))
                    .ignoresSafeArea(.container, edges: .bottom)
            }
            .contentShape(shape)
    }
}

/// .drawer-title: 16pt, weight 500, 4 below.
struct DrawerTitle: View {
    let text: String
    @Environment(\.dashtanColors) private var c

    var body: some View {
        Text(text).font(.dashtan(DashtanDimens.fsMd, .medium)).foregroundStyle(c.text)
            .frame(maxWidth: .infinity, alignment: .leading).padding(.bottom, 4)
            .accessibilityAddTraits(.isHeader)
    }
}

/// .drawer-sub: 12pt --text-dim at line-height 1.7, 18 below.
struct DrawerSub: View {
    let text: String
    var bottom: CGFloat = 18
    @Environment(\.dashtanColors) private var c

    var body: some View {
        Text(text).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim)
            .cssLine(DashtanDimens.fsSm, 1.7)
            .frame(maxWidth: .infinity, alignment: .leading).padding(.bottom, bottom)
    }
}

/// What a ConfirmDrawer asks and what its two buttons say. `destructive` draws the yes as .btn-danger.
struct ConfirmQuestion {
    let message: String
    let confirmLabel: String
    let cancelLabel: String
    let destructive: Bool
}

/// A yes/no question in the drawer: the question (14pt, 18 below), then the answer as the full-width button
/// (.btn-danger or the signal fill), then cancel (.btn-ghost), 10 apart.
struct ConfirmDrawer: View {
    let question: ConfirmQuestion
    let onConfirm: () -> Void
    let onCancel: () -> Void
    @Environment(\.dashtanColors) private var c

    var body: some View {
        PwaDrawer(ariaLabel: question.message, onDismiss: onCancel) {
            Text(question.message).font(.dashtan(DashtanDimens.fsBase)).foregroundStyle(c.text)
                .multilineTextAlignment(.leading)
                .frame(maxWidth: .infinity, alignment: .leading).padding(.bottom, 18)
            VStack(spacing: 10) {
                PwaButton(label: question.confirmLabel, icon: nil, kind: question.destructive ? .danger : .signal, action: onConfirm)
                PwaButton(label: question.cancelLabel, icon: nil, kind: .ghost, action: onCancel)
            }
        }
    }
}

extension View {
    /// Presents a drawer above everything, as the PWA's position:fixed overlay does. The cover's own slide-up is
    /// switched off and its backdrop is clear: the drawer draws its overlay and animates itself, as index.css does.
    /// The page's palette is carried in explicitly; an open Data row's ink is not (a drawer is never on the card).
    func pwaDrawer<D: View>(isPresented: Binding<Bool>, @ViewBuilder drawer: @escaping () -> D) -> some View {
        background(DrawerHost(isPresented: isPresented, drawer: drawer))
    }
}

private struct DrawerHost<D: View>: View {
    @Binding var isPresented: Bool
    let drawer: () -> D
    @Environment(\.dashtanColors) private var c
    @Environment(\.layoutDirection) private var direction
    @Environment(\.locale) private var locale
    @Environment(\.quickLockAction) private var quickLock

    var body: some View {
        #if os(iOS)
        Color.clear
            .fullScreenCover(isPresented: $isPresented) { styled }
            .transaction { $0.disablesAnimations = true }
        #else
        // macOS (the package's `swift test` build only) has no full-screen cover.
        Color.clear.sheet(isPresented: $isPresented) { styled }
        #endif
    }

    private var styled: some View {
        drawer()
            // A drawer covers the header and its quick-lock, so every drawer carries one (nothing without a PIN).
            // Over the dim, where the header's lock was; drawn here so no presenter can forget it.
            .overlay(alignment: .topTrailing) {
                if let quickLock { SheetQuickLockButton(action: quickLock, identifier: "drawer.lock").padding(.horizontal, 12) }
            }
            .environment(\.quickLockAction, quickLock)
            .environment(\.dashtanColors, c)
            .environment(\.layoutDirection, direction)
            .environment(\.locale, locale)
            .environment(\.dataOnInk, false)
            .font(.dashtan(DashtanDimens.fsBase))
            .foregroundStyle(c.text)
            .presentationBackground(.clear)
    }
}
