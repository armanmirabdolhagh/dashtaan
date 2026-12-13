import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

/// ReportPreview.jsx's switches, in its order: DRSP only when the form is on, the daily grid only under DRSP.
struct ReportOption: Hashable { let key: String; let labelKey: String }

func reportOptions(drspEnabled: Bool, include: Set<String>) -> [ReportOption] {
    var out = [ReportOption(key: "sex", labelKey: "dataTab.pdf.sexLabel")]
    if drspEnabled { out.append(ReportOption(key: "drsp", labelKey: "dataTab.pdf.drspLabel")) }
    if drspEnabled && include.contains("drsp") { out.append(ReportOption(key: "drspDetail", labelKey: "dataTab.pdf.drspDetailLabel")) }
    return out
}

/// «گزارش پزشکی» (ReportPreview.jsx): the switches for what is sensitive (all off by default), the report
/// itself as she will hand it over, and only then the export button — the order is the argument: she has
/// seen what she is about to share. Export opens the phone's print window, from which she saves a PDF or
/// sends it, as the PWA's does. The analysis and days are the DISPLAY ones (decoy-stripped). Twin of ReportScreen.kt.
struct ReportScreenView: View {
    @ObservedObject var navigationState: AppNavigationState
    let analysis: AnalyzeResult
    let displayDays: [String: DayEntry]
    @Environment(\.dashtanColors) private var c

    private var vault: CoercionSafeStore.VaultState { navigationState.vaultState }

    private var blocks: [ReportModel.Block] {
        guard let catalog = navigationState.catalog else { return [] }
        let inc = vault.reportInclude
        return ReportModel.build(.init(
            a: analysis, days: displayDays, today: DateCore.todayISO(), calSystem: vault.displayPrefs.calSystem,
            include: .init(sex: inc.contains("sex"), drsp: inc.contains("drsp"), drspDetail: inc.contains("drspDetail")),
            drspEnabled: vault.drspEnabled == true,
            mrs: MrsArchive.visible(vault.backupPassthroughJson, isDecoy: navigationState.isDecoyMode), catalog: catalog))
    }

    var body: some View {
        let blocks = self.blocks
        ScrollView {
            VStack(alignment: .leading, spacing: 12) {
                NotifPageHead(title: tr("reportPreview.header.title"), closeAria: tr("reportPreview.header.closeAriaLabel"),
                              glyphKey: "reportPreview.header.closeGlyph") { navigationState.headerPage = nil }
                    .padding(.top, 14)
                PageText(text: tr("reportPreview.header.intro"), dim: true)
                options
                // .report-sheet: the document on white paper, in either theme, as it will print.
                VStack(alignment: .leading, spacing: 0) { ReportBlocksView(blocks: blocks) }
                    .padding(.horizontal, 12).padding(.vertical, 16).frame(maxWidth: .infinity, alignment: .leading)
                    .background(Paper.sheet, in: RoundedRectangle(cornerRadius: DashtanDimens.rSm))
                PageButton(label: tr("reportPreview.action.export"), primary: true) { printReport(blocks) }
                PageText(text: tr("reportPreview.action.hint"), dim: true)
            }
            // .notif-page: 16 at the sides, 48 at the foot; a page over the header and nav, so no nav clearance.
            .padding(.horizontal, 16).padding(.bottom, 48)
        }
        .background(c.cream)
    }

