import Foundation

/// The website's screening instruments (`Resources/content/screening.<locale>.json`), scored natively for
/// every tool the PWA offers: the data-scored ones and the per-tool result builders, ported one by one. Swift twin of `ScreeningModel.kt`;
/// `resultBlocks` is held to the PWA's real `Result` component by `ScreeningGoldenTests`.
public struct ScreeningModel: Sendable {
    /// Screening.jsx TOOLS_READY: every tool the PWA can score, each listed only once its result builder is ported.
    public static let nativeTools = ["phq9", "gad7", "iof", "breast", "cvd", "thyroid", "uterine", "perinatal",
                                     "endo", "hmb", "isi", "findrisc", "threeiq", "psst", "cervical"]
    private static let likert: Set<String> = ["phq9", "gad7"]
    /// WEIGHTED_READY: scored by the points on each option.
    private static let weighted: Set<String> = ["findrisc"]

    public struct Tool: Sendable {
        public let id: String
        let raw: [String: JSONValue]
        public var title: String { raw["title"]?.string ?? "" }
        public var lead: String { raw["lead"]?.string ?? "" }
        public var type: String { raw["type"]?.string ?? "" }
        public var questions: [String] {
            (raw["questions"]?.array ?? []).map { q in q.string ?? q.object?["text"]?.string ?? q.object?["q"]?.string ?? "" }
        }
    }

    private let root: [String: JSONValue]
    public init?(data: Data) {
        guard let v = JSONValue.parse(String(decoding: data, as: UTF8.self))?.object else { return nil }
        root = v
    }
    private var tools: [String: JSONValue] { root["tools"]?.object ?? [:] }
    private var yesNo: [String: JSONValue] { root["yesNoResult"]?.object ?? [:] }
    private var perTool: [String: JSONValue] { root["perToolResult"]?.object ?? [:] }

    /// screeningMeta.js WITHHELD_SCREENING_LANGS: this language's questionnaires are not offered at all.
    public var withheld: Bool { root["withheld"]?.bool == true }

    public func readyTools() -> [Tool] {
        if withheld { return [] }
        return Self.nativeTools.compactMap { id in
            guard let t = tools[id]?.object, perTool[id] != nil || yesNo[id] != nil || Self.likert.contains(id) || Self.weighted.contains(id) else { return nil }
            return Tool(id: id, raw: t)
        }
    }

    /// The support note shown with the self-harm item.
    public var selfHarmNote: String { root["selfHarmNote"]?.string ?? "" }

    /// Screening.jsx `pick`: a positive answer to the tool's self-harm item does NOT auto-advance. The note
    /// shows under the question and she continues herself, after it has had time to be read.
    public func pausesAfter(_ tool: Tool, step: Int, option: Int) -> Bool {
        Self.int(tool.raw["selfHarmIndex"]) == step && option > 0
    }

    // MARK: The picker list (screeningMeta.js, generated to Resources/content/screeningList.<l>.json)

    public struct Card: Decodable, Sendable { public let title: String; public let desc: String; public let code: String?; public let minutes: Double; public let timeframe: String? }
    public struct Group: Decodable, Sendable { public let id: String; public let titleKey: String; public let tools: [String] }
    public struct PickerList: Decodable, Sendable { public let groups: [Group]; public let cards: [String: Card] }

    public static func parsePickerList(_ data: Data) -> PickerList? { try? JSONDecoder().decode(PickerList.self, from: data) }

    /// The groups with only the tools this app can score, in the PWA's order; empty groups dropped.
    public func pickerGroups(_ list: PickerList) -> [(group: Group, tools: [Tool])] {
        let ready = Dictionary(uniqueKeysWithValues: readyTools().map { ($0.id, $0) })
        return list.groups.compactMap { g in
            let tools = g.tools.compactMap { ready[$0] }
            return tools.isEmpty ? nil : (g, tools)
        }
    }

