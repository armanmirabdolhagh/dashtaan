import Testing
import Foundation
@testable import Dashtan

/// DoctorPage.jsx / TestsPage.jsx / engine.js's archive sanitizers / defaultDoctors.js / attachments.js /
/// digital-twin.js computeOvarianHorizon, as ArchiveModel and AttachmentModel port them. Twin of `ArchiveModelTest.kt`.
extension DashtanTests {
@Suite("Archive model")
struct ArchiveModelTests {
    static let doc = ArchiveModel.Doctor(id: "a", name: "دکتر الف", phone: "+98 912", address: "تهران", createdAt: 1)
    static let suggested = ArchiveModel.Doctor(id: "safe-doc-01", name: "دکتر پیشنهادی", phone: "۰۲۱-۵۵۵۵۰۱۰۱ / ۰۲۱-۱۱۱", address: "", createdAt: 2)

    @Test("archives round-trip through the passthrough and keep its other keys")
    func roundTrip() {
        var p = ArchiveModel.withDoctors(EnabledTabs.write(nil, ["screening"]), [Self.doc, Self.suggested])
        p = ArchiveModel.withVisits(p, [.init(id: "v", date: "2026-10-01", doctorId: "a", notes: "note", attachmentId: "att1", createdAt: 3)])
        p = ArchiveModel.withTests(p, [.init(id: "t", date: "2026-09-01", category: "other", label: "HPV", attachmentId: nil, createdAt: 4)])
        #expect(ArchiveModel.doctors(p) == [Self.doc, Self.suggested])
        #expect(ArchiveModel.visits(p).first?.attachmentId == "att1")
        #expect(ArchiveModel.tests(p).first?.label == "HPV")
        #expect(EnabledTabs.read(p) == ["screening"])
    }

    @Test("the sanitizers drop bad records one at a time; adding trims and validates")
    func sanitize() {
        let raw = #"{"doctors":[{"id":"x","name":"  "},{"name":"ب","phone":5}],"visitRecords":[{"date":"bad"},{"date":"2026-01-01","doctorId":"","attachmentId":""}],"tests":[{"date":"2026-01-02","category":7}]}"#
        #expect(ArchiveModel.doctors(raw).map(\.name) == ["ب"])
        #expect(ArchiveModel.visits(raw).first?.doctorId == nil && ArchiveModel.visits(raw).first?.attachmentId == nil)
        #expect(ArchiveModel.tests(raw).first?.category == "")
        #expect(ArchiveModel.addedDoctor([], .init(name: "  ", phone: "", address: "", id: "i", now: 1)) == nil)
        #expect(ArchiveModel.addedVisit([], .init(date: "2026-1-1", doctorId: nil, notes: "", attachmentId: nil, id: "i", now: 1)) == nil)
        #expect(ArchiveModel.addedTest([], .init(date: "2026-10-01", label: " x ", attachmentId: nil, id: "i", now: 1))?.first?.label == "x")
    }

    @Test("decoy shows nothing; other languages hide only the suggestions; search and dialling")
    func visibility() {
        let list = [Self.doc, Self.suggested]
        #expect(ArchiveModel.visibleDoctors(list, .init(isDecoy: true, locale: "fa")).isEmpty)
        #expect(ArchiveModel.visibleDoctors(list, .init(isDecoy: false, locale: "fa-IR")) == list)
        #expect(ArchiveModel.visibleDoctors(list, .init(isDecoy: false, locale: "ar")) == [Self.doc])
        #expect(ArchiveModel.search(list, "021-5555") == [Self.suggested])
        #expect(ArchiveModel.dialable(Self.suggested.phone).map(\.dial) == ["02155550101", "021111"])
        #expect(ArchiveModel.seeded([Self.doc], [ArchiveModel.Doctor(id: "safe-doc-09", name: Self.doc.name, phone: "", address: "", createdAt: 0), Self.suggested]).map(\.id) == ["a", "safe-doc-01"])
    }

