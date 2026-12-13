import SwiftUI
#if canImport(UIKit)
import UIKit
#endif

/*
 * The breast self-check guide's pieces, ported from index.css one rule each: the step cards and their
 * numbered badges, and the illustration box. Twin of android-native's BreastCheckControls.kt.
 */

/// `.bc-steps`: the numbered steps, 24pt below what precedes them, 14pt apart.
struct BcSteps<Content: View>: View {
    @ViewBuilder let content: () -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: 14) { content() }.padding(.top, 24)
    }
}

/// `.bc-step`: one step as its own card (surface, 1px line, card corners, 18pt padding: 19 here, as CSS counts the
/// border inside), the `.bc-step-head` (badge then `.bc-h` title at 1.6, 10pt apart, 8pt above the text), then
/// `.bc-p`, then `figures`.
struct BcStep<Figures: View>: View {
    let number: Int
    let title: String
    let text: String
    @ViewBuilder let figures: () -> Figures
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: DashtanDimens.rCard)
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 10) {
                BcStepNum(number: number)
                Text(title).font(.dashtan(DashtanDimens.fsMd, .bold)).foregroundStyle(c.text).cssLine(DashtanDimens.fsMd, 1.6)
                    .fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader)
            }
            .padding(.bottom, 8)
            BcText(text: text)
            figures()
        }
        .padding(19).frame(maxWidth: .infinity, alignment: .leading)
        .background(c.surface, in: shape)
        .overlay(shape.stroke(c.line, lineWidth: 1))
    }
}

/// `.bc-step-num`: a 28pt signal disc, the step's number in white (fs-sm 700) in her digits. Not spoken (aria-hidden).
struct BcStepNum: View {
    let number: Int
    @Environment(\.dashtanColors) private var c

    var body: some View {
        Text(LocaleDigits.toLocaleDigits(String(number), locale: I18n.locale))
            .font(.dashtan(DashtanDimens.fsSm, .bold)).foregroundStyle(.white)
            .frame(width: 28, height: 28).background(c.signal, in: Circle())
            .accessibilityHidden(true)
    }
}

/// `.bc-illustration`: the PWA's drawing (Resources/breastcheck/<name>-<lang>-<theme>.webp, made by
/// scripts/native-breastcheck-illustrations.mjs) in a surface-2 box (14pt padding, md corners, 14pt above),
/// with `.bc-illustration-caption` under it (fs-xs dim, centred). Spoken once, as its caption. Draws nothing
/// when the file is missing. The caller leaves it out under decoy.
struct BcIllustration: View {
    let name: String
    let caption: String
    @Environment(\.dashtanColors) private var c

    var body: some View {
        #if canImport(UIKit)
        let file = BreastCheckModel.illustrationName(name, locale: I18n.locale, dark: c.isDark)
        if let url = Bundle.main.url(forResource: file, withExtension: "webp", subdirectory: "breastcheck"),
           let img = UIImage(contentsOfFile: url.path) {
            VStack(spacing: 8) {
                Image(uiImage: img).resizable().scaledToFit().frame(maxWidth: .infinity)
                Text(caption).font(.dashtan(DashtanDimens.fsXs)).foregroundStyle(c.textDim).multilineTextAlignment(.center)
                    .cssLine(DashtanDimens.fsXs, 1.6).fixedSize(horizontal: false, vertical: true)
            }
            .padding(14).frame(maxWidth: .infinity)
            .background(c.surface2, in: RoundedRectangle(cornerRadius: DashtanDimens.rMd))
            .accessibilityElement(children: .ignore).accessibilityLabel(caption).accessibilityAddTraits(.isImage)
            .padding(.top, 14).padding(.bottom, 4)
        }
        #endif
    }
}

/*
 * The page around the guide (99fb433), ported from the same index.css block: before this the page used the generic
 * page pieces (12pt text, 16pt cards, the settings switch), so every line wrapped differently from the PWA and the
 * reminder had no rule above it. The page stacks these with no uniform gap: each carries its own CSS margins.
 */

/// `.notif-tab .notif-page-title`: --fs-lg, weight 800, -.3pt, the icon 18pt with 6pt after it; 8 above, 18 below.
struct BcTitle: View {
    let text: String
    @Environment(\.dashtanColors) private var c

    var body: some View {
        HStack(spacing: 6) {
            DIcon(name: "self_check", size: 18).foregroundStyle(c.signalText)
            Text(text).font(.dashtan(DashtanDimens.fsLg, .heavy)).tracking(-0.3).foregroundStyle(c.text)
                .accessibilityAddTraits(.isHeader)
        }
        .padding(.top, 8).padding(.bottom, 18).padding(.horizontal, 2)
    }
}

/// `.bc-intro` / `.bc-p`: --fs-base at 1.9. `dim` is `.bc-p-dim` (--fs-sm, 1.8, dim).
struct BcText: View {
    let text: String
    var dim = false
    @Environment(\.dashtanColors) private var c

