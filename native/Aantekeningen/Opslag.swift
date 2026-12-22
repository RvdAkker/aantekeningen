import Foundation

/// Alle "klad.*"-sleutels van de webpagina, één bestand per sleutel, letterlijk zoals in localStorage.
struct Opslag {
    let map: URL

    init(map: URL = .applicationSupportDirectory.appending(path: "opslag")) {
        self.map = map
    }

    /// Leeg als er niets is of niet alles leesbaar is. brug.js laat localStorage dan met rust.
    func alles() -> [String: String] {
        do {
            let namen = try FileManager.default.contentsOfDirectory(atPath: map.path)
            return try namen.filter { $0.hasPrefix("klad.") }.reduce(into: [:]) {
                $0[$1] = try String(contentsOf: map.appending(path: $1), encoding: .utf8)
            }
        } catch {
            return [:]
        }
    }

    /// waarde nil = sleutel weg.
    func zet(_ sleutel: String, _ waarde: String?) throws {
        guard sleutel.hasPrefix("klad."), !sleutel.contains("/") else { throw Fout("onbekende sleutel \(sleutel)") }
        let bestand = map.appending(path: sleutel)
        if let waarde {
            try FileManager.default.createDirectory(at: map, withIntermediateDirectories: true)
            try Data(waarde.utf8).write(to: bestand, options: .atomic)
        } else if FileManager.default.fileExists(atPath: bestand.path) {
            try FileManager.default.removeItem(at: bestand)
        }
    }
}

/// Een fout met een tekst die de gebruiker te zien krijgt.
struct Fout: LocalizedError {
    let errorDescription: String?
    init(_ tekst: String) { errorDescription = tekst }
}
