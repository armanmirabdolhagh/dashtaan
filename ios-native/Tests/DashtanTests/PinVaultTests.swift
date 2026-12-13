import Testing
import Foundation
@testable import Dashtan

/// The PIN as the key to her data (PinVault.swift): each state, both crash points, the migration of a PIN set
/// before, decoy isolation and the decoy merge, attachments, and what the header may hold. Twin of Android's
/// `PinVaultTest.kt`, vector for vector. Low PBKDF2 rounds keep the suite fast; the rounds themselves are
/// CoercionSafeStore's tested constant.
extension DashtanTests {
@Suite("PIN vault")
struct PinVaultTests {
    typealias VaultState = CoercionSafeStore.VaultState
    static let rounds = 1_000
    static let pin = "4826"
    static let secretNote = "secret-note-only-real"

    struct Env {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent("pinvault-\(UUID().uuidString)")
        var dir: URL { root.appendingPathComponent("vault") }
        var att: URL { root.appendingPathComponent("attachments") }
        func vault() -> PinVault { PinVault(directory: dir, attachmentsDirectory: att) }
        func raw(_ name: String) throws -> Data { try Data(contentsOf: dir.appendingPathComponent(name)) }
    }

    static func realState() -> VaultState {
        var s = VaultState()
        s.days = [
            "2026-10-01": DayEntry(flow: "medium", sex: SexEntry(happened: true), notes: secretNote, modifiedAt: 1),
            "2026-10-02": DayEntry(flow: "light", modifiedAt: 2),
        ]
        s.trackingGoal = "conceive"
        s.displayPrefs.theme = "light"
        return CoercionSafeStore.withConfiguredPins(state: s, realPin: pin, decoyPin: "9999", iterations: rounds)
    }

    static func enabled(_ env: Env) throws -> (PinVault, VaultState) {
        let v = env.vault()
        let s = realState()
        try v.save(s, revision: 1)                      // a vault from before: no PIN layer
        try v.enable(pin: pin, state: s, revision: 2, iterations: rounds)
        return (v, s)
    }

    @Test("enable seals the vault under the PIN layer; without the key it is LOCKED, never a first run")
    func enableSeals() throws {
        let env = Env()
        let (v, _) = try Self.enabled(env)
        #expect(v.mode() == .real)
        for name in [VaultFileStore.PRIMARY, VaultFileStore.MIRROR] {
            let bytes = try env.raw(name)
            #expect(DataKeyCipher.isSealed(bytes), "\(name) lacks the PIN layer")
            #expect(String(decoding: bytes, as: UTF8.self).contains(Self.secretNote) == false)
        }
        #expect(throws: VaultLockedError.self) { _ = try VaultFileStore(directory: env.dir).open() }
    }

    @Test("locked shows the shell only, and a save while locked cannot touch the data")
    func lockedShell() throws {
        let env = Env()
        let (v, s) = try Self.enabled(env)
        let shell = try #require(v.lockNow())
        #expect(v.mode() == .locked)
        #expect(shell.days.isEmpty)
        #expect(shell.trackingGoal == "track")
        #expect(shell.pinHash == s.pinHash)
        #expect(shell.displayPrefs.theme == "light")
        var stamped = shell; stamped.lastOpenedAtMillis = 777; stamped.days = [:]
        try v.save(stamped, revision: 3)
        let back = try #require(try v.openReal(pin: Self.pin, nowMillis: 10, revision: 4, iterations: Self.rounds))
        #expect(back.days == s.days)
        #expect(back.trackingGoal == "conceive")
        #expect(back.lastOpenedAtMillis == 777)
    }

    @Test("a wrong PIN opens nothing and changes nothing")
    func wrongPin() throws {
        let env = Env()
        let (v, s) = try Self.enabled(env)
        v.lockNow()
        #expect(throws: (any Error).self) { _ = try v.openReal(pin: "0000", nowMillis: 1, revision: 5, iterations: Self.rounds) }
        #expect(v.mode() == .locked)
        #expect(try v.openReal(pin: Self.pin, nowMillis: 1, revision: 6, iterations: Self.rounds)?.days == s.days)
    }

    @Test("decoy opens the stripped copy, never the real vault")
    func decoyIsolation() throws {
        let env = Env()
        let (v, _) = try Self.enabled(env)
        v.lockNow()
        let decoy = try #require(try v.openDecoy())
        #expect(v.mode() == .decoy)
        #expect(decoy.days["2026-10-01"]?.notes == nil)
        #expect(decoy.days["2026-10-01"]?.sex == nil)
        #expect(decoy.days["2026-10-01"]?.flow == "medium")
        #expect(decoy.trackingGoal == "track")
        #expect(!String(decoding: try env.raw(SealedDocs.DECOY), as: UTF8.self).contains(Self.secretNote), "the decoy copy holds a real-only note")
    }

    @Test("an edit under decoy merges at the next real unlock and keeps what decoy could not see")
    func decoyMerge() throws {
        let env = Env()
        let (v, _) = try Self.enabled(env)
        v.lockNow()
        var edited = try #require(try v.openDecoy())
        edited.days["2026-10-01"]?.flow = "heavy"
        edited.days["2026-10-01"]?.modifiedAt = 50
        edited.days["2026-10-02"] = nil
        edited.days["2026-10-05"] = DayEntry(flow: "spotting", modifiedAt: 51)
        edited.deleted["2026-10-02"] = 52
        try v.save(edited, revision: 7)
        v.lockNow()
        let real = try #require(try v.openReal(pin: Self.pin, nowMillis: 60, revision: 8, iterations: Self.rounds))
        let day1 = try #require(real.days["2026-10-01"])
        #expect(day1.flow == "heavy")
        #expect(day1.notes == Self.secretNote)
        #expect(day1.sex?.happened == true)
        #expect(real.days["2026-10-02"] == nil)
        #expect(real.deleted["2026-10-02"] == 52)
        #expect(real.days["2026-10-05"]?.flow == "spotting")
        #expect(real.trackingGoal == "conceive")
        // Merged once: the decoy copy now starts again from the real vault.
        v.lockNow(); _ = try v.openDecoy()
        #expect(try v.load()?.days["2026-10-01"]?.flow == "heavy")
    }

