import SwiftUI
import Capacitor
import WebKit

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        StudioBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

final class StudioBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        bridge?.registerPluginInstance(StudioNavigationPlugin())
        if #available(iOS 16.4, *) { webView?.isInspectable = false }
    }
}

/// Intercepts main documents, redirects, popups and subframe navigations before
/// Capacitor's default external-URL handler. No JS-callable native methods.
@objc(StudioNavigationPlugin)
final class StudioNavigationPlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "StudioNavigationPlugin"
    let jsName = "StudioNavigation"
    let pluginMethods: [CAPPluginMethod] = []

    override func shouldOverrideLoad(_ navigationAction: WKNavigationAction) -> NSNumber? {
        guard let url = navigationAction.request.url,
              url.user == nil, url.password == nil else { return true }
        let studio = url.scheme?.lowercased() == "https"
            && url.host?.lowercased() == "studio.cuteadmoa.site"
            && (url.port == nil || url.port == 443)
        let offline = url == bridge?.config.errorPathURL
        return NSNumber(value: !(studio || offline))
    }
}