    public func options(_ tool: Tool, _ questionIndex: Int) -> [String] {
        // A question's own scale may be plain labels or {label, points} (the weighted tools).
        if let o = tool.raw["questions"]?.array?[questionIndex].object?["options"]?.array { return o.compactMap { $0.string ?? $0.object?["label"]?.string } }
        if tool.type == "yesno" { return root["yesNoScale"]?.array?.compactMap { $0.string } ?? [] }
        return tool.raw["options"]?.array?.compactMap { $0.string } ?? []
    }

    private static func int(_ v: JSONValue?) -> Int? { v?.number.map { Int($0) } }

    public func resultBlocks(_ tool: Tool, _ values: [Int?]) -> [String] {
        var out: [String] = []
        let total = values.reduce(0) { $0 + ($1 ?? 0) }
        if let at = branchedAt(tool, values, total) {
            branchedBlocks(tool, values, at, &out)
        } else if tool.id == "cervical" {
            cervicalBlocks(tool, values, &out)
        } else if Self.weighted.contains(tool.id) {
            weightedBlocks(tool, values, &out)
        } else if tool.id == "perinatal" {
            perinatalBlocks(tool, values, &out)
        } else if tool.id == "thyroid" {
            thyroidBlocks(tool, values, &out)
        } else if tool.id == "uterine" {
            uterineBlocks(tool, values, &out)
        } else if let rule = yesNo[tool.id]?.object {
            yesNoBlocks(tool, values, rule, &out)
        } else {
            let bands = tool.raw["bands"]?.array?.compactMap { $0.object } ?? []
            let band = bands.first { total <= (Self.int($0["max"]) ?? Int.max) } ?? bands.last
            out.append(I18n.t("screening.result.score", ["total": total, "max": Self.int(tool.raw["max"]), "band": band?["label"]?.string ?? ""]))
        }
        if Self.likert.contains(tool.id), let cutoff = Self.int(tool.raw["cutoff"]) {
            // GAD-7 at 8-9: just under the cutoff, where "lower range" reads as all clear (Screening.jsx likertMessage).
            let messages = root["likert4Result"]?.object ?? [:]
            let isNear = total >= (Self.int(tool.raw["nearCutoff"]) ?? cutoff) && messages["nearCutoff"] != nil
            out.append(messages[total >= cutoff ? "aboveCutoff" : isNear ? "nearCutoff" : "belowCutoff"]?.string ?? "")
        }
        if let i = Self.int(tool.raw["selfHarmIndex"]), i < values.count, (values[i] ?? 0) > 0 {
            out.append(root["selfHarmNote"]?.string ?? "")
        }
        if Self.needsSelfHarmReminder(tool.id, values) { out.append(I18n.t("screening.result.selfHarmNotAsked")) }
        if tool.id == "perinatal" { out.append(I18n.t("screening.result.afterBirthConfusion")) }
        return out
    }

    // MARK: - Saving a result (Screening.jsx summarizeResult / bandTitle / scoreMax, 2026-12-16)
    // The ONLY bridge between her answers and storage: two scalars out, never an answer. It reuses the
    // selectors the result screen renders with, so the saved band is the band she was shown.
    // NativeContentModelsTests holds it to the PWA's own summarizeResult on every screening-golden case.

    /// JS bandFor: the first band whose max the score does not exceed (a band without a max never matches), else the last.
    private func bandIndex(_ tool: Tool, _ score: Int) -> Int {
        let bands = tool.raw["bands"]?.array?.compactMap { $0.object } ?? []
        if bands.isEmpty { return -1 }
        return bands.firstIndex { b in Self.int(b["max"]).map { score <= $0 } ?? false } ?? bands.count - 1
    }

    private func weightedScore(_ tool: Tool, _ values: [Int?]) -> Int {
        (tool.raw["questions"]?.array ?? []).enumerated().reduce(0) { sum, q in
            guard q.offset < values.count, let i = values[q.offset], let opts = q.element.object?["options"]?.array, i >= 0, i < opts.count else { return sum }
            return sum + (Self.int(opts[i].object?["points"]) ?? 0)
        }
    }

