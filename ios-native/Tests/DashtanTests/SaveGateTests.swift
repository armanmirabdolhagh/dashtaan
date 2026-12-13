import Testing
import Foundation
@testable import Dashtan

/// The visit and test forms' save (DoctorPage.jsx / TestsPage.jsx `if (saving) return` and their catch), and
/// the attachment write that runs off the main actor meanwhile. Twin of `SaveGateTest.kt`.
extension DashtanTests {
@Suite("Archive forms: one save at a time, the file written off the main actor", .serialized)
@MainActor
struct SaveGateTests {

    /// Records where each write ran; can be told to fail.
    final class RecordingFiles: AttachmentFiles, @unchecked Sendable {
        private let lock = NSLock()
        private var stored: [String: Data] = [:]
        private(set) var wroteOnMainThread: [Bool] = []
        let failWith: Error?
        init(failWith: Error? = nil) { self.failWith = failWith }
        func write(_ id: String, _ data: Data) throws {
            lock.lock(); defer { lock.unlock() }
            wroteOnMainThread.append(Thread.isMainThread)
            if let failWith { throw failWith }
            stored[id] = data
        }
        func read(_ id: String) -> Data? { lock.lock(); defer { lock.unlock() }; return stored[id] }
        func delete(_ id: String) { lock.lock(); defer { lock.unlock() }; stored[id] = nil }
        func wipe() { lock.lock(); defer { lock.unlock() }; stored = [:] }
    }

    struct DiskFull: Error {}

    @Test("a second tap while saving is ignored, and the state goes busy then idle")
    func secondTapIgnored() async {
        var states: [Bool] = []
        let gate = SaveGate { states.append($0) }
        var runs = 0
        var release: CheckedContinuation<Void, Never>?
        let first = Task { @MainActor in
            await gate.run(onFailure: { _ in }) {
                runs += 1
                await withCheckedContinuation { release = $0 }
            }
        }
        while release == nil { await Task.yield() } // the first save is now waiting on its write
        #expect(gate.busy)
        let second = await gate.run(onFailure: { _ in }) { runs += 1 }
        #expect(second == false)
        release?.resume()
        _ = await first.value
        #expect(runs == 1)
        #expect(gate.busy == false)
        #expect(states == [true, false])
    }

    @Test("a failed save is reported and the form can save again")
    func failureReported() async {
        let gate = SaveGate()
        var failed: Error?
        #expect(await gate.run(onFailure: { failed = $0 }) { throw DiskFull() })
        #expect(failed is DiskFull)
        #expect(gate.busy == false)
        var ran = false
        #expect(await gate.run(onFailure: { _ in }) { ran = true })
        #expect(ran)
    }

    @Test("the attachment is written off the main thread and its metadata matches the bytes")
    func writeOffMain() async throws {
        let files = RecordingFiles()
        let data = Data(repeating: 7, count: 1234)
        let att = try await AttachmentModel.writeOffMain(data, name: "scan.pdf", mime: "application/pdf", files: files, now: 1_700_000_000_000)
        #expect(files.read(att.id) == data)
        #expect(att.size == 1234 && att.name == "scan.pdf" && att.mime == "application/pdf" && att.addedAt == 1_700_000_000_000)
        #expect(files.wroteOnMainThread == [false])
    }

    @Test("a failed write throws, so the form's catch reports it")
    func writeFailureThrows() async {
        let files = RecordingFiles(failWith: DiskFull())
        await #expect(throws: DiskFull.self) {
            _ = try await AttachmentModel.writeOffMain(Data([1]), name: "a", mime: "image/jpeg", files: files, now: 1)
        }
    }
}
}