    @Test("labs keep the rest of the twin; the horizon counts corroborating signals")
    func labs() {
        let twin = #"{"twin":{"graceModeActive":true,"clinicalLabs":{"estradiol":40}}}"#
        let p = ArchiveModel.withLab(twin, key: "fsh", raw: "۳۰")!
        #expect(ArchiveModel.labs(p).fsh == 30)
        #expect(p.contains("\"graceModeActive\":true") && p.contains("\"estradiol\":40"))
        #expect(ArchiveModel.withLab(twin, key: "amh", raw: "abc") == nil)
        func h(_ amh: Double?, _ fsh: Double?, _ reg: String, _ stage: String?) -> String { ArchiveModel.horizon(.init(amh: amh, fsh: fsh), regularity: reg, cycleStage: stage).statusKey }
        #expect(h(nil, nil, "regular", nil) == "twin.horizon.status.optimal")
        #expect(h(2, 25, "regular", nil) == "twin.horizon.status.optimal")
        #expect(h(nil, 26, "regular", nil) == "twin.horizon.status.early_shift")
        #expect(h(0.5, 26, "regular", nil) == "twin.horizon.status.late_transition")
        #expect(h(nil, nil, "irregular", "perimenopause") == "twin.horizon.status.late_transition")
    }

    @Test("attachments live in files and export as the backup shape")
    func attachments() throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("att-\(UUID().uuidString)")
        let files = DirectoryAttachmentFiles(directory: dir)
        try files.write("f1", Data([1, 2, 3]))
        let added = AttachmentModel.withAdded(nil, .init(id: "f1", name: "lab.pdf", mime: "application/pdf", size: 3, addedAt: 9))
        var obj = Passthrough.parse(added)["attachments"]?.object ?? [:]
        obj["old"] = .object(["name": .string("x.png"), "mime": .string("image/png"), "size": .number(1), "dataUrl": .string("data:image/png;base64,AQ=="), "addedAt": .number(1)])
        obj["gone"] = .object(["name": .string("g"), "mime": .string("a"), "size": .number(1), "addedAt": .number(1), "file": .bool(true)])
        let p = Passthrough.with(added, "attachments", .object(obj))
        let meta = try #require(AttachmentModel.meta(p, id: "f1"))
        #expect(meta.fileBacked && meta.dataUrl == nil)
        #expect(AttachmentModel.bytes(meta, files) == Data([1, 2, 3]))
        #expect(AttachmentModel.bytes(try #require(AttachmentModel.meta(p, id: "old")), files) == Data([1]))
        let out = AttachmentModel.forExport(p, files)
        #expect(AttachmentModel.meta(out, id: "f1")?.dataUrl == "data:application/pdf;base64,AQID")
        #expect(AttachmentModel.meta(out, id: "gone") == nil)
        #expect(AttachmentModel.meta(out, id: "old")?.dataUrl == "data:image/png;base64,AQ==")
        files.wipe()
        #expect(files.read("f1") == nil)
        #expect(AttachmentModel.tooLarge(8_000_001) && !AttachmentModel.tooLarge(8_000_000))
    }

    @Test("a replace import orphans the files it no longer points at")
    func replaceOrphansFiles() {
        // 2026-11-14: a replace swaps the metadata for the backup's (base64 entries), so the old files go.
        let one = AttachmentModel.withAdded(nil, .init(id: "f1", name: "a.pdf", mime: "application/pdf", size: 1, addedAt: 1))
        let before = AttachmentModel.withAdded(one, .init(id: "f2", name: "b.pdf", mime: "application/pdf", size: 1, addedAt: 1))
        let afterReplace = #"{"attachments":{"f2":{"name":"b.pdf","mime":"application/pdf","size":1,"dataUrl":"data:application/pdf;base64,AQ==","addedAt":1}}}"#
        #expect(AttachmentModel.filesOrphanedBy(before, afterReplace) == ["f1", "f2"])
        #expect(AttachmentModel.filesOrphanedBy(before, before).isEmpty) // nothing changed: nothing to delete
        #expect(AttachmentModel.filesOrphanedBy(nil, afterReplace).isEmpty)
    }
}
}
