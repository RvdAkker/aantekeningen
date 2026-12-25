import SwiftUI
import UniformTypeIdentifiers
import WebKit

/// Beheert de webpagina en beantwoordt wat die vraagt (brug.js, `aantekeningenApp.roep(naam, gegevens)`):
///   bewaar {sleutel, waarde}      opslag van de pagina ook in een bestand
///   lees {pad}                    tekst uit de kluis, of null
///   schrijf {pad, tekst, oud}     true, of false als het bestand intussen anders is
///   open {uri, stil}              Obsidian openen (stil: op de Mac zonder dat Obsidian naar voren komt)
///   post                          [{id, tekst, t}]: notities van Siri die nog niet in de inbox staan
///   postOpgehaald                 opruimen wat nu bij de notities van de pagina staat
///   kiesKluis                     naam van de gekozen kluismap, of null bij annuleren
///   bewaarBestand {naam, inhoud}  true, of false bij annuleren
@MainActor
final class Brug: NSObject, ObservableObject {
    typealias Antwoord = @MainActor @Sendable (Any?, String?) -> Void

    struct Vraag {
        let tekst: String
        let metAnnuleren: Bool
        let antwoord: (Bool) -> Void
    }

    #if os(iOS)
    @Published var kiestMap = false
    @Published var bewaartBestand = false
    #endif
    @Published var toontVraag = false
    private(set) var bestand: Tekstbestand?
    private(set) var vraag: Vraag?

    let web: WKWebView
    private let opslag: Opslag
    private let postvak: Postvak
    private var kluis: Kluis?
    private var wachtOpMap: Antwoord?
    private var wachtOpBestand: Antwoord?

    init(opslag: Opslag, kluis: Kluis?, postvak: Postvak = .standaard, websiteData: WKWebsiteDataStore? = nil) {
        self.opslag = opslag
        self.postvak = postvak
        self.kluis = kluis
        let instelling = WKWebViewConfiguration()
        instelling.websiteDataStore = websiteData ?? .default()
        var begin: () -> [String: Any] = { [:] }
        instelling.setURLSchemeHandler(
            WebBestanden(map: Bundle.main.resourceURL!.appending(path: "web")) { begin() },
            forURLScheme: WebBestanden.schema)
        web = WKWebView(frame: .zero, configuration: instelling)
        super.init()
        begin = { [weak self] in
            MainActor.assumeIsolated {
                ["opslag": self?.opslag.alles() ?? [:], "kluis": self?.kluis?.naam ?? NSNull()]
            }
        }
        web.configuration.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "app")
        web.navigationDelegate = self
        web.uiDelegate = self
        #if DEBUG
        web.isInspectable = true
        #endif
        #if os(iOS)
        web.isOpaque = false // geen witte flits in het donker
        web.backgroundColor = .systemBackground
        web.scrollView.contentInsetAdjustmentBehavior = .never // de pagina gebruikt env(safe-area-inset-*)
        web.scrollView.bounces = false
        #endif
        // Komt er iets binnen terwijl de app open is, dan haalt de pagina het meteen op.
        NotificationCenter.default.addObserver(self, selector: #selector(nieuwePost), name: Postvak.nieuw, object: nil)
        web.load(URLRequest(url: WebBestanden.start))
    }
    @objc nonisolated private func nieuwePost() {
        Task { @MainActor in
            _ = try? await web.evaluateJavaScript("dispatchEvent(new Event('post')); null")
        }
    }

    // ── Kluis kiezen ──

    func mapGekozen(_ keuze: Result<URL?, any Error>) {
        guard let antwoord = wachtOpMap else { return }
        wachtOpMap = nil
        do {
            guard let map = try keuze.get() else { return antwoord(NSNull(), nil) }
            let nieuw = try Kluis.kies(map)
            kluis = nieuw
            antwoord(nieuw.naam, nil)
        } catch {
            antwoord(nil, error.localizedDescription)
        }
    }

    // ── Bestand bewaren ──

    func bestandBewaard(_ uitkomst: Result<Bool, any Error>) {
        guard let antwoord = wachtOpBestand else { return }
        wachtOpBestand = nil
        bestand = nil
        switch uitkomst {
        case .success(let bewaard): antwoord(bewaard, nil)
        case .failure(let fout): antwoord(nil, fout.localizedDescription)
        }
    }

    // ── De vensters daarvoor ──
    // Op iPhone en iPad die van SwiftUI (zie Scherm). Op de Mac de vensters van macOS zelf: met SwiftUI verscheen
    // het bewaarvenster niet meer nadat het venster voor de map open was geweest.

    #if os(macOS)
    private func toonMapkeuze() {
        let paneel = NSOpenPanel()
        paneel.canChooseDirectories = true
        paneel.canChooseFiles = false
        paneel.prompt = "Kies"
        toon(paneel) { [weak self] in self?.mapGekozen(.success($0)) }
    }
    private func toonBewaren() {
        let paneel = NSSavePanel()
        paneel.allowedContentTypes = [.json]
        paneel.nameFieldStringValue = bestand?.naam ?? ""
        toon(paneel) { [weak self] in self?.schrijfBestand(naar: $0) }
    }
    /// nil = geannuleerd.
    func schrijfBestand(naar url: URL?) {
        let inhoud = bestand?.inhoud
        bestandBewaard(Result {
            guard let url, let inhoud else { return false }
            try Data(inhoud.utf8).write(to: url)
            return true
        })
    }
    private func toon(_ paneel: NSSavePanel, _ klaar: @escaping (URL?) -> Void) {
        let afronden = { (antwoord: NSApplication.ModalResponse) in klaar(antwoord == .OK ? paneel.url : nil) }
        if let venster = web.window { paneel.beginSheetModal(for: venster, completionHandler: afronden) }
        else { paneel.begin(completionHandler: afronden) }
    }
    #else
    private func toonMapkeuze() { kiestMap = true }
    private func toonBewaren() { bewaartBestand = true }
    #endif

