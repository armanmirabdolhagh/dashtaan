import Foundation

/// The vault's passthrough JSON (the PWA backup keys this app keeps in the backup's own shape: tests,
/// doctors, visitRecords, mrsAssessments, twin, attachments, ...): one reader and one writer, so each
/// archive model only says WHICH key it owns. Twin of `Passthrough.kt`.
public enum Passthrough {
    public static func parse(_ passthroughJson: String?) -> [String: JSONValue] {
        passthroughJson.flatMap { JSONValue.parse($0)?.object } ?? [:]
    }

    public static func get(_ passthroughJson: String?, _ key: String) -> JSONValue? { parse(passthroughJson)[key] }

    /// The passthrough with `key` replaced; every other key is kept as it was.
    public static func with(_ passthroughJson: String?, _ key: String, _ value: JSONValue) -> String {
        var obj = parse(passthroughJson)
        obj[key] = value
        return JSONValue.object(obj).encoded()
    }
}
