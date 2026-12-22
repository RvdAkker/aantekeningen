import SwiftUI
import UniformTypeIdentifiers

/// Een dunne schil om de webapp: dezelfde bestanden als op GitHub Pages, plus wat een webapp niet mag
/// (schrijven in de Obsidian-kluis, eigen opslag).
@main
struct AantekeningenApp: App {
    @StateObject private var brug = Brug(opslag: Opslag(), kluis: Kluis.bewaard())

    var body: some Scene {
        #if os(macOS)
        Window("Aantekeningen", id: "hoofd") { Scherm(brug: brug) }
            .defaultSize(width: 1100, height: 760)
            .commands {
                // Zonder "Verberg" in het menu komt ⌘H bij de notitie aan (arceren).
                CommandGroup(replacing: .appVisibility) {}
            }
        #else
        WindowGroup { Scherm(brug: brug) }
        #endif
    }
}

struct Scherm: View {
    @ObservedObject var brug: Brug

    var body: some View {
        WebScherm(web: brug.web)
            #if os(iOS)
            .ignoresSafeArea() // de pagina regelt de randen en het toetsenbord zelf
            .fileImporter(isPresented: $brug.kiestMap, allowedContentTypes: [.folder], allowsMultipleSelection: false) {
                brug.mapGekozen($0.map(\.first))
            } onCancellation: {
                brug.mapGekozen(.success(nil))
            }
            .fileExporter(isPresented: $brug.bewaartBestand, document: brug.bestand, contentTypes: [.json], defaultFilename: brug.bestand?.naam) {
                brug.bestandBewaard($0.map { _ in true })
            } onCancellation: {
                brug.bestandBewaard(.success(false))
            }
            #endif
            .alert("Aantekeningen", isPresented: $brug.toontVraag, presenting: brug.vraag) { vraag in
                if vraag.metAnnuleren { Button("Annuleren", role: .cancel) { vraag.antwoord(false) } }
                Button("OK") { vraag.antwoord(true) }
            } message: { vraag in
                Text(vraag.tekst)
            }
    }
}

/// Een bestand om te exporteren (de reservekopie).
struct Tekstbestand: FileDocument {
    static let readableContentTypes = [UTType.json]
    let naam: String
    let inhoud: String

    init(naam: String, inhoud: String) {
        self.naam = naam
        self.inhoud = inhoud
    }
    init(configuration: ReadConfiguration) throws {
        throw CocoaError(.featureUnsupported) // importeren gaat via de webpagina
    }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: Data(inhoud.utf8))
    }
}
