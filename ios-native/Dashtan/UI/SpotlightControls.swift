import SwiftUI

/*
 * The guided tour's pieces (SpotlightTour.jsx), each a port of one index.css rule, named after it. Twin of
 * android-native's SpotlightControls.kt:
 *   SpotlightScrim           .spotlight-overlay(.is-fallback-backdrop) + .spotlight-cutout
 *   SpotlightCard            .spotlight-card (its arrow is clipped by the card on the PWA, so none here)
 *   SpotlightTopbar / SpotlightSeg / SpotlightSkip / SpotlightNext   .spotlight-topbar, -progress, -seg, -skip-btn, -next-btn
 *   SpotlightTitle / SpotlightDesc / SpotlightProTip / SpotlightCatalogLink   .spotlight-title, -desc, -pro-tip, -catalog-link
 *   SpotlightPlacement       SpotlightTour's card placement (TourModel.placeCard), as a Layout
 * The card keeps one dark palette in both themes (SpotlightInk: the CSS's local --sl-* tokens), since it always
 * sits on a dark scrim. Not ported: the cutout's 2.2s pulse (the ring is drawn at its resting keyframe) and the
 * fallback backdrop's 2px blur.
 */

/// .spotlight-card's local tokens (--sl-bg, --sl-line, --sl-title, --sl-body, --sl-quiet, --sl-track) and the next button's ink.
enum SpotlightInk {
    static let bg = Color.hex(0x1D1D20)
    static let line = Color.white.opacity(0.08)
    static let title = Color.hex(0xF5F5F7)
    static let body = Color.hex(0xA4A4AC)
    static let quiet = Color.hex(0x8D8D95)
    static let track = Color.white.opacity(0.22)
    static let nextText = Color.hex(0x18181B)
}

/// SpotlightTour's cutout padding around the target, and its corner radius.
let spotlightCutoutPad: CGFloat = 6
private let spotlightCutoutRadius: CGFloat = 14

/// .spotlight-overlay with its .spotlight-cutout: the cutout clear, everything outside it under rgba(0,0,0,.72). The
/// cutout's 2px signal ring and pink glow are LATER shadows in the same box-shadow, and CSS paints the first shadow on
/// top, so the scrim covers them: the ring shows dimmed, as on the PWA. With no cutout (the step's target is not on
/// this screen) it is the fallback backdrop, rgba(0,0,0,.65).
struct SpotlightScrim: View {
    let cutout: CGRect?
    @Environment(\.dashtanColors) private var c

    var body: some View {
        Canvas { ctx, size in
            let full = Path(CGRect(origin: .zero, size: size))
            guard let cut = cutout else { ctx.fill(full, with: .color(.black.opacity(0.65))); return }
            // `0 0 16px rgba(255,107,138,.25)`: the glow, as rings fading outward, before the cutout is cleared.
            for k in stride(from: 8, through: 1, by: -1) {
                let spread = 16 * CGFloat(k) / 8
                ctx.fill(Path(roundedRect: cut.insetBy(dx: -spread, dy: -spread), cornerRadius: spotlightCutoutRadius + spread),
                         with: .color(Color.hex(0xFF6B8A).opacity(0.25 / 8)))
            }
            ctx.stroke(Path(roundedRect: cut.insetBy(dx: -1, dy: -1), cornerRadius: spotlightCutoutRadius + 1), with: .color(c.signal), lineWidth: 2)
            // The first shadow, on top: the scrim over everything outside the cutout, ring and glow included.
            ctx.fill(full, with: .color(.black.opacity(0.72)))
            ctx.blendMode = .clear
            ctx.fill(Path(roundedRect: cut, cornerRadius: spotlightCutoutRadius), with: .color(.black))
        }
        .compositingGroup()
        .allowsHitTesting(false)
    }
}

/// .spotlight-card: --sl-bg, a 1px --sl-line edge, 22pt corners, 14/18/18 padding (+1 each: CSS counts the border
/// inside the box), a deep shadow.
struct SpotlightCard<Content: View>: View {
    @ViewBuilder let content: () -> Content

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: 22)
        VStack(alignment: .leading, spacing: 0) { content() }
            .padding(.horizontal, 19).padding(.top, 15).padding(.bottom, 19)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(SpotlightInk.bg, in: shape)
            .overlay(shape.stroke(SpotlightInk.line, lineWidth: 1))
            .shadow(color: .black.opacity(0.6), radius: 24, y: 12)
    }
}

/// .spotlight-topbar: the progress segments at the start edge (6pt apart), skip and next at the end, 14pt above the body.
struct SpotlightTopbar<Progress: View, Actions: View>: View {
    @ViewBuilder let progress: () -> Progress
    @ViewBuilder let actions: () -> Actions

    var body: some View {
        HStack(spacing: 12) {
            HStack(spacing: 6) { progress() }.frame(maxWidth: .infinity, alignment: .leading)
            HStack(spacing: 10) { actions() }
        }
        .padding(.bottom, 14)
    }
}

