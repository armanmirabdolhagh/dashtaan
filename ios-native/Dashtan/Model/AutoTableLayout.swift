import Foundation

/// The report's `.med-table` column widths: CSS 2.1 §17.5.2.2 auto table layout, reduced to what the
/// table needs. Every column gets at least its longest word (`min`); when the longest lines (`max`) fit,
/// columns grow past them in proportion to those lines; otherwise the spare width goes to each column in
/// proportion to (max - min). So every column stays on the page and long cells wrap: a wide table (the
/// daily log) never scrolls sideways. Too narrow even for the words, the table keeps them and overflows,
/// as a browser does. Twin of `autoTableWidths` in android-native's ReportControls.kt.
struct AutoTableColumns: Sendable, Equatable {
    /// Each column's widest single word, padding included.
    let min: [Int]
    /// Each column's widest unbroken line, padding included.
    let max: [Int]

    func widths(available: Int) -> [Int] {
        precondition(min.count == max.count, "AutoTableColumns: min and max need one entry per column")
        let sumMin = min.reduce(0, +), sumMax = max.reduce(0, +)
        guard sumMin < available, sumMax > 0, !min.isEmpty else { return min }
        var out = sumMax <= available
            ? max.map { $0 + (available - sumMax) * $0 / sumMax }
            : min.indices.map { min[$0] + (available - sumMin) * (max[$0] - min[$0]) / (sumMax - sumMin) }
        // The rounding remainder goes to the last column, so the row rules span the whole width.
        out[out.count - 1] += available - out.reduce(0, +)
        return out
    }
}