    /// .report-options: an outlined box with a checkbox per sensitive section.
    private var options: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(tr("dataTab.pdf.sensitiveTitle")).font(.dashtan(DashtanDimens.fsSm, .medium)).foregroundStyle(c.text).padding(.bottom, 4)
            ForEach(reportOptions(drspEnabled: vault.drspEnabled == true, include: vault.reportInclude), id: \.key) { opt in
                let on = vault.reportInclude.contains(opt.key)
                Button { setInclude(opt.key, !on) } label: {
                    HStack(spacing: 8) {
                        ZStack {
                            RoundedRectangle(cornerRadius: 4).fill(on ? c.signal : .clear)
                            RoundedRectangle(cornerRadius: 4).stroke(on ? c.signal : c.textDim, lineWidth: 1.5)
                            if on { DIcon(name: "check", size: 12).foregroundStyle(.white) }
                        }
                        .frame(width: 18, height: 18)
                        Text(tr(opt.labelKey)).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text)
                        Spacer(minLength: 0)
                    }
                    .frame(minHeight: 44).contentShape(Rectangle())
                }
                .buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
            }
            Text(tr("dataTab.pdf.defaultNote")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).cssLine(DashtanDimens.fsSm, 1.7)
                .fixedSize(horizontal: false, vertical: true).padding(.top, 4)
        }
        .padding(.horizontal, 12).padding(.vertical, 10).frame(maxWidth: .infinity, alignment: .leading)
        .overlay(RoundedRectangle(cornerRadius: DashtanDimens.rSm).stroke(c.line, lineWidth: 1))
    }

    /// Turning DRSP off also clears the daily grid that hangs off it.
    private func setInclude(_ key: String, _ on: Bool) {
        var next = vault
        if on { next.reportInclude.insert(key) } else {
            next.reportInclude.remove(key)
            if key == "drsp" { next.reportInclude.remove("drspDetail") }
        }
        navigationState.updateVaultState(next)
    }

    private func printReport(_ blocks: [ReportModel.Block]) {
        #if canImport(UIKit)
        let rtl = ["fa", "ar", "ur", "ps"].contains(I18n.locale.split(separator: "-").first.map(String.init) ?? "")
        let pdf = ReportPdf(rtl: rtl).render(blocks)
        let info = UIPrintInfo(dictionary: nil)
        info.outputType = .general
        info.jobName = "dashtan-report-\(DateCore.todayISO())"
        let controller = UIPrintInteractionController.shared
        controller.printInfo = info
        controller.printingItem = pdf
        _ = controller.present(animated: true)
        #endif
    }
}

/// index.css .med-report: the paper's own inks, fixed whatever the app theme.
private enum Paper {
    static let sheet = Color.white, ink = Color.black
    static let dim = Color(red: 0x55 / 255, green: 0x55 / 255, blue: 0x55 / 255)
    static let border = Color(red: 0xCC / 255, green: 0xCC / 255, blue: 0xCC / 255)
    static let rule = Color(red: 0xEE / 255, green: 0xEE / 255, blue: 0xEE / 255)
    static let headRule = Color(red: 0x99 / 255, green: 0x99 / 255, blue: 0x99 / 255)
    static let zebra = Color(red: 0xFA / 255, green: 0xFA / 255, blue: 0xF8 / 255)
    static let alertBorder = Color(red: 0xCC / 255, green: 0x77 / 255, blue: 0x77 / 255)
    static let alertFill = Color(red: 1, green: 0xF9 / 255, blue: 0xF9 / 255)
    static let accent = Color(red: 0xD9 / 255, green: 0x44 / 255, blue: 0x2B / 255)
}

/// The report on paper: the same blocks the PDF lays out. Every table column stays on the page (MedTableLayout).
private struct ReportBlocksView: View {
    let blocks: [ReportModel.Block]

    var body: some View {
        ForEach(blocks.indices, id: \.self) { i in block(i) }
    }

    private func card<V: View>(@ViewBuilder _ content: () -> V) -> some View {
        content().padding(.horizontal, 6).padding(.vertical, 8).frame(maxWidth: .infinity, alignment: .leading)
            .overlay(RoundedRectangle(cornerRadius: 6).stroke(Paper.border, lineWidth: 1)).padding(.bottom, 24)
    }

