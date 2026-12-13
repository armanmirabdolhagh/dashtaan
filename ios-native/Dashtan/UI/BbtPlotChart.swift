import SwiftUI

/// Layout constants in the 340-wide viewBox. Outside the View on purpose: a View is main-actor isolated, so its
/// statics were too, and `Canvas`'s drawing closure is not — reading them there is an error under Swift 6.
private enum BbtLayout {
    static let w: CGFloat = 340, h: CGFloat = 190, padL: CGFloat = 34, padR: CGFloat = 10, padT: CGFloat = 14, padB: CGFloat = 22
    static let laneH: CGFloat = 22, laneInset: CGFloat = 6, tick = 0.2
    /// MUCUS_MARK: radius and opacity per rung (dry → moist → sticky → creamy → eggwhite).
    static let mark: [(CGFloat, Double)] = [(2, 0.30), (2.3, 0.40), (2.6, 0.50), (3.2, 0.72), (3.8, 1)]
}

/// components.jsx BBTChart, drawn in its own 340-wide viewBox scaled to the width it is given: the baseline band
/// with its «پایهٔ N روزه» label, a gridline and value every 0.2°, the dashed coverline with its label, the dotted
/// marker on the first high day, the joined readings (high ones larger in the line ink; disturbed ones hollow under
/// a ×), the mucus lane, and «روز ۱» … «روز N». Not mirrored in RTL: day 1 is on the left, as in the PWA.
/// Model: ReportModel.BbtPlot. Twin of `BbtChart` in android-native's ReportControls.kt.
struct BbtPlotChart: View {
    let plot: ReportModel.BbtPlot
    let label: String
    var ink: ChartInk? = nil
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let ink = self.ink ?? ChartInk(accent: c.signal, dim: c.textDim, rule: c.line)
        let lane = plot.mucus.isEmpty ? 0 : BbtLayout.laneH
        let total = BbtLayout.h + lane
        Canvas { ctx, size in
            let s = size.width / BbtLayout.w
            let plotB = BbtLayout.padB + lane
            func x(_ day: Int) -> CGFloat { (BbtLayout.padL + CGFloat(day - 1) / CGFloat(max(plot.maxDay - 1, 1)) * (BbtLayout.w - BbtLayout.padL - BbtLayout.padR)) * s }
            func y(_ t: Double) -> CGFloat { (BbtLayout.padT + CGFloat((plot.hi - t) / (plot.hi - plot.lo)) * (total - BbtLayout.padT - plotB)) * s }
            func u(_ v: CGFloat) -> CGFloat { v * s }
            func text(_ str: String, _ at: CGPoint, _ size: CGFloat, _ color: Color, _ anchor: UnitPoint) {
                ctx.draw(Text(str).font(.dashtan(size * s)).foregroundColor(color), at: at, anchor: anchor)
            }
            // The baseline band first, so gridlines, the coverline and every point sit on top of it.
            if let first = plot.baselineDays.min(), let last = plot.baselineDays.max() {
                let bx = x(first)
                ctx.fill(Path(CGRect(x: bx, y: u(BbtLayout.padT), width: max(x(last) - bx, u(1)), height: u(total - BbtLayout.padT - plotB))),
                         with: .color(ink.rule.opacity(0.5)))
                text(plot.words.baseline, CGPoint(x: bx, y: u(BbtLayout.padT - 4)), 7.5, ink.dim, .bottomLeading)
            }
            var v = plot.lo
            while v <= plot.hi + 1e-9 {
                let tv = (v * 10).rounded() / 10
                var g = Path(); g.move(to: CGPoint(x: u(BbtLayout.padL), y: y(tv))); g.addLine(to: CGPoint(x: u(BbtLayout.w - BbtLayout.padR), y: y(tv)))
                ctx.stroke(g, with: .color(ink.rule), lineWidth: u(1))
                text(LocaleDigits.toLocaleDigits(String(format: "%.1f", tv)), CGPoint(x: u(BbtLayout.padL - 4), y: y(tv)), 8, ink.dim, .trailing)
                v += BbtLayout.tick
            }
            if let cv = plot.cover {
                var dash = Path(); dash.move(to: CGPoint(x: u(BbtLayout.padL), y: y(cv))); dash.addLine(to: CGPoint(x: u(BbtLayout.w - BbtLayout.padR), y: y(cv)))
                ctx.stroke(dash, with: .color(ink.accent.opacity(0.9)), style: StrokeStyle(lineWidth: u(1.4), dash: [u(5), u(4)]))
                text(plot.words.cover, CGPoint(x: u(BbtLayout.w - BbtLayout.padR), y: y(cv) - u(4)), 8, ink.accent, .bottomTrailing)
            }
            if let d = plot.firstHighDay {
                var m = Path(); m.move(to: CGPoint(x: x(d), y: u(BbtLayout.padT))); m.addLine(to: CGPoint(x: x(d), y: u(total - plotB)))
                ctx.stroke(m, with: .color(ink.accent.opacity(0.7)), style: StrokeStyle(lineWidth: u(1), dash: [u(2), u(3)]))
            }
            var path = Path()
            for (i, r) in plot.reads.enumerated() { let p = CGPoint(x: x(r.day), y: y(r.temp)); i == 0 ? path.move(to: p) : path.addLine(to: p) }
            ctx.stroke(path, with: .color(ink.dim), lineWidth: u(1.6))
            for r in plot.reads {
                let at = CGPoint(x: x(r.day), y: y(r.temp))
                if r.disturbed {
                    let circle = Path(ellipseIn: CGRect(x: at.x - u(3.4), y: at.y - u(3.4), width: u(6.8), height: u(6.8)))
                    ctx.fill(circle, with: .color(c.surface)); ctx.stroke(circle, with: .color(ink.dim), lineWidth: u(1.3))
                    text(plot.words.disturbedMark, CGPoint(x: at.x, y: at.y - u(6)), 8, ink.dim, .bottom)
                } else {
                    let elevated = plot.cover != nil && plot.firstHighDay != nil && r.day >= plot.firstHighDay! && r.temp > plot.cover!
                    let rad = u(elevated ? 4 : 3)
                    ctx.fill(Path(ellipseIn: CGRect(x: at.x - rad, y: at.y - rad, width: 2 * rad, height: 2 * rad)), with: .color(elevated ? ink.accent : ink.dim))
                }
            }
            // The mucus lane: height within the lane IS the rung; the peak rung gets an outer ring.
            if !plot.mucus.isEmpty {
                let laneBottom = total - BbtLayout.padB
                text(plot.words.mucus, CGPoint(x: u(BbtLayout.padL - 4), y: u(laneBottom - BbtLayout.laneH / 2)), 7.5, ink.dim, .trailing)
                for m in plot.mucus {
                    let (r, opacity) = BbtLayout.mark[min(m.rung, BbtLayout.mark.count - 1)]
                    let cy = u(laneBottom - BbtLayout.laneInset - CGFloat(m.rung) / CGFloat(BbtLayout.mark.count - 1) * (BbtLayout.laneH - 2 * BbtLayout.laneInset))
                    let cx = x(m.day)
                    ctx.fill(Path(ellipseIn: CGRect(x: cx - u(r), y: cy - u(r), width: u(2 * r), height: u(2 * r))), with: .color(ink.accent.opacity(opacity)))
                    if m.rung == BbtLayout.mark.count - 1 {
                        ctx.stroke(Path(ellipseIn: CGRect(x: cx - u(r + 2), y: cy - u(r + 2), width: u(2 * r + 4), height: u(2 * r + 4))), with: .color(ink.accent), lineWidth: u(1))
                    }
                }
            }
            text(plot.words.dayOne, CGPoint(x: u(BbtLayout.padL), y: u(total - 6)), 8, ink.dim, .bottomLeading)
            text(plot.words.dayN, CGPoint(x: u(BbtLayout.w - BbtLayout.padR), y: u(total - 6)), 8, ink.dim, .bottomTrailing)
        }
        .aspectRatio(BbtLayout.w / total, contentMode: .fit)
        .environment(\.layoutDirection, .leftToRight)
        .accessibilityElement().accessibilityLabel(label)
    }
}
