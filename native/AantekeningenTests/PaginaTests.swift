import SwiftUI
import WebKit
import XCTest
@testable import Aantekeningen

/// De echte webpagina in een echte WKWebView, met een kluis en opslag in een tijdelijke map.
@MainActor
final class PaginaTests: XCTestCase {
    private var map: URL!
    private var opslag: Opslag!
    private var brug: Brug!
    #if os(macOS)
    private var venster: NSWindow!
    #endif

    override func setUp() async throws {
        map = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
        opslag = Opslag(map: map.appending(path: "opslag"))
        Postvak.standaard = Postvak(map: map.appending(path: "postvak"))
        try FileManager.default.createDirectory(at: map.appending(path: "Testkluis"), withIntermediateDirectories: true)
    }
    override func tearDown() async throws {
        brug = nil
        try FileManager.default.removeItem(at: map)
    }

    private func start(metKluis: Bool = true) async throws {
        brug = Brug(opslag: opslag, kluis: metKluis ? Kluis(map: map.appending(path: "Testkluis")) : nil, websiteData: .nonPersistent())
        try await wacht("document.readyState === 'complete' && document.querySelector('#acties')?.children.length > 0")
    }
    @discardableResult
    private func js(_ code: String) async throws -> Any? {
        try await brug.web.callAsyncJavaScript(code, arguments: [:], in: nil, contentWorld: .page)
    }
    private func wacht(_ voorwaarde: String, regel: UInt = #line) async throws {
        for _ in 0..<150 {
            if let ja = try? await js("return !!(\(voorwaarde))") as? Bool, ja { return }
            try await Task.sleep(for: .milliseconds(100))
        }
        XCTFail("Niet gebeurd: \(voorwaarde)", line: regel)
    }
    /// Typen in CodeMirror (via de invoer die de browser zelf ook gebruikt).
    private func typ(_ tekst: String) async throws {
        _ = try await brug.web.callAsyncJavaScript("""
            const veld = document.querySelector("#editor .cm-content");
            veld.focus();
            const plak = new DataTransfer();
            plak.setData("text/plain", tekst);
            veld.dispatchEvent(new ClipboardEvent("paste", { clipboardData: plak, bubbles: true, cancelable: true }));
            """, arguments: ["tekst": tekst], in: nil, contentWorld: .page)
        try await wacht("document.querySelector('#editor .cm-content').textContent.length > 0")
    }
    private func tik(_ actie: String) async throws {
        try await js("document.querySelector(`#acties [title=\"\(actie)\"]`).click()")
    }
    private var melding: String { "document.querySelector('#toast:not([hidden]) span')?.textContent" }
    private func inKluis(_ pad: String) -> String? {
        try? String(contentsOf: map.appending(path: "Testkluis/\(pad)"), encoding: .utf8)
    }

    func testPaginaLaadtMetBrug() async throws {
        try await start()
        let veilig = try await js("return isSecureContext && !!navigator.clipboard?.readText") as? Bool
        XCTAssertEqual(veilig, true, "zonder beveiligde context werkt plakken niet")
        try await wacht("!document.querySelector('#kluismap').hidden")
        let status = try await js("return document.querySelector('#kluisStatus').textContent") as? String
        XCTAssertEqual(status, "Gekozen: Testkluis")
    }

    func testNieuweNotitieGaatOpDeAchtergrondDeKluisIn() async throws {
        try await start()
        try await typ("Mijn idee\nmet uitleg")
        try await tik("Inbox (+)")
        try await wacht("\(melding)?.includes('→ Obsidian')")
        let tekst = try XCTUnwrap(inKluis("+/Mijn idee.md"))
        XCTAssertTrue(tekst.hasSuffix("# Mijn idee\n\nmet uitleg\n"), tekst)
        // De notitie ligt in de prullenmand en is niet meer onderweg
        let stand = try await js("const n = JSON.parse(localStorage['klad.notities']).find((x) => x.tekst.startsWith('Mijn')); return [!!n.verwijderd, 'onderweg' in n]") as? [Bool]
        XCTAssertEqual(stand, [true, false])
    }

    /// Het template uit de kluis draait in de pagina zelf; Obsidian hoeft niet open.
    func testTemplateWordtIngevuldZonderObsidian() async throws {
        let templates = map.appending(path: "Testkluis/x/0.templates")
        try FileManager.default.createDirectory(at: templates, withIntermediateDirectories: true)
        try Data("""
            <%*
             const titel = decodeURIComponent(app.plugins.plugins["obsidian-advanced-uri"].lastParameters.text)
             const wie = (await tp.system.suggester((b) => b.basename, app.vault.getMarkdownFiles(), false, "Wie?")).basename
             titleName = "👤 " + titel
             await tp.file.rename(titleName)
             await tp.file.move("personen/" + titleName);
            -%>
            ---
            organisatie: "[[<% wie %>]]"
            titel: <% titel %>
            ---
            # <% titel %>
            """.utf8).write(to: templates.appending(path: "👤 Persoon.md"))
        try await start()
        try await typ("Jan: 50%")
        try await tik("Persoon")
        try await wacht("\(melding)?.includes('→ Obsidian')")
        XCTAssertEqual(inKluis("personen/👤 Jan 50%.md"), "---\norganisatie:\ntitel: \"Jan: 50%\"\n---\n# Jan: 50%")
    }