    @ViewBuilder private func block(_ i: Int) -> some View {
        switch blocks[i] {
        case .title(let s): Text(s).font(.dashtan(22, .medium)).foregroundStyle(Paper.ink).fixedSize(horizontal: false, vertical: true)
        case .meta(let s):
            Text(s).font(.dashtan(11)).foregroundStyle(Paper.dim).padding(.top, 6).fixedSize(horizontal: false, vertical: true)
            // .med-header ends in a heavy rule under the last meta line.
            if i + 1 >= blocks.count || !isMeta(blocks[i + 1]) { Paper.ink.frame(height: 2).padding(.top, 12).padding(.bottom, 24) }
        case .note(let s): Text(s).font(.dashtan(11)).foregroundStyle(Paper.dim).cssLine(11, 1.7).fixedSize(horizontal: false, vertical: true).padding(.bottom, 12)
        case .heading(let s): Text(s).font(.dashtan(15, .medium)).foregroundStyle(Paper.ink).fixedSize(horizontal: false, vertical: true).padding(.bottom, 10)
        case .subheading(let s): Text(s).font(.dashtan(13, .bold)).foregroundStyle(Paper.ink).padding(.bottom, 6)
        case .alert(let s):
            Text(s).font(.dashtan(12)).foregroundStyle(Paper.ink).cssLine(12, 1.8).fixedSize(horizontal: false, vertical: true)
                .padding(.horizontal, 12).padding(.vertical, 10).frame(maxWidth: .infinity, alignment: .leading)
                .background(Paper.alertFill, in: RoundedRectangle(cornerRadius: 6))
                .overlay(RoundedRectangle(cornerRadius: 6).stroke(Paper.alertBorder, lineWidth: 1)).padding(.bottom, 24)
        case .chart(let chart): card { AnalysisBbtChart(chart: chart, ink: ChartInk(accent: Paper.accent, dim: Paper.dim, rule: Paper.border)) }
        case .stats(let items): stats(items)
        case .table(let head, let rows, let phases, let marks): card { table(head, rows, phases: phases, marks: marks) }
        case .legend(let items): legend(items)
        }
    }

    private func isMeta(_ b: ReportModel.Block) -> Bool { if case .meta = b { return true }; return false }

    /// .med-grid: two bordered boxes a row (aeede39, a deliberate product decision: no label or number is split), 10 apart, value over
    /// label, 10/8 padding.
    private func stats(_ items: [ReportModel.Stat]) -> some View {
        let rows = stride(from: 0, to: items.count, by: 2).map { Array(items[$0..<min($0 + 2, items.count)]) }
        return VStack(spacing: 10) {
            ForEach(rows.indices, id: \.self) { r in
                HStack(alignment: .top, spacing: 10) {
                    ForEach(rows[r].indices, id: \.self) { k in
                        let it = rows[r][k]
                        VStack(spacing: 4) {
                            // A worded value («نوسان شدید (Irregular)») steps down so its Latin word is not split mid-word.
                            Text(it.value).font(.dashtan(it.value.count > 8 ? 14 : 18, .medium)).foregroundStyle(Paper.ink)
                            Text(it.label).font(.dashtan(10)).foregroundStyle(Paper.dim)
                        }
                        .multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
                        .frame(maxWidth: .infinity, maxHeight: .infinity).padding(.vertical, 10).padding(.horizontal, 8)
                        .overlay(RoundedRectangle(cornerRadius: 6).stroke(Paper.border, lineWidth: 1))
                    }
                    ForEach(0..<(2 - rows[r].count), id: \.self) { _ in Color.clear.frame(maxWidth: .infinity) }
                }
                .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(.bottom, 24)
    }

    /// `a[i]`, or nil when `a` is nil or too short.
    private static func cell<T>(_ a: [T]?, _ i: Int) -> T? { guard let a, a.indices.contains(i) else { return nil }; return a[i] }

    /// DrspLegend: a swatch per window, then the scale line.
    private func legend(_ items: [ReportModel.LegendItem]) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            ForEach(items, id: \.text) { item in
                HStack(spacing: 6) {
                    if let fill = ReportModel.DrspPaper.fill(item.phase) {
                        RoundedRectangle(cornerRadius: 2).fill(Color.hex(fill)).frame(width: 12, height: 12)
                            .overlay(RoundedRectangle(cornerRadius: 2).stroke(Paper.rule, lineWidth: 1))
                    }
                    Text(item.text).font(.dashtan(11)).foregroundStyle(Paper.dim).fixedSize(horizontal: false, vertical: true)
                }
            }
        }
        .padding(.bottom, 12)
    }

