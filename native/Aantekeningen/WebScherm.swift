import SwiftUI
import WebKit

/// De webpagina als SwiftUI-weergave. Brug maakt en bewaart de WKWebView zelf.
#if os(macOS)
struct WebScherm: NSViewRepresentable {
    let web: WKWebView
    func makeNSView(context: Context) -> WKWebView { web }
    func updateNSView(_ view: WKWebView, context: Context) {}
}
#else
struct WebScherm: UIViewRepresentable {
    let web: WKWebView
    func makeUIView(context: Context) -> WKWebView { web }
    func updateUIView(_ view: WKWebView, context: Context) {}
}
#endif
