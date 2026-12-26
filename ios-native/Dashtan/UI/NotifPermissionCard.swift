import SwiftUI

/// src/NotifPermissionCard.jsx (`.notif-ask`, 2026-12-25): what reminders are for, before iOS's own dialog.
/// --surface-2, a --line edge, --r-md, 16 inside; the title --fs-md bold with the bell, the body --fs-sm at 1.9,
/// then «روشن کن» and «فعلاً نه» side by side, each at least 44 tall. Twin of Android's NotifPermissionCard.kt.
struct NotifPermissionCard: View {
    let onAllow: () -> Void
    let onLater: () -> Void
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: DashtanDimens.rMd)
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 8) {
                DIcon(name: "notification", size: 20).foregroundStyle(c.text).accessibilityHidden(true)
                Text(tr("notifAsk.card.title")).font(.dashtan(DashtanDimens.fsMd, .bold)).foregroundStyle(c.text)
                    .fixedSize(horizontal: false, vertical: true)
            }
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(.isHeader)
            Text(tr("notifAsk.card.body")).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text)
                .cssLine(DashtanDimens.fsSm, 1.9).fixedSize(horizontal: false, vertical: true)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.top, 8).padding(.bottom, 14)
            HStack(spacing: 8) {
                PwaButton(label: tr("notifAsk.card.allow"), icon: nil, kind: .signal, action: onAllow)
                PwaButton(label: tr("notifAsk.card.later"), icon: nil, kind: .ghost, action: onLater)
            }
        }
        .padding(17)
        .background(c.surface2, in: shape)
        .overlay(shape.stroke(c.line, lineWidth: 1))
        .padding(.bottom, 14)
    }
}