    /// .med-table: every cell centred with 8pt padding, a 1pt #EEE rule under each row, a 2pt #999 rule under
    /// the head, even body rows on #FAFAF8. The DRSP grid adds a fill per column (its phase) and a mark per cell
    /// (bold and/or tinted), DrspReportGrid's classes. Columns are sized as a browser sizes an auto table
    /// (MedTableLayout), so a wide table wraps its cells instead of scrolling sideways. A table whose words alone
    /// are wider than the paper (the pain log's ten columns on a phone) scrolls sideways ON ITS OWN, inside
    /// MedTableScroller: until 2026-12-03 it widened the whole page, and every line of the report, its
    /// options and its export hint were cut off at both edges (the iOS parity audit, row S1).
    private func table(_ head: [String], _ rows: [[String]], phases: [String?]? = nil, marks: [[String?]]? = nil) -> some View {
        let all = [head] + rows
        let cols = head.count
        return MedTableScroller(columns: cols) {
            ForEach(0..<(all.count * cols), id: \.self) { i in
                let r = i / cols, col = i % cols
                let mark: String? = r > 0 ? Self.cell(marks.flatMap { Self.cell($0, r - 1) }, col) ?? nil : nil
                let fill = ReportModel.DrspPaper.fill(Self.cell(phases, col) ?? nil)
                MedCell(text: Self.cell(all[r], col) ?? "", isHead: r == 0, bold: r == 0 || ReportModel.DrspPaper.bold(mark),
                        ink: ReportModel.DrspPaper.ink(mark).map { Color.hex($0) } ?? Paper.ink,
                        fill: fill.map { Color.hex($0) } ?? (r > 0 && r % 2 == 0 ? Paper.zebra : .clear))
            }
        }
    }
}

/// The paper's width, measured outside the horizontal scroller (whose own proposal is unbounded).
private final class MeasuredWidth: ObservableObject { @Published var value: CGFloat = 0 }

/// A table that keeps to the paper: laid out at the paper's width (cells wrap, as `width:100%` does), and only
/// when its longest words cannot fit, wider than the paper inside its own sideways scroll, so nothing around it
/// moves. Starts at the reading edge in either direction (the scroll view follows the layout direction).
private struct MedTableScroller<Cells: View>: View {
    let columns: Int
    @ViewBuilder let cells: () -> Cells
    @StateObject private var paper = MeasuredWidth()

    var body: some View {
        ScrollView(.horizontal, showsIndicators: true) {
            MedTableLayout(columns: columns, width: paper.value > 0 ? paper.value : nil) { cells() }
        }
        .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
        .frame(maxWidth: .infinity)
        .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { MeasuredWrite.store($0, paper, \.value) }
    }
}

/// One .med-table cell. It fills the width and row height MedTableLayout gives it, so the fill and the rule
/// span the cell; it reports its longest word (MedMinWidth) so the layout never squeezes a column below it.
private struct MedCell: View {
    let text: String
    let isHead: Bool
    let bold: Bool
    let ink: Color
    let fill: Color

    var body: some View {
        Text(text).font(.dashtan(MedTableLayout.fontSize, bold ? .bold : .regular)).foregroundStyle(ink)
            .multilineTextAlignment(.center).fixedSize(horizontal: false, vertical: true)
            .padding(MedTableLayout.cellPad).frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(fill)
            .overlay(alignment: .bottom) { (isHead ? Paper.headRule : Paper.rule).frame(height: isHead ? 2 : 1) }
            .layoutValue(key: MedMinWidth.self, value: MedTableLayout.longestWord(text, bold: bold) + 2 * MedTableLayout.cellPad)
    }
}

/// A cell's minimum width: its longest word plus padding.
private struct MedMinWidth: LayoutValueKey { static let defaultValue: CGFloat = 0 }

/// .med-table's `width:100%` auto layout over `columns` cells a row (row-major subviews): AutoTableColumns
/// picks the widths, each row is as tall as its tallest cell. Twin of MedTable in ReportControls.kt.
private struct MedTableLayout: Layout {
    let columns: Int
    /// The paper's width when the table sits in a scroller (whose proposal is unbounded); nil: the proposal's.
    var width: CGFloat? = nil
    static let fontSize: CGFloat = 11
    static let cellPad: CGFloat = 8

    /// The widest whitespace-separated word of `text` at the cell's font, scaled for Dynamic Type as
    /// `Font.dashtan` is. Without UIKit (a Linux build) a word's characters count at the font size.
    static func longestWord(_ text: String, bold: Bool) -> CGFloat {
        let words = text.split(whereSeparator: { $0.isWhitespace })
        #if canImport(UIKit)
        let base = UIFont(name: bold ? "Vazirmatn-Bold" : "Vazirmatn-Regular", size: fontSize) ?? .systemFont(ofSize: fontSize, weight: bold ? .bold : .regular)
        let font = UIFontMetrics(forTextStyle: .body).scaledFont(for: base)
        return words.map { ceil((String($0) as NSString).size(withAttributes: [.font: font]).width) }.max() ?? 0
        #else
        return words.map { CGFloat($0.count) * fontSize }.max() ?? 0
        #endif
    }