    // ── Hulp ──

    private func stel(_ tekst: String, metAnnuleren: Bool, _ antwoord: @escaping (Bool) -> Void) {
        vraag?.antwoord(false) // er is maar één venster tegelijk; WebKit eist dat elke vraag een antwoord krijgt
        vraag = Vraag(tekst: tekst, metAnnuleren: metAnnuleren) { [weak self] ja in
            self?.vraag = nil
            antwoord(ja)
        }
        toontVraag = true
    }

    private func open(_ url: URL, stil: Bool) async throws {
        #if os(macOS)
        let opties = NSWorkspace.OpenConfiguration()
        opties.activates = !stil
        _ = try await NSWorkspace.shared.open(url, configuration: opties)
        #else
        guard await UIApplication.shared.open(url) else { throw Fout("Obsidian opent niet; staat de app op dit toestel?") }
        #endif
    }
}

// MARK: - Berichten van de pagina

extension Brug: WKScriptMessageHandlerWithReply {
    func userContentController(_ controller: WKUserContentController, didReceive bericht: WKScriptMessage, replyHandler antwoord: @escaping Antwoord) {
        guard bericht.frameInfo.isMainFrame, bericht.frameInfo.securityOrigin.protocol == WebBestanden.schema,
              let vraag = bericht.body as? [String: Any], let naam = vraag["bericht"] as? String
        else { return antwoord(nil, "onbekend bericht") }
        let tekst = { (sleutel: String) in vraag[sleutel] as? String }

        switch naam {
        case "bewaar":
            // Meteen, niet in een Task: de volgorde telt, en na het herladen moet dit er al staan.
            do {
                try opslag.zet(tekst("sleutel") ?? "", tekst("waarde"))
                antwoord(NSNull(), nil)
            } catch {
                stel("Opslaan lukt niet: \(error.localizedDescription)", metAnnuleren: false) { _ in }
                antwoord(nil, error.localizedDescription)
            }
        case "lees", "schrijf":
            guard let kluis, let pad = tekst("pad") else { return antwoord(nil, "er is nog geen kluismap gekozen") }
            let (nieuw, oud) = (tekst("tekst"), tekst("oud"))
            Task {
                do {
                    if naam == "lees" { antwoord(try await kluis.lees(pad) ?? NSNull(), nil) }
                    else { antwoord(try await kluis.schrijf(pad, tekst: nieuw ?? "", oud: oud), nil) }
                } catch {
                    antwoord(nil, error.localizedDescription)
                }
            }
        case "open":
            guard let url = tekst("uri").flatMap(URL.init(string:)), url.scheme == "obsidian" else { return antwoord(nil, "ongeldige link") }
            let stil = vraag["stil"] as? Bool ?? false
            Task {
                do {
                    try await open(url, stil: stil)
                    antwoord(NSNull(), nil)
                } catch {
                    antwoord(nil, error.localizedDescription)
                }
            }
        case "post":
            antwoord(postvak.alles().map { ["id": $0.id, "tekst": $0.tekst, "t": $0.t] as [String: Any] }, nil)
        case "postOpgehaald":
            // Alleen wat echt is opgeslagen; de rest probeert de pagina een volgende keer weer.
            let notities = opslag.alles()["klad.notities"] ?? ""
            for post in postvak.alles() where notities.contains(post.id) { try? postvak.weg(post.id) }
            antwoord(NSNull(), nil)
        case "kiesKluis":
            wachtOpMap?(NSNull(), nil)
            wachtOpMap = antwoord
            toonMapkeuze()
        case "bewaarBestand":
            wachtOpBestand?(false, nil)
            wachtOpBestand = antwoord
            bestand = Tekstbestand(naam: tekst("naam") ?? "aantekeningen.json", inhoud: tekst("inhoud") ?? "")
            toonBewaren()
        default:
            antwoord(nil, "onbekend bericht: \(naam)")
        }
    }
}

// MARK: - Gedrag dat een browser zelf regelt

extension Brug: WKNavigationDelegate, WKUIDelegate {
    /// Alleen de eigen pagina laden; een andere link (obsidian://, https://) opent buiten de app.
    func webView(_ webView: WKWebView, decidePolicyFor actie: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = actie.request.url, url.scheme != WebBestanden.schema else { return .allow }
        try? await open(url, stil: false)
        return .cancel
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.load(URLRequest(url: WebBestanden.start))
    }

    /// confirm() in de pagina; zonder dit is het antwoord altijd nee.
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage tekst: String, initiatedByFrame frame: WKFrameInfo) async -> Bool {
        await withCheckedContinuation { verder in stel(tekst, metAnnuleren: true) { verder.resume(returning: $0) } }
    }

    #if os(macOS)
    /// <input type="file"> (reservekopie importeren, foto); op iOS regelt WebKit dit zelf.
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo) async -> [URL]? {
        let paneel = NSOpenPanel()
        paneel.allowsMultipleSelection = parameters.allowsMultipleSelection
        return await paneel.begin() == .OK ? paneel.urls : nil
    }
    #endif
}
