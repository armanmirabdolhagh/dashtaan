import Foundation
#if canImport(HealthKit) && os(iOS)
import HealthKit
#endif

/// The HealthKit read behind «همگام‌سازی از Apple Health» (row E2 of the iOS parity audit, 2026-12-04).
/// Twin of Android's `NativeHealthConnect`: it reads `basalBodyTemperature` ONLY, never `bodyTemperature` (a fever
/// reading with the same shape), asks for READ and nothing else (`toShare: []`; Info.plist carries only
/// NSHealthShareUsageDescription), and touches no network: HealthKit is an on-device store. What it reads goes
/// through `HealthKitImport.classify`, which applies the BBT field's save rule and the decoy refusal.
///
/// **Authorisation is asked from `read` only, and `read` is called from the Data tab's button only** — never at
/// launch, where a permission sheet naming body temperature would greet whoever opened the app.
/// `HealthKitImportTests.onlyOnTap` pins both.
///
/// UNVERIFIED, NO DEVICE (2026-12-04): the permission sheet, a real Health store with readings from a watch or a
/// thermometer app, and a refused permission. The simulator's Health store is empty, so a sync there ends in
/// «noNewData», which is all the simulator can show.
public enum NativeHealthKitReader {
    public enum Outcome: Equatable, Sendable {
        case read([HealthKitImport.Record])
        case failed(String)
        /// Decoy is on: HealthKit was not touched, and the caller shows nothing.
        case refusedDecoy
    }

    /// Every basal reading in [from, to] (ISO local days, both ends included). Refused under decoy before HealthKit
    /// is touched at all, so no permission sheet can appear over the decoy app.
    public static func read(from: String, to: String, isDecoy: Bool) async -> Outcome {
        guard HealthKitImport.canOffer(isDecoy: isDecoy) else { return .refusedDecoy }
        #if canImport(HealthKit) && os(iOS)
        guard HKHealthStore.isHealthDataAvailable() else { return .failed("dataTab.healthKit.error.notSupported") }
        let store = HKHealthStore()
        let type = HKQuantityType(.basalBodyTemperature)
        do {
            // iOS never says whether a READ was refused: a refusal reads as an empty store (noNewData names both).
            try await store.requestAuthorization(toShare: [], read: [type])
            let cal = Calendar.current
            guard let start = localMidnight(from), let lastDay = localMidnight(to),
                  let end = cal.date(byAdding: .day, value: 1, to: lastDay) else {
                return .failed("dataTab.healthKit.error.readError")
            }
            let predicate = HKQuery.predicateForSamples(withStart: start, end: end, options: [])
            let query = HKSampleQueryDescriptor(predicates: [.quantitySample(type: type, predicate: predicate)],
                                                sortDescriptors: [SortDescriptor(\.startDate)])
            let samples = try await query.result(for: store)
            let iso = ISO8601DateFormatter()
            return .read(samples.map { s in
                HealthKitImport.Record(isoDate: DateCore.dISO(s.startDate), timeIso: iso.string(from: s.startDate),
                                       celsius: s.quantity.doubleValue(for: .degreeCelsius()),
                                       dataOrigin: s.sourceRevision.source.name)
            })
        } catch {
            return .failed("dataTab.healthKit.error.readError")
        }
        #else
        return .failed("dataTab.healthKit.error.notSupported")
        #endif
    }

    /// The start of an ISO day in her calendar (the days she logs are local days, DateCore.dISO).
    static func localMidnight(_ iso: String) -> Date? {
        guard DateCore.isValidIsoDate(iso) else { return nil }
        let p = iso.split(separator: "-").compactMap { Int($0) }
        return Calendar.current.date(from: DateComponents(year: p[0], month: p[1], day: p[2]))
    }
}
