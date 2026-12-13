import SwiftUI

/// Where the Calendar tour's targets sit (HELP_SCREENS calendar: headline, grid, legend), by step index.
struct TourTargetsKey: PreferenceKey {
    static let defaultValue: [Int: Anchor<CGRect>] = [:]
    static func reduce(value: inout [Int: Anchor<CGRect>], nextValue: () -> [Int: Anchor<CGRect>]) {
        value.merge(nextValue(), uniquingKeysWith: { $1 })
    }
}

@MainActor final class TourViewState: ObservableObject { @Published var index = 0 }

/// The guided tour (SpotlightTour.jsx), laid out by SpotlightControls.swift's pieces: the scrim with the step's target
/// cut out and ringed, and the coach-mark card under the target when there is room, else above it, else pinned to the
/// bottom (TourModel.placeCard). A step whose target is not on this screen is a centred card on the fallback backdrop.
/// A tap on the scrim closes it, as a click on the PWA's overlay does. Twin of TourOverlay.kt.
///
/// `targets` are in the coordinate space this view is laid out in (the caller's GeometryReader). The card is placed in
/// that space; only the scrim runs edge to edge, so it draws the cutout shifted by this view's global origin.
struct TourOverlayView: View {
    let screen: Catalog.HelpScreen
    let targets: [Int: CGRect]
    let onClose: () -> Void
    /// «فهرست همهٔ راهنماها»: closes the tour and opens the guides drawer on this screen.
    var onOpenCatalog: (() -> Void)? = nil
    @StateObject private var s = TourViewState()

    var body: some View {
        let total = screen.steps.count
        let i = min(s.index, max(0, total - 1))
        let cutout = targets[i].flatMap { $0.width > 0 && $0.height > 0 ? $0.insetBy(dx: -spotlightCutoutPad, dy: -spotlightCutoutPad) : nil }
        GeometryReader { geo in
            let origin = geo.frame(in: .global).origin
            ZStack {
                SpotlightScrim(cutout: cutout?.offsetBy(dx: origin.x, dy: origin.y)).ignoresSafeArea()
                Color.clear.contentShape(Rectangle()).ignoresSafeArea().onTapGesture(perform: onClose)
                    .accessibilityHidden(true)
                if total > 0 {
                    SpotlightPlacement(cutout: cutout) { card(step: screen.steps[i], i: i, total: total) }
                }
            }
        }
        .accessibilityElement(children: .contain)
        .accessibilityLabel(tr("helpGuide.tour.ariaLabel"))
    }

    /// The card: the top bar (segments, «رد شدن», «بعدی»), the title, text, tip and the guides link.
    private func card(step: Catalog.HelpStep, i: Int, total: Int) -> some View {
        SpotlightCard {
            SpotlightTopbar {
                ForEach(0..<total, id: \.self) { k in
                    SpotlightSeg(active: k == i, label: tr("helpGuide.modal.stepDotAriaLabel", [
                        "step": LocaleDigits.toLocaleDigits(k + 1, locale: I18n.locale),
                        "total": LocaleDigits.toLocaleDigits(total, locale: I18n.locale)])) { s.index = k }
                }
            } actions: {
                SpotlightSkip(label: tr("helpGuide.tour.skipButton"), aria: tr("helpGuide.modal.closeAriaLabel"), action: onClose)
                SpotlightNext(label: tr(i == total - 1 ? "helpGuide.modal.finishButton" : "helpGuide.modal.nextButton")) {
                    if let n = TourModel.next(i, total: total) { s.index = n } else { onClose() }
                }
            }
            SpotlightTitle(text: tr(step.titleKey))
            SpotlightDesc(text: tr(step.descKey))
            if let tip = step.tipKey { SpotlightProTip(bulb: tr("helpGuide.tip.bulbGlyph"), text: tr(tip)) }
            if let open = onOpenCatalog { SpotlightCatalogLink(label: tr("helpGuide.tour.openCatalog"), action: open) }
        }
        .contentShape(Rectangle()).onTapGesture {} // a tap on the card is not a tap on the scrim
        .accessibilityElement(children: .contain)
        .accessibilityLabel(tr("helpGuide.tour.targetAria", ["title": tr(step.titleKey)]))
    }
}