    var body: some View {
        Text(text).font(.dashtan(dim ? DashtanDimens.fsSm : DashtanDimens.fsBase)).foregroundStyle(dim ? c.textDim : c.text)
            .cssLine(dim ? DashtanDimens.fsSm : DashtanDimens.fsBase, dim ? 1.8 : 1.9)
            .fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// `.bc-h`: --fs-md, 700, 1.6, 8pt below.
struct BcHeading: View {
    let text: String
    @Environment(\.dashtanColors) private var c

    var body: some View {
        Text(text).font(.dashtan(DashtanDimens.fsMd, .bold)).foregroundStyle(c.text).cssLine(DashtanDimens.fsMd, 1.6)
            .fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader).padding(.bottom, 8)
    }
}

/// `.bc-section`: 28pt above, 2pt in from each side. Right after a `.bc-card` the card's 16pt bottom margin collapses
/// into these 28 in CSS, which SwiftUI does not do: pass `afterCard` there.
struct BcSection<Content: View>: View {
    var afterCard = false
    @ViewBuilder let content: () -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: 0, content: content)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.top, afterCard ? 12 : 28).padding(.horizontal, 2)
    }
}

/// `.bc-card`: --surface, 1pt --line, card corners, 20pt padding (21 here: CSS counts the border inside), 16pt below.
/// `due` is `.bc-status[data-state="due"]` (--signal-soft with a --signal-line edge); `soft` is `.bc-next` /
/// `.bc-card-soft` (--surface-2, no edge).
struct BcCard<Content: View>: View {
    var due = false
    var soft = false
    @ViewBuilder let content: () -> Content
    @Environment(\.dashtanColors) private var c

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: DashtanDimens.rCard)
        VStack(alignment: .leading, spacing: 0, content: content)
            .padding(21).frame(maxWidth: .infinity, alignment: .leading)
            .background(due ? c.signalSoft : soft ? c.surface2 : c.surface, in: shape)
            .overlay(shape.stroke(due ? c.signalLine : soft ? Color.clear : c.line, lineWidth: 1))
            .padding(.bottom, 16)
    }
}

/// `.bc-status-line` (--fs-md, 700, 1.7) and `.bc-status-sub` (--fs-sm, dim, 1.7, 4pt above).
struct BcStatus: View {
    let line: String
    let sub: String?
    @Environment(\.dashtanColors) private var c

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(line).font(.dashtan(DashtanDimens.fsMd, .bold)).foregroundStyle(c.text).cssLine(DashtanDimens.fsMd, 1.7)
                .fixedSize(horizontal: false, vertical: true)
            if let sub {
                Text(sub).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).cssLine(DashtanDimens.fsSm, 1.7)
                    .fixedSize(horizontal: false, vertical: true).padding(.top, 4)
            }
        }
    }
}

/// `.bc-reminder.notif-row`: a 1pt --line rule 18pt below the actions, 14pt above the row, nothing under it. The label
/// is `.notif-label` (--fs-base 500), the text `.notif-desc` (--fs-sm, dim, 1.5, 2pt above), the switch the shared
/// `.toggle`.
struct BcReminderRow: View {
    let label: String
    let desc: String
    let on: Bool
    let onChange: (Bool) -> Void
    @Environment(\.dashtanColors) private var c

    var body: some View {
        VStack(spacing: 0) {
            Rectangle().fill(c.line).frame(height: 1)
            Button { onChange(!on) } label: {
                HStack(spacing: 12) {
                    VStack(alignment: .leading, spacing: 0) {
                        Text(label).font(.dashtan(DashtanDimens.fsBase, .medium)).foregroundStyle(c.text)
                        Text(desc).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).cssLine(DashtanDimens.fsSm, 1.5)
                            .fixedSize(horizontal: false, vertical: true).padding(.top, 2)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    CssToggle(on: on, label: label, onChange: onChange)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain).accessibilityLabel(label)
            .padding(.top, 14)
        }
        .padding(.top, 18)
    }
}

/// `.bc-list`: --fs-base at 1.9, 20pt in at the start, 4pt between items, 10pt below; `signs` marks them --signal.
struct BcList: View {
    let points: [String]
    var signs = false
    @Environment(\.dashtanColors) private var c

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            ForEach(points, id: \.self) { p in
                HStack(alignment: .top, spacing: 0) {
                    Text("•").font(.dashtan(DashtanDimens.fsBase)).foregroundStyle(signs ? c.signal : c.text)
                        .cssLine(DashtanDimens.fsBase, 1.9).frame(width: 20).accessibilityHidden(true)
                    Text(p).font(.dashtan(DashtanDimens.fsBase)).foregroundStyle(c.text).cssLine(DashtanDimens.fsBase, 1.9)
                        .fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
                }
            }
        }
        .padding(.bottom, 10)
    }
}

/// `.bc-rule`: --surface-2, md corners, 12/14 padding, --fs-sm at 1.8, 6pt above.
struct BcRule: View {
    let text: String
    @Environment(\.dashtanColors) private var c

    var body: some View {
        Text(text).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.text).cssLine(DashtanDimens.fsSm, 1.8)
            .fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 14).padding(.vertical, 12)
            .background(c.surface2, in: RoundedRectangle(cornerRadius: DashtanDimens.rMd))
            .padding(.top, 6)
    }
}

/// `.bc-tip`: --fs-sm, dim, 1.8, 12pt above, 4pt in from each side.
struct BcTip: View {
    let text: String
    @Environment(\.dashtanColors) private var c

    var body: some View {
        Text(text).font(.dashtan(DashtanDimens.fsSm)).foregroundStyle(c.textDim).cssLine(DashtanDimens.fsSm, 1.8)
            .fixedSize(horizontal: false, vertical: true).frame(maxWidth: .infinity, alignment: .leading)
            .padding(.top, 12).padding(.horizontal, 4)
    }
}