    func testSiriZetNotitiesInDeInbox() async throws {
        func siri(_ tekst: String) async throws {
            let opdracht = NotitieToevoegen()
            opdracht.tekst = tekst
            _ = try await opdracht.perform()
        }
        let inbox = "JSON.parse(localStorage['klad.notities']).filter((n) => !n.verwijderd && n.tekst).map((n) => n.tekst).sort().join('|')"

        // De app is dicht: de notitie wacht tot hij opent
        try await siri(" Jan bellen \n")
        XCTAssertEqual(Postvak.standaard.alles().map(\.tekst), ["Jan bellen"])
        try await start()
        try await wacht("\(inbox) === 'Jan bellen'")
        try await wacht("\(melding) === 'Binnengekomen: 1 notitie in de inbox'")

        // De app is open: komt er meteen bij, en wat je typt blijft staan
        try await typ("ik was bezig")
        try await siri("melk \"en\" brood")
        try await wacht("\(inbox) === 'Jan bellen|ik was bezig|melk \"en\" brood'")
        try await wacht("document.querySelector('#editor .cm-content').textContent === 'ik was bezig'")

        // Opgeslagen in de app, en pas daarna uit het postvak
        for _ in 0..<50 where !Postvak.standaard.alles().isEmpty { try await Task.sleep(for: .milliseconds(100)) }
        XCTAssertTrue(Postvak.standaard.alles().isEmpty)
        XCTAssertTrue(opslag.alles()["klad.notities"]?.contains("Jan bellen") == true)

        do {
            try await siri("  ")
            XCTFail("een lege notitie hoort Siri opnieuw te vragen")
        } catch {}
    }

    /// Mac en iPad (de simulator staat rechtop): beide menu's staan naast de notitie en blijven staan. iPhone: eroverheen.
    func testMenusBlijvenStaan() async throws {
        try await start()
        _ = try toonScherm()
        #if os(iOS)
        let kolommen = UIDevice.current.userInterfaceIdiom == .pad
        #else
        let kolommen = true
        #endif
        let beide = "['Lijst', 'Acties'].every((p) => document.querySelector('#paneel' + p).getClientRects().length > 0)"
        if !kolommen { try await js("document.querySelector('#btnActies').click()") }
        try await wacht(kolommen ? beide : "document.body.matches('.acties-open')")
        try await typ("met de menu's aan")
        try await tik("Inbox (+)")
        try await wacht("\(melding)?.includes('→ Obsidian')")
        XCTAssertNotNil(inKluis("+/met de menu's aan.md"))
        try await wacht(kolommen ? beide : "!document.body.matches('.lijst-open, .acties-open')")
    }

