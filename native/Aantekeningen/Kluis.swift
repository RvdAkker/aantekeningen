import Foundation

/// De map van de Obsidian-kluis: één keer gekozen door de gebruiker, daarna onthouden (bookmark).
/// Alles gaat via NSFileCoordinator, zodat iCloud en Obsidian niet tegelijk in hetzelfde bestand zitten.
/// Een actor: lezen en schrijven gebeurt buiten het scherm om, want iCloud kan een bestand eerst moeten ophalen.
actor Kluis {
    private static let sleutel = "kluismap"
    nonisolated let map: URL
    nonisolated var naam: String { map.lastPathComponent }

    init(map: URL) {
        self.map = map
    }

    // ── Kiezen en onthouden ──

    #if os(macOS)
    private static let maakOpties: URL.BookmarkCreationOptions = .withSecurityScope
    private static let leesOpties: URL.BookmarkResolutionOptions = .withSecurityScope
    #else
    private static let maakOpties: URL.BookmarkCreationOptions = []
    private static let leesOpties: URL.BookmarkResolutionOptions = []
    #endif

    /// De map moet een kluis zijn (met .obsidian erin). De toegang blijft open zolang de app draait.
    static func kies(_ map: URL) throws -> Kluis {
        let toegang = map.startAccessingSecurityScopedResource()
        do {
            var isMap: ObjCBool = false
            guard FileManager.default.fileExists(atPath: map.appending(path: ".obsidian").path, isDirectory: &isMap), isMap.boolValue else {
                throw Fout("\"\(map.lastPathComponent)\" is geen Obsidian-kluis (er staat geen map .obsidian in). Kies de map van de kluis zelf.")
            }
            let bookmark = try map.bookmarkData(options: maakOpties, includingResourceValuesForKeys: nil, relativeTo: nil)
            UserDefaults.standard.set(bookmark, forKey: sleutel)
            return Kluis(map: map)
        } catch {
            if toegang { map.stopAccessingSecurityScopedResource() }
            throw error
        }
    }

    /// De eerder gekozen kluis, of nil (nog niet gekozen, of de map is weg).
    static func bewaard() -> Kluis? {
        guard let bookmark = UserDefaults.standard.data(forKey: sleutel) else { return nil }
        var verouderd = false
        guard let map = try? URL(resolvingBookmarkData: bookmark, options: leesOpties, relativeTo: nil, bookmarkDataIsStale: &verouderd) else { return nil }
        if verouderd { return try? kies(map) }
        _ = map.startAccessingSecurityScopedResource()
        return Kluis(map: map)
    }

    // ── Lezen en schrijven ──

    /// nil = het bestand bestaat niet.
    func lees(_ pad: String) throws -> String? {
        let bestand = try plek(pad)
        return try gecoordineerd(bestand) { url in
            guard let data = try Self.inhoud(url) else { return nil }
            guard let tekst = String(data: data, encoding: .utf8) else { throw Fout("\(pad) is geen tekstbestand") }
            return tekst
        }
    }

    /// Schrijft alleen als het bestand nog precies `oud` bevat (nil = het mag nog niet bestaan); anders false.
    func schrijf(_ pad: String, tekst: String, oud: String?) throws -> Bool {
        let bestand = try plek(pad)
        if oud == nil {
            try FileManager.default.createDirectory(at: bestand.deletingLastPathComponent(), withIntermediateDirectories: true)
        }
        return try gecoordineerd(bestand, schrijven: oud == nil ? [] : .forMerging) { url in
            // Byte voor byte: Swift vindt "é" en "e + accent" gelijk.
            guard try Self.inhoud(url) == oud.map({ Data($0.utf8) }) else { return false }
            // Niet .atomic: dat maakt een nieuw bestand, en dan is de aanmaakdatum weg (Obsidian toont die).
            try Data(tekst.utf8).write(to: url, options: oud == nil ? .withoutOverwriting : [])
            return true
        }
    }

    private static func inhoud(_ url: URL) throws -> Data? {
        do {
            return try Data(contentsOf: url)
        } catch CocoaError.fileReadNoSuchFile {
            return nil
        }
    }

    /// Alleen paden binnen de kluis.
    private func plek(_ pad: String) throws -> URL {
        let delen = pad.split(separator: "/").map(String.init)
        guard !delen.isEmpty, !delen.contains("..") else { throw Fout("ongeldig pad: \(pad)") }
        return delen.reduce(map) { $0.appending(path: $1) }
    }

    /// NSFileCoordinator geeft fouten via een NSError-verwijzing en het resultaat via een closure; dit maakt er gewoon Swift van.
    /// schrijven nil = lezen.
    private func gecoordineerd<T>(_ bestand: URL, schrijven: NSFileCoordinator.WritingOptions? = nil, _ werk: (URL) throws -> T) throws -> T {
        var fout: NSError?
        var uitkomst: Result<T, any Error>?
        if let schrijven {
            NSFileCoordinator().coordinate(writingItemAt: bestand, options: schrijven, error: &fout) { url in uitkomst = Result { try werk(url) } }
        } else {
            NSFileCoordinator().coordinate(readingItemAt: bestand, error: &fout) { url in uitkomst = Result { try werk(url) } }
        }
        guard let uitkomst else { throw fout ?? Fout("de kluismap is niet bereikbaar") }
        return try uitkomst.get()
    }
}
