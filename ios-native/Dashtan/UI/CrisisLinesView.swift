import SwiftUI

/// .crisis-lines (components.jsx CrisisLines): the header, then each number (a 44pt tap target that opens
/// the dialler) beside what it is for. Model: CrisisLineData. Twin of `CrisisLines()` in CrisisLines.kt.
struct CrisisLinesView: View {
    @Environment(\.dashtanColors) private var c
    @Environment(\.openURL) private var openURL

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            let shown = CrisisLineData.shown(I18n.locale)
            Text(tr(shown ? "crisisLines.header.title" : "crisisLines.generic.line")).font(.dashtan(12, .medium)).foregroundStyle(c.text)
            ForEach(shown ? CrisisLineData.lines : [], id: \.number) { line in
                HStack(spacing: 8) {
                    Button { if let u = CrisisLineData.dialURL(line) { openURL(u) } } label: {
                        Text(LocaleDigits.toLocaleDigits(line.number)).font(.dashtan(15, .semibold)).foregroundStyle(c.signalText)
                            .frame(minWidth: 56, minHeight: 44)
                    }
                    .buttonStyle(.plain)
                    Text(tr(line.descKey)).font(.dashtan(12)).foregroundStyle(c.textDim).frame(maxWidth: .infinity, alignment: .leading)
                }
            }
        }
        .padding(.horizontal, 13).padding(.vertical, 11)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(c.surface2, in: RoundedRectangle(cornerRadius: 8))
        .overlay(RoundedRectangle(cornerRadius: 8).stroke(c.line, lineWidth: 1))
    }
}