    func testDagnotitieEnFoutmelding() async throws {
        let notatie = DateFormatter()
        notatie.locale = Locale(identifier: "en_US_POSIX")
        notatie.dateFormat = "yyyy-MM-dd"
        let naam = notatie.string(from: Date())
        try FileManager.default.createDirectory(at: map.appending(path: "Testkluis/.obsidian"), withIntermediateDirectories: true)
        try Data(#"{"folder":"dagen"}"#.utf8).write(to: map.appending(path: "Testkluis/.obsidian/daily-notes.json"))
        try FileManager.default.createDirectory(at: map.appending(path: "Testkluis/dagen"), withIntermediateDirectories: true)
        try Data("## LOG\n\n## Reflecties\n".utf8).write(to: map.appending(path: "Testkluis/dagen/\(naam).md"))

        try await start()
        try await typ("gebeld")
        try await tik("Aantekening")
        try await wacht("\(melding)?.includes('→ Obsidian')")
        let tekst = try XCTUnwrap(inKluis("dagen/\(naam).md"))
        XCTAssertNotNil(tekst.wholeMatch(of: /## LOG\n- \d\d:\d\d: gebeld\n\n## Reflecties\n/), tekst)

        // De kop "Vandaag ben ik dankbaar voor" ontbreekt: melding, en de notitie staat er gewoon weer
        try await typ("koffie")
        try await tik("Dankbaar")
        try await wacht("\(melding)?.startsWith('Niet doorgezet')")
        try await wacht("document.querySelector('#editor .cm-content').textContent === 'koffie'")
    }

    func testOpslagOverleeftHerladenEnEenLegeBrowseropslag() async throws {
        try await start()
        try await typ("bewaar mij")
        try await wacht("(localStorage['klad.notities'] || '').includes('bewaar mij')")
        XCTAssertTrue(opslag.alles()["klad.notities"]?.contains("bewaar mij") == true)

        // Herladen: de nieuwste stand, niet die van het opstarten
        try await js("window.oud = true; localStorage.setItem('klad.thema', 'donker'); location.reload()")
        try await wacht("!window.oud && document.readyState === 'complete' && document.documentElement.dataset.thema === 'donker'")
        try await wacht("document.querySelector('#editor .cm-content').textContent === 'bewaar mij'")

        // Een nieuwe WKWebView met lege browseropslag, zoals na het wissen door iOS
        try await start()
        try await wacht("document.querySelector('#editor .cm-content').textContent === 'bewaar mij'")
    }

    /// De app in een echt venster. Geeft terug of er een venster (vraag, map kiezen, bewaren) overheen ligt.
    private func toonScherm() throws -> () -> Bool {
        let scherm = Scherm(brug: brug)
        #if os(iOS)
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.first as? UIWindowScene)
        let venster = UIWindow(windowScene: scene)
        venster.rootViewController = UIHostingController(rootView: scherm)
        venster.makeKeyAndVisible()
        addTeardownBlock { @MainActor in venster.isHidden = true }
        return { venster.rootViewController?.presentedViewController != nil }
        #else
        let venster = NSWindow(contentViewController: NSHostingController(rootView: scherm))
        venster.isReleasedWhenClosed = false
        venster.setContentSize(NSSize(width: 756, height: 700)) // half scherm
        venster.makeKeyAndOrderFront(nil)
        addTeardownBlock { @MainActor in venster.close() }
        self.venster = venster
        return { venster.attachedSheet != nil }
        #endif
    }

    func testVenstersNaElkaar() async throws {
        try await start()
        let open = try toonScherm()

        // Even later, want confirm() zet de pagina stil: anders krijgt deze aanroep zelf geen antwoord meer.
        try await js("window.keuze = null; setTimeout(() => { window.keuze = confirm('Zeker weten?') }, 500)")
        try await wachtOp("vraag") { open() && self.brug.vraag?.tekst == "Zeker weten?" }
        brug.vraag?.antwoord(true)
        brug.toontVraag = false // doet SwiftUI zelf als je op een knop tikt
        try await wacht("window.keuze === true")
        try await wachtOp("vraag weg") { !open() }

        try await js("document.querySelector('#btnKluismap').click()")
        try await wachtOp("map kiezen") { open() }
        #if os(macOS)
        try XCTUnwrap(venster.attachedSheet as? NSOpenPanel).cancel(nil)
        #else
        brug.kiestMap = false
        brug.mapGekozen(.success(nil))
        #endif
        // Geannuleerd: de eerdere keuze blijft
        try await wacht("document.querySelector('#kluisStatus').textContent === 'Gekozen: Testkluis'")
        try await wachtOp("map kiezen weg") { !open() }

        try await exporteer(open)
    }

    func testExporteren() async throws {
        try await start()
        try await exporteer(try toonScherm())
    }
    private func exporteer(_ open: () -> Bool) async throws {
        try await js("document.querySelector('#btnExporteer').click()")
        try await wachtOp("exporteren") { open() }
        let bestand = try XCTUnwrap(brug.bestand)
        XCTAssertTrue(bestand.naam.hasSuffix(".json"))
        XCTAssertTrue(bestand.inhoud.contains("\"reservekopie\""))
        #if os(macOS)
        let doel = map.appending(path: bestand.naam)
        brug.schrijfBestand(naar: doel)
        XCTAssertEqual(try String(contentsOf: doel, encoding: .utf8), bestand.inhoud)
        #else
        brug.bewaartBestand = false
        brug.bestandBewaard(.success(true))
        #endif
        try await wacht("document.querySelector('#kopieMelding').textContent.startsWith('Reservekopie gemaakt')")

        #if os(macOS)
        // Nog een keer, nu echt annuleren in het venster
        try XCTUnwrap(venster.attachedSheet as? NSSavePanel).cancel(nil)
        try await wachtOp("bewaarvenster weg") { !open() }
        try await js("document.querySelector('#btnExporteer').click()")
        try await wachtOp("nog eens exporteren") { open() }
        try XCTUnwrap(venster.attachedSheet as? NSSavePanel).cancel(nil)
        try await wacht("document.querySelector('#kopieMelding').textContent.startsWith('Exporteren afgebroken')")
        #endif
    }

    private func wachtOp(_ wat: String, regel: UInt = #line, _ voorwaarde: () -> Bool) async throws {
        let begin = Date()
        while !voorwaarde() {
            if Date().timeIntervalSince(begin) > 15 {
                var stand = "bestand \(brug.bestand != nil), vraag \(brug.toontVraag)"
                #if os(macOS)
                stand += ", vensters: " + NSApp.windows.map { "\(type(of: $0)) zichtbaar=\($0.isVisible) blad=\($0.isSheet)" }.joined(separator: " | ")
                #endif
                return XCTFail("Niet gebeurd: \(wat) (\(stand))", line: regel)
            }
            try await Task.sleep(for: .milliseconds(50))
        }
    }
}
