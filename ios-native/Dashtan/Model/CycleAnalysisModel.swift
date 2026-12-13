import Foundation

/// The Cycle-analysis page's derived series (src/tabs/CycleAnalysis.jsx). Swift twin of `CycleAnalysisModel.kt`.
public enum CycleAnalysisModel {
    public static let intensityPeriods = 6
    public static let intensityMaxDays = 10
    public static let topSymptomsCount = 6
    private static let flowLevel = ["spotting": 1, "light": 2, "medium": 3, "heavy": 4]

    private static func mean(_ xs: [Int]) -> Double { Double(xs.reduce(0, +)) / Double(xs.count) }

    public static func periodIntensityByDay(_ a: AnalyzeResult, _ days: [String: DayEntry]) -> [Double?] {
        let skip = Set(a.pregnancyEndBleedStarts)
        let periods = a.starts.enumerated().compactMap { (i, s) -> (String, Int)? in i < a.lens.count ? (s, a.lens[i]) : nil }
            .filter { !skip.contains($0.0) }.suffix(intensityPeriods)
        guard let longest = periods.map({ $0.1 }).max() else { return [] }
        let span = min(intensityMaxDays, longest)
        return (0..<span).map { d in
            let tiers = periods.compactMap { (start, len) -> Int? in d < len ? days[DateCore.addISO(start, d)]?.flow.flatMap { flowLevel[$0] } : nil }
            return tiers.isEmpty ? nil : mean(tiers)
        }
    }

    public static func energyByCycleDay(_ a: AnalyzeResult, _ days: [String: DayEntry]) -> [Double?] {
        let length = a.cycleLength
        var byDay = Array(repeating: [Int](), count: max(0, length))
        for (i, start) in a.starts.enumerated() {
            let own = i + 1 < a.starts.count ? min(length, DateCore.diff(start, a.starts[i + 1])) : length
            for cd in 0..<max(0, own) { if let e = days[DateCore.addISO(start, cd)]?.energy { byDay[cd].append(e) } }
        }
        return byDay.map { $0.isEmpty ? nil : mean($0) }
    }

    /// Most-logged stored symptom ids; ties by id (as the PWA since 2026-10-22).
    public static func topSymptoms(_ days: [String: DayEntry]) -> [String] {
        var counts: [String: Int] = [:]
        for d in days.values { for id in d.symptoms + d.pmsSymptoms + d.postSymptoms { counts[id, default: 0] += 1 } }
        return counts.sorted { $0.value != $1.value ? $0.value > $1.value : $0.key < $1.key }.prefix(topSymptomsCount).map { $0.key }
    }
}
