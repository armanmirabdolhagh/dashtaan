import Foundation
import Testing

/// The Health permission reason says the app reads ONLY basal body temperature and writes NOTHING
/// (`<l>.lproj/InfoPlist.strings`, 2026-12-16). This pins that claim to the code, like the PWA's
/// test/privacy-policy.test.js pins the privacy text to the app's real default: a change that reads
/// another type or writes anything fails here, and that is the signal the permission text in all seven
/// languages has to change in the same commit. HealthKit compiles only for iOS, so this reads the source.
@Suite("HealthKit: the request matches the permission reason (read basal temperature only, write nothing)")
struct HealthKitPermissionClaimTests {
    static let app = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
        .deletingLastPathComponent().appendingPathComponent("Dashtan")

    /// Code of every Swift file in Dashtan/, comment lines dropped, whitespace collapsed, keyed by file name.
    static func code() -> [String: String] {
        var out: [String: String] = [:]
        let walk = FileManager.default.enumerator(at: app, includingPropertiesForKeys: nil)
        while let url = walk?.nextObject() as? URL {
            guard url.pathExtension == "swift", let text = try? String(contentsOf: url, encoding: .utf8) else { continue }
            let lines = text.components(separatedBy: "\n").filter {
                let t = $0.trimmingCharacters(in: .whitespaces)
                return !(t.hasPrefix("//") || t.hasPrefix("*") || t.hasPrefix("/*"))
            }
            out[url.lastPathComponent] = lines.joined(separator: " ").split(whereSeparator: \.isWhitespace).joined(separator: " ")
        }
        return out
    }

    static func count(_ needle: String, in code: [String: String]) -> Int {
        code.values.reduce(0) { $0 + $1.components(separatedBy: needle).count - 1 }
    }

    @Test("one request: share nothing, read one type, and that type is basal body temperature")
    func readOnlyBasal() throws {
        let code = Self.code()
        let reader = try #require(code["NativeHealthKitReader.swift"], "control: the source walk must find the reader")
        // HealthKit's request names `toShare:`; the notification permission (`options:`) is a different API.
        #expect(Self.count("requestAuthorization(toShare:", in: code) == 1, "a second HealthKit request: check the permission text")
        #expect(reader.contains("requestAuthorization(toShare: [], read: [type])"),
                "the request shares something or reads more than one type: the permission text says read-only, one type")
        #expect(reader.contains("let type = HKQuantityType(.basalBodyTemperature)"), "the one type read is not basal body temperature")
        // Any other HealthKit type made anywhere would be a new thing to read or write.
        for ctor in ["HKQuantityType(", "HKCategoryType(", "HKObjectType.", "HKSampleType", "HKCorrelationType(",
                     "HKWorkoutType", "HKClinicalType(", "HKCharacteristicType(", "HKSeriesType", "HKDocumentType("] {
            let expected = ctor == "HKQuantityType(" ? 1 : 0
            #expect(Self.count(ctor, in: code) == expected, "\(ctor) used \(Self.count(ctor, in: code))×: check the permission text")
        }
    }

    @Test("nothing is written to Health: no sample is built and the store is never saved to or deleted from")
    func writesNothing() throws {
        let code = Self.code()
        for write in ["HKQuantitySample(", "HKCategorySample(", "HKCorrelation(", "store.save(", "store.delete(",
                      ".save([HK", ".delete([HK", "deleteObjects("] {
            #expect(Self.count(write, in: code) == 0, "\(write) writes to Health, which the permission text says never happens")
        }
        let plist = try String(contentsOf: Self.app.appendingPathComponent("Info.plist"), encoding: .utf8)
        #expect(!plist.contains("NSHealthUpdateUsageDescription"), "a write reason in Info.plist: the app says it writes nothing")
    }
}