    /// What a save of this result stores beside the tool and the date.
    public func summarize(_ tool: Tool, _ values: [Int?]) -> ScreeningResults.Summary {
        let id = tool.id
        func key(_ i: Int?) -> String? { ScreeningResults.bandKey(id, i) }
        func s(_ score: Int?, _ band: String?) -> ScreeningResults.Summary { .init(totalScore: score, band: band) }
        let total = values.reduce(0) { $0 + ($1 ?? 0) }
        if Self.likert.contains(id) { return s(total, key(bandIndex(tool, total))) }
        if Self.weighted.contains(id) { let score = weightedScore(tool, values); return s(score, key(bandIndex(tool, score))) }
        if id == "isi" { return s(total, key(Self.isiBand(total))) }
        if id == "endo" { return s(nil, key(Self.endoBand(values, flagged(tool, values).count))) }
        if id == "hmb" { return s(nil, key(Self.hmbBand(values, flagged(tool, values).count))) }
        if id == "threeiq" { return s(nil, key(Self.threeIqBranch(values))) }
        if id == "psst" { return s(nil, key(Self.psstBranch(values))) }
        if let rule = yesNo[id]?.object, rule["shape"]?.string == "countBands" || (rule["overrideNote"]?.string ?? "").isEmpty {
            return s(flagged(tool, values).count, nil)
        }
        return s(nil, nil)
    }

    /// What a saved score is "out of": the instrument's own max, or the question count for a yes-count.
    public func scoreMax(_ tool: Tool) -> Int { Self.int(tool.raw["max"]) ?? tool.questions.count }

    /// The band's own title from this locale's tool data, never a string of the app's own.
    public func bandTitle(_ tool: Tool, _ band: String) -> String? {
        guard let i = ScreeningResults.BAND_KEYS[tool.id]?.firstIndex(of: band) else { return nil }
        if let branches = perTool(tool.id)["branches"]?.array, i < branches.count, let branch = branches[i].object {
            return branch["title"]?.string.flatMap { $0.isEmpty ? nil : $0 }
        }
        guard let bands = tool.raw["bands"]?.array, i < bands.count else { return nil }
        return bands[i].object?["label"]?.string.flatMap { $0.isEmpty ? nil : $0 }
    }

    private func flagged(_ tool: Tool, _ values: [Int?]) -> [String] {
        tool.questions.enumerated().filter { $0.offset < values.count && values[$0.offset] == 0 }.map { $0.element }
    }

    private func yesNoBlocks(_ tool: Tool, _ values: [Int?], _ rule: [String: JSONValue], _ out: inout [String]) {
        let f = flagged(tool, values), n = f.count
        func s(_ k: String) -> String? { rule[k]?.string }
        if s("shape") == "countBands" {
            out.append(I18n.t("screening.result.riskFactorCount", ["n": n, "total": tool.questions.count]))
            out += f
            let hasMajor = !flaggedInGroup(tool, values) { $0 == "major" }.isEmpty
            out.append(countBandMessage(rule, n, hasMajor: hasMajor))
            if let extra = s("extra"), !extra.isEmpty { out.append(extra) }
            return
        }
        if n == 0 {
            out.append(s("emptyBandLabel").flatMap { $0.isEmpty ? nil : $0 } ?? I18n.t("screening.result.yesCount", ["n": 0]))
            if let m = s("emptyMsg") { out.append(m) }
            return
        }
        out.append(s("overrideNote").flatMap { $0.isEmpty ? nil : $0 } ?? I18n.t("screening.result.yesCount", ["n": n]))
        out += f
        // IOF: age over 40 as the only yes never suggests a scan (Screening.jsx).
        let ageOnly = n == 1 && !flaggedInGroup(tool, values) { $0 == "age" }.isEmpty
        let ageOnlyMsg = ageOnly ? s("ageOnlyMsg") : nil
        if let m = ageOnlyMsg ?? s("flaggedMsg"), !m.isEmpty { out.append(m) }
    }

