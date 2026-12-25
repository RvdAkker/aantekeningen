import Foundation

/// Notities die buiten de webpagina om binnenkomen (Siri, Opdrachten). Elke notitie is een eigen bestand, tot de pagina
/// hem in de inbox heeft gezet. Zo gaat er niets verloren als de app dicht is, en schrijft alleen de pagina in de notities.
struct Postvak {
    struct Notitie: Codable {
        let id: String
        let tekst: String
        let t: Double // milliseconden, zoals Date.now() in de pagina
    }

    static var standaard = Postvak(map: .applicationSupportDirectory.appending(path: "postvak"))
    static let nieuw = Notification.Name("PostvakNieuw")

    let map: URL

    func leg(_ tekst: String) throws {
        let notitie = Notitie(id: UUID().uuidString.lowercased(), tekst: tekst, t: (Date().timeIntervalSince1970 * 1000).rounded())
        try FileManager.default.createDirectory(at: map, withIntermediateDirectories: true)
        try JSONEncoder().encode(notitie).write(to: plek(notitie.id), options: .atomic)
        NotificationCenter.default.post(name: Self.nieuw, object: nil)
    }

    /// Oudste eerst. Een onleesbaar bestand blijft liggen.
    func alles() -> [Notitie] {
        let bestanden = (try? FileManager.default.contentsOfDirectory(at: map, includingPropertiesForKeys: nil)) ?? []
        return bestanden
            .compactMap { try? JSONDecoder().decode(Notitie.self, from: Data(contentsOf: $0)) }
            .sorted { $0.t < $1.t }
    }

    func weg(_ id: String) throws {
        try FileManager.default.removeItem(at: plek(id))
    }

    private func plek(_ id: String) -> URL { map.appending(path: "\(id).json") }
}