    private func grid(_ width: CGFloat?, _ subviews: Subviews) -> (widths: [CGFloat], heights: [CGFloat]) {
        guard columns > 0, !subviews.isEmpty else { return ([], []) }
        let rows = subviews.count / columns
        func column(_ c: Int, _ measure: (LayoutSubview) -> CGFloat) -> Int {
            Int(ceil((0..<rows).map { measure(subviews[$0 * columns + c]) }.max() ?? 0))
        }
        let minW = (0..<columns).map { c in column(c) { $0[MedMinWidth.self] } }
        let maxW = (0..<columns).map { c in max(minW[c], column(c) { $0.sizeThatFits(.unspecified).width }) }
        let available = width.map { Int($0.rounded(.down)) } ?? maxW.reduce(0, +)
        let widths = AutoTableColumns(min: minW, max: maxW).widths(available: available).map { CGFloat($0) }
        let heights = (0..<rows).map { r in
            (0..<columns).map { c in subviews[r * columns + c].sizeThatFits(ProposedViewSize(width: widths[c], height: nil)).height }.max() ?? 0
        }
        return (widths, heights)
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let g = grid(width ?? proposal.width, subviews)
        return CGSize(width: g.widths.reduce(0, +), height: g.heights.reduce(0, +))
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let g = grid(bounds.width, subviews)
        var y = bounds.minY
        for (r, h) in g.heights.enumerated() {
            var x = bounds.minX
            for (c, w) in g.widths.enumerated() {
                subviews[r * columns + c].place(at: CGPoint(x: x, y: y), anchor: .topLeading, proposal: ProposedViewSize(width: w, height: h))
                x += w
            }
            y += h
        }
    }
}

#if canImport(UIKit)
/// Lays `ReportModel`'s blocks out as an A4 PDF (the PWA prints the same report through the browser).
/// Black on white, right-to-left for an RTL locale; tables break between rows, never inside one; a chart
/// is a polyline in a box with its dashed reference line. Nothing here decides WHAT the report says.
/// Twin of ReportPdf.kt.
struct ReportPdf {
    let rtl: Bool
    private let page = CGRect(x: 0, y: 0, width: 595, height: 842)
    private let margin: CGFloat = 36
    private var width: CGFloat { page.width - 2 * margin }

    private func attrs(_ size: CGFloat, bold: Bool = false, grey: Bool = false) -> [NSAttributedString.Key: Any] {
        let p = NSMutableParagraphStyle()
        p.alignment = rtl ? .right : .left
        p.baseWritingDirection = rtl ? .rightToLeft : .leftToRight
        p.lineSpacing = 2
        let font = UIFont(name: bold ? "Vazirmatn-Bold" : "Vazirmatn-Regular", size: size) ?? .systemFont(ofSize: size, weight: bold ? .bold : .regular)
        return [.font: font, .foregroundColor: grey ? UIColor.darkGray : UIColor.black, .paragraphStyle: p]
    }

    /// The renderer's drawing position; a class so the block helpers can advance it.
    private final class Cursor { var y: CGFloat = 0 }