/// .spotlight-seg: a 22×3 pill on the --sl-track colour; the current one 36 wide in --sl-title. A step tab, so it is
/// tappable: a 44pt-tall hit area that stops 3pt short of each neighbour's (the PWA's ::before, `c79ab0c`), laid out
/// at 24pt so nothing moves.
struct SpotlightSeg: View {
    let active: Bool
    let label: String
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Capsule().fill(active ? SpotlightInk.title : SpotlightInk.track).frame(width: active ? 36 : 22, height: 3)
                .frame(height: 24)
                .padding(.vertical, 10).padding(.horizontal, 3).contentShape(Rectangle()).padding(.vertical, -10).padding(.horizontal, -3)
        }
        .buttonStyle(.plain).accessibilityLabel(label).accessibilityAddTraits(active ? .isSelected : [])
    }
}

/// .spotlight-skip-btn: bare 12pt text in --sl-quiet, 4/2 padding.
struct SpotlightSkip: View {
    let label: String
    let aria: String
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(label).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(SpotlightInk.quiet).padding(.horizontal, 2).padding(.vertical, 4)
                .frame(minHeight: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain).accessibilityLabel(aria)
    }
}

/// .spotlight-next-btn: a --sl-title pill with #18181b text, 8/18 padding, 12pt weight 600.
struct SpotlightNext: View {
    let label: String
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(label).font(.dashtan(DashtanDimens.fsSm, .semibold)).foregroundStyle(SpotlightInk.nextText)
                .padding(.horizontal, 18).padding(.vertical, 8).background(SpotlightInk.title, in: Capsule())
                .frame(minHeight: 44).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

/// .spotlight-title: 20pt bold --sl-title at 1.45, 8pt above the description.
struct SpotlightTitle: View {
    let text: String

    var body: some View {
        Text(text).font(.dashtan(DashtanDimens.fsLg, .bold)).foregroundStyle(SpotlightInk.title).cssLine(DashtanDimens.fsLg, 1.45)
            .fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading).padding(.bottom, 8)
            .accessibilityAddTraits(.isHeader)
    }
}

/// .spotlight-desc: 12pt --sl-body at 1.7.
struct SpotlightDesc: View {
    let text: String

    var body: some View {
        Text(text).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(SpotlightInk.body).cssLine(DashtanDimens.fsSm, 1.7)
            .fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// .spotlight-pro-tip: a white .05 box (r-sm, 9/11 padding) with a 3pt signal rule on its start edge, 12pt below the
/// description: the bulb glyph (14pt), then the tip in 11pt --sl-body at 1.6, 6pt apart.
struct SpotlightProTip: View {
    let bulb: String
    let text: String
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: DashtanDimens.rSm)
        HStack(alignment: .top, spacing: 6) {
            Text(bulb).font(.system(size: 14)).accessibilityHidden(true)
            Text(text).font(.dashtan(DashtanDimens.fsXs)).foregroundStyle(SpotlightInk.body).cssLine(DashtanDimens.fsXs, 1.6)
                .fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.leading, 3 + 11).padding(.trailing, 11).padding(.vertical, 9)
        .background(Color.white.opacity(0.05))
        .overlay(alignment: .leading) { c.signal.frame(width: 3) }
        .clipShape(shape)
        .padding(.top, 12)
    }
}

/// .spotlight-catalog-link: an underlined 11pt --sl-quiet link, 12pt below.
struct SpotlightCatalogLink: View {
    let label: String
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Text(label).font(.dashtan(DashtanDimens.fsXs)).foregroundStyle(SpotlightInk.quiet).underline()
                .frame(minHeight: 44, alignment: .leading).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

/// SpotlightTour's card placement over the whole screen: the card is `min(width - 32, 360)` wide and centred; with a
/// cutout it goes where TourModel.placeCard says (under, above, or pinned to the bottom), without one it is centred
/// vertically too. One subview: the card.
struct SpotlightPlacement: Layout {
    let cutout: CGRect?

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        proposal.replacingUnspecifiedDimensions()
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        guard let card = subviews.first else { return }
        let width = min(bounds.width - 32, 360)
        let height = min(card.sizeThatFits(ProposedViewSize(width: width, height: nil)).height, bounds.height - 40)
        let x = bounds.minX + (bounds.width - width) / 2
        let y: CGFloat
        if let cut = cutout {
            let p = TourModel.placeCard(.init(cutoutTop: cut.minY - bounds.minY, cutoutBottom: cut.maxY - bounds.minY,
                                              viewportH: bounds.height, cardHeight: height))
            y = bounds.minY + (p.top.map { CGFloat($0) } ?? (bounds.height - CGFloat(p.pinnedBottom ?? 16) - height))
        } else {
            y = bounds.minY + (bounds.height - height) / 2
        }
        card.place(at: CGPoint(x: x, y: y), anchor: .topLeading, proposal: ProposedViewSize(width: width, height: height))
    }
}
