import SwiftUI

/*
 * The doctor archive's list pieces, each a port of one index.css rule (DoctorPage.jsx), named after it.
 * Twin of android-native's ArchiveControls.kt:
 *   ArchiveListHead    .archive-list-head (+ its dim count)
 *   ArchiveSearch      .archive-search, .archive-search-icon, .archive-search-input, .archive-search-clear
 *   ArchiveDoctorCard  .archive-doctor-card, -avatar, -name, -badge, -meta, -phone-link, .archive-remove-btn
 *   ArchiveEmpty       .archive-empty
 */

/// --r-pill, the search field's corner.
private let archivePill: CGFloat = 20

/// .archive-list-head: a dim glyph, the label (--fs-base, 700), and, if given, a dim --fs-xs count after it.
struct ArchiveListHead: View {
    let icon: String
    let label: String
    var count: String? = nil
    @Environment(\.dashtanColors) private var c

    var body: some View {
        HStack(spacing: 6) {
            DIcon(name: icon, size: 16).foregroundStyle(c.textDim)
            Text(label).font(.dashtan(DashtanDimens.fsBase, .bold)).foregroundStyle(c.text).accessibilityAddTraits(.isHeader)
            if let count { Text(count).font(.dashtan(DashtanDimens.fsXs)).foregroundStyle(c.textDim).lineLimit(1).fixedSize() }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.top, 22).padding(.bottom, 12)
    }
}

/// .archive-search: a 48pt pill on --surface-2, borderless at rest; focused, it lifts to --surface with a
/// --signal border and a soft signal ring, and the leading glyph turns --signal-text. Its own 36pt round
/// clear button while there is text (the PWA's replaces WebKit's).
struct ArchiveSearch: View {
    @Binding var text: String
    let placeholder: String
    let clearAria: String
    @FocusState private var focused: Bool
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: archivePill)
        HStack(spacing: 0) {
            DIcon(name: "search", size: 18).foregroundStyle(focused ? c.signalText : c.textDim)
                .padding(.leading, 16).padding(.trailing, 12)
            TextField("", text: $text).fieldPlaceholder(placeholder, showing: text.isEmpty, color: c.textDim)
                .font(.dashtan(DashtanDimens.fsBase)).foregroundStyle(c.text).tint(c.signal)
                .focused($focused).submitLabel(.search).padding(.vertical, 12)
                .accessibilityLabel(placeholder)
            if text.isEmpty {
                Color.clear.frame(width: 48, height: 48)
            } else {
                Button { text = "" } label: {
                    DIcon(name: "close", size: 16).foregroundStyle(c.textDim).frame(width: 36, height: 36).contentShape(Circle())
                }
                .buttonStyle(.plain).accessibilityLabel(clearAria).padding(.trailing, 6)
            }
        }
        .frame(minHeight: 48)
        .background(focused ? c.surface : c.surface2, in: shape)
        .overlay(shape.stroke(focused ? c.signal : .clear, lineWidth: 1))
        // The focus ring: 3pt of signal at .22 just outside the field.
        .padding(3)
        .overlay(RoundedRectangle(cornerRadius: archivePill + 3).stroke(focused ? c.signal.opacity(0.22) : .clear, lineWidth: 3))
        .padding(.bottom, 14)
    }
}

/// One doctor as .archive-doctor-card shows her: the words already in the reader's language.
struct DoctorCard {
    let name: String
    /// «پیشنهادی» for a suggested entry, else nil.
    let badge: String?
    /// Each number as shown, and what to dial; joined by `phoneSeparator`.
    let phones: [(shown: String, dial: String)]
    let phoneSeparator: String
    let address: String
    let removeAria: String
}

/// .archive-doctor-card: --surface-2, --r-card corners, 16×18 padding, 12 below; the empty 52pt avatar ring
/// (1.5px --line-strong), then the name (--fs-base, 600) with its badge (--fs-xs, dim), then the meta lines
/// (--fs-sm, dim): a call glyph and the numbers (each left to right, each one dials), a pin glyph and the
/// address. The bin (.archive-remove-btn, 44pt, dim) closes the row.
struct ArchiveDoctorCard: View {
    let card: DoctorCard
    let onRemove: () -> Void
    @Environment(\.dashtanColors) private var c

    var body: some View {
        HStack(spacing: 12) {
            Circle().stroke(c.lineStrong, lineWidth: 1.5).frame(width: 52, height: 52).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 4) {
                nameLine
                if !card.phones.isEmpty { metaLine("call") { phones } }
                if !card.address.isEmpty { metaLine("location_pin") { metaText(card.address) } }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            Button(action: onRemove) {
                DIcon(name: "trash", size: 16).foregroundStyle(c.textDim).frame(width: 44, height: 44).contentShape(Circle())
            }
            .buttonStyle(.plain).accessibilityLabel(card.removeAria)
        }
        .padding(.horizontal, 18).padding(.vertical, 16)
        .background(c.surface2, in: RoundedRectangle(cornerRadius: DashtanDimens.rCard))
        .padding(.bottom, 12)
    }

    /// The name, then its badge in the same line of text so it wraps with the name.
    private var nameLine: some View {
        var t = Text(card.name).font(.dashtan(DashtanDimens.fsBase, .semibold)).foregroundStyle(c.text)
        if let badge = card.badge {
            t = t + Text(" ") + Text(badge).font(.dashtan(DashtanDimens.fsXs)).foregroundStyle(c.textDim)
        }
        return t.fixedSize(horizontal: false, vertical: true)
    }

    /// The numbers run in her direction as a list; each one reads left to right (dir="ltr" on its link).
    private var phones: some View {
        HStack(spacing: 0) {
            ForEach(Array(card.phones.enumerated()), id: \.offset) { i, part in
                if i > 0 { metaText(card.phoneSeparator) }
                if let url = URL(string: "tel:\(part.dial)") {
                    Link(destination: url) { metaText(part.shown) }.environment(\.layoutDirection, .leftToRight)
                } else {
                    metaText(part.shown)
                }
            }
        }
    }

    /// One .archive-doctor-meta line: a 12pt glyph 4pt before its text, the glyph on the text's first line.
    private func metaLine<V: View>(_ icon: String, @ViewBuilder _ text: () -> V) -> some View {
        HStack(alignment: .top, spacing: 4) {
            DIcon(name: icon, size: 12).foregroundStyle(c.textDim).padding(.top, 5)
            text()
        }
    }

    private func metaText(_ s: String) -> some View {
        Text(s).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).cssLine(DashtanDimens.fsSm, 1.8).fixedSize(horizontal: false, vertical: true)
    }
}

/// .archive-empty: a centred dim --fs-sm line with 24×8 padding.
struct ArchiveEmpty: View {
    let text: String
    @Environment(\.dashtanColors) private var c

    var body: some View {
        Text(text).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).multilineTextAlignment(.center)
            .frame(maxWidth: .infinity).padding(.horizontal, 8).padding(.vertical, 24)
    }
}
