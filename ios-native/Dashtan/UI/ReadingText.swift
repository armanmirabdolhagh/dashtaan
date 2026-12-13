import SwiftUI

/// Long reading text grows with her whole text-size setting; the rest of the app stops at `ContentView.maxTypeSize`
///.
///
/// The ceiling is for layout: headers, tiles, controls and the calendar grid, where a word or two a line on an SE
/// broke the screen (S5–S17). A wiki article, a guide or the privacy page is a column of prose that wraps at any
/// size, and for her the largest sizes are the point of the setting. So those bodies are given the size she chose.
///
/// SwiftUI clamps the environment's `dynamicTypeSize` where the ceiling is applied, so below it the chosen size is
/// gone. `typeSizeCeiling()` keeps it first, in `systemTypeSize`; `readingText()` puts it back.
private struct SystemTypeSizeKey: EnvironmentKey {
    static let defaultValue: DynamicTypeSize = .large
}

extension EnvironmentValues {
    /// Her text-size setting as the system gives it, before the app's ceiling.
    var systemTypeSize: DynamicTypeSize {
        get { self[SystemTypeSizeKey.self] }
        set { self[SystemTypeSizeKey.self] = newValue }
    }
}

private struct TypeSizeCeiling: ViewModifier {
    let max: DynamicTypeSize
    @Environment(\.dynamicTypeSize) private var system
    func body(content: Content) -> some View {
        // A ceiling inside another (a sheet under the root) must not overwrite the root's record with a capped size.
        content.transformEnvironment(\.systemTypeSize) { if $0 == SystemTypeSizeKey.defaultValue { $0 = system } }
            .dynamicTypeSize(...max)
    }
}

private struct ReadingTextSize: ViewModifier {
    @Environment(\.systemTypeSize) private var system
    func body(content: Content) -> some View { content.dynamicTypeSize(system) }
}

extension View {
    /// The app's ceiling on text size, keeping her setting for `readingText()`.
    func typeSizeCeiling(_ max: DynamicTypeSize = ContentView.maxTypeSize) -> some View { modifier(TypeSizeCeiling(max: max)) }

    /// Prose that grows with her whole setting, past the app's ceiling.
    func readingText() -> some View { modifier(ReadingTextSize()) }
}