    /// Screening.jsx countBandFor: a question in group "major" (diabetes, high blood pressure) never reads as the low band.
    private func countBandMessage(_ rule: [String: JSONValue], _ flaggedCount: Int, hasMajor: Bool) -> String {
        let bands = rule["bands"]?.array?.compactMap { $0.object } ?? []
        let at = bands.firstIndex { flaggedCount <= (Self.int($0["max"]) ?? Int.max) }
        if at == 0, hasMajor, bands.count > 1 {
            if let major = rule["majorMsg"]?.string, !major.isEmpty { return major }
            return bands[1]["msg"]?.string ?? ""
        }
        return (at.map { bands[$0] } ?? bands.last)?["msg"]?.string ?? ""
    }

    // MARK: Per-tool results (Screening.jsx: BranchedResult and the bands it is called with, CervicalResult,
    // WeightedResult, PerinatalResult, ThyroidResult, UterineResult). Ported function by function: a
    // screening verdict is clinical logic, so each rule reads as its PWA original does.

    private func perTool(_ id: String) -> [String: JSONValue] { perTool[id]?.object ?? [:] }
    private static func yes(_ values: [Int?], _ i: Int) -> Bool { i < values.count && values[i] == 0 }
    private static func digits(_ n: Int) -> String { LocaleDigits.toLocaleDigits(String(n), locale: I18n.locale) }

    /// Which branch of a branched tool applies; nil for a tool that is not branched.
    private func branchedAt(_ tool: Tool, _ values: [Int?], _ total: Int) -> Int? {
        switch tool.id {
        case "endo": return Self.endoBand(values, flagged(tool, values).count)
        case "hmb": return Self.hmbBand(values, flagged(tool, values).count)
        case "threeiq": return Self.threeIqBranch(values)
        case "psst": return Self.psstBranch(values)
        case "isi": return Self.isiBand(total)
        default: return nil
        }
    }

    /// endoBand: the classic triad (dysmenorrhoea plus any of the other three) or three flags is high.
    static func endoBand(_ v: [Int?], _ flaggedCount: Int) -> Int {
        let triad = yes(v, 0) && (yes(v, 1) || yes(v, 2) || yes(v, 3))
        if triad || flaggedCount >= 3 { return 0 }
        return flaggedCount >= 1 ? 1 : 2
    }

    /// hmbBand: heavy flow with anaemia is high; heavy flow, long duration, life impact or two flags moderate;
    /// anaemia symptoms alone their own result.
    static func hmbBand(_ v: [Int?], _ flaggedCount: Int) -> Int {
        let heavyFlow = yes(v, 0) || yes(v, 1) || yes(v, 2)
        if heavyFlow && yes(v, 5) { return 0 }
        if heavyFlow || yes(v, 3) || yes(v, 4) || flaggedCount >= 2 { return 1 }
        return yes(v, 5) ? 3 : 2
    }

    /// isiBand: ISI's published cut points.
    static func isiBand(_ total: Int) -> Int { total <= 7 ? 0 : total <= 14 ? 1 : total <= 21 ? 2 : 3 }

    /// threeIqBranch: none / stress / urge / mixed / atypical, from items 1–3.
    static func threeIqBranch(_ v: [Int?]) -> Int {
        guard v.count > 0, v[0] == 0 else { return 0 }
        let situations = v.count > 1 ? v[1] : nil
        let morePart = v.count > 2 ? v[2] : nil
        func matches(_ kind: Int) -> Bool { morePart == kind || (morePart == 3 && situations == kind) }
        if matches(0) { return 1 }
        if matches(1) { return 2 }
        if matches(2) { return 3 }
        return 4
    }

    private static let psstPmdd = 0
    private static let gad2Cutoff = 3
    /// Screening.jsx needsSelfHarmReminder: results with a raised self-harm risk their own questions never ask about.
    static func needsSelfHarmReminder(_ toolId: String, _ v: [Int?]) -> Bool {
        func score(_ i: Int) -> Int { i < v.count ? v[i] ?? 0 : 0 }
        switch toolId {
        case "psst": return psstBranch(v) == psstPmdd
        case "perinatal": return yes(v, 0) || yes(v, 1) || score(3) + score(4) >= gad2Cutoff
        default: return false
        }
    }