    @Test("a day cleared under decoy keeps its hidden fields")
    func clearedDayKeepsHidden() throws {
        let env = Env()
        let (v, _) = try Self.enabled(env)
        v.lockNow()
        var decoy = try #require(try v.openDecoy())
        decoy.days["2026-10-01"] = nil
        decoy.deleted["2026-10-01"] = 90
        try v.save(decoy, revision: 9)
        v.lockNow()
        let day1 = try #require(try v.openReal(pin: Self.pin, nowMillis: 95, revision: 10, iterations: Self.rounds)?.days["2026-10-01"])
        #expect(day1.flow == nil)
        #expect(day1.notes == Self.secretNote)
    }

    @Test("a crash after the header, before the vault, still opens")
    func crashAfterHeader() throws {
        let env = Env()
        let s = Self.realState()
        try env.vault().save(s, revision: 1)
        // What enable writes first, alone: the header, while the vault is still plain.
        let key = PinKeyring.newDataKey(), salt = CoercionSafeStore.generateSalt()
        try SealedDocs(directory: env.dir).write(SealedDocs.LOCK, PinKeyring.encodeHeader(.init(
            keySalt: salt, wrappedKey: try PinKeyring.wrap(key, pin: Self.pin, keySalt: salt, iterations: Self.rounds), shell: s)))
        let fresh = env.vault()
        #expect(fresh.mode() == .locked)
        #expect(try fresh.openReal(pin: Self.pin, nowMillis: 1, revision: 2, iterations: Self.rounds)?.days == s.days)
    }

    @Test("a crash after the plain vault, before the header goes, still opens")
    func crashBeforeHeaderGoes() throws {
        let env = Env()
        let (v, s) = try Self.enabled(env)
        // What disable writes first, alone: the vault without the layer, while the header is still there.
        try VaultFileStore(directory: env.dir).save(s, revision: 20)
        v.lockNow()
        #expect(try v.openReal(pin: Self.pin, nowMillis: 1, revision: 21, iterations: Self.rounds)?.days == s.days)
    }

    @Test("disable takes the layer off everything")
    func disable() throws {
        let env = Env()
        let (v, s) = try Self.enabled(env)
        try #require(v.attachmentFiles()).write("a1", Data("lab".utf8))
        var off = s; off.pinHash = nil; off.pinSalt = nil; off.decoyHash = nil; off.decoySalt = nil
        try v.disable(state: off, revision: 30)
        #expect(v.mode() == .noPinLayer)
        for name in SealedDocs.ALL { #expect(!SealedDocs(directory: env.dir).exists(name), "\(name) survived") }
        #expect(try VaultFileStore(directory: env.dir).open()?.days == s.days)
        #expect(DirectoryAttachmentFiles(directory: env.att).read("a1") == Data("lab".utf8))
    }

    @Test("a PIN set before this port gets its layer at the first real unlock, attachments included")
    func migration() throws {
        let env = Env()
        let v = env.vault()
        let s = Self.realState()
        try v.save(s, revision: 1)
        try DirectoryAttachmentFiles(directory: env.att).write("old", Data("plain-old".utf8))
        #expect(v.mode() == .noPinLayer)
        #expect(try v.openReal(pin: Self.pin, nowMillis: 1, revision: 2, iterations: Self.rounds)?.days == s.days)
        #expect(v.mode() == .real)
        #expect(DataKeyCipher.isSealed(try env.raw(VaultFileStore.PRIMARY)))
        #expect(DataKeyCipher.isSealed(try Data(contentsOf: env.att.appendingPathComponent("old"))))
    }

    @Test("attachments need the data key once the PIN layer is on")
    func attachmentsLocked() throws {
        let env = Env()
        let (v, _) = try Self.enabled(env)
        try #require(v.attachmentFiles()).write("a2", Data("report".utf8))
        #expect(v.attachmentFiles()?.read("a2") == Data("report".utf8))
        v.lockNow()
        #expect(v.attachmentFiles()?.read("a2") == nil, "locked: an attachment reads as missing")
    }

    @Test("the header names nothing about her cycle")
    func headerHoldsNothing() throws {
        let env = Env()
        _ = try Self.enabled(env)
        let text = String(decoding: try env.raw(SealedDocs.LOCK), as: UTF8.self)
        for s in [Self.secretNote, "2026-10-01", "conceive", "medium"] { #expect(!text.contains(s), "header holds \(s)") }
        #expect(JSONValue.parse(text).flatMap(PinKeyring.decodeHeader) != nil)
    }

    @Test("a sealed vault whose header is gone is never overwritten by a first-run save")
    func orphanedSealedVault() throws {
        let env = Env()
        _ = try Self.enabled(env)
        SealedDocs(directory: env.dir).delete(SealedDocs.LOCK)
        let fresh = env.vault()
        #expect(fresh.mode() == .noPinLayer)
        #expect(throws: (any Error).self) { try fresh.save(VaultState(), revision: 99) }
        #expect(DataKeyCipher.isSealed(try env.raw(VaultFileStore.PRIMARY)))
    }
}
}
