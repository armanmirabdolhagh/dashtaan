import SwiftUI

@MainActor private final class SymptomContextState: ObservableObject { @Published var expanded = false }

/// components.jsx SymptomContextCard: "is this normal?" for the symptom she logged, with the "when to see a
/// doctor" line behind «بیشتر», and under it the Iranian help lines for low mood and anxiety. The words are
/// the PWA's keys, unchanged. Twin of `SymptomContextCard` in android-native's DaySheet.kt.
struct SymptomContextCard: View {
    let sid: String
    let context: Catalog.SymptomContext
    let name: String?
    @StateObject private var s = SymptomContextState()
    @Environment(\.dashtanColors) private var c

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 8) {
                DIcon(name: "context_question", size: 14).foregroundStyle(c.textDim)
                Text(name.map { tr("symptomContextCard.header.namedQuestion", ["name": $0]) } ?? tr("symptomContextCard.header.question"))
                    .font(.dashtan(12, .medium)).foregroundStyle(c.text).frame(maxWidth: .infinity, alignment: .leading)
                Button(tr(s.expanded ? "symptomContextCard.toggle.less" : "symptomContextCard.toggle.more")) { s.expanded.toggle() }
                    .font(.dashtan(11)).foregroundStyle(c.signal).buttonStyle(.plain).frame(minHeight: 44)
            }
            Text(tr(context.normalKey)).font(.dashtan(12)).foregroundStyle(c.textDim).padding(.top, 6)
            if s.expanded {
                Divider().overlay(c.line).padding(.top, 8)
                (Text(tr("symptomContextCard.seeDoctor.label")).bold() + Text(" " + tr(context.seeDoctorKey)))
                    .font(.dashtan(12)).foregroundStyle(c.signalText).padding(.top, 8)
                if CrisisLineData.symptoms.contains(sid) { CrisisLinesView().padding(.top, 10) }
            }
        }
        .padding(.horizontal, 13).padding(.vertical, 11)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(c.surface2, in: RoundedRectangle(cornerRadius: 8))
        .overlay(RoundedRectangle(cornerRadius: 8).stroke(c.line, lineWidth: 1))
        .padding(.top, 10)
    }
}