    /// psstBranch: PMDD needs a severe core-mood item, five moderate symptoms and a severe functional item.
    static func psstBranch(_ v: [Int?]) -> Int {
        func group(_ r: Range<Int>) -> [Int?] { r.map { $0 < v.count ? v[$0] : nil } }
        let core = group(0..<4), functional = group(14..<19)
        let moderateCount = group(0..<14).filter { ($0 ?? -1) >= 2 }.count
        if core.contains(where: { $0 == 3 }) && moderateCount >= 5 && functional.contains(where: { $0 == 3 }) { return 0 }
        if core.contains(where: { ($0 ?? -1) >= 2 }) && moderateCount >= 5 && functional.contains(where: { ($0 ?? -1) >= 2 }) { return 1 }
        return 2
    }

    /// cervicalBranch: the first step of the chain that applies.
    static func cervicalBranch(_ v: [Int?]) -> Int {
        let age = v.count > 0 ? v[0] : nil
        let lastTest = v.count > 4 ? v[4] : nil
        if yes(v, 2) { return 0 }
        if !yes(v, 1) { return 1 }
        if yes(v, 3) { return 2 }
        if age == 0 { return 3 }
        if yes(v, 5) { return 4 }
        if age == 3 {
            if lastTest == 0 { return 5 } // over 59, never tested: stopping does not apply to her
            return lastTest == 3 ? 6 : 7  // 6: last test over 3 years ago
        }
        if age == 1 { return 8 }
        if lastTest == 0 || lastTest == 3 { return 9 }
        return 10
    }

    private static let endoPeriodPain = 0
    private static let endoBloating = 5

    /// Screening.jsx branchLead: endo's lead names severe period pain, or a pain at all, only when she reported one.
    private static func branchLead(_ branch: [String: JSONValue], _ values: [Int?]) -> String {
        if let lead = branch["leadNoPeriodPain"]?.string, !lead.isEmpty, !yes(values, endoPeriodPain) { return lead }
        let onlyBloating = yes(values, endoBloating) && values.filter { $0 == 0 }.count == 1
        if let lead = branch["leadBloatingOnly"]?.string, !lead.isEmpty, onlyBloating { return lead }
        return branch["lead"]?.string ?? ""
    }

    private func branchedBlocks(_ tool: Tool, _ values: [Int?], _ at: Int, _ out: inout [String]) {
        let r = perTool(tool.id)
        let branches = r["branches"]?.array?.compactMap { $0.object } ?? []
        guard let branch = at < branches.count ? branches[at] : branches.last else { return }
        let total = values.reduce(0) { $0 + ($1 ?? 0) }
        let title = branch["title"]?.string ?? ""
        out.append(tool.id == "isi" ? I18n.t("screening.result.score", ["total": total, "max": Self.int(tool.raw["max"]), "band": title]) : title)
        out.append(Self.branchLead(branch, values))
        if let heading = r["flaggedHeading"]?.string, !heading.isEmpty {
            let f = flagged(tool, values)
            if !f.isEmpty { out.append(heading); out += f }
        }
        out.append(r["stepsHeading"]?.string ?? "")
        out += branch["steps"]?.array?.compactMap { $0.string } ?? []
    }

    private func cervicalBlocks(_ tool: Tool, _ values: [Int?], _ out: inout [String]) {
        let r = perTool(tool.id)
        let chain = r["chain"]?.array?.compactMap { $0.object } ?? []
        let at = Self.cervicalBranch(values)
        guard let step = at < chain.count ? chain[at] : chain.last else { return }
        if let cls = step["cls"]?.string, !cls.isEmpty { out.append(r["bandLabel"]?.string ?? "") }
        out.append(step["msg"]?.string ?? "")
    }

    /// weightedScore + WeightedResult: points carried on each chosen option, banded off the tool's bands.
    private func weightedBlocks(_ tool: Tool, _ values: [Int?], _ out: inout [String]) {
        let questions = tool.raw["questions"]?.array ?? []
        let score = questions.enumerated().reduce(0) { sum, q in
            guard q.offset < values.count, let i = values[q.offset], let opts = q.element.object?["options"]?.array, i < opts.count else { return sum }
            return sum + (Self.int(opts[i].object?["points"]) ?? 0)
        }
        let bands = tool.raw["bands"]?.array?.compactMap { $0.object } ?? []
        let band = bands.first { score <= (Self.int($0["max"]) ?? Int.max) } ?? bands.last
        out.append(I18n.t("screening.result.scoreRisk", ["total": score, "max": Self.int(tool.raw["max"]), "band": band?["label"]?.string ?? ""]))
        if let msg = band?["msg"]?.string, !msg.isEmpty { out.append(msg) }
    }

