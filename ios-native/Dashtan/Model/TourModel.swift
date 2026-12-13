import Foundation

/// The guided tour (SpotlightTour.jsx + HelpGuideModal.jsx HELP_SCREENS, keys in catalogs.json
/// `helpScreens`). As App.jsx has it: the header `?` opens the tour of the screen on show; the Calendar
/// tour opens BY ITSELF exactly once, right after onboarding finishes in this session, on the Calendar
/// tab, never under decoy, never while locked, never once `seenTours` holds "calendar"; a step with no
/// highlighted target is a centred card (SpotlightTour's isFallback). Twin of TourModel.kt.
public enum TourModel {
    /// App.jsx openHelpGuide: the tab ids that have a tour of their own; anything else is the Calendar's.
    public static func tabToScreen(_ tab: String) -> String {
        ["insights", "games", "data", "notifications", "settings"].contains(tab) ? tab : "calendar"
    }

    public struct AutoOpen: Sendable {
        public let firstTourPending: Bool, isDecoy: Bool, isLocked: Bool, tab: String, seenTours: Set<String>
        public init(firstTourPending: Bool, isDecoy: Bool, isLocked: Bool, tab: String, seenTours: Set<String>) {
            self.firstTourPending = firstTourPending; self.isDecoy = isDecoy; self.isLocked = isLocked; self.tab = tab; self.seenTours = seenTours
        }
    }

    /// App.jsx's first-run effect: ONE screen, ONE time.
    public static func shouldAutoOpenCalendar(_ s: AutoOpen) -> Bool {
        s.firstTourPending && !s.isDecoy && !s.isLocked && s.tab == "calendar" && !s.seenTours.contains("calendar")
    }

    /// The guides drawer (HelpGuideModal.jsx) opens on the tour's screen when it has a guide, else the Calendar's.
    public static func drawerScreen(_ id: String?, _ screens: [Catalog.HelpScreen]) -> Catalog.HelpScreen? {
        screens.first { $0.id == id } ?? screens.first { $0.id == "calendar" }
    }

    /// Where SpotlightTour puts its card, in points: `top` from the top edge, or pinned `pinnedBottom` from the bottom.
    public struct CardPlacement: Equatable, Sendable {
        public let top: Double?
        public let pinnedBottom: Double?
        public init(top: Double?, pinnedBottom: Double?) { self.top = top; self.pinnedBottom = pinnedBottom }
    }

    /// The cutout (target plus SpotlightTour's 6pt padding) and the screen height; `cardHeight` is the measured card.
    public struct CardInput: Sendable {
        public let cutoutTop: Double, cutoutBottom: Double, viewportH: Double, cardHeight: Double
        public init(cutoutTop: Double, cutoutBottom: Double, viewportH: Double, cardHeight: Double) {
            self.cutoutTop = cutoutTop; self.cutoutBottom = cutoutBottom; self.viewportH = viewportH; self.cardHeight = cardHeight
        }
    }

    /// SpotlightTour.jsx's placement: under the cutout (10 below it) when there is room for the card plus 16, else
    /// above it (never closer than 12 to the top), else pinned 16 from the bottom. Twin of TourModel.placeCard (Android,
    /// which works in px and so carries a density; iOS points need none).
    public static func placeCard(_ i: CardInput) -> CardPlacement {
        if i.viewportH - i.cutoutBottom >= i.cardHeight + 16 { return CardPlacement(top: i.cutoutBottom + 10, pinnedBottom: nil) }
        if i.cutoutTop >= i.cardHeight + 16 { return CardPlacement(top: max(12, i.cutoutTop - i.cardHeight - 10), pinnedBottom: nil) }
        return CardPlacement(top: nil, pinnedBottom: 16)
    }

    /// Next index, or nil when the last step was shown (the tour closes).
    public static func next(_ index: Int, total: Int) -> Int? { index + 1 < total ? index + 1 : nil }
}
