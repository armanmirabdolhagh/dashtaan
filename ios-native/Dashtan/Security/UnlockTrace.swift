import Foundation

/// A step log for the unlock path, kept to find where an unlock that never finished was stuck
/// (2026-12-01: twice, a correct PIN left the lock screen as it was for 90 s,
/// with the unlock button disabled; not reproduced since).
///
/// The question it answers: did the stall come BEFORE the first write to disk, or after? Before, a watchdog that
/// re-enables the button is safe. After, it is not: the first real unlock of a vault locked before the PIN layer
/// writes the header, re-seals every attachment and saves (PinVault.openReal), and stopping that partway could
/// leave her vault half-converted. Each step that writes is marked `WRITE` in its name.
///
/// - DEBUG builds only. A release build compiles `mark` to nothing.
/// - Every line is flushed to disk as it is written (`synchronize`), so the last step survives a force-quit or a
///   crash: the step after it is where she was stuck.
/// - No PIN, no data, no outcome: only the step name, the time and an attempt number. Real and decoy differ only in
///   which open step appears, which is why this stays out of release builds.
/// - Application Support/unlock-trace.log, at most ~1 MB (then the oldest half is dropped). Read it from Xcode's
///   Devices window (Download Container). The wipe deletes it (NativeVaultPersistence.performFourSubstrateWipe).
public enum UnlockTrace {
    public static var fileURL: URL {
        (FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first ?? FileManager.default.temporaryDirectory)
            .appendingPathComponent("unlock-trace.log")
    }

    #if DEBUG
    private static let lock = NSLock()
    nonisolated(unsafe) private static var attempt = 0
    // Large enough for a whole UI run or stress pass (a run is ~30 KB): at 32 KB the halving dropped the one
    // failing test's lines before they could be read (2026-12-02).
    private static let maxBytes = 1024 * 1024

    /// A new unlock attempt begins (the tap on «باز کردن برنامه»).
    public static func begin() { lock.withLock { attempt += 1 }; mark("submit") }

    public static func mark(_ step: String) {
        lock.withLock {
            let ms = Int64(Date().timeIntervalSince1970 * 1000)
            let line = "\(ms) pid=\(ProcessInfo.processInfo.processIdentifier) attempt=\(attempt) thread=\(Thread.isMainThread ? "main" : "bg") \(step)\n"
            let fm = FileManager.default
            let url = fileURL
            try? fm.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            if !fm.fileExists(atPath: url.path) {
                fm.createFile(atPath: url.path, contents: nil)
                try? (url as NSURL).setResourceValue(true, forKey: .isExcludedFromBackupKey)
            }
            if let size = (try? fm.attributesOfItem(atPath: url.path)[.size] as? Int) ?? nil, size > maxBytes,
               let old = try? Data(contentsOf: url) {
                try? old.suffix(maxBytes / 2).write(to: url, options: .atomic)
            }
            guard let h = try? FileHandle(forWritingTo: url) else { return }
            defer { try? h.close() }
            _ = try? h.seekToEnd()
            try? h.write(contentsOf: Data(line.utf8))
            try? h.synchronize()
        }
    }
    #else
    public static func begin() {}
    @inline(__always) public static func mark(_ step: String) {}
    #endif

    /// Part of the wipe.
    public static func wipe() { try? FileManager.default.removeItem(at: fileURL) }
}