    private func perinatalBlocks(_ tool: Tool, _ values: [Int?], _ out: inout [String]) {
        let r = perTool(tool.id)
        func s(_ k: String) -> String { r[k]?.string ?? "" }
        let depYes = Self.yes(values, 0) || Self.yes(values, 1)
        let helpWanted = Self.yes(values, 2)
        let anxietyScore = (values.count > 3 ? values[3] ?? 0 : 0) + (values.count > 4 ? values[4] ?? 0 : 0)
        let anxietyFlag = anxietyScore >= 3
        out.append("\(s("depLabel")) \(depYes ? s("depPositive") : s("depNegative"))")
        out.append(depYes ? [s("depYesMsg"), helpWanted ? s("helpWantedClause") : "", s("phq9Suggestion")].filter { !$0.isEmpty }.joined(separator: " ") : s("depNoMsg"))
        out.append("\(s("anxLabel")) \(Self.digits(anxietyScore)) \(s("anxOfSix"))")
        out.append(anxietyFlag ? s("anxHighMsg") : s("anxLowMsg"))
        if !depYes && !anxietyFlag { out.append(s("bothClearMsg")) }
    }

    private func flaggedInGroup(_ tool: Tool, _ values: [Int?], _ test: (String?) -> Bool) -> [String] {
        let raw = tool.raw["questions"]?.array ?? []
        return tool.questions.enumerated().filter { i, _ in
            i < values.count && values[i] == 0 && raw[i].object != nil && test(raw[i].object?["group"]?.string)
        }.map(\.element)
    }

    /// ThyroidResult: four flags in one group is a lead; when both reach four, hypo wins a tie.
    private func thyroidBlocks(_ tool: Tool, _ values: [Int?], _ out: inout [String]) {
        let r = perTool(tool.id)
        func s(_ k: String) -> String { r[k]?.string ?? "" }
        let hypo = flaggedInGroup(tool, values) { $0 == "hypo" }, hyper = flaggedInGroup(tool, values) { $0 == "hyper" }
        let hypoWins = hypo.count >= 4 && hypo.count >= hyper.count
        let hyperWins = !hypoWins && hyper.count >= 4
        out.append("\(Self.digits(hypo.count)) \(s("hypoLabel")) \(Self.digits(hyper.count)) \(s("hyperLabel"))")
        if hypoWins { out += hypo; out.append(s("hypoMsg")) }
        if hyperWins { out += hyper; out.append(s("hyperMsg")) }
        if !hypoWins && !hyperWins { out.append(s("noneMsg")) }
    }

    /// UterineResult: bleeding after menopause overrides everything; intermenstrual bleeding is a note; the rest are risk factors.
    private func uterineBlocks(_ tool: Tool, _ values: [Int?], _ out: inout [String]) {
        let r = perTool(tool.id)
        func s(_ k: String) -> String { r[k]?.string ?? "" }
        let meno = !flaggedInGroup(tool, values) { $0 == "override_menopause" }.isEmpty
        let inter = !flaggedInGroup(tool, values) { $0 == "override_intermenstrual" }.isEmpty
        let risk = flaggedInGroup(tool, values) { $0 != "override_menopause" && $0 != "override_intermenstrual" }
        if meno { out.append(s("menoOverride")) } else if inter { out.append(s("intermenstrualNote")) }
        if !risk.isEmpty { out.append("\(Self.digits(risk.count)) \(s("riskLabel"))"); out += risk; out.append(s("riskMsg")) }
        if risk.isEmpty && !meno && !inter { out.append(s("emptyLabel")); out.append(s("emptyMsg")) }
    }
}
