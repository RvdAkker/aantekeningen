import UniformTypeIdentifiers
import WebKit

/// Geeft de webbestanden uit de app aan de webpagina, op het adres aantekeningen://app/.
/// Dit adres niet wijzigen: localStorage hoort erbij.
final class WebBestanden: NSObject, WKURLSchemeHandler {
    static let schema = "aantekeningen"
    static let start = URL(string: "\(schema)://app/index.html")!

    private let map: URL
    /// De stand voor brug.js, opnieuw opgevraagd bij elke keer laden (ook na het herladen van de pagina).
    private let begin: () -> [String: Any]

    init(map: URL, begin: @escaping () -> [String: Any]) {
        self.map = map
        self.begin = begin
    }

    func webView(_ webView: WKWebView, start taak: any WKURLSchemeTask) {
        do {
            let url = taak.request.url ?? Self.start
            let pad = url.path.split(separator: "/").map(String.init)
            guard !pad.isEmpty, !pad.contains("..") else { throw URLError(.badURL) }
            let bestand = pad.reduce(map) { $0.appending(path: $1) }
            var data = try Data(contentsOf: bestand)
            switch pad.last {
            case "index.html": data = Self.metBrug(data)
            case "brug.js": data = try metBegin(data)
            default: break
            }
            let soort = UTType(filenameExtension: bestand.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
            let kop = ["Content-Type": soort.hasPrefix("text/") ? "\(soort); charset=utf-8" : soort, "Cache-Control": "no-store"]
            taak.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: kop)!)
            taak.didReceive(data)
            taak.didFinish()
        } catch {
            taak.didFailWithError(error)
        }
    }

    func webView(_ webView: WKWebView, stop taak: any WKURLSchemeTask) {}

    /// brug.js als allereerste script in de pagina.
    private static func metBrug(_ html: Data) -> Data {
        Data(String(decoding: html, as: UTF8.self)
            .replacingOccurrences(of: "<head>", with: "<head>\n<script src=\"brug.js\"></script>").utf8)
    }

    private func metBegin(_ script: Data) throws -> Data {
        let json = try JSONSerialization.data(withJSONObject: begin())
        return Data(String(decoding: script, as: UTF8.self)
            .replacingOccurrences(of: "})(BEGIN);", with: "})(\(String(decoding: json, as: UTF8.self)));").utf8)
    }
}