    func render(_ blocks: [ReportModel.Block]) -> Data {
        UIGraphicsPDFRenderer(bounds: page).pdfData { ctx in
            let cur = Cursor()
            func newPage() { ctx.beginPage(); cur.y = margin }
            func ensure(_ h: CGFloat) { if cur.y + h > page.height - margin { newPage() } }
            func height(_ s: NSAttributedString, _ w: CGFloat) -> CGFloat {
                ceil(s.boundingRect(with: CGSize(width: w, height: .greatestFiniteMagnitude), options: [.usesLineFragmentOrigin], context: nil).height)
            }
            func text(_ s: String, _ a: [NSAttributedString.Key: Any], gap: CGFloat) {
                let str = NSAttributedString(string: s, attributes: a)
                let h = height(str, width)
                ensure(h)
                str.draw(with: CGRect(x: margin, y: cur.y, width: width, height: h), options: [.usesLineFragmentOrigin], context: nil)
                cur.y += h + gap
            }
            func table(_ rows: [[String]], headRows: Int, size: CGFloat) {
                let cols = rows.map(\.count).max() ?? 0
                guard cols > 0 else { return }
                let colW = width / CGFloat(cols)
                for (r, row) in rows.enumerated() {
                    let a = attrs(size, bold: r < headRows)
                    let cells = row.map { NSAttributedString(string: $0, attributes: a) }
                    let h = (cells.map { height($0, colW - 6) }.max() ?? 0) + 6
                    ensure(h)
                    for (i, cell) in cells.enumerated() {
                        let x = rtl ? margin + width - CGFloat(i + 1) * colW : margin + CGFloat(i) * colW
                        cell.draw(with: CGRect(x: x + 3, y: cur.y + 3, width: colW - 6, height: h), options: [.usesLineFragmentOrigin], context: nil)
                    }
                    let line = UIBezierPath()
                    line.move(to: CGPoint(x: margin, y: cur.y + h)); line.addLine(to: CGPoint(x: margin + width, y: cur.y + h))
                    UIColor(white: 0.78, alpha: 1).setStroke(); line.lineWidth = 0.6; line.stroke()
                    cur.y += h
                }
                cur.y += 6
            }
            func chart(_ c: ReportModel.Chart) {
                let h: CGFloat = 120
                ensure(h + 24)
                let box = CGRect(x: margin, y: cur.y, width: width, height: h)
                UIColor(white: 0.78, alpha: 1).setStroke()
                UIBezierPath(rect: box).stroke()
                let maxDay = max(c.points.map(\.day).max() ?? 14, 14)
                func px(_ day: Int) -> CGFloat { box.minX + 8 + CGFloat(day - 1) / CGFloat(maxDay - 1) * (box.width - 16) }
                func py(_ v: Double) -> CGFloat { box.minY + 8 + CGFloat((c.high - v) / (c.high - c.low)) * (box.height - 16) }
                if let ref = c.line {
                    let dash = UIBezierPath()
                    dash.move(to: CGPoint(x: box.minX, y: py(ref))); dash.addLine(to: CGPoint(x: box.maxX, y: py(ref)))
                    dash.setLineDash([4, 3], count: 2, phase: 0); dash.lineWidth = 0.8
                    UIColor.gray.setStroke(); dash.stroke()
                }
                let path = UIBezierPath()
                for (i, p) in c.points.enumerated() {
                    let pt = CGPoint(x: px(p.day), y: py(p.value))
                    if i == 0 { path.move(to: pt) } else { path.addLine(to: pt) }
                }
                UIColor.black.setStroke(); path.lineWidth = 1.2; path.stroke()
                UIColor.black.setFill()
                for p in c.points { UIBezierPath(ovalIn: CGRect(x: px(p.day) - 1.8, y: py(p.value) - 1.8, width: 3.6, height: 3.6)).fill() }
                cur.y += h + 4
                text(c.label, attrs(7.5, grey: true), gap: 8)
            }

            newPage()
            for b in blocks {
                switch b {
                case .title(let s): text(s, attrs(16, bold: true), gap: 4)
                case .meta(let s): text(s, attrs(9, grey: true), gap: 2)
                case .heading(let s): cur.y += 8; text(s, attrs(11, bold: true), gap: 4)
                case .subheading(let s): text(s, attrs(9.5, bold: true), gap: 3)
                case .note(let s): text(s, attrs(8, grey: true), gap: 6)
                case .alert(let s): cur.y += 4; text(s, attrs(9, bold: true), gap: 8)
                // Two to a row, as the printed `.med-grid` (aeede39): one line per label and value.
                case .stats(let items):
                    for pair in stride(from: 0, to: items.count, by: 2).map({ Array(items[$0..<min($0 + 2, items.count)]) }) {
                        table([pair.map(\.label), pair.map(\.value)], headRows: 1, size: 9)
                    }
                case .table(let head, let rows, _, _): table([head] + rows, headRows: 1, size: 7.5)
                case .chart(let c): chart(c)
                case .legend(let items): for item in items { text(item.text, attrs(8, grey: true), gap: 2) }
                }
            }
        }
    }
}
#endif
